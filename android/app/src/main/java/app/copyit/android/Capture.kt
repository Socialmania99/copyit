package app.copyit.android

import android.content.Context
import android.content.Intent
import org.json.JSONObject

/** Starts a capture job (screenshot, recording or live stream). Android needs its own permission screen first, so every job goes through ProjectionActivity. */
object Capture {
    fun intent(c: Context, job: JSONObject): Intent = Intent(c, ProjectionActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION).putExtra("job", job.toString())
    fun launch(c: Context, job: JSONObject) { c.startActivity(intent(c, job)) }
    fun saveRecJob(c: Context, j: JSONObject) { c.getSharedPreferences("cap", 0).edit().putString("lastRec", j.toString()).apply() }
    fun lastRecJob(c: Context): JSONObject = try { JSONObject(c.getSharedPreferences("cap", 0).getString("lastRec", null) ?: "") } catch (_: Exception) {
        JSONObject().put("mode", "rec").put("style", "screen").put("audio", "none").put("fps", 30).put("quality", "std").put("cam", JSONObject().put("on", false))
    }
    /** The last stream set-up (server, key, options), kept in the app's private storage so the floating live button can start it in one tap. Not backed up. */
    fun saveLiveJob(c: Context, j: JSONObject) { c.getSharedPreferences("cap", 0).edit().putString("lastLive", j.toString()).apply() }
    fun lastLiveJob(c: Context): JSONObject? = try { JSONObject(c.getSharedPreferences("cap", 0).getString("lastLive", null) ?: "").takeIf { it.optString("url").startsWith("rtmp") } } catch (_: Exception) { null }
}
