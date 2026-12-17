package com.logos.assistant

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.min
import kotlin.math.sin

object LogosSchedulerStore {
    private const val PREFS_NAME = "logos_scheduler_prefs"
    private const val KEY_TASKS = "tasks_json"
    private const val KEY_LOGS = "logs_json"
    private const val KEY_SERVER_URL = "server_url"
    private const val KEY_AUTH_TOKEN = "auth_token"
    private const val KEY_EXITED = "completely_exited"
    private const val KEY_SEEN_OCC = "seen_occ_keys"
    private const val ALARM_REQ_CODE = 4201

    private val lock = Any()

    fun isCompletelyExited(ctx: Context): Boolean {
        val prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getBoolean(KEY_EXITED, false)
    }

    fun setCompletelyExited(ctx: Context, exited: Boolean) {
        val prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putBoolean(KEY_EXITED, exited).apply()
    }

    fun hasEnabledTasks(ctx: Context): Boolean {
        val tasks = loadTasks(ctx)
        for (i in 0 until tasks.length()) {
            val t = tasks.optJSONObject(i) ?: continue
            if (t.optBoolean("enabled", false)) return true
        }
        return false
    }

    fun saveSyncPayload(ctx: Context, tasksJson: String, serverUrl: String, authToken: String, stoppedFlag: Boolean) {
        synchronized(lock) {
            val prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val safeTasks = if (tasksJson.isBlank()) "[]" else tasksJson
            prefs.edit()
                .putString(KEY_TASKS, safeTasks)
                .putString(KEY_SERVER_URL, serverUrl.trim().trimEnd('/'))
                .putString(KEY_AUTH_TOKEN, authToken.trim())
                .putBoolean(KEY_EXITED, stoppedFlag)
                .apply()
        }
        if (stoppedFlag) {
            cancelAllAlarms(ctx)
        } else {
            scheduleNextAlarm(ctx)
        }
    }

    fun loadTasks(ctx: Context): JSONArray {
        synchronized(lock) {
            val raw = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getString(KEY_TASKS, "[]") ?: "[]"
            return try {
                JSONArray(raw)
            } catch (_: Exception) {
                JSONArray()
            }
        }
    }

    fun getLogsJson(ctx: Context): String {
        synchronized(lock) {
            return ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getString(KEY_LOGS, "[]") ?: "[]"
        }
    }

    fun appendLog(ctx: Context, entry: JSONObject) {
        synchronized(lock) {
            val prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val prev = try {
                JSONArray(prefs.getString(KEY_LOGS, "[]") ?: "[]")
            } catch (_: Exception) {
                JSONArray()
            }
            val occ = entry.optString("occurrence_key", "")
            val out = JSONArray()
            out.put(entry)
            for (i in 0 until min(149, prev.length())) {
                val item = prev.optJSONObject(i) ?: continue
                if (occ.isNotEmpty() && item.optString("occurrence_key", "") == occ) continue
                out.put(item)
            }
            prefs.edit().putString(KEY_LOGS, out.toString()).apply()
        }
    }

    private fun markOccSeen(ctx: Context, occKey: String): Boolean {
        if (occKey.isBlank()) return true
        synchronized(lock) {
            val prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val raw = prefs.getString(KEY_SEEN_OCC, "") ?: ""
            val items = raw.split('\n').filter { it.isNotBlank() }.toMutableList()
            if (items.contains(occKey)) return false
            items.add(0, occKey)
            val trimmed = items.take(200).joinToString("\n")
            prefs.edit().putString(KEY_SEEN_OCC, trimmed).apply()
            return true
        }
    }

    fun markSeenAndRecordServerAlert(
        ctx: Context,
        taskId: String,
        logId: String,
        title: String,
        body: String,
        ringtone: String,
        soundEnabled: Boolean,
        triggeredAt: String,
    ): Boolean {
        val occKey = if (logId.isNotBlank()) "sse:$logId" else ""
        if (occKey.isNotEmpty() && !markOccSeen(ctx, occKey)) return false
        appendLog(
            ctx,
            JSONObject().apply {
                put("id", logId.ifBlank { "alog_${System.currentTimeMillis()}" })
                put("task_id", taskId)
                put("task_title", title)
                put("trigger_source", "server_sse")
                put("occurrence_key", occKey)
                put("status", "success")
                put("summary", body)
                put("output_text", "")
                put("error_text", "")
                put("duration_ms", 0)
                put("executed_by", "android_bg")
                put("triggered_at", triggeredAt.ifBlank { formatIsoUtc(System.currentTimeMillis()) })
                put("finished_at", formatIsoUtc(System.currentTimeMillis()))
            },
        )
        if (soundEnabled && ringtone != "silent") {
            playRingtoneSound(ctx, ringtone)
        }
        return true
    }

    fun scheduleNextAlarm(ctx: Context) {
        if (isCompletelyExited(ctx)) {
            cancelAllAlarms(ctx)
            return
        }
        val tasks = loadTasks(ctx)
        var earliestMs = Long.MAX_VALUE
        var earliestId = ""
        val nowMs = System.currentTimeMillis()
        for (i in 0 until tasks.length()) {
            val t = tasks.optJSONObject(i) ?: continue
            if (!t.optBoolean("enabled", false)) continue
            if (t.optString("trigger_type", "time") == "event") continue
            val ms = parseIsoMillis(t.optString("next_run_at", ""))
            if (ms > 0L && ms < earliestMs) {
                earliestMs = ms
                earliestId = t.optString("id", "")
            }
        }
        val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(ctx, LogosSchedulerReceiver::class.java).apply {
            action = LogosSchedulerReceiver.ACTION_SCHED_ALARM
            putExtra("task_id", earliestId)
        }
        val pi = PendingIntent.getBroadcast(
            ctx,
            ALARM_REQ_CODE,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        if (earliestMs == Long.MAX_VALUE) {
            am.cancel(pi)
            return
        }
        val fireAt = maxOf(earliestMs, nowMs + 1000L)
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, fireAt, pi)
            } else {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, fireAt, pi)
            }
        } catch (_: SecurityException) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, fireAt, pi)
        }
    }

    fun cancelAllAlarms(ctx: Context) {
        try {
            val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val intent = Intent(ctx, LogosSchedulerReceiver::class.java).apply {
                action = LogosSchedulerReceiver.ACTION_SCHED_ALARM
            }
            val pi = PendingIntent.getBroadcast(
                ctx,
                ALARM_REQ_CODE,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            am.cancel(pi)
        } catch (_: Exception) {
        }
    }

    fun checkAndFireDueTasks(ctx: Context) {
        if (isCompletelyExited(ctx)) return
        val prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val serverUrl = (prefs.getString(KEY_SERVER_URL, "") ?: "").trim().trimEnd('/')
        val token = (prefs.getString(KEY_AUTH_TOKEN, "") ?: "").trim()

        val dueList = mutableListOf<JSONObject>()
        var updated = false
        val nowMs = System.currentTimeMillis()
        synchronized(lock) {
            val tasks = try {
                JSONArray(prefs.getString(KEY_TASKS, "[]") ?: "[]")
            } catch (_: Exception) {
                JSONArray()
            }
            for (i in 0 until tasks.length()) {
                val t = tasks.optJSONObject(i) ?: continue
                if (!t.optBoolean("enabled", false)) continue
                if (t.optString("trigger_type", "time") == "event") continue
                val nextIso = t.optString("next_run_at", "")
                val dueMs = parseIsoMillis(nextIso)
                if (dueMs <= 0L || dueMs > nowMs) continue

                val copy = JSONObject(t.toString())
                copy.put("_due_iso", nextIso)
                dueList.add(copy)

                val mode = t.optString("schedule_mode", "daily")
                if (mode == "once") {
                    t.put("enabled", false)
                    t.put("next_run_at", "")
                } else {
                    t.put("next_run_at", computeNextIso(t, nowMs))
                }
                updated = true
            }
            if (updated) {
                prefs.edit().putString(KEY_TASKS, tasks.toString()).apply()
            }
        }

        for (t in dueList) {
            val taskId = t.optString("id", "")
            val occKey = "$taskId@${t.optString("_due_iso", "")}"
            if (!markOccSeen(ctx, occKey)) continue

            val title = t.optString("notify_title", "").ifBlank { t.optString("title", "定时任务") }
            val body = t.optString("notify_body", "").ifBlank { t.optString("description", "定时任务到达设定时间") }
            val notifyOn = t.optBoolean("notify_enabled", true)
            val soundOn = t.optBoolean("sound_enabled", true)
            val ringtone = t.optString("ringtone", "chime")

            val shouldFire = if (serverUrl.isNotEmpty() && token.isNotEmpty()) {
                claimOnServer(serverUrl, token, taskId, occKey, body)
            } else {
                true
            }
            if (shouldFire && notifyOn) {
                LogosBackgroundService.postAlertNotification(ctx, title, body, "scheduler_alert", taskId)
                if (soundOn && ringtone != "silent") {
                    playRingtoneSound(ctx, ringtone)
                }
                val nowIso = formatIsoUtc(System.currentTimeMillis())
                appendLog(
                    ctx,
                    JSONObject().apply {
                        put("id", "alog_${System.currentTimeMillis()}")
                        put("task_id", taskId)
                        put("task_title", title)
                        put("trigger_source", "time")
                        put("occurrence_key", occKey)
                        put("status", "success")
                        put("summary", body)
                        put("output_text", "")
                        put("error_text", "")
                        put("duration_ms", 0)
                        put("executed_by", "android_alarm")
                        put("triggered_at", nowIso)
                        put("finished_at", nowIso)
                    },
                )
            }
        }
        scheduleNextAlarm(ctx)
    }

    private fun claimOnServer(serverUrl: String, token: String, taskId: String, occKey: String, summary: String): Boolean {
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL("$serverUrl/api/scheduler/claim").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                doOutput = true
                connectTimeout = 6000
                readTimeout = 6000
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
            }
            val payload = JSONObject().apply {
                put("task_id", taskId)
                put("occurrence_key", occKey)
                put("executed_by", "android_alarm")
                put("summary", summary)
                put("status", "success")
            }.toString()
            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { it.write(payload) }
            if (conn.responseCode in 200..299) {
                val resText = conn.inputStream.bufferedReader().use { it.readText() }
                JSONObject(resText).optBoolean("claimed", true)
            } else {
                true
            }
        } catch (_: Exception) {
            true
        } finally {
            try { conn?.disconnect() } catch (_: Exception) {}
        }
    }

    private fun computeNextIso(t: JSONObject, afterMs: Long): String {
        val mode = t.optString("schedule_mode", "daily")
        if (mode == "interval") {
            val mins = maxOf(1, t.optInt("interval_minutes", 60))
            val floored = (afterMs / 60_000L) * 60_000L + mins * 60_000L
            return formatIsoUtc(floored)
        }
        val tzId = t.optString("timezone", "Asia/Shanghai").ifBlank { "Asia/Shanghai" }
        val tz = TimeZone.getTimeZone(tzId)
        val expr = t.optString("cron_expr", "").trim().ifBlank {
            val tod = t.optString("time_of_day", "09:00").split(":")
            val h = tod.getOrNull(0)?.toIntOrNull()?.coerceIn(0, 23) ?: 9
            val m = tod.getOrNull(1)?.toIntOrNull()?.coerceIn(0, 59) ?: 0
            "$m $h * * *"
        }
        val parts = expr.split(Regex("\\s+")).filter { it.isNotBlank() }
        if (parts.size != 5) return formatIsoUtc(afterMs + 86_400_000L)
        val minSet = parseCronField(parts[0], 0, 59)
        val hourSet = parseCronField(parts[1], 0, 23)
        val domSet = parseCronField(parts[2], 1, 31)
        val monSet = parseCronField(parts[3], 1, 12)
        val dowSet = parseCronField(parts[4], 0, 6)

        val cal = Calendar.getInstance(tz).apply {
            timeInMillis = ((afterMs / 60_000L) + 1L) * 60_000L
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        for (step in 0 until 60 * 24 * 60) { // up to 60 days ahead
            val mon = cal.get(Calendar.MONTH) + 1
            val dom = cal.get(Calendar.DAY_OF_MONTH)
            val dow = cal.get(Calendar.DAY_OF_WEEK) - 1 // Sunday = 0
            val hr = cal.get(Calendar.HOUR_OF_DAY)
            val mn = cal.get(Calendar.MINUTE)
            if (mon in monSet && dom in domSet && dow in dowSet && hr in hourSet && mn in minSet) {
                return formatIsoUtc(cal.timeInMillis)
            }
            cal.add(Calendar.MINUTE, 1)
        }
        return ""
    }

    private fun parseCronField(field: String, minVal: Int, maxVal: Int): Set<Int> {
        val out = mutableSetOf<Int>()
        for (segRaw in field.split(',')) {
            val seg = segRaw.trim()
            if (seg.isEmpty()) continue
            val stepParts = seg.split('/')
            val step = stepParts.getOrNull(1)?.toIntOrNull()?.coerceAtLeast(1) ?: 1
            val rangePart = stepParts[0]
            if (rangePart == "*") {
                var v = minVal
                while (v <= maxVal) {
                    out.add(v); v += step
                }
            } else if ('-' in rangePart) {
                val bounds = rangePart.split('-')
                val a = (bounds.getOrNull(0)?.toIntOrNull() ?: minVal).coerceIn(minVal, maxVal)
                val b = (bounds.getOrNull(1)?.toIntOrNull() ?: maxVal).coerceIn(minVal, maxVal)
                var v = a
                while (v <= b) {
                    out.add(v); v += step
                }
            } else {
                val single = rangePart.toIntOrNull()
                if (single != null) {
                    val norm = if (maxVal == 6 && single == 7) 0 else single.coerceIn(minVal, maxVal)
                    out.add(norm)
                }
            }
        }
        if (out.isEmpty()) {
            for (v in minVal..maxVal) out.add(v)
        }
        return out
    }

    private fun parseIsoMillis(iso: String): Long {
        val s = iso.trim()
        if (s.isEmpty()) return 0L
        val formats = listOf(
            "yyyy-MM-dd'T'HH:mm:ss'Z'",
            "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
            "yyyy-MM-dd'T'HH:mm:ssXXX",
            "yyyy-MM-dd'T'HH:mm",
            "yyyy-MM-dd HH:mm",
        )
        for (pat in formats) {
            try {
                val sdf = SimpleDateFormat(pat, Locale.US).apply {
                    if (pat.endsWith("'Z'")) timeZone = TimeZone.getTimeZone("UTC")
                }
                val parsed = sdf.parse(s)
                if (parsed != null) return parsed.time
            } catch (_: Exception) {
            }
        }
        return 0L
    }

    private fun formatIsoUtc(ms: Long): String {
        val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US)
        sdf.timeZone = TimeZone.getTimeZone("UTC")
        return sdf.format(Date(ms))
    }

    private data class ToneNote(val start: Double, val dur: Double, val f0: Double, val f1: Double, val gain: Double)

    fun playRingtoneSound(ctx: Context, ringtone: String) {
        val tone = ringtone.trim().lowercase(Locale.ROOT)
        if (tone == "silent" || tone == "none") return
        Thread({
            try {
                val notes = when (tone) {
                    "bell" -> listOf(
                        ToneNote(0.0, 0.45, 880.0, 880.0, 0.35),
                        ToneNote(0.32, 0.50, 880.0, 880.0, 0.32),
                    )
                    "pulse" -> listOf(
                        ToneNote(0.0, 0.14, 740.0, 740.0, 0.34),
                        ToneNote(0.16, 0.14, 987.77, 987.77, 0.34),
                        ToneNote(0.32, 0.28, 1174.66, 1174.66, 0.36),
                    )
                    "radar" -> listOf(
                        ToneNote(0.0, 0.25, 640.0, 1020.0, 0.34),
                        ToneNote(0.30, 0.26, 640.0, 1020.0, 0.34),
                    )
                    else -> listOf(
                        ToneNote(0.0, 0.28, 523.25, 523.25, 0.30),
                        ToneNote(0.10, 0.30, 659.25, 659.25, 0.30),
                        ToneNote(0.21, 0.32, 783.99, 783.99, 0.32),
                        ToneNote(0.33, 0.46, 1046.5, 1046.5, 0.28),
                    )
                }
                val sr = 22050
                val maxEnd = notes.maxOfOrNull { it.start + it.dur } ?: 0.5
                val totalSamples = ((maxEnd + 0.05) * sr).toInt()
                val pcm = ShortArray(totalSamples)
                for (i in 0 until totalSamples) {
                    val t = i.toDouble() / sr
                    var mix = 0.0
                    for (n in notes) {
                        if (t < n.start || t > n.start + n.dur) continue
                        val rel = t - n.start
                        val frac = rel / n.dur
                        val freq = if (n.f1 != n.f0) n.f0 + (n.f1 - n.f0) * frac else n.f0
                        val env = if (rel < 0.015) rel / 0.015 else exp(-3.5 * frac)
                        mix += sin(2.0 * PI * freq * rel) * env * n.gain
                    }
                    mix = mix.coerceIn(-0.92, 0.92)
                    pcm[i] = (mix * 32760.0).toInt().toShort()
                }
                val track = AudioTrack.Builder()
                    .setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build(),
                    )
                    .setAudioFormat(
                        AudioFormat.Builder()
                            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                            .setSampleRate(sr)
                            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                            .build(),
                    )
                    .setTransferMode(AudioTrack.MODE_STATIC)
                    .setBufferSizeInBytes(pcm.size * 2)
                    .build()
                track.write(pcm, 0, pcm.size)
                track.play()
                Thread.sleep(((maxEnd + 0.1) * 1000).toLong())
                track.stop()
                track.release()
            } catch (_: Exception) {
            }
        }, "LogosRingtone").start()
    }
}
