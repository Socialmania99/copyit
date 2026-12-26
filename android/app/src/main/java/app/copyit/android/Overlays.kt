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

/** The "Ready?" card shown before a recording or stream. It counts 3, 2, 1 and is taken off the screen before the first video frame,
 *  so nothing of it is ever in the video. While recording nothing is drawn by Copyit: Android can only hide a window from a recording
 *  by painting it black, which left a black box in the video, so stop with the notification, the Record tile or a shake instead. */
@SuppressLint("ViewConstructor")
class StartPopup(private val c: Context, private val what: String, private val onGo: () -> Unit, private val onCancel: () -> Unit) : LinearLayout(c) {
    private val wm = c.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val title = TextView(c); private val sub = TextView(c); private val row = LinearLayout(c)
    private var gone = false; private var left = 0
    init {
        orientation = VERTICAL; gravity = Gravity.CENTER_HORIZONTAL; setPadding(c.dp(22), c.dp(20), c.dp(22), c.dp(16))
        background = GradientDrawable().apply { cornerRadius = c.dp(22).toFloat(); setColor(0xF2171A21.toInt()) }
        title.apply { text = "Ready to $what?"; setTextColor(Color.WHITE); textSize = 18f; typeface = Typeface.DEFAULT_BOLD; gravity = Gravity.CENTER }
        sub.apply { text = "This card is not in the video. To stop: pull down the notification, use the Record tile, or shake the phone."; setTextColor(0xFFC3C8D4.toInt()); textSize = 13f; gravity = Gravity.CENTER }
        addView(title); addView(sub, LayoutParams(-2, -2).apply { topMargin = c.dp(6); bottomMargin = c.dp(14) })
        fun btn(t: String, bg: Int, f: () -> Unit) = TextView(c).apply {
            text = t; setTextColor(Color.WHITE); textSize = 15f; gravity = Gravity.CENTER; minHeight = c.dp(44); minWidth = c.dp(110); setPadding(c.dp(20), c.dp(10), c.dp(20), c.dp(10))
            background = GradientDrawable().apply { cornerRadius = c.dp(24).toFloat(); setColor(bg) }; setOnClickListener { f() }
        }
        row.orientation = HORIZONTAL; row.gravity = Gravity.CENTER
        row.addView(btn("Cancel", 0xFF555B66.toInt()) { if (!gone) { dismiss(); onCancel() } })
        row.addView(btn("Start", 0xFF3A6BFF.toInt()) { go() }, LayoutParams(-2, -2).apply { leftMargin = c.dp(12) })
        addView(row)
    }
    private val tick = object : Runnable { override fun run() {
        if (gone) return
        if (left <= 0) { dismiss(); ui.postDelayed({ onGo() }, 450); return }   // 450 ms: the card is fully gone before the first frame
        title.text = left.toString(); left--; ui.postDelayed(this, 1000)
    } }
    private fun go() { if (left != 0 || row.visibility == GONE) return; row.visibility = GONE; sub.visibility = GONE; title.textSize = 44f; left = 3; ui.post(tick) }
    fun show() {
        val lp = WindowManager.LayoutParams(-2, -2, overlayType(), WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL, PixelFormat.TRANSLUCENT)
        lp.gravity = Gravity.CENTER; lp.width = minOf(c.dp(320), c.resources.displayMetrics.widthPixels - c.dp(32))
        wm.addView(this, lp)
    }
    fun dismiss() { if (gone) return; gone = true; ui.removeCallbacks(tick); try { wm.removeView(this) } catch (e: Exception) { } }
}

/** Shapes the front-camera window can take. Width is the base size; height follows the shape. */
object CamShape {
    val ALL = listOf("rect", "square", "circle", "squircle", "wide", "hex")
    fun valid(s: String?) = if (s != null && s in ALL) s else "rect"
    /** (width, height) in the same unit as [w]. */
    fun size(shape: String, w: Int): Pair<Int, Int> = when (valid(shape)) {
        "rect" -> w to w * 4 / 3
        "wide" -> w * 5 / 4 to w * 3 / 4
        "hex" -> w to (w * 0.866f).toInt()
        else -> w to w
    }
}

/** Front-camera picture-in-picture. A real floating window, so it is part of the recording or live stream. Drag it anywhere. */
@SuppressLint("ViewConstructor", "MissingPermission")
class CameraBubble(private val c: Context, private val pos: String, private val size: String, private val mirror: Boolean, shapeName: String = "rect") {
    private val shape = CamShape.valid(shapeName)
    private val wm = c.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val tv = TextureView(c)
    private val frame = FrameLayout(c)
    private var dev: CameraDevice? = null; private var sess: CameraCaptureSession? = null
    private val th = HandlerThread("copyit-cam").also { it.start() }; private val h = Handler(th.looper)
    private lateinit var lp: WindowManager.LayoutParams
    fun show() {
        val base = c.dp(when (size) { "s" -> 96; "l" -> 180; else -> 132 }); val (w, hgt) = CamShape.size(shape, base)
        val corner = when (shape) { "rect", "square" -> c.dp(14).toFloat(); "squircle" -> w * 0.3f; "wide" -> hgt / 2f; else -> 0f }
        frame.background = when (shape) {
            "circle" -> GradientDrawable().apply { setShape(GradientDrawable.OVAL); setStroke(c.dp(2), Color.WHITE); setColor(Color.BLACK) }
            "hex" -> GradientDrawable().apply { setColor(Color.BLACK) }
            else -> GradientDrawable().apply { cornerRadius = corner; setStroke(c.dp(2), Color.WHITE); setColor(Color.BLACK) }
        }
        frame.outlineProvider = object : ViewOutlineProvider() { override fun getOutline(v: View, o: Outline) {
            when (shape) {
                "circle" -> o.setOval(0, 0, v.width, v.height)
                "hex" -> { val p = Path(); val cx = v.width / 2f; val cy = v.height / 2f; val r = v.width / 2f
                    for (i in 0 until 6) { val a = Math.toRadians(60.0 * i); val x = (cx + r * Math.cos(a)).toFloat(); val y = (cy + r * Math.sin(a)).toFloat(); if (i == 0) p.moveTo(x, y) else p.lineTo(x, y) }
                    p.close(); o.setConvexPath(p) }
                else -> o.setRoundRect(0, 0, v.width, v.height, corner)
            }
        } }
        frame.clipToOutline = true
        // the camera picture is 3:4; fill the shape and crop the overflow instead of squeezing it
        val pw: Int; val ph: Int; if (w * 4 >= hgt * 3) { pw = w; ph = w * 4 / 3 } else { ph = hgt; pw = hgt * 3 / 4 }
        frame.addView(tv, FrameLayout.LayoutParams(pw, ph, Gravity.CENTER)); if (mirror) tv.scaleX = -1f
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
