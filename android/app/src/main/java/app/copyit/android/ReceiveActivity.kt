package app.copyit.android

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import org.json.JSONObject

/** "Save to Copyit" in the Share sheet and in the text-selection menu. Takes what was shared, drops it in the inbox, closes. */
class ReceiveActivity : Activity() {
    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        Store.init(this); Inbox.init(this)
        val i = intent; var saved = false
        try {
            val len = (i.getStringExtra(Intent.EXTRA_TEXT) ?: i.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT)?.toString() ?: "").length
            if (!IntentCheck.allowed(i.action, i.type, len)) throw SecurityException("blocked")
            when (i.action) {
                Intent.ACTION_PROCESS_TEXT -> i.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT)?.toString()?.trim()?.takeIf { it.isNotEmpty() }?.let { Inbox.add(this, JSONObject().put("type", "text").put("text", it).put("source", "share")); saved = true }
                Intent.ACTION_SEND -> {
                    val type = i.type.orEmpty()
                    if (type.startsWith("image/")) {
                        @Suppress("DEPRECATION") val u = if (android.os.Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java) else i.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)
                        u?.let { Clip.imageToDataUrl(this, it) }?.let { Inbox.add(this, JSONObject().put("type", "image").put("dataUrl", it).put("source", "share")); saved = true }
                    } else {
                        val t = (i.getStringExtra(Intent.EXTRA_TEXT) ?: "").trim()
                        if (t.isNotEmpty()) { Inbox.add(this, JSONObject().put("type", "text").put("text", t).put("source", "share")); saved = true }
                    }
                }
            }
        } catch (e: Exception) { }
        toastUi(if (saved) "Saved to Copyit" else "Nothing to save")
        // processing happens in a Copyit page: open the app quietly in the background if none is running
        if (saved && MainActivity.current == null && FloatingService.instance == null) startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        finish()
    }
}
