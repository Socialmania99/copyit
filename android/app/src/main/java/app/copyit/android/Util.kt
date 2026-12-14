package app.copyit.android

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.util.Base64
import androidx.core.content.FileProvider
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.concurrent.CopyOnWriteArrayList

val ui = Handler(Looper.getMainLooper())
fun Context.dp(v: Int) = (v * resources.displayMetrics.density).toInt()
fun Context.toastUi(t: String) = ui.post { android.widget.Toast.makeText(applicationContext, t, android.widget.Toast.LENGTH_SHORT).show() }

const val CH_CAPTURE = "copyit_capture"
const val CH_FLOAT = "copyit_float"
const val CH_DONE = "copyit_done"

fun ensureChannels(c: Context) {
    if (Build.VERSION.SDK_INT < 26) return
    val nm = c.getSystemService(NotificationManager::class.java)
    nm.createNotificationChannel(NotificationChannel(CH_CAPTURE, "Recording and streaming", NotificationManager.IMPORTANCE_LOW).apply { description = "Shown while Copyit records or streams your screen" })
    nm.createNotificationChannel(NotificationChannel(CH_FLOAT, "Floating Copyit", NotificationManager.IMPORTANCE_MIN).apply { description = "Shown while the floating bubble is on" })
    nm.createNotificationChannel(NotificationChannel(CH_DONE, "Saved captures", NotificationManager.IMPORTANCE_DEFAULT).apply { description = "Screenshots and recordings that were saved" })
}

/** Sends events to every live Copyit page (main window and floating panel). */
object Bus {
    private val sinks = CopyOnWriteArrayList<(String, JSONArray) -> Unit>()
    fun add(f: (String, JSONArray) -> Unit) { sinks.add(f) }
    fun remove(f: (String, JSONArray) -> Unit) { sinks.remove(f) }
    fun emit(ch: String, vararg args: Any?) { val a = JSONArray(); args.forEach { a.put(it ?: JSONObject.NULL) }; sinks.forEach { it(ch, a) } }
}

/** Things waiting to be saved by a Copyit page (shared text, floating-window saves, screenshots). The page applies the same save rules as everywhere else. */
object Inbox {
    private lateinit var f: File
    fun init(c: Context) { if (!::f.isInitialized) f = File(c.filesDir, "copyit/inbox.json") }
    @Synchronized fun add(c: Context, item: JSONObject) {
        init(c); f.parentFile?.mkdirs()
        val a = try { JSONArray(f.readText()) } catch (_: Exception) { JSONArray() }
        a.put(item); f.writeText(a.toString())
        ui.post { Bus.emit("inbox") }
    }
    @Synchronized fun take(c: Context): String { init(c); if (!f.exists()) return "[]"; val s = try { f.readText() } catch (_: Exception) { "[]" }; f.delete(); return s }
}

object Clip {
    /** The current clipboard as {type:'text',text,html?} or {type:'image',dataUrl}, or null. Android only allows this while Copyit is on screen. */
    fun read(c: Context): JSONObject? {
        val cm = c.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        val clip = cm.primaryClip ?: return null
        if (clip.itemCount == 0) return null
        val it = clip.getItemAt(0)
        val uri = it.uri
        if (uri != null) {
            val mime = try { c.contentResolver.getType(uri) } catch (_: Exception) { null }
            if (mime != null && mime.startsWith("image/")) {
                val url = imageToDataUrl(c, uri); if (url != null) return JSONObject().put("type", "image").put("dataUrl", url)
            }
        }
        val text = it.coerceToText(c)?.toString()?.trim().orEmpty()
        if (text.isEmpty()) return null
        val o = JSONObject().put("type", "text").put("text", text)
        it.htmlText?.let { h -> o.put("html", h) }
        return o
    }
    fun imageToDataUrl(c: Context, uri: Uri, maxSide: Int = 2400): String? = try {
        val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        c.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, opts) }
        var sample = 1; while (opts.outWidth / sample > maxSide * 2 || opts.outHeight / sample > maxSide * 2) sample *= 2
        val bmp = c.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample }) }
        bmp?.let { bitmapToDataUrl(it, maxSide, true) }
    } catch (_: Exception) { null }
    fun bitmapToDataUrl(b: Bitmap, maxSide: Int, png: Boolean): String {
        val k = minOf(1f, maxSide.toFloat() / maxOf(b.width, b.height))
        val s = if (k < 1f) Bitmap.createScaledBitmap(b, (b.width * k).toInt(), (b.height * k).toInt(), true) else b
        val out = ByteArrayOutputStream(); s.compress(if (png) Bitmap.CompressFormat.PNG else Bitmap.CompressFormat.JPEG, 92, out)
        return "data:" + (if (png) "image/png" else "image/jpeg") + ";base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    }
    fun writeUri(c: Context, u: Uri) { (c.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newUri(c.contentResolver, "Screenshot", u)) }
    fun write(c: Context, text: String) { (c.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("Copyit", text)) }
}

/** Saves a finished file into the gallery (Pictures/Copyit or Movies/Copyit). */
object MediaSave {
    fun save(c: Context, src: File, mime: String, name: String, video: Boolean): Uri? {
        val dir = if (video) Environment.DIRECTORY_MOVIES else Environment.DIRECTORY_PICTURES
        if (Build.VERSION.SDK_INT >= 29) {
            val v = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, name); put(MediaStore.MediaColumns.MIME_TYPE, mime)
                put(MediaStore.MediaColumns.RELATIVE_PATH, "$dir/Copyit"); put(MediaStore.MediaColumns.IS_PENDING, 1)
            }
            val coll = if (video) MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY) else MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
            val uri = c.contentResolver.insert(coll, v) ?: return null
            c.contentResolver.openOutputStream(uri)?.use { o -> src.inputStream().use { it.copyTo(o) } }
            c.contentResolver.update(uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
            return uri
        }
        val d = File(c.getExternalFilesDir(dir), "Copyit").apply { mkdirs() }
        val f = File(d, name); src.copyTo(f, true)
        return FileProvider.getUriForFile(c, c.packageName + ".files", f)
    }
    fun view(c: Context, uri: Uri, mime: String) {
        val i = Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
        try { c.startActivity(i) } catch (_: Exception) { c.toastUi("No app can open this file") }
    }
    fun share(c: Context, uri: Uri, mime: String) {
        val i = Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        c.startActivity(Intent.createChooser(i, "Share").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}

fun notif(c: Context, ch: String, title: String, text: String, ongoing: Boolean = true, vararg actions: Notification.Action): Notification {
    val open = android.app.PendingIntent.getActivity(c, 0, Intent(c, MainActivity::class.java), android.app.PendingIntent.FLAG_IMMUTABLE or android.app.PendingIntent.FLAG_UPDATE_CURRENT)
    val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(c, ch) else @Suppress("DEPRECATION") Notification.Builder(c)
    b.setSmallIcon(R.drawable.ic_tile).setContentTitle(title).setContentText(text).setOngoing(ongoing).setContentIntent(open).setOnlyAlertOnce(true)
    actions.forEach { b.addAction(it) }
    return b.build()
}
fun action(c: Context, label: String, cls: Class<*>, act: String): Notification.Action {
    val pi = android.app.PendingIntent.getService(c, act.hashCode(), Intent(c, cls).setAction(act), android.app.PendingIntent.FLAG_IMMUTABLE or android.app.PendingIntent.FLAG_UPDATE_CURRENT)
    return Notification.Action.Builder(null, label, pi).build()
}
