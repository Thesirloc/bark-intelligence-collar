package com.barkcollar.app

import android.annotation.SuppressLint
import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.math.sqrt

private const val KEEP_NS = 40_000_000_000L     // 40 s, a little more than the sound buffer
private const val FRESH_NS = 30_000_000_000L    // an older GPS fix may be from somewhere else

/** The last 40 s of motion and GPS, on the same clock as the sound. */
class SensorLog(context: Context, private val onLocation: (Location) -> Unit) {
    private class Sample(val ns: Long, val x: Float, val y: Float, val z: Float) {
        val size get() = sqrt(x * x + y * y + z * z)
    }

    private val sensors = context.getSystemService(SensorManager::class.java)
    private val locations = context.getSystemService(LocationManager::class.java)
    private val thread = HandlerThread("sensors")
    private val accel = Track(Sensor.TYPE_ACCELEROMETER)
    private val gyro = Track(Sensor.TYPE_GYROSCOPE)
    private val fixes = ArrayDeque<Location>()

    @SuppressLint("MissingPermission")          // the screen asks for location before the service starts
    fun start() {
        thread.start()
        val handler = Handler(thread.looper)
        for (track in listOf(accel, gyro)) {
            sensors.getDefaultSensor(track.type)?.let { sensors.registerListener(track, it, 20_000, handler) }
        }
        if (LocationManager.GPS_PROVIDER in locations.allProviders) {
            locations.requestLocationUpdates(LocationManager.GPS_PROVIDER, 5000, 0f, gps, thread.looper)
        }
    }

    fun stop() {
        sensors.unregisterListener(accel)
        sensors.unregisterListener(gyro)
        locations.removeUpdates(gps)
        thread.quitSafely()
    }

    fun gyroJson(startNs: Long, endNs: Long) = gyro.json(startNs, endNs)
    fun accelJson(startNs: Long, endNs: Long) = accel.json(startNs, endNs)

    /** GPS fixes during the clip, plus one from up to 30 s before it. t_ms is negative for that one. */
    fun gpsJson(startNs: Long, endNs: Long): JSONArray = synchronized(fixes) {
        val before = fixes.lastOrNull { it.elapsedRealtimeNanos in startNs - FRESH_NS until startNs }
        val during = fixes.filter { it.elapsedRealtimeNanos in startNs..endNs }
        JSONArray((listOfNotNull(before) + during).map {
            JSONObject().put("t_ms", (it.elapsedRealtimeNanos - startNs) / 1_000_000)
                .put("lat", it.latitude).put("lon", it.longitude)
                .put("accuracy_m", (it.accuracy * 10).roundToInt() / 10.0)
        })
    }

    /** The fix closest to a moment, or null if none is within 30 s. */
    fun fixAt(atNs: Long): Location? = synchronized(fixes) {
        fixes.minByOrNull { abs(it.elapsedRealtimeNanos - atNs) }?.takeIf { abs(it.elapsedRealtimeNanos - atNs) <= FRESH_NS }
    }

    /**
     * What the dog was doing in the 2 s before and after a moment.
     * The limits are starting guesses. Tune them with recordings from the real collar position.
     */
    fun motion(atNs: Long): String {
        val push = accel.sizes(atNs - 2_000_000_000L, atNs + 2_000_000_000L)
        val turn = gyro.sizes(atNs - 2_000_000_000L, atNs + 2_000_000_000L)
        if (push.size < 10) return "unknown"
        val mean = push.average()
        val shake = sqrt(push.sumOf { (it - mean) * (it - mean) } / push.size)      // m/s²
        val spin = if (turn.isEmpty()) 0.0 else sqrt(turn.sumOf { (it * it).toDouble() } / turn.size)   // rad/s
        return when {
            spin > 6 -> "shaking"
            shake > 4 -> "running"
            shake > 0.6 -> "walking"
            else -> "resting"
        }
    }

    private inner class Track(val type: Int) : SensorEventListener {
        private val samples = ArrayDeque<Sample>()
        private var fix: Long? = null       // some phones stamp motion with a different clock

        override fun onSensorChanged(event: SensorEvent) {
            val now = SystemClock.elapsedRealtimeNanos()
            val shift = fix ?: (if (abs(now - event.timestamp) > 1_000_000_000L) now - event.timestamp else 0L).also { fix = it }
            val ns = event.timestamp + shift
            synchronized(samples) {
                if (samples.isNotEmpty() && ns - samples.last().ns < 15_000_000L) return    // keep about 50 a second
                samples += Sample(ns, event.values[0], event.values[1], event.values[2])
                while (samples.first().ns < ns - KEEP_NS) samples.removeFirst()
            }
        }

        override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

        fun sizes(startNs: Long, endNs: Long) = synchronized(samples) { samples.filter { it.ns in startNs..endNs }.map { it.size } }

        fun json(startNs: Long, endNs: Long): JSONObject {
            val part = synchronized(samples) { samples.filter { it.ns in startNs..endNs } }
            fun list(value: (Sample) -> Float) = JSONArray(part.map { (value(it) * 1000).roundToInt() / 1000.0 })
            return JSONObject().put("t_ms", JSONArray(part.map { (it.ns - startNs) / 1_000_000 }))
                .put("x", list { it.x }).put("y", list { it.y }).put("z", list { it.z })
        }
    }

    /** Android 10 needs all four functions written out, or it crashes when GPS is switched off. */
    private val gps = object : LocationListener {
        override fun onLocationChanged(location: Location) {
            synchronized(fixes) {
                fixes += location
                while (fixes.size > 100) fixes.removeFirst()
            }
            onLocation(location)
        }
        override fun onProviderEnabled(provider: String) {}
        override fun onProviderDisabled(provider: String) {}
        @Suppress("OVERRIDE_DEPRECATION")
        override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
    }
}
