package app.copyit.android

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager

/** Spots "three hard jolts within 1.2 seconds". Plain maths, no Android classes, so it is unit tested. */
class ShakeDetector(private val onShake: () -> Unit, private val threshold: Float = 2.6f) {
    private var first = 0L; private var count = 0; private var last = -1_000L
    /** Feed accelerometer values (m/s²) with a millisecond clock. */
    fun feed(x: Float, y: Float, z: Float, nowMs: Long) {
        val g = Math.sqrt((x * x + y * y + z * z).toDouble()).toFloat() / 9.81f
        if (g < threshold || nowMs - last < 180) return       // not hard enough, or the same jolt counted twice
        last = nowMs
        if (count == 0 || nowMs - first > 1200) { first = nowMs; count = 1; return }
        count++
        if (count >= 3) { count = 0; onShake() }
    }
}

/** Stop a recording or stream by shaking the phone: nothing is drawn on screen, so nothing extra can end up in the video. */
class ShakeStop(c: Context, onShake: () -> Unit) : SensorEventListener {
    private val sm = c.getSystemService(Context.SENSOR_SERVICE) as SensorManager
    private val det = ShakeDetector(onShake)
    private var on = false
    fun start() {
        val s = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) ?: return
        on = sm.registerListener(this, s, SensorManager.SENSOR_DELAY_GAME)
    }
    fun stop() { if (on) { try { sm.unregisterListener(this) } catch (e: Exception) { } }; on = false }
    override fun onSensorChanged(e: SensorEvent) { det.feed(e.values[0], e.values[1], e.values[2], e.timestamp / 1_000_000L) }
    override fun onAccuracyChanged(s: Sensor?, a: Int) {}
}

/** Where the floating button must be dropped to close floating Copyit: the bottom-centre strip where the cross appears. Plain maths, unit tested. */
object DragClose {
    /** [x], [y] = finger position in px; [density] = screen density (px per dp). */
    fun inZone(x: Float, y: Float, screenW: Int, screenH: Int, density: Float): Boolean {
        val cx = screenW / 2f; val cy = screenH - 88f * density          // centre of the 64 dp cross, 56 dp above the bottom
        val r = 72f * density
        return (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r
    }
}
