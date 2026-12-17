package com.logos.assistant

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

class LogosBackgroundService : Service() {

    companion object {
        const val ACTION_SYNC = "com.logos.assistant.ACTION_SYNC_BG"
        const val ACTION_STOP = "com.logos.assistant.ACTION_STOP_BG"
        const val ACTION_COMPLETE_EXIT = "com.logos.assistant.ACTION_COMPLETE_EXIT"
        const val CHANNEL_BG_ID = "logos_bg_channel"
        const val CHANNEL_ALERT_ID = "logos_alerts_channel"
        const val BG_NOTIF_ID = 1001
        private val alertSeq = AtomicInteger(2000)

        fun ensureChannels(ctx: Context) {
            val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val bgCh = NotificationChannel(
                CHANNEL_BG_ID,
                "后台连接保活",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "保持 Logos 后台运行并接收实时消息提醒"
                setShowBadge(false)
            }
            val alertCh = NotificationChannel(
                CHANNEL_ALERT_ID,
                "消息与助手完成提醒",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "AI 助手回复完成、好友消息与好友申请实时通知"
                enableVibration(true)
            }
            nm.createNotificationChannel(bgCh)
            nm.createNotificationChannel(alertCh)
        }

        fun postAlertNotification(ctx: Context, title: String, body: String, kind: String, targetId: String) {
            ensureChannels(ctx)
            val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val tapIntent = Intent(ctx, MainActivity::class.java).apply {
                setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                putExtra("notify_kind", kind)
                putExtra("notify_target", targetId)
            }
            val pending = PendingIntent.getActivity(
                ctx,
                alertSeq.incrementAndGet(),
                tapIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val notif = Notification.Builder(ctx, CHANNEL_ALERT_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title.ifBlank { "知明 Logos 通知" })
                .setContentText(body)
                .setStyle(Notification.BigTextStyle().bigText(body))
                .setAutoCancel(true)
                .setContentIntent(pending)
                .build()
            nm.notify(alertSeq.incrementAndGet(), notif)
        }
    }

    private val running = AtomicBoolean(false)
    private var sseThread: Thread? = null
    private var schedThread: Thread? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val action = intent?.action ?: ""
        if (action == ACTION_COMPLETE_EXIT || action == ACTION_STOP || LogosSchedulerStore.isCompletelyExited(this)) {
            running.set(false)
            sseThread?.interrupt()
            schedThread?.interrupt()
            if (action == ACTION_COMPLETE_EXIT) {
                LogosSchedulerStore.cancelAllAlarms(this)
            }
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
            return START_NOT_STICKY
        }

        ensureChannels(this)
        val openIntent = Intent(this, MainActivity::class.java).apply {
            setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        val pending = PendingIntent.getActivity(
            this,
            BG_NOTIF_ID,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val fgNotif = Notification.Builder(this, CHANNEL_BG_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("知明 Logos 后台运行中")
            .setContentText("实时接收好友聊天、申请与 AI 助手完成通知")
            .setOngoing(true)
            .setContentIntent(pending)
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(BG_NOTIF_ID, fgNotif, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
        } else {
            startForeground(BG_NOTIF_ID, fgNotif)
        }

        if (running.compareAndSet(false, true)) {
            sseThread = Thread({ runEventStreamLoop() }, "LogosBgSSE").apply { start() }
            schedThread = Thread({ runSchedulerTickLoop() }, "LogosBgSched").apply { start() }
        }
        return START_STICKY
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        if (!LogosSchedulerStore.isCompletelyExited(this)) {
            val prefs = getSharedPreferences("logos_prefs", Context.MODE_PRIVATE)
            val wantBg = prefs.getBoolean("bg_service_enabled", true) &&
                (prefs.getString("bg_auth_token", "") ?: "").isNotBlank()
            if (wantBg || LogosSchedulerStore.hasEnabledTasks(this)) {
                try {
                    val restartIntent = Intent(this, LogosSchedulerReceiver::class.java).apply {
                        action = LogosSchedulerReceiver.ACTION_RESTART_SERVICE
                    }
                    val pi = PendingIntent.getBroadcast(
                        this,
                        4209,
                        restartIntent,
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                    )
                    val am = getSystemService(Context.ALARM_SERVICE) as AlarmManager
                    am.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + 1200L, pi)
                } catch (_: Exception) {
                }
            }
        }
        super.onTaskRemoved(rootIntent)
    }

    override fun onDestroy() {
        running.set(false)
        sseThread?.interrupt()
        schedThread?.interrupt()
        super.onDestroy()
    }

    private fun runSchedulerTickLoop() {
        while (running.get() && !Thread.currentThread().isInterrupted) {
            try {
                if (LogosSchedulerStore.isCompletelyExited(this)) {
                    break
                }
                LogosSchedulerStore.checkAndFireDueTasks(this)
                Thread.sleep(15_000L)
            } catch (_: InterruptedException) {
                break
            } catch (_: Exception) {
                try {
                    Thread.sleep(15_000L)
                } catch (_: InterruptedException) {
                    break
                }
            }
        }
    }

    private fun runEventStreamLoop() {
        val prefs = getSharedPreferences("logos_prefs", Context.MODE_PRIVATE)
        while (running.get() && !Thread.currentThread().isInterrupted) {
            val serverUrl = (prefs.getString("bg_server_url", "") ?: "").trim().trimEnd('/')
            val token = (prefs.getString("bg_auth_token", "") ?: "").trim()
            val notifyOn = prefs.getBoolean("bg_notify_enabled", true)

            if (serverUrl.isEmpty() || token.isEmpty()) {
                try {
                    Thread.sleep(6000)
                } catch (_: InterruptedException) {
                    break
                }
                continue
            }

            var conn: HttpURLConnection? = null
            try {
                val url = URL("$serverUrl/api/events?token=${java.net.URLEncoder.encode(token, "UTF-8")}")
                conn = (url.openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    setRequestProperty("Accept", "text/event-stream")
                    setRequestProperty("Authorization", "Bearer $token")
                    connectTimeout = 10000
                    readTimeout = 45000
                }
                if (conn.responseCode == 200) {
                    BufferedReader(InputStreamReader(conn.inputStream, Charsets.UTF_8)).use { reader ->
                        while (running.get() && !Thread.currentThread().isInterrupted) {
                            val line = reader.readLine() ?: break
                            if (!line.startsWith("data:")) continue
                            val raw = line.removePrefix("data:").trim()
                            if (raw.isEmpty() || raw == "[DONE]") continue
                            if (notifyOn && !MainActivity.isAppInForeground) {
                                handleSsePayload(raw)
                            }
                        }
                    }
                }
            } catch (_: InterruptedException) {
                break
            } catch (_: Exception) {
                // Reconnect smoothly after backoff
            } finally {
                try {
                    conn?.disconnect()
                } catch (_: Exception) {}
            }

            try {
                Thread.sleep(5000)
            } catch (_: InterruptedException) {
                break
            }
        }
    }

    private fun handleSsePayload(rawJson: String) {
        try {
            val env = JSONObject(rawJson)
            val envType = env.optString("type")
            val data = env.optJSONObject("data") ?: return
            if (envType == "scheduler_alert") {
                val taskId = data.optString("task_id", "")
                val logId = data.optString("log_id", "")
                val title = data.optString("title", "").ifBlank { data.optString("task_title", "定时任务提醒") }
                val body = data.optString("body", "")
                val ringtone = data.optString("ringtone", "chime")
                val soundOn = data.optBoolean("sound_enabled", true)
                val trigAt = data.optString("triggered_at", "")
                if (LogosSchedulerStore.markSeenAndRecordServerAlert(this, taskId, logId, title, body, ringtone, soundOn, trigAt)) {
                    postAlertNotification(this, title, body, "scheduler_alert", taskId)
                }
                return
            }
            if (envType != "notification") return
            val notif = data.optJSONObject("notification") ?: return
            val kind = notif.optString("kind", "system")
            val title = notif.optString("title", "知明 Logos 通知")
            val body = notif.optString("body", "")
            val payload = notif.optJSONObject("payload")
            if (kind == "scheduler_alert") {
                val taskId = payload?.optString("task_id", "") ?: ""
                val logId = payload?.optString("log_id", "") ?: ""
                val ringtone = payload?.optString("ringtone", "chime") ?: "chime"
                val soundOn = payload?.optBoolean("sound_enabled", true) ?: true
                val trigAt = payload?.optString("triggered_at", "") ?: ""
                if (LogosSchedulerStore.markSeenAndRecordServerAlert(this, taskId, logId, title, body, ringtone, soundOn, trigAt)) {
                    postAlertNotification(this, title, body, "scheduler_alert", taskId)
                }
                return
            }
            val targetId = when (kind) {
                "assistant_done" -> payload?.optString("session_id", "") ?: ""
                "friend_message", "friend_accepted" -> payload?.optString("friend_id", "") ?: ""
                "friend_request" -> payload?.optString("from_user_id", "") ?: ""
                else -> ""
            }
            postAlertNotification(this, title, body, kind, targetId)
        } catch (_: Exception) {
        }
    }
}
