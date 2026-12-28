package com.barkcollar.app

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.database.SQLException
import android.location.LocationManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.time.Instant
import java.time.LocalTime
import java.time.temporal.ChronoUnit
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

private const val TOO_HOT = 45f         // °C at the battery
private const val COOL_AGAIN = 42f

/** Keeps listening with the screen off. It owns every other part. */
class BarkService : Service() {
    private val worker = Executors.newSingleThreadScheduledExecutor()      // starts, stops and the minute check
    private lateinit var settings: Settings
    private lateinit var store: ClipStore
    private lateinit var log: TestLog
    private lateinit var wifi: WifiLink
    private lateinit var uploader: Uploader
    private lateinit var wakeLock: PowerManager.WakeLock
    private val layer by lazy { BarkLayer.load(assets) }
    private val detector = lazy { BarkDetector(assets, layer) }
    private var listening: Listening? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when {
            // Android closed the app and is bringing it back. The microphone may only start from the screen.
            intent == null -> {
                notifications().notify(2, notification("problems", "Listening has stopped", "Tap to open the app and start again."))
                stopSelf()
            }
            intent.action == STOP -> if (Status.running) work { shutDown() } else stopSelf()
            !Status.running -> begin()
        }
        return START_STICKY
    }

    @SuppressLint("WakelockTimeout")        // it must listen until the user presses Stop
    private fun begin() {
        try {
            startForeground(
                1, notification("listening", "Starting", ""),
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE or ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
            )
        } catch (e: RuntimeException) {
            Log.e(TAG, "Could not start", e)
            Status.problem = "Android did not let the app listen in the background. Check the microphone and location permissions."
            return stopSelf()
        }
        Status.running = true
        Status.state = "Starting"
        Status.problem = if (getSystemService(LocationManager::class.java).isLocationEnabled) null
            else "Location is off on this phone, so clips will have no GPS."
        Status.skippedChecks = 0
        settings = Settings(this)
        store = ClipStore(this)
        log = TestLog(this)
        wifi = WifiLink(this)
        uploader = Uploader(HomeBase(settings, wifi), store)
        wakeLock = getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "barkcollar:listening")
        wakeLock.acquire()
        notifications().cancel(2)
        work {
            store.tidy()
            uploader.start()
            startListening()
        }
        worker.scheduleWithFixedDelay({ guard { everyMinute() } }, 1, 60, TimeUnit.SECONDS)
    }

    private fun shutDown() {
        Status.state = "Stopping and sending the last clips"
        updateNotification()
        stopListening()
        uploader.finish()
        guard { log.minute(log.battery()) }
        if (detector.isInitialized()) detector.value.close()
        wifi.close()
        store.close()
        wakeLock.release()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        worker.shutdown()
        Status.running = false
        Status.state = "Stopped"
        Status.score = 0f
    }

    private fun startListening() {
        listening = Listening().apply { start() }
        Status.state = "Listening"
        updateNotification()
    }

    private fun stopListening() {
        listening?.stop()
        listening = null
        Status.score = 0f
    }

    private fun everyMinute() {
        val battery = log.battery()
        if (battery.temperature >= TOO_HOT && listening != null) {
            stopListening()
            Status.state = "Paused, the phone is too hot (${battery.temperature} °C)"
        } else if (battery.temperature <= COOL_AGAIN && listening == null) {
            startListening()
        }
        log.minute(battery)
        updateNotification()
    }

    /** The microphone failed. Try again shortly, because another app may only need it for a moment. */
    private fun microphoneFailed(reason: String) {
        Status.problem = "$reason. Trying again."
        worker.schedule({
            guard {
                if (listening != null) {
                    stopListening()
                    startListening()
                    Status.problem = null
                }
            }
        }, 3, TimeUnit.SECONDS)
    }

    /** One stretch of listening, from start to stop or pause. */
    private inner class Listening {
        private val buffer = SoundBuffer()
        private val audio = AudioLoop(buffer, ::microphoneFailed)
        private val sensors = SensorLog(this@BarkService) { log.location(it) }
        private val finder = BarkFinder(buffer, detector.value::check, { settings.cutoff ?: layer.cutoff }, ::barkHeard, ::save)

        fun start() {
            sensors.start()
            audio.start()
            finder.start()
        }

        fun stop() {
            finder.finish()         // first, because it may still save a clip that needs the other two
            audio.finish()
            sensors.stop()
        }

        /** Tells the laptop at once. Later, home sound and CCTV can use this moment to save the same 20 s. */
        private fun barkHeard(clip: Clip, bark: Bark) {
            Status.lastBark = "${LocalTime.now().truncatedTo(ChronoUnit.SECONDS)}, score ${"%.2f".format(bark.score)}"
            if (clip.barks.size > 1) return
            uploader.alert(
                JSONObject().put("clip_id", clip.id).put("device_id", settings.deviceId)
                    .put("barked_at", utc(bark.position).toString()).put("score", round(bark.score))
            )
        }

        private fun save(clip: Clip) {
            val startNs = buffer.bootNs(clip.start)
            val endNs = buffer.bootNs(clip.end)
            fun ms(position: Long) = (position - clip.start) * 1000 / RATE
            val place = if (Status.atHome) "home" else "away"
            val motions = clip.barks.map { sensors.motion(buffer.bootNs(it.position)) }
            val details = JSONObject()
                .put("clip_id", clip.id)
                .put("device_id", settings.deviceId)
                .put("started_at", utc(clip.start).toString())
                .put("duration_ms", ms(clip.end))
                .put("place", place)
                .put("barks", JSONArray(clip.barks.zip(motions) { bark, motion ->
                    JSONObject().put("t_ms", ms(bark.position)).put("score", round(bark.score)).put("motion", motion)
                }))
                .put("sound_hints", JSONArray(clip.hints.map {
                    JSONObject().put("t_ms", ms(it.position)).put("name", it.name).put("score", round(it.score))
                }))
                .put("gps", sensors.gpsJson(startNs, endNs))
                .put("gyro", sensors.gyroJson(startNs, endNs))
                .put("accel", sensors.accelJson(startNs, endNs))
            try {
                store.add(clip.id, utc(clip.barks.first().position).toEpochMilli(), details.toString(), clip.sound)
                clip.barks.zip(motions).forEach { (bark, motion) ->
                    log.bark(utc(bark.position).toEpochMilli(), clip.id, bark.score, motion, place, sensors.fixAt(buffer.bootNs(bark.position)))
                }
            } catch (e: IOException) {
                Status.problem = e.message
            } catch (e: SQLException) {
                Status.problem = "A clip could not be saved: ${e.message}"
            }
            updateNotification()
        }

        private fun utc(position: Long): Instant {
            val ageMs = (SystemClock.elapsedRealtimeNanos() - buffer.bootNs(position)) / 1_000_000
            return Instant.ofEpochMilli(System.currentTimeMillis() - ageMs)
        }

        private fun round(score: Float) = Math.round(score * 1000) / 1000.0
    }

    private fun work(task: () -> Unit) = worker.execute { guard(task) }

    /** A worker thread hides errors, so show them on the screen instead. */
    private fun guard(task: () -> Unit) {
        try {
            task()
        } catch (e: Exception) {
            Log.e(TAG, "Problem", e)
            Status.problem = "Something went wrong: ${e.message}"
        }
    }

    private fun notifications() = getSystemService(NotificationManager::class.java)

    private fun updateNotification() =
        notifications().notify(1, notification("listening", Status.state, "${Status.found} clips found, ${Status.waiting} waiting to send"))

    private fun notification(channel: String, title: String, text: String): Notification {
        val quiet = channel == "listening"
        notifications().createNotificationChannel(
            NotificationChannel(
                channel, if (quiet) "Listening" else "Problems",
                if (quiet) NotificationManager.IMPORTANCE_LOW else NotificationManager.IMPORTANCE_DEFAULT
            )
        )
        val openApp = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        return Notification.Builder(this, channel).setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title).setContentText(text).setContentIntent(openApp)
            .setOngoing(quiet).setAutoCancel(!quiet)
            .showAtOnce().build()
    }

    private fun Notification.Builder.showAtOnce() = apply {
        if (Build.VERSION.SDK_INT >= 31) setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
    }

    companion object {
        private const val TAG = "BarkCollar"
        private const val STOP = "stop"
        fun start(context: Context) { context.startForegroundService(Intent(context, BarkService::class.java).setAction("start")) }
        fun stop(context: Context) { context.startService(Intent(context, BarkService::class.java).setAction(STOP)) }
    }
}
