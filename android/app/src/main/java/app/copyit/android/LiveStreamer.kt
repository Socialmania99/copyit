package app.copyit.android

import android.content.Context
import android.content.Intent
import com.pedro.common.ConnectChecker
import com.pedro.library.rtmp.RtmpDisplay

/** Live streaming to any RTMP / RTMPS server (YouTube Live, Twitch, Facebook Live, Kick, your own). Uses the open-source RootEncoder library. */
class LiveStreamer(private val c: Context, private val onState: (state: String, info: String) -> Unit) {
    private val checker = object : ConnectChecker {
        override fun onConnectionStarted(url: String) { onState("connecting", "") }
        override fun onConnectionSuccess() { onState("live", "") }
        override fun onConnectionFailed(reason: String) { onState("error", reason) }
        override fun onNewBitrate(bitrate: Long) { onState("kbps", (bitrate / 1000).toString()) }
        override fun onDisconnect() { onState("ended", "") }
        override fun onAuthError() { onState("error", "The server refused the stream key.") }
        override fun onAuthSuccess() {}
    }
    private var display: RtmpDisplay? = null

    /** w/h are the stream size, kbps the video speed. [data] is the Intent from the screen-capture permission screen. */
    fun start(code: Int, data: Intent, url: String, key: String, w: Int, h: Int, fps: Int, kbps: Int, dpi: Int, mic: Boolean): String? {
        return try {
            val d = RtmpDisplay(c, true, checker); display = d
            d.setIntentResult(code, data)
            if (!d.prepareVideo(w, h, fps, kbps * 1000, 0, dpi)) return "This phone can not encode that video size. Try 480p or 720p."
            if (mic) { if (!d.prepareAudio(128 * 1000, 44100, true, false, false)) return "The microphone could not start." } else d.prepareAudio(64 * 1000, 44100, false, false, false)
            d.startStream(url.trimEnd('/') + (if (key.isNotEmpty()) "/$key" else ""))
            null
        } catch (e: Exception) { e.message ?: "Could not start the stream." }
    }
    fun stop() { try { display?.let { if (it.isStreaming) it.stopStream() } } catch (_: Exception) { }; display = null }
    fun isLive() = display?.isStreaming == true
}
