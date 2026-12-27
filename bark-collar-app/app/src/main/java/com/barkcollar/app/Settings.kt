package com.barkcollar.app

import android.content.Context
import java.util.UUID

/** What the user typed on the screen, plus this phone's own ID. */
class Settings(context: Context) {
    private val prefs = context.getSharedPreferences("settings", Context.MODE_PRIVATE)

    var address: String
        get() = prefs.getString("address", "")!!
        set(value) = prefs.edit().putString("address", value.trim()).apply()

    var pairingCode: String
        get() = prefs.getString("pairing_code", "")!!
        set(value) = prefs.edit().putString("pairing_code", value.trim()).apply()

    /** The score a sound must beat to count as a bark. Null means use the value that came with the model. */
    var cutoff: Float?
        get() = if (prefs.contains("cutoff")) prefs.getFloat("cutoff", 0f) else null
        set(value) = prefs.edit().apply { if (value == null) remove("cutoff") else putFloat("cutoff", value) }.apply()

    val deviceId: String
        get() = prefs.getString("device_id", null) ?: "phone-${UUID.randomUUID().toString().take(8)}"
            .also { prefs.edit().putString("device_id", it).apply() }
}
