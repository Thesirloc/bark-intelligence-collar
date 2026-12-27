package com.barkcollar.app

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.location.Location
import android.os.BatteryManager
import java.io.File
import java.time.Instant
import java.util.Locale

class Battery(val percent: Int, val chargeMah: Int, val temperature: Float, val charging: Boolean)

/** CSV files for the test report. They stay on the phone until you copy them off with adb. */
class TestLog(private val context: Context) {
    private val folder = File(context.getExternalFilesDir(null), "test-log").apply { mkdirs() }

    fun battery(): Battery {
        val now = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val charge = context.getSystemService(BatteryManager::class.java).getIntProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER)
        return Battery(
            percent = (now?.getIntExtra(BatteryManager.EXTRA_LEVEL, 0) ?: 0) * 100 / (now?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100),
            chargeMah = charge / 1000,
            temperature = (now?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) ?: 0) / 10f,
            charging = (now?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0) != 0
        )
    }

    fun minute(battery: Battery) = add(
        "battery.csv", "time,percent,charge_mah,temperature_c,charging,state,clips_found,clips_waiting,clips_sent,model_ms,skipped_checks",
        battery.percent, battery.chargeMah, battery.temperature, battery.charging, Status.state,
        Status.found, Status.waiting, Status.sent, "%.1f".format(Locale.ROOT, Status.modelMs), Status.skippedChecks
    )

    fun location(fix: Location) = add(
        "route.csv", "time,lat,lon,accuracy_m,speed_mps", fix.latitude, fix.longitude, fix.accuracy, fix.speed, time = fix.time
    )

    fun bark(time: Long, clipId: String, score: Float, motion: String, place: String, fix: Location?) = add(
        "barks.csv", "time,clip_id,score,motion,place,lat,lon,accuracy_m",
        clipId, score, motion, place, fix?.latitude ?: "", fix?.longitude ?: "", fix?.accuracy ?: "", time = time
    )

    @Synchronized
    private fun add(name: String, header: String, vararg values: Any, time: Long = System.currentTimeMillis()) {
        val file = File(folder, name)
        if (!file.exists()) file.writeText(header + "\n")
        file.appendText("${Instant.ofEpochMilli(time)},${values.joinToString(",")}\n")
    }
}
