package app.copyit.android

import android.app.PendingIntent
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import org.json.JSONArray

/** Quick Settings tile "Record screen". Start a recording with your last settings, or tap again to stop. The tile is the stop button that never appears in the video. */
class RecordTileService : TileService() {
    private val sink: (String, JSONArray) -> Unit = { ch, _ -> if (ch == "cap:state") ui.post { paint() } }
    private fun active() = CaptureService.status().optString("state") in setOf("rec", "paused", "live")
    private fun paint() {
        val t = qsTile ?: return; val on = active()
        t.state = if (on) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
        t.label = if (on) "Stop recording" else "Record screen"
        t.updateTile()
    }
    override fun onStartListening() { Bus.add(sink); paint() }
    override fun onStopListening() { Bus.remove(sink) }
    override fun onClick() {
        if (active()) { startService(android.content.Intent(this, CaptureService::class.java).setAction(CaptureService.ACT_STOP)); return }
        Store.init(this); FloatingService.hideForCapture()
        val i = Capture.intent(this, Capture.lastRecJob(this).put("mode", "rec").put("fromFloat", true))
        if (Build.VERSION.SDK_INT >= 34) startActivityAndCollapse(PendingIntent.getActivity(this, 1, i, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
        else @Suppress("DEPRECATION") startActivityAndCollapse(i)
    }
}
