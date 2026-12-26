package app.copyit.android

import android.app.Activity
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** What a page needs from the window that shows it (main window or floating panel). */
interface Host {
    val web: WebView
    fun navigate(url: String)
    fun closeSelf()
}

/** The one small door between Copyit's pages and the phone (window.CopyitNative). Only Copyit's own pages are ever loaded here. */
class Bridge(private val c: Context, private val kind: String, private val host: Host) {
    /** Set by the WebView client: true only while the page on screen is one of Copyit's own pages. */
    @Volatile var okOrigin = false
    private val sink: (String, JSONArray) -> Unit = { ch, args ->
        if (ch == "native:settings") { /* handled by the window */ } else js("__emit(${JSONObject.quote(ch)},${JSONObject.quote(args.toString())})")
    }
    init { Bus.add(sink) }
    fun detach() { Bus.remove(sink) }

    private fun js(code: String) = ui.post { host.web.evaluateJavascript(code, null) }
    private fun reply(id: Int, ok: Boolean, s: String) = js("__cb($id,$ok,${JSONObject.quote(s)})")
    private fun overlayOk() = Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(c)

    @JavascriptInterface fun info(): String = if (!okOrigin) "{}" else JSONObject().put("kind", kind).put("version", BuildConfig_VERSION(c)).put("store", false)
        .put("settings", Store.settings()).put("sdk", Build.VERSION.SDK_INT).put("lowRam", (c.getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager).isLowRamDevice).toString()
    @JavascriptInterface fun takeInbox(): String = if (!okOrigin) "[]" else Inbox.take(c)

    @JavascriptInterface fun invoke(id: Int, ch: String, argsJson: String) {
        if (!okOrigin) { reply(id, false, "blocked"); return }
        val a = try { JSONArray(argsJson) } catch (e: Exception) { JSONArray() }
        Thread {
            try {
                val r = handle(ch, a)
                reply(id, true, if (r == null || r === Unit) "" else r.toString())
            } catch (e: Exception) { reply(id, false, e.message ?: "error") }
        }.start()
    }
    private fun o(vararg p: Pair<String, Any?>) = JSONObject().apply { p.forEach { put(it.first, it.second ?: JSONObject.NULL) } }
    private fun err(m: String) = o("ok" to false, "error" to m)

    private fun handle(ch: String, a: JSONArray): Any? = when (ch) {
        // storage
        "st:get" -> Store.get(a.getString(0), if (a.isNull(1)) null else a.get(1))
        "st:set" -> { Store.set(a.getString(0), a.getJSONObject(1)); null }
        "st:remove" -> { Store.remove(a.getString(0), a.get(1)); null }
        "st:clear" -> { Store.clear(a.getString(0)); null }
        "st:bytes" -> Store.bytes()
        // tabs / windows (one window; helper pages open inside it)
        "tabs:create" -> { openUrl(a.optJSONObject(0)?.optString("url").orEmpty()); o() }
        "tabs:query" -> JSONArray()
        "tabs:get", "tabs:getCurrent", "tabs:update" -> { a.optJSONObject(1)?.optString("url")?.takeIf { it.isNotEmpty() }?.let { openUrl(it) }; o("id" to 1, "windowId" to 1, "url" to "") }
        "win:create" -> { openUrl(a.optJSONObject(0)?.optString("url").orEmpty()); o("id" to 1) }
        "win:getCurrent" -> o("id" to 1, "width" to c.resources.displayMetrics.widthPixels, "height" to c.resources.displayMetrics.heightPixels)
        "win:update" -> o()
        "win:closeSelf" -> { if (kind == "float") FloatingService.instance?.handle(ch, a) else host.closeSelf(); null }
        // clipboard
        "clip:read" -> if (kind == "float") null else Clip.read(c)
        "clip:peek" -> Clip.read(c)?.let { o("text" to it.optString("text")) } ?: o()
        "clip:write" -> { val j = a.getJSONObject(0); writeClip(j.optString("text"), j.optBoolean("sensitive"), j.optInt("clearAfter", 0)); o("ok" to true) }
        "net:fetchImage" -> { val (bytes, mime, problem) = NetGuard.fetchImageOrError(a.optString(0)); if (bytes == null) err(problem ?: "Could not download it.") else o("ok" to true, "dataUrl" to ("data:" + mime + ";base64," + Base64.encodeToString(bytes, Base64.NO_WRAP))) }
        "ui:bars" -> { val j = a.getJSONObject(0); ui.post { MainActivity.current?.setBars(j.optBoolean("dark")) }; null }
        "clip:viaActivity" -> { c.startActivity(Intent(c, ClipboardActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); o("ok" to true) }
        // desk (names kept so the unchanged UI keeps working)
        "desk:status" -> o("version" to BuildConfig_VERSION(c), "store" to Store.bytes(), "dataDir" to "private app storage", "hotkeys" to o())
        "desk:wipeAll" -> { Store.wipe(); FloatingService.instance?.stopSelf(); c.toastUi("All Copyit data deleted"); null }
        "file:save" -> saveDownload(a.getJSONObject(0))
        // floating Copyit
        "float:open" -> if (!overlayOk()) { askOverlay(); err("Allow “Display over other apps” for Copyit, then try again.") } else { FloatingService.start(c, true); o("ok" to true) }
        "float:close" -> { FloatingService.instance?.stopSelf(); o("ok" to true) }
        "float:state" -> o("running" to (FloatingService.instance != null))
        "cmp:open" -> if (!overlayOk()) { askOverlay(); err("Allow “Display over other apps” first.") } else { FloatingService.start(c, true); o("ok" to true) }
        "cmp:mini", "cmp:top", "cmp:opacity", "cmp:state", "cmp:openDash", "float:drag" -> FloatingService.instance?.handle(ch, a)
        "cap:openStudio" -> { FloatingService.collapse(); c.startActivity(Intent(c, MainActivity::class.java).setAction("app.copyit.android.OPEN").setData(Uri.parse("copyit://app/capture.html#shot")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true }
        "desk:shotRegion" -> { Capture.launch(c, o("mode" to "shot", "style" to "region", "delay" to 0, "fmt" to "png", "fromFloat" to true)); true }
        "desk:shotFull" -> { Capture.launch(c, o("mode" to "shot", "style" to "screen", "delay" to 1, "fmt" to "png", "fromFloat" to true)); true }
        "cap:ocrScreen" -> { val arg = a.optJSONObject(0); val style = if (arg?.optString("style") == "screen") "screen" else "region"; val delay = if (style == "screen") (arg?.optInt("delay", 3) ?: 3).coerceIn(1, 10) else 0
            FloatingService.hideForCapture(); Capture.launch(c, o("mode" to "shot", "style" to style, "delay" to delay, "fmt" to "png", "ocr" to true, "fromFloat" to true)); o("ok" to true) }
        "desk:toggleRecord" -> { if (CaptureService.status().optString("state") != "idle") c.startService(Intent(c, CaptureService::class.java).setAction(CaptureService.ACT_STOP)) else Capture.launch(c, Capture.lastRecJob(c).put("fromFloat", true)); true }
        // capture studio
        "cap:caps" -> o("sdk" to Build.VERSION.SDK_INT, "sysAudio" to (Build.VERSION.SDK_INT >= 29), "appWindow" to (Build.VERSION.SDK_INT >= 34), "overlay" to overlayOk(),
            "camera" to c.packageManager.hasSystemFeature("android.hardware.camera.front"))
        "cap:status" -> CaptureService.status()
        "cap:shot" -> { val j = a.getJSONObject(0).put("mode", "shot"); FloatingService.hideForCapture(); Capture.launch(c, j); o("ok" to true) }
        "cap:rec" -> { val j = a.getJSONObject(0).put("mode", "rec"); Capture.saveRecJob(c, j); FloatingService.hideForCapture(); Capture.launch(c, j); o("ok" to true) }
        "cap:streamStart" -> { val j = a.getJSONObject(0).put("mode", "live"); if (j.optString("style") == "region") err("Region is not available for live streaming. Choose full screen or one app window.") else { Capture.saveLiveJob(c, j); FloatingService.hideForCapture(); Capture.launch(c, j); o("ok" to true) } }
        "cap:recStop", "cap:streamStop" -> { c.startService(Intent(c, CaptureService::class.java).setAction(CaptureService.ACT_STOP)); null }
        "cap:recPause" -> { c.startService(Intent(c, CaptureService::class.java).setAction(CaptureService.ACT_PAUSE)); null }
        "cap:recResume" -> { c.startService(Intent(c, CaptureService::class.java).setAction(CaptureService.ACT_RESUME)); null }
        "cap:showFile" -> { val j = a.getJSONObject(0); MediaSave.view(c, Uri.parse(j.getString("uri")), j.optString("mime", "*/*")); null }
        "cap:readImage" -> { val j = a.getJSONObject(0); val bytes = try { c.contentResolver.openInputStream(Uri.parse(j.getString("uri")))?.use { it.readBytes() } } catch (e: Exception) { null }
            if (bytes == null) err("Could not read the screenshot.") else if (bytes.size > 14_000_000) err("This screenshot is too large to share as a page. Use Share instead.") else o("ok" to true, "dataUrl" to ("data:" + j.optString("mime", "image/png") + ";base64," + Base64.encodeToString(bytes, Base64.NO_WRAP))) }
        // Discard in the screenshot sheet: removes only a picture Copyit itself saved (its own MediaStore entry)
        "cap:discard" -> { val u = Uri.parse(a.getJSONObject(0).getString("uri")); var ok = false; if (u.scheme == "content" && u.authority == "media") { ok = try { c.contentResolver.delete(u, null, null) > 0 } catch (e: Exception) { false } }; o("ok" to ok) }
        "cap:shareFile" -> { val j = a.getJSONObject(0); MediaSave.share(c, Uri.parse(j.getString("uri")), j.optString("mime", "*/*")); null }
        else -> null
    }

    private fun openUrl(url: String) {
        if (url.isEmpty()) return
        if (Regex("^(https?:|mailto:)", RegexOption.IGNORE_CASE).containsMatchIn(url)) ui.post { Tabs.open(c, url) }
        else ui.post { host.navigate(url) }
    }
    private fun writeClip(text: String, sensitive: Boolean, clearAfter: Int) {
        if (text.isEmpty()) return
        ui.post {
            val cm = c.getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
            val clip = android.content.ClipData.newPlainText("Copyit", text)
            if (sensitive && Build.VERSION.SDK_INT >= 28) clip.description.extras = android.os.PersistableBundle().apply { putBoolean("android.content.extra.IS_SENSITIVE", true) }   // Android 13+ hides it from the clipboard preview
            cm.setPrimaryClip(clip)
            if (sensitive && clearAfter > 0) ui.postDelayed({
                try { val cur = cm.primaryClip?.getItemAt(0)?.coerceToText(c)?.toString(); if (cur == text) { if (Build.VERSION.SDK_INT >= 28) cm.clearPrimaryClip() else cm.setPrimaryClip(android.content.ClipData.newPlainText("", "")) } } catch (e: Exception) { }
            }, clearAfter * 1000L)
        }
    }
    private fun askOverlay() {
        try { c.startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + c.packageName)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (e: Exception) { }
    }
    private fun saveDownload(j: JSONObject): Any {
        val name = j.optString("name", "copyit-file").replace(Regex("[^\\w. -]"), "_")
        val url = j.getString("dataUrl"); val bytes = Base64.decode(url.substringAfter(","), Base64.DEFAULT)
        val mime = url.substringAfter("data:").substringBefore(";").ifEmpty { "application/octet-stream" }
        val uri: Uri? = if (Build.VERSION.SDK_INT >= 29) {
            val v = ContentValues().apply { put(MediaStore.Downloads.DISPLAY_NAME, name); put(MediaStore.Downloads.MIME_TYPE, mime); put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Copyit") }
            c.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v)?.also { u -> c.contentResolver.openOutputStream(u)?.use { it.write(bytes) } }
        } else { val f = File(c.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), name); f.writeBytes(bytes); androidx.core.content.FileProvider.getUriForFile(c, c.packageName + ".files", f) }
        c.toastUi(if (uri != null) "Saved in Downloads/Copyit" else "Could not save the file")
        return o("ok" to (uri != null), "uri" to uri?.toString())
    }
}

fun BuildConfig_VERSION(c: Context): String = try { c.packageManager.getPackageInfo(c.packageName, 0).versionName ?: "1.2.3" } catch (e: Exception) { "1.2.3" }
