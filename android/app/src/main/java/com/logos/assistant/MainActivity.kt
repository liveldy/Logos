package com.logos.assistant

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.provider.Settings
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Base64
import android.widget.Toast
import android.webkit.JavascriptInterface
import android.webkit.MimeTypeMap
import android.webkit.PermissionRequest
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
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale

class MainActivity : AppCompatActivity(), TextToSpeech.OnInitListener {

    companion object {
        @Volatile
        var isAppInForeground: Boolean = false
    }

    private lateinit var webView: WebView
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var pageLoaded = false
    private var pendingOAuthPayload: String? = null
    private var pendingNotifyTapPayload: String? = null
    private var pendingWebPermissionReq: PermissionRequest? = null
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
            val uris: Array<Uri>? = try {
                if (result.resultCode == Activity.RESULT_OK) {
                    val data = result.data
                    val clip = data?.clipData
                    when {
                        clip != null && clip.itemCount > 0 -> {
                            val list = mutableListOf<Uri>()
                            for (i in 0 until clip.itemCount) {
                                clip.getItemAt(i)?.uri?.let { list.add(it) }
                            }
                            if (list.isNotEmpty()) list.toTypedArray() else null
                        }
                        data?.data != null -> arrayOf(data.data!!)
                        else -> WebChromeClient.FileChooserParams.parseResult(result.resultCode, data)
                    }
                } else {
                    null
                }
            } catch (_: Throwable) {
                null
            }
            try {
                cb.onReceiveValue(uris)
            } catch (_: Throwable) {
            }
        }

    private val cameraLauncher =
        registerForActivityResult(ActivityResultContracts.TakePicture()) { success ->
            val file = cameraTempFile
            cameraTempFile = null
            if (!success || file == null || !file.exists()) return@registerForActivityResult
            try {
                val bytes = file.readBytes()
                if (bytes.isEmpty()) return@registerForActivityResult
                val b64 = "data:image/jpeg;base64," + Base64.encodeToString(bytes, Base64.NO_WRAP)
                val payload = JSONObject().apply {
                    put("filename", "camera_${System.currentTimeMillis()}.jpg")
                    put("base64", b64)
                }.toString()
                runOnUiThread {
                    try {
                        webView.evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('logos-android-file', { detail: $payload }));",
                            null
                        )
                    } catch (_: Throwable) {
                    }
                }
            } catch (_: Throwable) {
            }
        }

    private val mediaPermLauncher =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { results ->
            val pendingReq = pendingWebPermissionReq
            pendingWebPermissionReq = null
            if (pendingReq != null) {
                val allGranted = results.values.all { it }
                if (allGranted) {
                    try {
                        pendingReq.grant(pendingReq.resources)
                    } catch (_: Exception) {}
                } else {
                    try {
                        pendingReq.deny()
                    } catch (_: Exception) {}
                }
            }
        }

    private val cameraPermLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            val pendingReq = pendingWebPermissionReq
            pendingWebPermissionReq = null
            if (pendingReq != null) {
                if (granted) {
                    try {
                        pendingReq.grant(pendingReq.resources)
                    } catch (_: Exception) {}
                } else {
                    try {
                        pendingReq.deny()
                    } catch (_: Exception) {}
                }
                return@registerForActivityResult
            }
            if (granted) launchCameraInternal()
        }

    private val notifyPermLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { _ -> }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        LogosSchedulerStore.setCompletelyExited(this, false)
        LogosSchedulerStore.scheduleNextAlarm(this)
        cleanupStaleApkUpdates()

        webView = WebView(this)
        setContentView(webView)
        tts = TextToSpeech(this, this)
        tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) {}
            override fun onDone(utteranceId: String?) {
                if (utteranceId == "logos_tts_last") {
                    runOnUiThread {
                        webView.evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('logos-android-tts', { detail: { state: 'done' } }));",
                            null
                        )
                    }
                }
            }
            @Deprecated("Deprecated in Java")
            override fun onError(utteranceId: String?) {
                runOnUiThread {
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('logos-android-tts', { detail: { state: 'error' } }));",
                        null
                    )
                }
            }
        })

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = true
            allowContentAccess = true
            mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
            useWideViewPort = true
            loadWithOverviewMode = true
            mediaPlaybackRequiresUserGesture = false
        }

        webView.addJavascriptInterface(LogosBridge(), "LogosAndroidBridge")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest?
            ): WebResourceResponse? {
                val uri = request?.url ?: return null
                if (uri.host == "logos.local") {
                    val rawPath = uri.path ?: "/index.html"
                    if (rawPath.startsWith("/__local_toolbox/")) {
                        val sub = rawPath.removePrefix("/__local_toolbox/").trimStart('/')
                        val slashIdx = sub.indexOf('/')
                        if (slashIdx > 0) {
                            val toolId = sub.substring(0, slashIdx).lowercase()
                            val relFile = sub.substring(slashIdx + 1).ifEmpty { "index.js" }
                            if (toolId.matches(Regex("^[a-z0-9_-]{1,48}$")) && !relFile.contains("..")) {
                                val f = File(File(filesDir, "toolbox/$toolId"), relFile)
                                if (f.exists() && f.isFile) {
                                    return try {
                                        val mime = if (relFile.endsWith(".js") || relFile.endsWith(".mjs")) {
                                            "application/javascript"
                                        } else {
                                            guessMime(relFile)
                                        }
                                        WebResourceResponse(mime, "UTF-8", f.inputStream())
                                    } catch (_: Exception) {
                                        null
                                    }
                                }
                            }
                        }
                        return WebResourceResponse(
                            "text/plain",
                            "UTF-8",
                            ByteArrayInputStream("Plugin not found locally".toByteArray())
                        )
                    }
                    val rel = rawPath.trimStart('/').ifEmpty { "index.html" }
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
                if (request?.isForMainFrame != true && (url.startsWith("http://") || url.startsWith("https://"))) {
                    return false
                }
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
                flushPendingNotifyTap()
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest?) {
                if (request == null) return
                runOnUiThread {
                    val missing = mutableListOf<String>()
                    if (request.resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE) &&
                        ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED
                    ) {
                        missing.add(Manifest.permission.CAMERA)
                    }
                    if (request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE) &&
                        ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED
                    ) {
                        missing.add(Manifest.permission.RECORD_AUDIO)
                    }
                    if (missing.isEmpty()) {
                        request.grant(request.resources)
                    } else {
                        pendingWebPermissionReq?.deny()
                        pendingWebPermissionReq = request
                        mediaPermLauncher.launch(missing.toTypedArray())
                    }
                }
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                try {
                    fileChooserCallback?.onReceiveValue(null)
                } catch (_: Throwable) {
                }
                fileChooserCallback = filePathCallback
                if (filePathCallback == null) return false

                val allowMulti = fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE
                val validMimes = (fileChooserParams?.acceptTypes ?: emptyArray())
                    .map { it.trim() }
                    .filter { it.isNotEmpty() && it.contains("/") }
                    .distinct()
                val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    if (validMimes.size == 1) {
                        type = validMimes[0]
                    } else {
                        type = "*/*"
                        if (validMimes.size > 1) {
                            putExtra(Intent.EXTRA_MIME_TYPES, validMimes.toTypedArray())
                        }
                    }
                    if (allowMulti) putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                }
                val chooser = Intent.createChooser(intent, null)
                try {
                    filePickerLauncher.launch(chooser)
                    return true
                } catch (_: Throwable) {
                    try {
                        val fallback = Intent(Intent.ACTION_GET_CONTENT).apply {
                            addCategory(Intent.CATEGORY_OPENABLE)
                            type = "*/*"
                            if (allowMulti) putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                        }
                        filePickerLauncher.launch(fallback)
                        return true
                    } catch (_: Throwable) {
                        val cb = fileChooserCallback
                        fileChooserCallback = null
                        try {
                            cb?.onReceiveValue(null)
                        } catch (_: Throwable) {
                        }
                        return false
                    }
                }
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
        handleNotifyTapIntent(intent)
        val initialShare = extractShareId(intent)
        val initialFriend = extractFriendId(intent)
        val startUrl = when {
            initialShare != null -> "https://logos.local/index.html?share=${Uri.encode(initialShare)}"
            initialFriend != null -> "https://logos.local/index.html?add_friend=${Uri.encode(initialFriend)}"
            else -> "https://logos.local/index.html"
        }
        webView.setDownloadListener { url, _, contentDisposition, _, _ ->
            if (url.startsWith("https://logos.lmliheng.work/downloads/") || url.lowercase().endsWith(".apk")) {
                val guessed = android.webkit.URLUtil.guessFileName(url, contentDisposition, "application/vnd.android.package-archive")
                LogosBridge().downloadAndInstallUpdate(url, guessed)
            } else if (url.startsWith("http://") || url.startsWith("https://")) {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
            }
        }
        webView.loadUrl(startUrl)
    }

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            ttsReady = true
            val res = tts?.setLanguage(Locale.SIMPLIFIED_CHINESE)
            if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
                tts?.setLanguage(Locale.getDefault())
            }
        }
    }

    override fun onResume() {
        super.onResume()
        isAppInForeground = true
    }

    override fun onPause() {
        isAppInForeground = false
        super.onPause()
    }

    override fun onDestroy() {
        isAppInForeground = false
        try {
            fileChooserCallback?.onReceiveValue(null)
        } catch (_: Exception) {
        }
        fileChooserCallback = null
        tts?.stop()
        tts?.shutdown()
        super.onDestroy()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleOAuthIntent(intent)
        handleNotifyTapIntent(intent)
        val shareId = extractShareId(intent)
        if (shareId != null) {
            webView.loadUrl("https://logos.local/index.html?share=${Uri.encode(shareId)}")
            return
        }
        val friendId = extractFriendId(intent)
        if (friendId != null) {
            webView.loadUrl("https://logos.local/index.html?add_friend=${Uri.encode(friendId)}")
        }
    }

    private fun extractFriendId(intent: Intent?): String? {
        val data = intent?.data ?: return null
        if (data.scheme == "logos" && data.host == "add_friend") {
            return data.path?.trim('/')?.ifEmpty { null } ?: data.getQueryParameter("id")
        }
        if (data.scheme == "https" && data.host == "logos.lmliheng.work") {
            val q = data.getQueryParameter("add_friend") ?: data.getQueryParameter("friend")
            if (!q.isNullOrBlank()) return q
        }
        return null
    }

    private fun handleNotifyTapIntent(intent: Intent?) {
        val kind = intent?.getStringExtra("notify_kind") ?: return
        val target = intent.getStringExtra("notify_target") ?: ""
        val payload = JSONObject().apply {
            put("kind", kind)
            put("target", target)
        }.toString()
        pendingNotifyTapPayload = payload
        flushPendingNotifyTap()
    }

    private fun flushPendingNotifyTap() {
        val payload = pendingNotifyTapPayload ?: return
        if (!pageLoaded) return
        pendingNotifyTapPayload = null
        runOnUiThread {
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('logos-android-notify-tap', { detail: $payload }));",
                null
            )
        }
    }

    private fun extractShareId(intent: Intent?): String? {
        val data = intent?.data ?: return null
        if (data.scheme == "logos" && data.host == "share") {
            return data.path?.trim('/')?.ifEmpty { null } ?: data.getQueryParameter("id")
        }
        if (data.scheme == "https" && data.host == "logos.lmliheng.work") {
            val q = data.getQueryParameter("share")
            if (!q.isNullOrBlank()) return q
            val p = data.path ?: ""
            if (p.startsWith("/share/")) return p.removePrefix("/share/").trim('/')
        }
        return null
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
        fun downloadAndInstallUpdate(url: String, filename: String) {
            val cleanUrl = url.trim()
            if (!cleanUrl.startsWith("https://logos.lmliheng.work/downloads/") && !cleanUrl.startsWith("https://github.com/liveldy/Logos/")) {
                emitUpdateProgress(filename, 0L, 0L, 0, true, "不受信任的更新下载地址")
                return
            }
            val safeName = filename.replace(Regex("[^a-zA-Z0-9.\\u4e00-\\u9fa5_-]+"), "_").ifBlank { "Logos-update.apk" }
            Thread {
                try {
                    var currentUrl = cleanUrl
                    var conn: HttpURLConnection? = null
                    for (hop in 0 until 6) {
                        val c = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                            instanceFollowRedirects = false
                            connectTimeout = 15000
                            readTimeout = 120000
                            setRequestProperty("User-Agent", "LogosAndroidUpdater/2.0.3")
                        }
                        c.connect()
                        val code = c.responseCode
                        if (code in 300..399) {
                            val loc = c.getHeaderField("Location") ?: ""
                            c.disconnect()
                            if (loc.isBlank()) throw IllegalStateException("重定向地址为空")
                            currentUrl = URL(URL(currentUrl), loc).toString()
                            continue
                        }
                        conn = c
                        break
                    }
                    val activeConn = conn ?: throw IllegalStateException("重定向次数过多")
                    try {
                        if (activeConn.responseCode >= 400) {
                            throw IllegalStateException("下载更新失败: HTTP ${activeConn.responseCode}")
                        }
                        val total = activeConn.contentLengthLong.coerceAtLeast(0L)
                        val updatesDir = File(filesDir, "updates").apply { mkdirs() }
                        val apkFile = File(updatesDir, safeName)
                        var received = 0L
                        var lastNotifyMs = 0L
                        activeConn.inputStream.use { input ->
                            FileOutputStream(apkFile).use { output ->
                                val buf = ByteArray(32 * 1024)
                                while (true) {
                                    val n = input.read(buf)
                                    if (n <= 0) break
                                    output.write(buf, 0, n)
                                    received += n
                                    val now = System.currentTimeMillis()
                                    if (now - lastNotifyMs >= 150L) {
                                        val pct = if (total > 0) ((received * 100L) / total).toInt().coerceIn(0, 100) else 0
                                        emitUpdateProgress(safeName, received, total, pct, false, "")
                                        lastNotifyMs = now
                                    }
                                }
                            }
                        }
                        emitUpdateProgress(safeName, received, total, 100, true, "")
                        runOnUiThread {
                            try {
                                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
                                    Toast.makeText(this@MainActivity, "请先授予 Logos 安装应用权限后再安装", Toast.LENGTH_LONG).show()
                                    val permIntent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName")).apply {
                                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                    }
                                    startActivity(permIntent)
                                } else {
                                    val apkUri = FileProvider.getUriForFile(this@MainActivity, "$packageName.fileprovider", apkFile)
                                    val installIntent = Intent(Intent.ACTION_VIEW).apply {
                                        setDataAndType(apkUri, "application/vnd.android.package-archive")
                                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                                    }
                                    startActivity(installIntent)
                                }
                            } catch (ie: Exception) {
                                Toast.makeText(this@MainActivity, "拉起安装器失败: ${ie.message}", Toast.LENGTH_LONG).show()
                            }
                        }
                    } finally {
                        activeConn.disconnect()
                    }
                } catch (e: Exception) {
                    emitUpdateProgress(safeName, 0L, 0L, 0, true, e.message ?: "下载失败")
                }
            }.start()
        }

        private fun emitUpdateProgress(filename: String, received: Long, total: Long, percent: Int, done: Boolean, error: String) {
            val payload = JSONObject().apply {
                put("filename", filename)
                put("received", received)
                put("total", total)
                put("percent", percent)
                put("done", done)
                put("error", error)
            }.toString()
            runOnUiThread {
                if (::webView.isInitialized) {
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('logos-update-download-progress',{detail:$payload}));",
                        null
                    )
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
            runOnUiThread {
                try {
                    packageManager.getPackageInfo("com.holos.identity", 0)
                    val appIntent = Intent(Intent.ACTION_VIEW, Uri.parse("holos://authorize?$query")).apply {
                        setPackage("com.holos.identity")
                    }
                    startActivity(appIntent)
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
        fun setThemeMode(isDark: Boolean) {
            runOnUiThread {
                val bg = Color.parseColor(if (isDark) "#070C14" else "#FFFFFF")
                window.statusBarColor = bg
                window.navigationBarColor = bg
                WindowInsetsControllerCompat(window, window.decorView).apply {
                    isAppearanceLightStatusBars = !isDark
                    isAppearanceLightNavigationBars = !isDark
                }
            }
        }

        private fun copyToClipboard(label: String, text: String) {
            if (text.isBlank()) return
            try {
                val cm = getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                cm?.setPrimaryClip(ClipData.newPlainText(label, text))
            } catch (_: Exception) {
            }
        }

        @JavascriptInterface
        fun shareText(title: String, text: String) {
            copyToClipboard(title, text)
            runOnUiThread {
                try {
                    val sendIntent = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_SUBJECT, title)
                        putExtra(Intent.EXTRA_TEXT, text)
                    }
                    startActivity(Intent.createChooser(sendIntent, "分享到"))
                } catch (_: Exception) {
                    Toast.makeText(this@MainActivity, "未找到可用分享应用，链接已复制到剪贴板", Toast.LENGTH_SHORT).show()
                }
            }
        }

        @JavascriptInterface
        fun shareImage(title: String, linkText: String, filename: String, b64Data: String): Boolean {
            return try {
                val pureB64 = b64Data.substringAfter("base64,", b64Data).trim()
                val raw = Base64.decode(pureB64, Base64.DEFAULT)
                if (raw.isEmpty()) return false
                val safeName = filename.replace(Regex("[^a-zA-Z0-9.\\u4e00-\\u9fa5_-]+"), "_").ifBlank { "logos_share_card.png" }
                val outFile = File(cacheDir, safeName)
                FileOutputStream(outFile).use { it.write(raw) }
                val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.fileprovider", outFile)
                copyToClipboard(title, linkText)

                runOnUiThread {
                    try {
                        val sendIntent = Intent(Intent.ACTION_SEND).apply {
                            type = "image/png"
                            putExtra(Intent.EXTRA_STREAM, uri)
                            putExtra(Intent.EXTRA_SUBJECT, title)
                            clipData = ClipData.newUri(contentResolver, title.ifBlank { "Logos 分享卡片" }, uri)
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        }
                        val resolved = packageManager.queryIntentActivities(sendIntent, PackageManager.MATCH_DEFAULT_ONLY)
                        for (ri in resolved) {
                            grantUriPermission(ri.activityInfo.packageName, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        }
                        val chooser = Intent.createChooser(sendIntent, "分享卡片到微信或其他应用").apply {
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        }
                        startActivity(chooser)
                    } catch (_: Exception) {
                        Toast.makeText(this@MainActivity, "调起系统分享失败，已复制链接到剪贴板", Toast.LENGTH_SHORT).show()
                    }
                }
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun downloadBase64File(filename: String, mimeType: String, b64Data: String): String {
            val raw = Base64.decode(b64Data, Base64.DEFAULT)
            val safeName = filename.replace(Regex("[^a-zA-Z0-9.\\u4e00-\\u9fa5_-]+"), "_").ifBlank { "logos_file.bin" }
            val resolvedMime = mimeType.ifBlank { "application/octet-stream" }
            return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val cv = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                    put(MediaStore.Downloads.MIME_TYPE, resolvedMime)
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Logos")
                    put(MediaStore.Downloads.IS_PENDING, 1)
                }
                val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv)
                    ?: throw IllegalStateException("无法创建下载文件")
                contentResolver.openOutputStream(uri)?.use { it.write(raw) }
                cv.clear()
                cv.put(MediaStore.Downloads.IS_PENDING, 0)
                contentResolver.update(uri, cv, null, null)
                "Downloads/Logos/$safeName"
            } else {
                val dir = File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "Logos")
                dir.mkdirs()
                val out = File(dir, safeName)
                FileOutputStream(out).use { it.write(raw) }
                out.absolutePath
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

        @JavascriptInterface
        fun hasTts(): Boolean {
            return ttsReady && tts != null
        }

        @JavascriptInterface
        fun speakText(text: String, lang: String, rate: Float): Boolean {
            val engine = tts ?: return false
            if (!ttsReady) return false
            val clean = text.trim()
            if (clean.isEmpty()) return false
            val locale = when {
                lang.startsWith("en", ignoreCase = true) -> Locale.US
                lang.startsWith("ja", ignoreCase = true) -> Locale.JAPANESE
                lang.startsWith("zh-tw", ignoreCase = true) -> Locale.TRADITIONAL_CHINESE
                else -> Locale.SIMPLIFIED_CHINESE
            }
            val avail = try {
                engine.isLanguageAvailable(locale)
            } catch (_: Exception) {
                TextToSpeech.LANG_NOT_SUPPORTED
            }
            if (avail == TextToSpeech.LANG_MISSING_DATA || avail == TextToSpeech.LANG_NOT_SUPPORTED) {
                return false
            }
            runOnUiThread {
                engine.setLanguage(locale)
                engine.setSpeechRate(rate.coerceIn(0.4f, 2.5f))
                engine.stop()
                val chunks = clean.chunked(2400)
                chunks.forEachIndexed { idx, piece ->
                    val mode = if (idx == 0) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD
                    val uid = if (idx == chunks.lastIndex) "logos_tts_last" else "logos_tts_$idx"
                    engine.speak(piece, mode, null, uid)
                }
            }
            return true
        }

        @JavascriptInterface
        fun stopSpeak() {
            runOnUiThread {
                tts?.stop()
            }
        }

        @JavascriptInterface
        fun supportsLiveScanner(): Boolean = true

        @JavascriptInterface
        fun consumePendingNotifyTap(): String {
            val v = pendingNotifyTapPayload ?: ""
            pendingNotifyTapPayload = null
            return v
        }

        @JavascriptInterface
        fun requestNotificationPermission() {
            if (Build.VERSION.SDK_INT >= 33) {
                runOnUiThread {
                    if (ContextCompat.checkSelfPermission(this@MainActivity, "android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                        notifyPermLauncher.launch("android.permission.POST_NOTIFICATIONS")
                    }
                }
            }
        }

        @JavascriptInterface
        fun syncNotificationSession(notifyEnabled: Boolean, bgEnabled: Boolean, serverUrl: String, authToken: String) {
            prefs.edit()
                .putBoolean("bg_notify_enabled", notifyEnabled)
                .putBoolean("bg_service_enabled", bgEnabled)
                .putString("bg_server_url", serverUrl)
                .putString("bg_auth_token", authToken)
                .apply()
            runOnUiThread {
                try {
                    val hasSched = LogosSchedulerStore.hasEnabledTasks(this@MainActivity)
                    val wantBg = !LogosSchedulerStore.isCompletelyExited(this@MainActivity) && ((bgEnabled && authToken.isNotBlank()) || hasSched)
                    val intent = Intent(this@MainActivity, LogosBackgroundService::class.java).apply {
                        action = if (wantBg) {
                            LogosBackgroundService.ACTION_SYNC
                        } else {
                            LogosBackgroundService.ACTION_STOP
                        }
                    }
                    if (wantBg) {
                        ContextCompat.startForegroundService(this@MainActivity, intent)
                    } else {
                        startService(intent)
                    }
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun showNativeNotification(title: String, body: String, kind: String, targetId: String) {
            LogosBackgroundService.postAlertNotification(this@MainActivity, title, body, kind, targetId)
        }

        @JavascriptInterface
        fun getLocalToolboxStatus(): String {
            return try {
                val root = File(filesDir, "toolbox")
                val out = JSONObject()
                val dirs = root.listFiles() ?: emptyArray()
                for (d in dirs) {
                    if (!d.isDirectory) continue
                    val tid = d.name
                    val entry = File(d, "index.js")
                    if (!entry.exists() || !entry.isFile || entry.length() <= 0L) continue
                    val obj = JSONObject()
                    obj.put("installed", true)
                    obj.put("size_bytes", entry.length())
                    val manFile = File(d, "manifest.json")
                    if (manFile.exists()) {
                        try {
                            val man = JSONObject(manFile.readText(Charsets.UTF_8))
                            obj.put("version", man.optString("version", ""))
                            obj.put("sha256", man.optString("sha256", ""))
                        } catch (_: Exception) {}
                    }
                    out.put(tid, obj)
                }
                out.toString()
            } catch (_: Exception) {
                "{}"
            }
        }

        @JavascriptInterface
        fun installToolboxPackage(toolId: String, downloadUrl: String, version: String, expectedSha256: String, authToken: String): String {
            val tid = toolId.trim().lowercase(Locale.ROOT)
            if (!tid.matches(Regex("^[a-z0-9_-]{1,48}$"))) {
                return JSONObject().apply { put("ok", false); put("error", "invalid tool id") }.toString()
            }
            var conn: HttpURLConnection? = null
            return try {
                val target = if (downloadUrl.startsWith("http://") || downloadUrl.startsWith("https://")) {
                    downloadUrl
                } else {
                    getServerUrl().trimEnd('/') + "/" + downloadUrl.trimStart('/')
                }
                conn = (URL(target).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 15000
                    readTimeout = 45000
                    if (authToken.isNotBlank()) {
                        setRequestProperty("Authorization", "Bearer $authToken")
                    }
                }
                if (conn.responseCode >= 400) {
                    return JSONObject().apply { put("ok", false); put("error", "HTTP ${conn.responseCode}") }.toString()
                }
                val bytes = conn.inputStream.use { it.readBytes() }
                if (bytes.isEmpty()) {
                    return JSONObject().apply { put("ok", false); put("error", "empty package") }.toString()
                }
                val digest = java.security.MessageDigest.getInstance("SHA-256").digest(bytes)
                val shaHex = digest.joinToString("") { "%02x".format(it) }
                val exp = expectedSha256.trim().lowercase(Locale.ROOT)
                if (exp.isNotEmpty() && shaHex != exp) {
                    return JSONObject().apply { put("ok", false); put("error", "checksum mismatch") }.toString()
                }
                val dir = File(File(filesDir, "toolbox"), tid)
                if (!dir.exists()) dir.mkdirs()
                val tmp = File(dir, "index.js.tmp")
                val dst = File(dir, "index.js")
                tmp.writeBytes(bytes)
                if (dst.exists()) dst.delete()
                tmp.renameTo(dst)
                val man = JSONObject().apply {
                    put("tool_id", tid)
                    put("version", version)
                    put("sha256", shaHex)
                    put("size_bytes", bytes.size)
                }
                File(dir, "manifest.json").writeText(man.toString(), Charsets.UTF_8)
                JSONObject().apply {
                    put("ok", true)
                    put("tool_id", tid)
                    put("version", version)
                    put("sha256", shaHex)
                    put("size_bytes", bytes.size)
                }.toString()
            } catch (e: Exception) {
                JSONObject().apply { put("ok", false); put("error", e.message ?: "download failed") }.toString()
            } finally {
                try { conn?.disconnect() } catch (_: Exception) {}
            }
        }

        @JavascriptInterface
        fun uninstallToolboxPackage(toolId: String): Boolean {
            val tid = toolId.trim().lowercase(Locale.ROOT)
            if (!tid.matches(Regex("^[a-z0-9_-]{1,48}$"))) return false
            return try {
                File(File(filesDir, "toolbox"), tid).deleteRecursively()
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun syncSchedulerTasks(tasksJson: String, serverUrl: String, authToken: String, stoppedFlag: Boolean) {
            LogosSchedulerStore.saveSyncPayload(this@MainActivity, tasksJson, serverUrl, authToken, stoppedFlag)
            runOnUiThread {
                try {
                    if (stoppedFlag) {
                        val stopIntent = Intent(this@MainActivity, LogosBackgroundService::class.java).apply {
                            action = LogosBackgroundService.ACTION_COMPLETE_EXIT
                        }
                        startService(stopIntent)
                    } else if (LogosSchedulerStore.hasEnabledTasks(this@MainActivity) || (serverUrl.isNotBlank() && authToken.isNotBlank())) {
                        val syncIntent = Intent(this@MainActivity, LogosBackgroundService::class.java).apply {
                            action = LogosBackgroundService.ACTION_SYNC
                        }
                        ContextCompat.startForegroundService(this@MainActivity, syncIntent)
                    }
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun getAndroidSchedulerLogs(): String {
            return LogosSchedulerStore.getLogsJson(this@MainActivity)
        }

        @JavascriptInterface
        fun getUpdateDownloadDir(): String {
            return File(filesDir, "updates").apply { mkdirs() }.absolutePath
        }

        @JavascriptInterface
        fun testAndroidRingtone(ringtone: String, title: String, body: String) {
            if (title.isNotBlank() || body.isNotBlank()) {
                LogosBackgroundService.postAlertNotification(this@MainActivity, title, body, "scheduler_alert", "")
            }
            LogosSchedulerStore.playRingtoneSound(this@MainActivity, ringtone)
        }

        @JavascriptInterface
        fun requestBatteryOptimizationExemption() {
            runOnUiThread {
                try {
                    val pm = getSystemService(Context.POWER_SERVICE) as android.os.PowerManager
                    if (!pm.isIgnoringBatteryOptimizations(packageName)) {
                        val intent = Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                            data = android.net.Uri.parse("package:$packageName")
                        }
                        startActivity(intent)
                        return@runOnUiThread
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        val am = getSystemService(Context.ALARM_SERVICE) as android.app.AlarmManager
                        if (!am.canScheduleExactAlarms()) {
                            val alarmIntent = Intent(android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
                                data = android.net.Uri.parse("package:$packageName")
                            }
                            startActivity(alarmIntent)
                            return@runOnUiThread
                        }
                    }
                    Toast.makeText(this@MainActivity, "后台保活与精确闹钟权限已就绪", Toast.LENGTH_SHORT).show()
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun completeExitProgram() {
            LogosSchedulerStore.setCompletelyExited(this@MainActivity, true)
            LogosSchedulerStore.cancelAllAlarms(this@MainActivity)
            runOnUiThread {
                try {
                    val stopIntent = Intent(this@MainActivity, LogosBackgroundService::class.java).apply {
                        action = LogosBackgroundService.ACTION_COMPLETE_EXIT
                    }
                    startService(stopIntent)
                } catch (_: Exception) {
                }
                try {
                    finishAndRemoveTask()
                } catch (_: Exception) {
                    finish()
                }
                android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({
                    kotlin.system.exitProcess(0)
                }, 150L)
            }
        }
    }

    private fun cleanupStaleApkUpdates() {
        Thread({
            try {
                val curVer = packageManager.getPackageInfo(packageName, 0).versionName ?: ""
                val updatesDir = File(filesDir, "updates")
                val files = updatesDir.listFiles() ?: return@Thread
                val verRe = Regex("""^Logos-v([0-9]+\.[0-9]+\.[0-9]+)\.apk$""", RegexOption.IGNORE_CASE)
                for (f in files) {
                    if (!f.isFile) continue
                    val m = verRe.find(f.name) ?: continue
                    if (compareSemverStrings(m.groupValues[1], curVer) <= 0) {
                        f.delete()
                    }
                }
            } catch (_: Exception) {
            }
        }, "LogosUpdateCleanup").start()
    }

    private fun compareSemverStrings(a: String, b: String): Int {
        val pa = a.trim().removePrefix("v").split(".")
        val pb = b.trim().removePrefix("v").split(".")
        for (i in 0 until 3) {
            val va = pa.getOrNull(i)?.toIntOrNull() ?: 0
            val vb = pb.getOrNull(i)?.toIntOrNull() ?: 0
            if (va != vb) return if (va > vb) 1 else -1
        }
        return 0
    }
}
