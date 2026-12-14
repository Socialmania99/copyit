package app.copyit.android

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import org.json.JSONObject

/** Invisible. Android lets only the app on screen read the clipboard, so this flashes up, reads it, files it in the inbox and closes. */
class ClipboardActivity : Activity() {
    private var done = false
    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (!hasFocus || done) return; done = true
        Store.init(this); Inbox.init(this)
        val r = try { Clip.read(this) } catch (_: Exception) { null }
        if (r == null) toastUi("The clipboard is empty")
        else {
            Inbox.add(this, JSONObject().put("type", r.optString("type")).apply { if (r.has("text")) { put("text", r.optString("text")); put("html", r.optString("html")) } else put("dataUrl", r.optString("dataUrl")) }.put("source", "clipboard-button"))
            if (MainActivity.current == null && FloatingService.instance == null) startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
        finish()
    }
}
