package app.copyit.android

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.ValueCallback
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : AppCompatActivity(), Host {
    companion object { @Volatile var current: MainActivity? = null }
    override lateinit var web: WebView
    private lateinit var bridge: Bridge
    private var fileCb: ValueCallback<Array<Uri>>? = null
    private val pick = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        fileCb?.onReceiveValue(android.webkit.WebChromeClient.FileChooserParams.parseResult(r.resultCode, r.data)); fileCb = null
    }
    private val notifPerm = registerForActivityResult(ActivityResultContracts.RequestPermission()) { }
    private val settingsSink: (String, org.json.JSONArray) -> Unit = { ch, _ -> if (ch == "native:settings") ui.post { applySettings() } }

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        Store.init(this); Inbox.init(this); ensureChannels(this)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val root = FrameLayout(this)
        val pair = WebFactory.create(this, "main", this, chooser = { cb, p -> fileCb?.onReceiveValue(null); fileCb = cb; try { pick.launch(p.createIntent()); true } catch (e: Exception) { fileCb = null; false } })
        web = pair.first; bridge = pair.second
        root.addView(web, FrameLayout.LayoutParams(-1, -1)); setContentView(root)
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, ins ->
            val bars = ins.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom); WindowInsetsCompat.CONSUMED
        }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // the page gets the first go (close a selection, a sheet or a preview); only then the app goes back
                web.evaluateJavascript("(window.__copyitBack?window.__copyitBack():false)") { r -> if (r != "true") { if (web.canGoBack()) web.goBack() else { isEnabled = false; onBackPressedDispatcher.onBackPressed() } } }
            }
        })
        Bus.add(settingsSink); applySettings()
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED && getSharedPreferences("p", 0).getBoolean("asked", false).not()) {
            getSharedPreferences("p", 0).edit().putBoolean("asked", true).apply(); ui.postDelayed({ notifPerm.launch(Manifest.permission.POST_NOTIFICATIONS) }, 4000)
        }
        route(intent, true)
    }
    override fun onNewIntent(i: Intent) { super.onNewIntent(i); route(i, false) }
    override fun onResume() { super.onResume(); current = this; Bus.emit("inbox"); if (Store.settings().optBoolean("droidFloatBoot")) ui.postDelayed({ if (FloatingService.instance == null && android.provider.Settings.canDrawOverlays(this)) FloatingService.start(this, false) }, 800) }
    override fun onPause() { super.onPause(); if (current === this) current = null }
    override fun onDestroy() { Bus.remove(settingsSink); bridge.detach(); (web.parent as? ViewGroup)?.removeView(web); web.destroy(); super.onDestroy() }

    private fun route(i: Intent?, first: Boolean) {
        val d = i?.data
        val url = if (d != null && d.scheme == "copyit") ORIGIN + d.path.orEmpty().trimStart('/') + (d.fragment?.let { "#$it" } ?: "") else ORIGIN + "dashboard.html"
        if (first || d != null) web.loadUrl(url)
    }
    /** FLAG_SECURE: no screenshots of Copyit, black thumbnail in the recent-apps list (Settings > Screen privacy). */
    private fun applySettings() {
        if (Store.settings().optBoolean("hideFromCapture")) window.addFlags(WindowManager.LayoutParams.FLAG_SECURE) else window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }
    override fun navigate(url: String) {
        val u = if (url.startsWith("http")) url else if (url.startsWith("copyit://")) ORIGIN + url.removePrefix("copyit://app/") else ORIGIN + url.removePrefix("./")
        web.loadUrl(u)
    }
    override fun closeSelf() { if (web.canGoBack()) web.goBack() else moveTaskToBack(true) }
    fun hide() { moveTaskToBack(true) }
    /** Status and navigation bars follow the page: plain white in light mode, plain black in dark mode. */
    fun setBars(dark: Boolean) {
        val bg = if (dark) android.graphics.Color.BLACK else android.graphics.Color.WHITE
        @Suppress("DEPRECATION") run { window.statusBarColor = bg; window.navigationBarColor = bg }
        WindowCompat.getInsetsController(window, window.decorView).apply { isAppearanceLightStatusBars = !dark; isAppearanceLightNavigationBars = !dark }
    }
}
