package app.copyit.android

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.browser.customtabs.CustomTabsIntent
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.Inet4Address
import java.net.Inet6Address
import java.net.InetAddress
import java.net.URL

/** Network safety for anything the app itself downloads for the user (a picture to read text from). Pure functions, covered by unit tests. */
object NetGuard {
    const val MAX_BYTES = 25L * 1024 * 1024

    /** True for loopback, link-local, private (10/8, 172.16/12, 192.168/16, 169.254/16), carrier-grade NAT, unique-local IPv6 and "any" addresses. */
    fun isPrivate(a: InetAddress): Boolean {
        if (a.isAnyLocalAddress || a.isLoopbackAddress || a.isLinkLocalAddress || a.isSiteLocalAddress || a.isMulticastAddress) return true
        if (a is Inet4Address) { val b = a.address; val x = b[0].toInt() and 255; val y = b[1].toInt() and 255; if (x == 100 && y in 64..127) return true; if (x == 0) return true }
        if (a is Inet6Address) { val b = a.address; if ((b[0].toInt() and 0xfe) == 0xfc) return true }   // fc00::/7
        return false
    }
    /** https only (plain http is refused), no user-info, host must not be a literal or resolved private address. */
    fun checkUrl(u: URL, resolve: (String) -> Array<InetAddress> = { InetAddress.getAllByName(it) }): String? {
        if (!u.protocol.equals("https", true)) return "Only https links can be read."
        if (u.userInfo != null) return "That link is not allowed."
        val h = u.host.lowercase()
        if (h.isEmpty() || h == "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return "That address is private."
        val all = try { resolve(h) } catch (e: Exception) { return "Could not find that address." }
        if (all.isEmpty() || all.any { isPrivate(it) }) return "That address is private."
        return null
    }
    /** Reads at most [max] bytes; throws when the stream is longer. */
    @Throws(IOException::class)
    fun readLimited(s: InputStream, max: Long = MAX_BYTES): ByteArray {
        val out = ByteArrayOutputStream(); val buf = ByteArray(16 * 1024); var total = 0L
        while (true) { val n = s.read(buf); if (n < 0) break; total += n; if (total > max) throw IOException("That file is larger than ${max / 1024 / 1024} MB."); out.write(buf, 0, n) }
        return out.toByteArray()
    }
    /** Downloads one picture (any image type) with every redirect re-checked. Returns bytes, mime, error. */
    fun fetchImageOrError(start: String): Triple<ByteArray?, String, String?> {
        var url = try { URL(start) } catch (e: Exception) { return Triple(null, "", "That is not a link.") }
        repeat(6) {
            checkUrl(url)?.let { return Triple(null, "", it) }
            val c = url.openConnection() as HttpURLConnection
            try {
                c.instanceFollowRedirects = false; c.connectTimeout = 10000; c.readTimeout = 15000; c.setRequestProperty("User-Agent", "Copyit"); c.connect()
                val code = c.responseCode
                if (code in 300..399) { val loc = c.getHeaderField("Location") ?: return Triple(null, "", "Bad redirect."); url = URL(url, loc); return@repeat }
                if (code != 200) return Triple(null, "", "The server answered $code.")
                val mime = (c.contentType ?: "").substringBefore(';').trim().lowercase()
                if (!mime.startsWith("image/")) return Triple(null, "", "That link is not a picture.")
                if (c.contentLengthLong > MAX_BYTES) return Triple(null, "", "That picture is larger than 25 MB.")
                return try { Triple(readLimited(c.inputStream), mime, null) } catch (e: IOException) { Triple(null, "", e.message) }
            } catch (e: Exception) { return Triple(null, "", "Could not download it.") } finally { c.disconnect() }
        }
        return Triple(null, "", "Too many redirects.")
    }
}

/** What the Share sheet and the text-selection menu may hand to Copyit. */
object IntentCheck {
    const val MAX_TEXT = 2_000_000
    fun allowed(action: String?, type: String?, textLen: Int): Boolean = when (action) {
        Intent.ACTION_PROCESS_TEXT -> textLen in 1..MAX_TEXT
        Intent.ACTION_SEND -> { val t = type.orEmpty(); (t.startsWith("text/") && textLen in 1..MAX_TEXT) || (t.startsWith("image/") && !t.contains("svg")) }
        else -> false
    }
}

/** One reusable Chrome Custom Tab for every web link (help, privacy, feedback), so tabs never stack. */
object Tabs {
    private var intent: CustomTabsIntent? = null
    fun open(c: Context, url: String) {
        val u = Uri.parse(url); if (u.scheme != "https" && u.scheme != "http" && u.scheme != "mailto") return
        if (u.scheme == "mailto") { try { c.startActivity(Intent(Intent.ACTION_SENDTO, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (e: Exception) { c.toastUi("No mail app found") }; return }
        val i = intent ?: CustomTabsIntent.Builder().setShowTitle(true).build().also { intent = it }
        try { i.intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP); i.launchUrl(c, u) }
        catch (e: Exception) { try { c.startActivity(Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (e: Exception) { c.toastUi("No app can open this link") } }
    }
}
