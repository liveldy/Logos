package com.logos.assistant

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.MimeTypeMap
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var pageLoaded = false
    private var pendingOAuthPayload: String? = null
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private var cameraOutputUri: Uri? = null
    private var cameraTempFile: File? = null

    private val prefs by lazy {
        getSharedPreferences("logos_prefs", Context.MODE_PRIVATE)
    }

    private val filePickerLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val cb = fileChooserCallback
            fileChooserCallback = null
            if (cb == null) return@registerForActivityResult
            val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
            cb.onReceiveValue(uris)
        }

    private val cameraLauncher =
        registerForActivityResult(ActivityResultContracts.TakePicture()) { success ->
            val file = cameraTempFile
            if (success && file != null && file.exists()) {
                val bytes = file.readBytes()
                val b64 = "data:image/jpeg;base64," + Base64.encodeToString(bytes, Base64.NO_WRAP)
                val payload = JSONObject().apply {
                    put("filename", "camera_${System.currentTimeMillis()}.jpg")
                    put("base64", b64)
                }.toString()
                runOnUiThread {
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('logos-android-file', { detail: $payload }));",
                        null
                    )
                }
            }
        }

    private val cameraPermLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (granted) launchCameraInternal()
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        webView = WebView(this)
        setContentView(webView)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = true
            allowContentAccess = true
            mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
            useWideViewPort = true
            loadWithOverviewMode = true
        }

        webView.addJavascriptInterface(LogosBridge(), "LogosAndroidBridge")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest?
            ): WebResourceResponse? {
                val uri = request?.url ?: return null
                if (uri.host == "logos.local") {
                    val rel = (uri.path ?: "/index.html").trimStart('/').ifEmpty { "index.html" }
                    val assetPath = "web/$rel"
                    return try {
                        val stream = assets.open(assetPath)
                        WebResourceResponse(guessMime(rel), "UTF-8", stream)
                    } catch (_: Exception) {
                        try {
                            val fallback = assets.open("web/index.html")
                            WebResourceResponse("text/html", "UTF-8", fallback)
                        } catch (_: Exception) {
                            WebResourceResponse(
                                "text/plain",
                                "UTF-8",
                                ByteArrayInputStream("Not found".toByteArray())
                            )
                        }
                    }
                }
                return super.shouldInterceptRequest(view, request)
            }

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val url = request?.url?.toString() ?: return false
                if (url.startsWith("https://logos.local")) return false
                if (url.startsWith("holos://") || url.startsWith("http://") || url.startsWith("https://")) {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                    return true
                }
                return false
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                pageLoaded = true
                flushPendingOAuthCallback()
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                fileChooserCallback?.onReceiveValue(null)
                fileChooserCallback = filePathCallback
                val intent = fileChooserParams?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                }
                filePickerLauncher.launch(intent)
                return true
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })

        handleOAuthIntent(intent)
        webView.loadUrl("https://logos.local/index.html")
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleOAuthIntent(intent)
    }

    private fun handleOAuthIntent(intent: Intent?) {
        val data = intent?.data ?: return
        if (data.scheme == "logos" && data.host == "oauth") {
            val payload = JSONObject().apply {
                qPut(this, "code", data.getQueryParameter("code"))
                qPut(this, "state", data.getQueryParameter("state"))
                qPut(this, "error", data.getQueryParameter("error"))
                qPut(this, "error_description", data.getQueryParameter("error_description"))
            }.toString()
            pendingOAuthPayload = payload
            flushPendingOAuthCallback()
        }
    }

    private fun qPut(obj: JSONObject, key: String, value: String?) {
        if (!value.isNullOrEmpty()) obj.put(key, value)
    }

    private fun flushPendingOAuthCallback() {
        val payload = pendingOAuthPayload ?: return
        if (!pageLoaded) return
        runOnUiThread {
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('logos-holos-callback', { detail: $payload }));",
                null
            )
        }
    }

    private fun launchCameraInternal() {
        val temp = File(cacheDir, "logos_cam_${System.currentTimeMillis()}.jpg")
        cameraTempFile = temp
        val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", temp)
        cameraOutputUri = uri
        cameraLauncher.launch(uri)
    }

    private fun guessMime(path: String): String {
        val ext = path.substringAfterLast('.', "").lowercase()
        return when (ext) {
            "html" -> "text/html"
            "js", "mjs" -> "application/javascript"
            "css" -> "text/css"
            "svg" -> "image/svg+xml"
            "png" -> "image/png"
            "jpg", "jpeg" -> "image/jpeg"
            "woff2" -> "font/woff2"
            "woff" -> "font/woff"
            "ttf" -> "font/ttf"
            "json" -> "application/json"
            else -> MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: "application/octet-stream"
        }
    }

    inner class LogosBridge {
        @JavascriptInterface
        fun getServerUrl(): String {
            return "https://logos.lmliheng.work"
        }

        @JavascriptInterface
        fun openExternalUrl(url: String) {
            if (url.startsWith("http://") || url.startsWith("https://")) {
                runOnUiThread {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                }
            }
        }

        @JavascriptInterface
        fun consumePendingOAuthCallback(): String {
            val out = pendingOAuthPayload ?: ""
            pendingOAuthPayload = null
            return out
        }

        @JavascriptInterface
        fun launchHolosAuth(holosBaseUrl: String, query: String): String {
            var openedApp = false
            runOnUiThread {
                try {
                    packageManager.getPackageInfo("com.holos.identity", 0)
                    val appIntent = Intent(Intent.ACTION_VIEW, Uri.parse("holos://authorize?$query")).apply {
                        setPackage("com.holos.identity")
                    }
                    startActivity(appIntent)
                    openedApp = true
                } catch (_: Exception) {
                    val webUri = Uri.parse("${holosBaseUrl.trimEnd('/')}/oauth2/authorize?$query")
                    startActivity(Intent(Intent.ACTION_VIEW, webUri))
                }
            }
            return try {
                packageManager.getPackageInfo("com.holos.identity", 0)
                "holos_app"
            } catch (_: Exception) {
                "browser"
            }
        }

        @JavascriptInterface
        fun takePhoto() {
            runOnUiThread {
                val granted = ContextCompat.checkSelfPermission(
                    this@MainActivity,
                    Manifest.permission.CAMERA
                ) == PackageManager.PERMISSION_GRANTED
                if (granted) {
                    launchCameraInternal()
                } else {
                    cameraPermLauncher.launch(Manifest.permission.CAMERA)
                }
            }
        }
    }
}
