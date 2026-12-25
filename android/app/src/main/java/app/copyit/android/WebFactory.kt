package app.copyit.android

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.webkit.*
import androidx.webkit.WebViewAssetLoader

const val ORIGIN = "https://appassets.androidplatform.net/assets/www/"

/** Builds a WebView that can only show Copyit's own packaged pages (served from the app, never from the network). */
object WebFactory {
    @SuppressLint("SetJavaScriptEnabled", "JavascriptInterface")
    fun create(c: Context, kind: String, host: Host, extra: WebViewClient.() -> Unit = {}, chooser: ((ValueCallback<Array<Uri>>, WebChromeClient.FileChooserParams) -> Boolean)? = null): Pair<WebView, Bridge> {
        val loader = WebViewAssetLoader.Builder().addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(c)).build()
        val w = WebView(c)
        w.setBackgroundColor(Color.TRANSPARENT)
        w.settings.apply {
            javaScriptEnabled = true; domStorageEnabled = true; databaseEnabled = true
            allowFileAccess = false; allowContentAccess = false
            if (android.os.Build.VERSION.SDK_INT >= 26) safeBrowsingEnabled = true
            mediaPlaybackRequiresUserGesture = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setSupportZoom(false); builtInZoomControls = false; displayZoomControls = false
            javaScriptCanOpenWindowsAutomatically = false
            @Suppress("DEPRECATION") run { allowFileAccessFromFileURLs = false; allowUniversalAccessFromFileURLs = false }
        }
        w.overScrollMode = android.view.View.OVER_SCROLL_NEVER
        val bridge = Bridge(c, kind, host)
        w.addJavascriptInterface(bridge, "CopyitNative")
        w.webViewClient = object : WebViewClient() {
            override fun onPageStarted(v: WebView, url: String?, f: android.graphics.Bitmap?) { bridge.okOrigin = url != null && url.startsWith(ORIGIN); if (kind == "main" && url != null && url.contains("capture.html")) FloatingService.collapse() }
            override fun onPageFinished(v: WebView, url: String?) { bridge.okOrigin = url != null && url.startsWith(ORIGIN) }
            override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? = loader.shouldInterceptRequest(r.url)
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                val u = r.url.toString()
                if (u.startsWith(ORIGIN)) return false
                if (!r.isForMainFrame) return false           // link previews load inside Copyit's own preview frame
                if (u.startsWith("https:") || u.startsWith("mailto:")) Tabs.open(c, u)
                return true
            }
        }.apply(extra)
        w.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(v: WebView, cb: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean = chooser?.invoke(cb, p) ?: false
            override fun onPermissionRequest(r: PermissionRequest) { r.deny() }   // pages never get camera / mic; capture is native
        }
        w.setDownloadListener { _, _, _, _, _ -> }
        return w to bridge
    }
}
