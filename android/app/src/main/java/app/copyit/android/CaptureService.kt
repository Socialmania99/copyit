package app.copyit.android

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.graphics.Rect
import android.hardware.display.DisplayManager
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.util.DisplayMetrics
import android.view.WindowManager
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Does the actual capturing: screenshot, recording or live stream. Runs as a foreground service so Android keeps it alive and shows a notification. */
class CaptureService : Service() {
    companion object {
        const val ACT_START = "app.copyit.android.START"; const val ACT_STOP = "app.copyit.android.STOP"
        const val ACT_PAUSE = "app.copyit.android.PAUSE"; const val ACT_RESUME = "app.copyit.android.RESUME"
        @Volatile private var st = JSONObject().put("state", "idle")
        fun status(): JSONObject = JSONObject(st.toString())
        private const val NID = 41
    }
    private var proj: MediaProjection? = null
    private var rec: Recorder? = null
    private var live: LiveStreamer? = null
    private var cam: CameraBubble? = null; private var picker: RegionPicker? = null; private var popup: StartPopup? = null; private var shake: ShakeStop? = null
    private var recFile: File? = null; private var job = JSONObject()
    private var tick: Runnable? = null
    private var stopping = false

    override fun onBind(i: Intent?): IBinder? = null
    private fun push(o: JSONObject) { st = o; Bus.emit("cap:state", JSONObject(o.toString())) }

    override fun onStartCommand(i: Intent?, f: Int, id: Int): Int {
        when (i?.action) {
            ACT_START -> start(i)
            ACT_STOP -> stopAll(true)
            ACT_PAUSE -> { rec?.pause(); refresh() }
            ACT_RESUME -> { rec?.resume(); refresh() }
        }
        return START_NOT_STICKY
    }

    private var fgMic = false; private var fgCam = false
    private fun foreground(title: String, text: String, mic: Boolean, camera: Boolean, live: Boolean) {
        ensureChannels(this); if (mic) fgMic = true; if (camera) fgCam = true
        val acts = ArrayList<android.app.Notification.Action>()
        if (rec != null || live) { if (!live) acts += action(this, if (rec?.isPaused() == true) "Resume" else "Pause", CaptureService::class.java, if (rec?.isPaused() == true) ACT_RESUME else ACT_PAUSE); acts += action(this, "Stop", CaptureService::class.java, ACT_STOP) }
        val n = notif(this, CH_CAPTURE, title, text, true, *acts.toTypedArray())
        if (Build.VERSION.SDK_INT >= 29) {
            var t = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
            if (Build.VERSION.SDK_INT >= 30 && fgMic && checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) t = t or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            if (Build.VERSION.SDK_INT >= 30 && fgCam && checkSelfPermission(android.Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) t = t or ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA
            startForeground(NID, n, t)
        } else startForeground(NID, n)
    }

    private fun metrics(): DisplayMetrics { val m = DisplayMetrics(); @Suppress("DEPRECATION") (getSystemService(Context.WINDOW_SERVICE) as WindowManager).defaultDisplay.getRealMetrics(m); return m }

    private fun start(i: Intent) {
        job = try { JSONObject(i.getStringExtra("job") ?: "{}") } catch (_: Exception) { JSONObject() }
        FloatingService.hideForCapture()
        val code = i.getIntExtra("code", 0)
        @Suppress("DEPRECATION") val data: Intent? = if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra("data", Intent::class.java) else i.getParcelableExtra("data")
        val mode = job.optString("mode"); val audio = job.optString("audio"); val camOn = job.optJSONObject("cam")?.optBoolean("on") == true
        val wantMic = audio == "mic" || audio == "both" || (mode == "live" && job.optBoolean("mic", true))
        try { foreground(when (mode) { "live" -> "Copyit is going live"; "rec" -> "Copyit is recording"; else -> "Copyit screenshot" }, "Tap to open Copyit", wantMic, camOn && mode != "shot", mode == "live") }
        catch (e: Exception) { fail("Android did not allow the capture service: " + e.message); return }
        if (data == null) { fail("Screen capture was not allowed."); return }
        try {
            when (mode) {
                "live" -> startLive(code, data)
                else -> {
                    val mpm = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
                    val p = mpm.getMediaProjection(code, data) ?: run { fail("Android did not start screen capture."); return }; proj = p
                    p.registerCallback(object : MediaProjection.Callback() { override fun onStop() { ui.post { if (!stopping) stopAll(true) } } }, ui)
                    if (mode == "shot") shot(p) else record(p)
                }
            }
        } catch (e: Exception) { fail(e.message ?: "Could not start.") }
    }

    private fun fail(m: String) { toastUi(m); push(JSONObject().put("state", "idle").put("error", m)); cleanup(); stopForegroundCompat(); stopSelf() }
    private fun stopForegroundCompat() { if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE) else @Suppress("DEPRECATION") stopForeground(true) }

    /* ---------------- screenshot ---------------- */
    private fun shot(p: MediaProjection) {
        val delay = job.optInt("delay", 0).coerceIn(0, 30)
        push(JSONObject().put("state", "waiting"))
        if (delay > 0) toastUi("Open the screen you want. Capturing in $delay seconds…")
        ui.postDelayed({
            if (job.optString("style") == "region") {
                val pk = RegionPicker(this) { r -> picker = null; if (r == null) { push(JSONObject().put("state", "idle")); stopAll(false) } else ui.postDelayed({ grab(p, r) }, 250) }
                picker = pk; try { pk.show() } catch (e: Exception) { fail("Region needs “Display over other apps”.") }
            } else grab(p, null)
        }, maxOf(delay, 1) * 1000L + 400)
    }
    private fun grab(p: MediaProjection, region: Rect?) {
        val m = metrics(); val w = m.widthPixels; val h = m.heightPixels
        val th = HandlerThread("copyit-shot").also { it.start() }; val hd = Handler(th.looper)
        val ir = ImageReader.newInstance(w, h, PixelFormat.RGBA_8888, 2)
        val vd = p.createVirtualDisplay("copyit-shot", w, h, m.densityDpi, DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, ir.surface, null, null)
        var done = false
        ir.setOnImageAvailableListener({ r ->
            if (done) return@setOnImageAvailableListener
            val img = try { r.acquireLatestImage() } catch (_: Exception) { null } ?: return@setOnImageAvailableListener
            done = true
            try {
                val pl = img.planes[0]; val rowPad = pl.rowStride - pl.pixelStride * w
                val raw = Bitmap.createBitmap(w + rowPad / pl.pixelStride, h, Bitmap.Config.ARGB_8888); raw.copyPixelsFromBuffer(pl.buffer)
                var bmp = Bitmap.createBitmap(raw, 0, 0, w, h)
                if (region != null) { val rr = Rect(region).also { it.intersect(0, 0, w, h) }; if (rr.width() > 8 && rr.height() > 8) bmp = Bitmap.createBitmap(bmp, rr.left, rr.top, rr.width(), rr.height()) }
                img.close(); vd?.release(); ir.close(); th.quitSafely()
                ui.post { finishShot(bmp) }
            } catch (e: Exception) { img.close(); ui.post { fail("Could not take the screenshot: " + e.message) } }
        }, hd)
        ui.postDelayed({ if (!done) { done = true; try { vd?.release(); ir.close() } catch (_: Exception) { }; th.quitSafely(); fail("Nothing was captured. Some screens block screenshots.") } }, 4000)
    }
    private fun finishShot(bmp: Bitmap) {
        Thread {
            try {
                val png = job.optString("fmt", "png") != "jpg"
                val name = "Copyit-" + SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(Date()) + if (png) ".png" else ".jpg"
                val tmp = File(cacheDir, name); tmp.outputStream().use { bmp.compress(if (png) Bitmap.CompressFormat.PNG else Bitmap.CompressFormat.JPEG, 95, it) }
                val uri = MediaSave.save(this, tmp, if (png) "image/png" else "image/jpeg", name, false); tmp.delete()
                val s = Store.settings()
                if (job.optBoolean("ocr")) Inbox.add(this, JSONObject().put("type", "ocr").put("dataUrl", Clip.bitmapToDataUrl(bmp, 2400, true)))
                else if (s.optBoolean("capHistory", true)) Inbox.add(this, JSONObject().put("type", "image").put("dataUrl", Clip.bitmapToDataUrl(bmp, 2400, png)).put("source", "screenshot"))
                if (s.optBoolean("capClipboard", true) && uri != null) try { Clip.writeUri(this, uri) } catch (_: Exception) { }
                val thumb = Clip.bitmapToDataUrl(bmp, 480, false)
                push(JSONObject().put("state", "shot").put("uri", uri.toString()).put("mime", if (png) "image/png" else "image/jpeg").put("name", name).put("width", bmp.width).put("height", bmp.height).put("thumb", thumb).put("copied", s.optBoolean("capClipboard", true)).put("history", s.optBoolean("capHistory", true)))
                notifyDone(name, uri)
                toastUi(if (job.optBoolean("ocr")) "Reading the text…" else "Screenshot saved")
                st = JSONObject().put("state", "idle")
            } catch (e: Exception) { toastUi("Could not save the screenshot") }
            ui.post { stopAll(false) }
        }.start()
    }

    private fun notifyDone(name: String, uri: android.net.Uri?) {
        if (uri == null) return
        val pi = android.app.PendingIntent.getActivity(this, 7, Intent(Intent.ACTION_VIEW).setDataAndType(uri, "image/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), android.app.PendingIntent.FLAG_IMMUTABLE)
        val b = if (Build.VERSION.SDK_INT >= 26) android.app.Notification.Builder(this, CH_DONE) else @Suppress("DEPRECATION") android.app.Notification.Builder(this)
        getSystemService(android.app.NotificationManager::class.java).notify(43, b.setSmallIcon(R.drawable.ic_tile).setContentTitle("Screenshot saved").setContentText(name).setContentIntent(pi).setAutoCancel(true).build())
    }

    /* ---------------- recording ---------------- */
    private fun record(p: MediaProjection) {
        if (job.optString("style") == "region") {
            val pk = RegionPicker(this) { r -> picker = null; if (r == null) { push(JSONObject().put("state", "idle")); stopAll(false) } else beginRec(p, r) }
            picker = pk; try { pk.show() } catch (e: Exception) { fail("Region needs “Display over other apps”.") }
        } else beginRec(p, null)
    }
    /** "Ready?" card with a 3-2-1 count, gone before the first frame. Skipped when Android has not given Copyit the overlay permission. */
    private fun ready(what: String, go: () -> Unit) {
        if (!job.optBoolean("ready", true) || !android.provider.Settings.canDrawOverlays(this)) { go(); return }
        push(JSONObject().put("state", "waiting"))
        val pp = StartPopup(this, what, { popup = null; go() }, { popup = null; push(JSONObject().put("state", "idle")); stopAll(false) })
        popup = pp; try { pp.show() } catch (e: Exception) { popup = null; go() }
    }
    private fun armShake() { if (Store.settings().optBoolean("capShakeStop", true)) { shake?.stop(); shake = ShakeStop(this) { ui.post { toastUi("Shake detected, stopping"); stopAll(true) } }.also { it.start() } } }
    private fun beginRec(p: MediaProjection, region: Rect?) = ready("record") { doRec(p, region) }
    private fun doRec(p: MediaProjection, region: Rect?) {
        val m = metrics(); val q = job.optString("quality", "std"); val fps = job.optInt("fps", 30).coerceIn(10, 60)
        val maxLong = when (q) { "small" -> 1280; "high" -> 2560; else -> 1920 }
        val px = (region?.let { it.width() * it.height() } ?: (m.widthPixels * m.heightPixels)).toLong()
        val bps = (px * fps * when (q) { "small" -> 0.05; "high" -> 0.14; else -> 0.09 }).toLong().coerceIn(1_000_000L, 40_000_000L).toInt()
        val audio = job.optString("audio", "none")
        val file = File(cacheDir, "rec-" + System.currentTimeMillis() + ".mp4"); recFile = file
        val camJ = job.optJSONObject("cam")
        if (camJ?.optBoolean("on") == true) { cam = CameraBubble(this, camJ.optString("pos", "br"), camJ.optString("size", "m"), camJ.optBoolean("mirror", true), camJ.optString("shape", "rect")); try { cam!!.show() } catch (_: Exception) { cam = null } }
        val r = Recorder(this, p, file, m.widthPixels, m.heightPixels, m.densityDpi, region?.let { Rect(it).also { x -> x.intersect(0, 0, m.widthPixels, m.heightPixels) } }, fps, bps, maxLong, audio == "system" || audio == "both", audio == "mic" || audio == "both")
        try { r.start() } catch (e: Exception) { fail("Could not start recording: " + (e.message ?: "")); return }
        rec = r
        armShake()
        foreground("Copyit is recording", "Pause or stop here", false, false, false)
        refresh()
    }
    private fun refresh() {
        val r = rec ?: return
        push(JSONObject().put("state", if (r.isPaused()) "paused" else "rec").put("ms", r.elapsed()))
        foreground(if (r.isPaused()) "Copyit recording paused" else "Copyit is recording", "Pause or stop here", false, false, false)
    }

    /* ---------------- live ---------------- */
    private fun startLive(code: Int, data: Intent) = ready("go live") { doLive(code, data) }
    private fun doLive(code: Int, data: Intent) {
        val m = metrics(); val hh = job.optInt("height", 720); val long = (m.heightPixels.coerceAtLeast(m.widthPixels)).toFloat(); val short = m.heightPixels.coerceAtMost(m.widthPixels).toFloat()
        val portrait = m.heightPixels > m.widthPixels
        val sh = (hh / 2 * 2); val lg = ((hh * long / short).toInt() / 2 * 2)
        val camJ = job.optJSONObject("cam")
        if (camJ?.optBoolean("on") == true) { cam = CameraBubble(this, camJ.optString("pos", "br"), camJ.optString("size", "m"), camJ.optBoolean("mirror", true), camJ.optString("shape", "rect")); try { cam!!.show() } catch (_: Exception) { cam = null } }
        val ls = LiveStreamer(this) { s, info ->
            when (s) {
                "live" -> { push(JSONObject().put("state", "live").put("ms", 0)); toastUi("You are live") }
                "kbps" -> push(JSONObject(st.toString()).put("kbps", info.toDoubleOrNull() ?: 0.0))
                "error" -> { toastUi("Stream problem: $info"); Bus.emit("cap:state", JSONObject().put("state", "idle").put("error", "Stream problem: $info. Check the address and key.")); ui.post { stopAll(false) } }
                "ended" -> ui.post { if (!stopping) stopAll(false) }
            }
        }
        live = ls
        val err = ls.start(code, data, job.optString("url"), job.optString("key"), if (portrait) sh else lg, if (portrait) lg else sh, job.optInt("fps", 30), job.optInt("kbps", 2500), m.densityDpi, job.optBoolean("mic", true))
        if (err != null) { fail(err); return }
        armShake()
        foreground("Copyit is live", "Tap Stop to end the stream", false, false, true)
        push(JSONObject().put("state", "live").put("ms", 0))
    }

    /* ---------------- stop ---------------- */
    private fun cleanup() { popup?.dismiss(); popup = null; shake?.stop(); shake = null; cam?.hide(); cam = null; tick?.let { ui.removeCallbacks(it) }; tick = null }
    private fun stopAll(report: Boolean) {
        if (stopping) return; stopping = true
        val r = rec; val file = recFile; val wasLive = live != null
        cleanup(); live?.stop(); live = null; rec = null
        Thread {
            var out: JSONObject? = null
            if (r != null && file != null) {
                val ok = r.stop()
                if (ok) {
                    val name = "Copyit-" + SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(Date()) + ".mp4"
                    val uri = MediaSave.save(this, file, "video/mp4", name, true); file.delete()
                    out = JSONObject().put("state", "idle").put("uri", uri.toString()).put("video", true).put("name", name)
                    toastUi("Recording saved in Movies/Copyit")
                } else { file.delete(); out = JSONObject().put("state", "idle").put("error", r.error ?: "The recording was too short to save.") }
            }
            ui.post {
                try { proj?.stop() } catch (_: Exception) { }; proj = null
                push(out ?: JSONObject().put("state", "idle"))
                stopForegroundCompat(); stopSelf()
            }
        }.start()
    }
    override fun onDestroy() { cleanup(); super.onDestroy() }
}
