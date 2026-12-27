package com.barkcollar.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.text.Editable
import android.text.TextWatcher
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.ProgressBar
import android.widget.TextView
import java.io.IOException
import kotlin.concurrent.thread

/** The only screen: settings, Start and Stop, and live values. */
class MainActivity : Activity() {
    private lateinit var settings: Settings
    private val main = Handler(Looper.getMainLooper())
    private val modelCutoff by lazy { BarkLayer.load(assets).cutoff }
    private var testing = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.main)
        settings = Settings(this)
        edit(R.id.address).setText(settings.address)
        edit(R.id.pairing).setText(settings.pairingCode)
        edit(R.id.cutoff).setText((settings.cutoff ?: modelCutoff).toString())
        for (id in listOf(R.id.address, R.id.pairing, R.id.cutoff)) edit(id).addTextChangedListener(saver)
        findViewById<Button>(R.id.startStop).setOnClickListener { if (Status.running) BarkService.stop(this) else askThenStart() }
        findViewById<Button>(R.id.test).setOnClickListener { testConnection() }
        if (!Status.running) thread { ClipStore(this).use { it.tidy() } }       // shows the saved counts
    }

    override fun onResume() {
        super.onResume()
        refresh.run()
    }

    override fun onPause() {
        super.onPause()
        main.removeCallbacks(refresh)
    }

    private val refresh = object : Runnable {
        override fun run() {
            show()
            main.postDelayed(this, 250)
        }
    }

    private fun show() {
        text(R.id.state).text = Status.state
        findViewById<Button>(R.id.startStop).apply {
            text = if (Status.running) "Stop" else "Start listening"
            isEnabled = !Status.state.startsWith("Stopping")
        }
        text(R.id.hint).text = if (Status.running) "You can turn the screen off." else "Press Start here each time. Android does not let it start by itself."
        text(R.id.score).text = "%.2f".format(Status.score)
        findViewById<ProgressBar>(R.id.scoreBar).progress = (Status.score * 100).toInt()
        text(R.id.scoreNote).text = buildString {
            append("Counts as a bark above ${"%.2f".format(settings.cutoff ?: modelCutoff)}")
            if (Status.lastBark.isNotEmpty()) append("\nLast bark: ${Status.lastBark}")
            if (Status.modelMs > 0) append("\nEach check takes ${"%.0f".format(Status.modelMs)} ms")
            if (Status.skippedChecks > 0) append(", ${Status.skippedChecks} skipped")
        }
        text(R.id.found).text = Status.found.toString()
        text(R.id.waiting).text = Status.waiting.toString()
        text(R.id.sent).text = Status.sent.toString()
        if (!testing) text(R.id.base).apply { text = Status.base; visibility = if (Status.base.isEmpty()) View.GONE else View.VISIBLE }
        text(R.id.problem).apply { text = Status.problem ?: ""; visibility = if (Status.problem == null) View.GONE else View.VISIBLE }
    }

    private val saver = object : TextWatcher {
        override fun afterTextChanged(text: Editable) = saveSettings()
        override fun beforeTextChanged(text: CharSequence, start: Int, count: Int, after: Int) {}
        override fun onTextChanged(text: CharSequence, start: Int, before: Int, count: Int) {}
    }

    private fun saveSettings() {
        settings.address = edit(R.id.address).text.toString()
        settings.pairingCode = edit(R.id.pairing).text.toString()
        settings.cutoff = edit(R.id.cutoff).text.toString().toFloatOrNull()?.takeIf { it > 0 && it < 1 && it != modelCutoff }
    }

    private fun testConnection() {
        testing = true
        text(R.id.base).apply { visibility = View.VISIBLE; text = "Testing..." }
        thread {
            val wifi = WifiLink(this)
            Thread.sleep(300)           // Android needs a moment to report the Wi-Fi link
            Status.base = try {
                "Connected. The laptop's clock differs by ${HomeBase(settings, wifi).clockOffsetMs()} ms."
            } catch (e: BaseException) {
                e.message!!
            } catch (e: IOException) {
                "No answer from ${settings.address}. Check that the receiver is running, both are on the same Wi-Fi, and Windows Firewall allows it."
            }
            wifi.close()
            testing = false
        }
    }

    private fun askThenStart() {
        val wanted = mutableListOf(
            Manifest.permission.RECORD_AUDIO, Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION
        )
        if (Build.VERSION.SDK_INT >= 33) wanted += Manifest.permission.POST_NOTIFICATIONS
        val missing = wanted.filter { !allowed(it) }
        if (missing.isEmpty()) start() else requestPermissions(missing.toTypedArray(), 1)
    }

    override fun onRequestPermissionsResult(code: Int, permissions: Array<out String>, results: IntArray) {
        if (allowed(Manifest.permission.RECORD_AUDIO) && allowed(Manifest.permission.ACCESS_FINE_LOCATION)) start()
        else Status.problem = "Allow the microphone and precise location in Settings > Apps > Bark Collar > Permissions, then press Start again."
    }

    @SuppressLint("BatteryLife")        // listening with the screen off is the whole point of this app
    private fun start() {
        BarkService.start(this)
        if (!getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(packageName)) {
            startActivity(Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName")))
        }
    }

    private fun allowed(permission: String) = checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED
    private fun text(id: Int) = findViewById<TextView>(id)
    private fun edit(id: Int) = findViewById<EditText>(id)
}
