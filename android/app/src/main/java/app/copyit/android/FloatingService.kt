package app.copyit.android

import android.annotation.SuppressLint
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.net.Uri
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
import android.widget.Switch
import android.widget.TextView
import org.json.JSONArray
import org.json.JSONObject

/** Floating Copyit: a bubble over other apps. Tap it for the compact panel (search, tap-to-copy clips, eye icon, quick capture). */
class FloatingService : Service(), Host {
    companion object {
        const val ACT_CLOSE = "app.copyit.android.FLOAT_CLOSE"
        @Volatile var instance: FloatingService? = null
        /** A screenshot, recording or stream is starting: close everything and tuck the button into the screen edge. */
        fun hideForCapture() { instance?.let { f -> ui.post { f.suppress() } } }
        /** Studio is opening: fold the panel and menu back into the floating button. */
        fun collapse() { instance?.let { f -> ui.post { f.closeMenu(); f.closePanel() } } }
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
    private var handleV: FrameLayout? = null; private var handleIcon: ImageView? = null; private lateinit var hLp: WindowManager.LayoutParams
    private var menu: LinearLayout? = null
    private var closeBox: FrameLayout? = null; private var overClose = false
    /** Minimal: tapping the button shows only the shortcut icons. Off (default): tapping opens the full popup with every option. */
    private fun minimal() = Store.settings().optBoolean("floatMinimal", false)
    private fun setMinimal(on: Boolean) { val s = Store.settings().put("floatMinimal", on); Store.set("local", JSONObject().put("copyitSettings", s)) }
    private var docked = false; private var dockLeft = false; private var suppressed = false
    private val busSink: (String, JSONArray) -> Unit = { ch, a -> if (ch == "cap:state" && a.optJSONObject(0)?.optString("state") == "idle") ui.post { if (suppressed) { suppressed = false; applyVisual() } } }
    private val ovalOutline = object : android.view.ViewOutlineProvider() { override fun getOutline(v: View, o: android.graphics.Outline) { o.setOval(0, 0, v.width, v.height) } }

    override fun onBind(i: Intent?): IBinder? = null
    override fun onCreate() { super.onCreate(); instance = this; Store.init(this); Inbox.init(this); Bus.add(busSink) }

    override fun onStartCommand(i: Intent?, f: Int, id: Int): Int {
        if (i?.action == ACT_CLOSE) { stopSelf(); return START_NOT_STICKY }
        ensureChannels(this)
        val n = notif(this, CH_FLOAT, "Floating Copyit is on", "Tap to open Copyit", true, action(this, "Turn off", FloatingService::class.java, ACT_CLOSE))
        if (Build.VERSION.SDK_INT >= 34) startForeground(42, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE) else startForeground(42, n)
        if (bubble == null) { wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager; addBubble(); addHandle(); if (i?.getBooleanExtra("open", false) == true) openPanel() }
        else if (i?.getBooleanExtra("open", false) == true) { if (docked) undock(); openPanel() }
        return START_NOT_STICKY
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun addBubble() {
        val b = ImageView(this).apply {
            setImageResource(R.mipmap.ic_launcher_round); scaleType = ImageView.ScaleType.FIT_CENTER; setPadding(dp(11), dp(11), dp(11), dp(11)); elevation = dp(6).toFloat()
            background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(Color.WHITE); setStroke(dp(1), 0x33000000) }
            outlineProvider = ovalOutline; clipToOutline = true
            contentDescription = "Floating Copyit. Tap for shortcuts, swipe left or right to hide"
        }
        bLp = WindowManager.LayoutParams(dp(54), dp(54), overlayType(), WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS, PixelFormat.TRANSLUCENT)
        bLp.gravity = Gravity.TOP or Gravity.START; bLp.x = resources.displayMetrics.widthPixels - dp(70); bLp.y = resources.displayMetrics.heightPixels / 3
        var sx = 0f; var sy = 0f; var ox = 0; var oy = 0; var moved = false; var t0 = 0L
        b.setOnTouchListener { _, e ->
            when (e.action) {
                MotionEvent.ACTION_DOWN -> { sx = e.rawX; sy = e.rawY; ox = bLp.x; oy = bLp.y; moved = false; t0 = e.eventTime; closeMenu() }
                MotionEvent.ACTION_MOVE -> { val dx = (e.rawX - sx).toInt(); val dy = (e.rawY - sy).toInt(); if (Math.abs(dx) + Math.abs(dy) > dp(8)) moved = true
                    if (moved) { bLp.x = ox + dx; bLp.y = oy + dy; try { wm.updateViewLayout(b, bLp) } catch (_: Exception) { }; dragCloseUpdate(e.rawX, e.rawY) } }
                MotionEvent.ACTION_CANCEL -> hideCloseTarget()
                MotionEvent.ACTION_UP -> {
                    val w = resources.displayMetrics.widthPixels; val dx = e.rawX - sx; val dy = e.rawY - sy
                    val dropped = moved && overClose; hideCloseTarget()
                    if (dropped) { closeAll(); return@setOnTouchListener true }
                    if (!moved) { if (panelOpen) closePanel() else if (minimal()) toggleMenu() else openPanel() }
                    else if (e.eventTime - t0 < 450 && Math.abs(dx) > dp(48) && Math.abs(dx) > 2 * Math.abs(dy)) { bLp.y = bLp.y.coerceIn(dp(24), resources.displayMetrics.heightPixels - dp(120)); dock(dx < 0) }   // quick swipe sideways: hide at that edge
                    else if (bLp.x < -dp(12) || bLp.x > w - dp(42)) dock(bLp.x + dp(27) < w / 2)                                                                                                     // dragged off the edge: hide there
                    else snap()
                }
            }
            true
        }
        bubble = b; wm.addView(b, bLp)
    }
    /* ---- drag the button to the bottom: a cross appears, drop on it to close floating Copyit (popup, menu and button) ---- */
    private fun showCloseTarget() {
        if (closeBox != null) return
        val box = FrameLayout(this).apply {
            background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(0xE60F172A.toInt()); setStroke(dp(2), 0x66FFFFFF) }; elevation = dp(8).toFloat(); contentDescription = "Drop here to close floating Copyit"
        }
        box.addView(TextView(this).apply { text = "\u2715"; setTextColor(Color.WHITE); textSize = 22f; gravity = Gravity.CENTER }, FrameLayout.LayoutParams(-1, -1))
        val lp = WindowManager.LayoutParams(dp(64), dp(64), overlayType(), WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS, PixelFormat.TRANSLUCENT)
        lp.gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL; lp.y = dp(56)
        closeBox = box; try { wm.addView(box, lp) } catch (e: Exception) { closeBox = null }
    }
    private fun dragCloseUpdate(rawX: Float, rawY: Float) {
        showCloseTarget(); val dm = resources.displayMetrics
        val inZone = DragClose.inZone(rawX, rawY, dm.widthPixels, dm.heightPixels, dm.density)
        if (inZone != overClose) { overClose = inZone; closeBox?.let { it.scaleX = if (inZone) 1.25f else 1f; it.scaleY = it.scaleX; it.alpha = if (inZone) 1f else .85f } }
    }
    private fun hideCloseTarget() { closeBox?.let { try { wm.removeView(it) } catch (e: Exception) { } }; closeBox = null; overClose = false }
    /** Close the popup, the shortcut icons and the button. It comes back when switched on again in Settings. */
    private fun closeAll() { toastUi("Floating Copyit closed. Switch it on again in Settings."); closeMenu(); closePanel(); stopSelf() }

    private fun snap() {   // glide to the nearest screen edge
        val w = resources.displayMetrics.widthPixels; val target = if (bLp.x + dp(27) < w / 2) dp(4) else w - dp(58)
        bLp.x = target; bLp.y = bLp.y.coerceIn(dp(24), resources.displayMetrics.heightPixels - dp(120)); try { wm.updateViewLayout(bubble, bLp) } catch (_: Exception) { }
    }

    /* ---- docked: the button hides in the screen edge and leaves only a small arrow tab ---- */
    @SuppressLint("ClickableViewAccessibility")
    private fun addHandle() {
        val ic = ImageView(this).apply { setColorFilter(Color.WHITE); scaleType = ImageView.ScaleType.CENTER_INSIDE }
        val h = FrameLayout(this).apply { elevation = dp(6).toFloat(); contentDescription = "Show floating Copyit"; visibility = View.GONE }
        h.addView(ic, FrameLayout.LayoutParams(dp(22), dp(28), Gravity.CENTER))
        hLp = WindowManager.LayoutParams(dp(24), dp(64), overlayType(), WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS, PixelFormat.TRANSLUCENT)
        hLp.gravity = Gravity.TOP or Gravity.START
        var sx = 0f; var sy = 0f; var oy = 0; var dragged = false
        h.setOnTouchListener { _, e ->
            when (e.action) {
                MotionEvent.ACTION_DOWN -> { sx = e.rawX; sy = e.rawY; oy = hLp.y; dragged = false }
                MotionEvent.ACTION_MOVE -> { val dy = (e.rawY - sy).toInt(); if (Math.abs(dy) > dp(10)) dragged = true; if (dragged) { hLp.y = (oy + dy).coerceIn(dp(24), resources.displayMetrics.heightPixels - dp(120)); bLp.y = hLp.y; try { wm.updateViewLayout(h, hLp) } catch (_: Exception) { } } }
                MotionEvent.ACTION_UP -> if (!dragged || (if (dockLeft) e.rawX - sx else sx - e.rawX) > dp(24)) undock()
            }
            true
        }
        handleV = h; handleIcon = ic; wm.addView(h, hLp)
    }
    private fun dock(left: Boolean) { docked = true; dockLeft = left; closeMenu(); applyVisual() }
    private fun undock() {
        docked = false; val w = resources.displayMetrics.widthPixels
        bLp.x = if (dockLeft) dp(4) else w - dp(58); try { wm.updateViewLayout(bubble, bLp) } catch (_: Exception) { }
        applyVisual()
    }
    /** Hide the button for a capture: close menu and panel, dock to the nearest edge, and show no arrow until the capture is over. */
    private fun suppress() {
        closeMenu(); closePanel()
        if (!docked) { docked = true; dockLeft = bLp.x + dp(27) < resources.displayMetrics.widthPixels / 2 }
        suppressed = true; applyVisual()
    }
    private fun applyVisual() {
        val b = bubble ?: return; val h = handleV ?: return; val w = resources.displayMetrics.widthPixels; val r = dp(14).toFloat()
        b.visibility = if (docked) View.GONE else View.VISIBLE
        if (docked && !suppressed) {
            h.background = GradientDrawable().apply { setColor(0xE60F172A.toInt()); cornerRadii = if (dockLeft) floatArrayOf(0f, 0f, r, r, r, r, 0f, 0f) else floatArrayOf(r, r, 0f, 0f, 0f, 0f, r, r) }
            handleIcon?.setImageResource(if (dockLeft) R.drawable.ic_fl_right else R.drawable.ic_fl_left)
            hLp.x = if (dockLeft) 0 else w - dp(24); hLp.y = bLp.y.coerceIn(dp(24), resources.displayMetrics.heightPixels - dp(120))
            try { wm.updateViewLayout(h, hLp) } catch (_: Exception) { }
            h.visibility = View.VISIBLE
        } else h.visibility = View.GONE
    }

    /* ---- shortcut menu around the button: clips, screenshot, record, live, studio ---- */
    private fun circle(icon: Int, color: Int, size: Int, desc: String, onClick: () -> Unit): ImageView = ImageView(this).apply {
        setImageResource(icon); setColorFilter(Color.WHITE); scaleType = ImageView.ScaleType.FIT_CENTER; setPadding(size / 4, size / 4, size / 4, size / 4)
        background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(color) }
        outlineProvider = ovalOutline; elevation = dp(4).toFloat(); contentDescription = desc; setOnClickListener { onClick() }
    }
    private fun toggleMenu() { if (menu != null) closeMenu() else openMenu() }
    @SuppressLint("ClickableViewAccessibility")
    private fun openMenu() {
        if (menu != null || docked) return
        val dm = resources.displayMetrics; val sz = dp(46)
        val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(3), dp(3), dp(3), dp(3)) }
        fun add(icon: Int, color: Int, desc: String, f: () -> Unit) { col.addView(circle(icon, color, sz, desc) { closeMenu(); f() }, LinearLayout.LayoutParams(sz, sz).apply { setMargins(0, dp(3), 0, dp(3)) }) }
        add(R.drawable.ic_fl_clips, 0xFF2F5BFF.toInt(), "Open the full popup") { openPanel() }
        add(R.drawable.ic_fl_shot, 0xFF8B5CF6.toInt(), "Take a screenshot") { runShot() }
        add(R.drawable.ic_fl_rec, 0xFFEF4444.toInt(), "Start screen recording") { runRec() }
        add(R.drawable.ic_fl_live, 0xFFF97316.toInt(), "Start live stream") { runLive() }
        add(R.drawable.ic_fl_studio, 0xFF334155.toInt(), "Open Capture Studio") { openStudio("shot") }
        // Minimal switch: on = this icon strip, off = the full popup. Flipping it opens the other view straight away.
        col.addView(Switch(this).apply {
            text = "Min"; isChecked = true; setTextColor(Color.WHITE); textSize = 11f; minimumHeight = dp(44); contentDescription = "Minimal mode. Turn off to open the full popup"
            setOnCheckedChangeListener { _, on -> if (!on) { setMinimal(false); closeMenu(); openPanel() } }
        }, LinearLayout.LayoutParams(-2, dp(44)).apply { topMargin = dp(2) })
        col.background = GradientDrawable().apply { cornerRadius = dp(26).toFloat(); setColor(0xCC0F172A.toInt()) }
        col.setOnTouchListener { _, e -> if (e.action == MotionEvent.ACTION_OUTSIDE) closeMenu(); false }
        val lp = WindowManager.LayoutParams(WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT, overlayType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS, PixelFormat.TRANSLUCENT)
        lp.gravity = Gravity.TOP or Gravity.START
        val left = bLp.x + dp(27) < dm.widthPixels / 2
        lp.x = if (left) bLp.x + dp(58) else bLp.x - dp(58)
        lp.y = (bLp.y - 2 * (sz + dp(6))).coerceIn(dp(24), (dm.heightPixels - 5 * (sz + dp(6)) - dp(90)).coerceAtLeast(dp(24)))
        menu = col; try { wm.addView(col, lp) } catch (_: Exception) { menu = null }
    }
    private fun closeMenu() { menu?.let { try { wm.removeView(it) } catch (_: Exception) { } }; menu = null }

    private fun runShot() { suppress(); ui.postDelayed({ Capture.launch(this, JSONObject().put("mode", "shot").put("style", "full").put("delay", 0).put("fmt", "png")) }, 250) }
    private fun runRec() { suppress(); ui.postDelayed({ Capture.launch(this, Capture.lastRecJob(this).put("mode", "rec")) }, 250) }
    private fun runLive() {
        val j = Capture.lastLiveJob(this)
        if (j == null) { toastUi("Set up your stream once in Capture Studio, then this button starts it"); openStudio("live") }
        else { suppress(); ui.postDelayed({ Capture.launch(this, j.put("mode", "live")) }, 250) }
    }
    private fun openStudio(tab: String) {
        closeMenu(); closePanel()
        try { startActivity(Intent(this, MainActivity::class.java).setAction("app.copyit.android.OPEN").setData(Uri.parse("copyit://app/capture.html#$tab")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (_: Exception) { }
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun openPanel() {
        if (panelOpen) return
        closeMenu()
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
        val head = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setBackgroundColor(0x11000000) }
        grip.setBackgroundColor(0); head.addView(grip, LinearLayout.LayoutParams(0, dp(44), 1f))
        head.addView(Switch(this).apply {
            text = "Minimal"; isChecked = false; textSize = 12f; setTextColor(0xFF334155.toInt()); minimumHeight = dp(44); contentDescription = "Minimal mode: show only the shortcut icons"
            setOnCheckedChangeListener { _, on -> if (on) { setMinimal(true); ui.post { closePanel(); openMenu() } } }
        }, LinearLayout.LayoutParams(-2, dp(44)).apply { rightMargin = dp(10) })
        p.addView(head, LinearLayout.LayoutParams(-1, dp(44)))
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER; setBackgroundColor(0x08000000) }
        fun sc(icon: Int, color: Int, desc: String, f: () -> Unit) { row.addView(circle(icon, color, dp(38), desc, f), LinearLayout.LayoutParams(dp(38), dp(38)).apply { setMargins(dp(8), dp(5), dp(8), dp(5)) }) }
        sc(R.drawable.ic_fl_shot, 0xFF8B5CF6.toInt(), "Take a screenshot") { runShot() }
        sc(R.drawable.ic_fl_rec, 0xFFEF4444.toInt(), "Start screen recording") { runRec() }
        sc(R.drawable.ic_fl_live, 0xFFF97316.toInt(), "Start live stream") { runLive() }
        sc(R.drawable.ic_fl_studio, 0xFF334155.toInt(), "Open Capture Studio") { openStudio("shot") }
        p.addView(row, LinearLayout.LayoutParams(-1, dp(48)))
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
        instance = null; Bus.remove(busSink); closeMenu(); closePanel(); bubble?.let { try { wm.removeView(it) } catch (_: Exception) { } }; bubble = null; handleV?.let { try { wm.removeView(it) } catch (_: Exception) { } }; handleV = null; super.onDestroy()
    }
}
