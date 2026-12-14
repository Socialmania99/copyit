package app.copyit.android

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.*
import android.graphics.drawable.GradientDrawable
import android.hardware.camera2.*
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.util.Size
import android.view.*
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView

fun overlayType() = if (Build.VERSION.SDK_INT >= 26) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY else @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE

/** Full-screen "drag a box" picker drawn over whatever app is on screen. */
@SuppressLint("ViewConstructor")
class RegionPicker(private val c: Context, private val onDone: (Rect?) -> Unit) : FrameLayout(c) {
    private val wm = c.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val dim = Paint().apply { color = 0x99000000.toInt() }
    private val clear = Paint().apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.CLEAR) }
    private val line = Paint().apply { color = Color.WHITE; style = Paint.Style.STROKE; strokeWidth = c.dp(2).toFloat(); isAntiAlias = true }
    private var x0 = 0f; private var y0 = 0f; private var x1 = 0f; private var y1 = 0f; private var has = false
    private val ok = TextView(c)
    init {
        setLayerType(LAYER_TYPE_HARDWARE, null); setWillNotDraw(false)
        fun btn(t: String, bg: Int, g: Int, f: () -> Unit) = TextView(c).apply {
            text = t; setTextColor(Color.WHITE); textSize = 16f; gravity = Gravity.CENTER; setPadding(c.dp(22), c.dp(12), c.dp(22), c.dp(12))
            background = GradientDrawable().apply { cornerRadius = c.dp(24).toFloat(); setColor(bg) }; setOnClickListener { f() }
        }
        val bar = LinearLayout(c).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER }
        val cancel = btn("Cancel", 0xFF555B66.toInt(), 0) { finish(null) }
        ok.apply { text = "Capture"; setTextColor(Color.WHITE); textSize = 16f; gravity = Gravity.CENTER; setPadding(c.dp(22), c.dp(12), c.dp(22), c.dp(12)); background = GradientDrawable().apply { cornerRadius = c.dp(24).toFloat(); setColor(0xFF3A6BFF.toInt()) }; alpha = .4f; setOnClickListener { if (has) finish(rect()) } }
        bar.addView(cancel); bar.addView(ok, LinearLayout.LayoutParams(-2, -2).apply { leftMargin = c.dp(12) })
        addView(bar, LayoutParams(-2, -2, Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL).apply { bottomMargin = c.dp(90) })
        val hint = TextView(c).apply { text = "Drag a box over the part you want"; setTextColor(Color.WHITE); textSize = 15f }
        addView(hint, LayoutParams(-2, -2, Gravity.TOP or Gravity.CENTER_HORIZONTAL).apply { topMargin = c.dp(90) })
    }
    private fun rect() = Rect(minOf(x0, x1).toInt(), minOf(y0, y1).toInt(), maxOf(x0, x1).toInt(), maxOf(y0, y1).toInt())
    override fun onDraw(cv: Canvas) {
        cv.drawRect(0f, 0f, width.toFloat(), height.toFloat(), dim)
        if (has) { val r = rect(); cv.drawRect(r, clear); cv.drawRect(r, line) }
    }
    override fun onTouchEvent(e: MotionEvent): Boolean {
        when (e.action) {
            MotionEvent.ACTION_DOWN -> { x0 = e.x; y0 = e.y; x1 = x0; y1 = y0; has = false; ok.alpha = .4f }
            MotionEvent.ACTION_MOVE, MotionEvent.ACTION_UP -> { x1 = e.x; y1 = e.y; has = Math.abs(x1 - x0) > c.dp(24) && Math.abs(y1 - y0) > c.dp(24); ok.alpha = if (has) 1f else .4f; invalidate() }
        }
        return true
    }
    private var gone = false
    private fun finish(r: Rect?) { if (gone) return; gone = true; try { wm.removeView(this) } catch (_: Exception) { }; onDone(r) }
    fun show() {
        val lp = WindowManager.LayoutParams(-1, -1, overlayType(), WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS, PixelFormat.TRANSLUCENT)
        if (Build.VERSION.SDK_INT >= 28) lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        wm.addView(this, lp)
    }
}

/** The small timer / pause / stop bar while recording. It is a secure window, so Android leaves it out of the video. Shrinks to a dot after a few seconds. */
@SuppressLint("ViewConstructor")
class RecBar(private val c: Context, private val onPause: () -> Unit, private val onStop: () -> Unit) : LinearLayout(c) {
    private val wm = c.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val time = TextView(c); private val pause = TextView(c); private val stop = TextView(c); private val dot = View(c)
    private lateinit var lp: WindowManager.LayoutParams
    private var small = false
    init {
        orientation = HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(c.dp(12), c.dp(6), c.dp(8), c.dp(6))
        background = GradientDrawable().apply { cornerRadius = c.dp(24).toFloat(); setColor(0xE6171A21.toInt()) }
        dot.background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(0xFFFF3B3B.toInt()) }
        addView(dot, LayoutParams(c.dp(10), c.dp(10)).apply { rightMargin = c.dp(8) })
        time.apply { setTextColor(Color.WHITE); textSize = 14f; typeface = Typeface.DEFAULT_BOLD; text = "00:00" }; addView(time)
        fun chip(v: TextView, t: String, f: () -> Unit) { v.text = t; v.setTextColor(Color.WHITE); v.textSize = 13f; v.setPadding(c.dp(12), c.dp(8), c.dp(12), c.dp(8)); v.setOnClickListener { f() }; addView(v) }
        chip(pause, "Pause", onPause); chip(stop, "Stop") { onStop() }
        setOnClickListener { if (small) expand() }
    }
    private fun shrink() { small = true; time.visibility = GONE; pause.visibility = GONE; stop.visibility = GONE; setPadding(c.dp(8), c.dp(8), c.dp(8), c.dp(8)); try { wm.updateViewLayout(this, lp) } catch (_: Exception) { } }
    private fun expand() { small = false; time.visibility = VISIBLE; pause.visibility = VISIBLE; stop.visibility = VISIBLE; setPadding(c.dp(12), c.dp(6), c.dp(8), c.dp(6)); try { wm.updateViewLayout(this, lp) } catch (_: Exception) { }; ui.removeCallbacks(shr); ui.postDelayed(shr, 4000) }
    private val shr = Runnable { shrink() }
    fun show() {
        lp = WindowManager.LayoutParams(-2, -2, overlayType(), WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_SECURE or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS, PixelFormat.TRANSLUCENT)
        lp.gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL; lp.y = c.dp(48)
        var sx = 0f; var sy = 0f; var ox = 0; var oy = 0; var moved = false
        setOnTouchListener { _, e ->
            when (e.action) {
                MotionEvent.ACTION_DOWN -> { sx = e.rawX; sy = e.rawY; ox = lp.x; oy = lp.y; moved = false }
                MotionEvent.ACTION_MOVE -> { val dx = (e.rawX - sx).toInt(); val dy = (e.rawY - sy).toInt(); if (Math.abs(dx) + Math.abs(dy) > c.dp(6)) moved = true; if (moved) { lp.x = ox + dx; lp.y = oy + dy; try { wm.updateViewLayout(this, lp) } catch (_: Exception) { } } }
                MotionEvent.ACTION_UP -> if (!moved) performClick()
            }
            true
        }
        wm.addView(this, lp); ui.postDelayed(shr, 4000)
    }
    fun set(ms: Long, paused: Boolean) { val s = ms / 1000; time.text = (if (s >= 3600) "%d:%02d:%02d".format(s / 3600, s % 3600 / 60, s % 60) else "%02d:%02d".format(s / 60, s % 60)); pause.text = if (paused) "Resume" else "Pause"; dot.alpha = if (paused) .35f else 1f }
    fun hide() { ui.removeCallbacks(shr); try { wm.removeView(this) } catch (_: Exception) { } }
}

/** Front-camera picture-in-picture. A real floating window, so it is part of the recording or live stream. Drag it anywhere. */
@SuppressLint("ViewConstructor", "MissingPermission")
class CameraBubble(private val c: Context, private val pos: String, private val size: String, private val mirror: Boolean) {
    private val wm = c.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val tv = TextureView(c)
    private val frame = FrameLayout(c)
    private var dev: CameraDevice? = null; private var sess: CameraCaptureSession? = null
    private val th = HandlerThread("copyit-cam").also { it.start() }; private val h = Handler(th.looper)
    private lateinit var lp: WindowManager.LayoutParams
    fun show() {
        val w = c.dp(when (size) { "s" -> 96; "l" -> 180; else -> 132 }); val hgt = w * 4 / 3
        frame.background = GradientDrawable().apply { cornerRadius = c.dp(14).toFloat(); setStroke(c.dp(2), Color.WHITE); setColor(Color.BLACK) }
        frame.outlineProvider = object : ViewOutlineProvider() { override fun getOutline(v: View, o: Outline) { o.setRoundRect(0, 0, v.width, v.height, c.dp(14).toFloat()) } }; frame.clipToOutline = true
        frame.addView(tv, FrameLayout.LayoutParams(-1, -1)); if (mirror) tv.scaleX = -1f
        val g = (if (pos.startsWith("t")) Gravity.TOP else Gravity.BOTTOM) or (if (pos.endsWith("l")) Gravity.START else Gravity.END)
        lp = WindowManager.LayoutParams(w, hgt, overlayType(), WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS, PixelFormat.TRANSLUCENT)
        lp.gravity = g; lp.x = c.dp(12); lp.y = c.dp(if (pos.startsWith("t")) 96 else 120)
        var sx = 0f; var sy = 0f; var ox = 0; var oy = 0
        frame.setOnTouchListener { _, e ->
            val flipX = if (lp.gravity and Gravity.END != 0) -1 else 1; val flipY = if (lp.gravity and Gravity.BOTTOM != 0) -1 else 1
            when (e.action) {
                MotionEvent.ACTION_DOWN -> { sx = e.rawX; sy = e.rawY; ox = lp.x; oy = lp.y }
                MotionEvent.ACTION_MOVE -> { lp.x = ox + ((e.rawX - sx) * flipX).toInt(); lp.y = oy + ((e.rawY - sy) * flipY).toInt(); try { wm.updateViewLayout(frame, lp) } catch (_: Exception) { } }
            }
            true
        }
        wm.addView(frame, lp)
        tv.surfaceTextureListener = object : TextureView.SurfaceTextureListener {
            override fun onSurfaceTextureAvailable(s: SurfaceTexture, w: Int, h: Int) { open(s) }
            override fun onSurfaceTextureSizeChanged(s: SurfaceTexture, w: Int, h: Int) {}
            override fun onSurfaceTextureDestroyed(s: SurfaceTexture) = true
            override fun onSurfaceTextureUpdated(s: SurfaceTexture) {}
        }
    }
    private fun open(st: SurfaceTexture) {
        try {
            val cm = c.getSystemService(Context.CAMERA_SERVICE) as CameraManager
            val id = cm.cameraIdList.firstOrNull { cm.getCameraCharacteristics(it).get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_FRONT } ?: cm.cameraIdList.firstOrNull() ?: return
            val sizes = cm.getCameraCharacteristics(id).get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)?.getOutputSizes(SurfaceTexture::class.java)
            val pick = sizes?.filter { it.width * 3 == it.height * 4 && it.width <= 800 }?.maxByOrNull { it.width } ?: sizes?.minByOrNull { Math.abs(it.width - 640) } ?: Size(640, 480)
            st.setDefaultBufferSize(pick.width, pick.height)
            cm.openCamera(id, object : CameraDevice.StateCallback() {
                override fun onOpened(d: CameraDevice) {
                    dev = d; val surf = Surface(st)
                    @Suppress("DEPRECATION") d.createCaptureSession(listOf(surf), object : CameraCaptureSession.StateCallback() {
                        override fun onConfigured(s: CameraCaptureSession) { sess = s; try { s.setRepeatingRequest(d.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW).apply { addTarget(surf) }.build(), null, h) } catch (_: Exception) { } }
                        override fun onConfigureFailed(s: CameraCaptureSession) {}
                    }, h)
                }
                override fun onDisconnected(d: CameraDevice) { d.close() }
                override fun onError(d: CameraDevice, e: Int) { d.close() }
            }, h)
        } catch (_: Exception) { c.toastUi("Could not open the camera") }
    }
    fun hide() {
        try { sess?.close() } catch (_: Exception) { }; try { dev?.close() } catch (_: Exception) { }
        try { wm.removeView(frame) } catch (_: Exception) { }; th.quitSafely()
    }
}
