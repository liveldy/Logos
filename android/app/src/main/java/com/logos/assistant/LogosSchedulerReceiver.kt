package com.logos.assistant

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.PowerManager
import androidx.core.content.ContextCompat

class LogosSchedulerReceiver : BroadcastReceiver() {
    companion object {
        const val ACTION_SCHED_ALARM = "com.logos.assistant.ACTION_SCHED_ALARM"
        const val ACTION_RESTART_SERVICE = "com.logos.assistant.ACTION_RESTART_SERVICE"
    }

    override fun onReceive(context: Context, intent: Intent?) {
        if (LogosSchedulerStore.isCompletelyExited(context)) return
        val action = intent?.action ?: ""
        val pending = goAsync()
        Thread({
            var wl: PowerManager.WakeLock? = null
            try {
                val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
                wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Logos:SchedulerAlarm")
                wl.acquire(15_000L)

                if (action == ACTION_SCHED_ALARM) {
                    LogosSchedulerStore.checkAndFireDueTasks(context)
                } else {
                    LogosSchedulerStore.scheduleNextAlarm(context)
                }

                // Keep persistent background service alive after boot / task removal / alarm trigger
                val prefs = context.getSharedPreferences("logos_prefs", Context.MODE_PRIVATE)
                val wantBg = prefs.getBoolean("bg_service_enabled", true) &&
                    (prefs.getString("bg_auth_token", "") ?: "").isNotBlank()
                if (wantBg || LogosSchedulerStore.hasEnabledTasks(context)) {
                    val svcIntent = Intent(context, LogosBackgroundService::class.java).apply {
                        this.action = LogosBackgroundService.ACTION_SYNC
                    }
                    ContextCompat.startForegroundService(context, svcIntent)
                }
            } catch (_: Exception) {
            } finally {
                try {
                    if (wl != null && wl.isHeld) wl.release()
                } catch (_: Exception) {}
                try {
                    pending.finish()
                } catch (_: Exception) {}
            }
        }, "LogosSchedRecv").start()
    }
}
