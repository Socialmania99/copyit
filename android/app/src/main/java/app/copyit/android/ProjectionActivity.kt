package app.copyit.android

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import org.json.JSONObject

/** Invisible. Walks through the permissions a capture job needs (mic, camera, overlay, screen capture), then hands the job to CaptureService. */
class ProjectionActivity : Activity() {
    private lateinit var job: JSONObject
    private var step = 0
    private val RC_PERM = 1; private val RC_OVERLAY = 2; private val RC_PROJ = 3

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        job = try { JSONObject(intent.getStringExtra("job") ?: "{}") } catch (_: Exception) { JSONObject() }
        Store.init(this); next()
    }
    private fun wantsMic() = job.optString("audio") in setOf("mic", "both") || (job.optString("mode") == "live" && job.optBoolean("mic", true))
    private fun wantsCam() = job.optJSONObject("cam")?.optBoolean("on") == true && job.optString("mode") != "shot"
    private fun wantsOverlay() = job.optString("style") == "region" || wantsCam()
    private fun fail(m: String) { Bus.emit("cap:state", JSONObject().put("state", "idle").put("error", m)); toastUi(m); finish() }

    private fun next() {
        when (step++) {
            0 -> {   // runtime permissions that were asked for
                val need = ArrayList<String>()
                if (wantsMic() && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) need += Manifest.permission.RECORD_AUDIO
                if (wantsCam() && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) need += Manifest.permission.CAMERA
                if (need.isNotEmpty()) requestPermissions(need.toTypedArray(), RC_PERM) else next()
            }
            1 -> {   // draw over other apps (region box, camera bubble)
                if (wantsOverlay() && !Settings.canDrawOverlays(this)) {
                    toastUi("Allow “Display over other apps” for Copyit, then come back")
                    startActivityForResult(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")), RC_OVERLAY)
                } else next()
            }
            2 -> {   // the screen-capture permission screen
                val mpm = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
                try { startActivityForResult(mpm.createScreenCaptureIntent(), RC_PROJ) } catch (_: Exception) { fail("This phone can not capture the screen.") }
            }
        }
    }
    override fun onRequestPermissionsResult(rc: Int, p: Array<out String>, r: IntArray) {
        if (rc != RC_PERM) return
        // a refused mic or camera does not stop the job: it just runs without them
        p.forEachIndexed { i, perm ->
            if (r.getOrNull(i) != PackageManager.PERMISSION_GRANTED) {
                if (perm == Manifest.permission.RECORD_AUDIO) { toastUi("Microphone not allowed, so no voice is recorded"); if (job.optString("audio") == "both") job.put("audio", "system") else if (job.optString("audio") == "mic") job.put("audio", "none"); job.put("mic", false) }
                if (perm == Manifest.permission.CAMERA) { toastUi("Camera not allowed, so no camera window"); job.optJSONObject("cam")?.put("on", false) }
            }
        }
        next()
    }
    @Deprecated("Deprecated in Java")
    override fun onActivityResult(rc: Int, res: Int, data: Intent?) {
        super.onActivityResult(rc, res, data)
        when (rc) {
            RC_OVERLAY -> if (wantsOverlay() && !Settings.canDrawOverlays(this)) fail("Region and camera window need “Display over other apps”.") else next()
            RC_PROJ -> {
                if (res != RESULT_OK || data == null) { fail("Screen capture was not allowed."); return }
                val i = Intent(this, CaptureService::class.java).setAction(CaptureService.ACT_START).putExtra("job", job.toString()).putExtra("code", res).putExtra("data", data)
                if (Build.VERSION.SDK_INT >= 26) startForegroundService(i) else startService(i)
                if (!job.optBoolean("fromFloat")) MainActivity.current?.hide()
                finish()
            }
        }
    }
}
