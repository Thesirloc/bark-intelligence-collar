package com.barkcollar.app

import android.os.SystemClock
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.Semaphore
import java.util.concurrent.TimeUnit

private const val EVERY_MS = 60_000L
private const val ALERT_LIFE_MS = 9 * 60_000L       // an older alert is of no use, and the clip follows anyway

/** Sends a bark alert at once, and waiting clips once a minute. */
class Uploader(private val base: HomeBase, private val store: ClipStore) : Thread("upload") {
    private class Alert(val body: JSONObject, val madeAt: Long)

    @Volatile private var running = true
    private val alerts = ConcurrentLinkedQueue<Alert>()
    private val wake = Semaphore(0)
    private var clockOffset: Long? = null

    fun alert(body: JSONObject) {
        alerts += Alert(body, SystemClock.elapsedRealtime())
        wake.release()
    }

    /** Tries to send everything one last time, then stops. */
    fun finish() {
        running = false
        wake.release()
        join(30_000)
    }

    override fun run() {
        var nextRound = 0L
        while (running) {
            if (SystemClock.elapsedRealtime() >= nextRound) {
                nextRound = SystemClock.elapsedRealtime() + EVERY_MS
                attempt { fullRound() }
            } else {
                attempt { sendAlerts() }
            }
            wake.tryAcquire(maxOf(0, nextRound - SystemClock.elapsedRealtime()), TimeUnit.MILLISECONDS)
            wake.drainPermits()
        }
        attempt { fullRound() }
    }

    private fun attempt(work: () -> Unit) {
        try {
            work()
        } catch (e: BaseException) {
            Status.base = e.message!!
        } catch (e: IOException) {
            Status.base = "No answer from the laptop. Clips are kept on the phone."
        }
    }

    private fun fullRound() {
        val offset = base.clockOffsetMs()
        clockOffset = offset
        var refused = 0
        for (clip in store.waiting()) {
            sendAlerts()                    // a new bark should not wait behind a long queue of clips
            try {
                if (base.sendClip(JSONObject(clip.details).put("clock_offset_ms", offset), clip.sound)) store.markSent(clip)
            } catch (e: RefusedException) {
                if (e.code == 401) throw e
                refused++                   // keep this clip, and carry on with the others
            }
        }
        sendAlerts()
        Status.base = if (refused == 0) "Connected" else "The laptop refused $refused clips. They are kept on the phone."
    }

    private fun sendAlerts() {
        while (true) {
            val alert = alerts.peek() ?: return
            if (SystemClock.elapsedRealtime() - alert.madeAt < ALERT_LIFE_MS) {
                base.sendAlert(alert.body.put("clock_offset_ms", clockOffset ?: JSONObject.NULL))
            }
            alerts.remove(alert)
        }
    }
}
