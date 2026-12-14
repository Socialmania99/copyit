package app.copyit.android

import android.annotation.SuppressLint
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.IBinder
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.webkit.WebView
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import org.json.JSONArray
import org.json.JSONObject

/** Floating Copyit: a bubble over other apps. Tap it for the compact panel (search, tap-to-copy clips, eye icon, quick capture). */
class FloatingService : Service(), Host {
    companion object {
        const val ACT_CLOSE = "app.copyit.android.FLOAT_CLOSE"
        @Volatile var instance: FloatingService? = null
        fun start(c: Context, open: Boolean) {
            val i = Intent(c, FloatingService::class.java).putExtra("open", open)
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i) else c.startService(i)
        }
    }
    private lateinit var wm: WindowManager
    private var bubble: ImageView? = null; private var panel: LinearLayout? = null
    override lateinit var web: WebView
    private var bridge: Bridge? = null
    private lateinit var bLp: WindowManager.LayoutParams; private lateinit var pLp: WindowManager.LayoutParams
    private var mini = false; private var opacity = 100; private var panelOpen = false

    override fun onBind(i: Intent?): IBinder? = null
    override fun onCreate() { super.onCreate(); instance = this; Store.init(this); Inbox.init(this) }

    override fun onStartCommand(i: Intent?, f: Int, id: Int): Int {
        if (i?.action == ACT_CLOSE) { stopSelf(); return START_NOT_STICKY }
        ensureChannels(this)
        val n = notif(this, CH_FLOAT, "Floating Copyit is on", "Tap to open Copyit", true, action(this, "Turn off", FloatingService::class.java, ACT_CLOSE))
        if (Build.VERSION.SDK_INT >= 34) startForeground(42, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE) else startForeground(42, n)
        if (bubble == null) { wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager; addBubble(); if (i?.getBooleanExtra("open", false) == true) openPanel() }
        else if (i?.getBooleanExtra("open", false) == true) openPanel()
        return START_NOT_STICKY
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun addBubble() {
        val b = ImageView(this).apply {
            setImageResource(R.mipmap.ic_launcher_round); setPadding(dp(4), dp(4), dp(4), dp(4)); elevation = dp(6).toFloat()
            background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(Color.WHITE); setStroke(dp(1), 0x33000000) }
            contentDescription = "Open floating Copyit"
        }
        bLp = WindowManager.LayoutParams(dp(54), dp(54), overlayType(), WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS, PixelFormat.TRANSLUCENT)
        bLp.gravity = Gravity.TOP or Gravity.START; bLp.x = resources.displayMetrics.widthPixels - dp(70); bLp.y = resources.displayMetrics.heightPixels / 3
        var sx = 0f; var sy = 0f; var ox = 0; var oy = 0; var moved = false
        b.setOnTouchListener { _, e ->
            when (e.action) {
                MotionEvent.ACTION_DOWN -> { sx = e.rawX; sy = e.rawY; ox = bLp.x; oy = bLp.y; moved = false }
                MotionEvent.ACTION_MOVE -> { val dx = (e.rawX - sx).toInt(); val dy = (e.rawY - sy).toInt(); if (Math.abs(dx) + Math.abs(dy) > dp(8)) moved = true; if (moved) { bLp.x = ox + dx; bLp.y = oy + dy; try { wm.updateViewLayout(b, bLp) } catch (_: Exception) { } } }
                MotionEvent.ACTION_UP -> if (!moved) { if (panelOpen) closePanel() else openPanel() } else snap()
            }
            true
        }
        bubble = b; wm.addView(b, bLp)
    }
    private fun snap() {   // glide to the nearest screen edge
        val w = resources.displayMetrics.widthPixels; val target = if (bLp.x + dp(27) < w / 2) dp(4) else w - dp(58)
        bLp.x = target; bLp.y = bLp.y.coerceIn(dp(24), resources.displayMetrics.heightPixels - dp(120)); try { wm.updateViewLayout(bubble, bLp) } catch (_: Exception) { }
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun openPanel() {
        if (panelOpen) return
        val size = Store.settings().optString("droidFloatSize", "m")
        val dm = resources.displayMetrics
        val w = minOf(dm.widthPixels - dp(16), dp(when (size) { "s" -> 280; "l" -> 380; else -> 330 }))
        val h = minOf(dm.heightPixels - dp(120), dp(when (size) { "s" -> 400; "l" -> 600; else -> 500 }))
        val p = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; elevation = dp(10).toFloat()
            background = GradientDrawable().apply { cornerRadius = dp(18).toFloat(); setColor(Color.WHITE); setStroke(dp(1), 0x33000000) }; clipToOutline = true; alpha = opacity / 100f }
        // grip: drag the panel here
        val grip = FrameLayout(this).apply { setBackgroundColor(0x11000000) }
        grip.addView(View(this).apply { background = GradientDrawable().apply { cornerRadius = dp(3).toFloat(); setColor(0x66000000) } }, FrameLayout.LayoutParams(dp(44), dp(5), Gravity.CENTER))
        var sx = 0f; var sy = 0f; var ox = 0; var oy = 0
        grip.setOnTouchListener { _, e ->
            when (e.action) {
                MotionEvent.ACTION_DOWN -> { sx = e.rawX; sy = e.rawY; ox = pLp.x; oy = pLp.y }
                MotionEvent.ACTION_MOVE -> { pLp.x = ox + (e.rawX - sx).toInt(); pLp.y = oy + (e.rawY - sy).toInt(); try { wm.updateViewLayout(panel, pLp) } catch (_: Exception) { } }
            }
            true
        }
        p.addView(grip, LinearLayout.LayoutParams(-1, dp(22)))
        val pair = WebFactory.create(this, "float", this); web = pair.first; bridge = pair.second
        web.setBackgroundColor(Color.WHITE)
        p.addView(web, LinearLayout.LayoutParams(-1, 0, 1f))
        pLp = WindowManager.LayoutParams(w, h, overlayType(), WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS, PixelFormat.TRANSLUCENT)
        pLp.gravity = Gravity.TOP or Gravity.START; pLp.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
        pLp.x = ((dm.widthPixels - w) / 2).coerceAtLeast(0); pLp.y = dp(80)
        panel = p; wm.addView(p, pLp); panelOpen = true; mini = false
        web.loadUrl(ORIGIN + "compact.html")
    }
    private fun closePanel() {
        if (!panelOpen) return; panelOpen = false
        bridge?.detach(); bridge = null
        panel?.let { try { wm.removeView(it) } catch (_: Exception) { } }
        try { web.destroy() } catch (_: Exception) { }; panel = null
    }

    /** Messages from the floating page (the same names the desktop window used). */
    fun handle(ch: String, a: JSONArray): Any? {
        when (ch) {
            "win:closeSelf" -> ui.post { closePanel() }
            "cmp:openDash" -> { startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)); ui.post { closePanel() } }
            "cmp:mini" -> ui.post { mini = a.optBoolean(0); pLp.height = if (mini) dp(92) else minOf(resources.displayMetrics.heightPixels - dp(120), dp(500)); try { wm.updateViewLayout(panel, pLp) } catch (_: Exception) { } }
            "cmp:opacity" -> ui.post { opacity = a.optInt(0, 100); panel?.alpha = opacity / 100f }
            "cmp:top" -> {}
            "cmp:state" -> return JSONObject().put("top", true).put("opacity", opacity)
        }
        return JSONObject().put("ok", true)
    }
    override fun navigate(url: String) { startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
    override fun closeSelf() { ui.post { closePanel() } }

    override fun onDestroy() {
        instance = null; closePanel(); bubble?.let { try { wm.removeView(it) } catch (_: Exception) { } }; bubble = null; super.onDestroy()
    }
}
