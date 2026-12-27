package com.barkcollar.app

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.SystemClock
import org.json.JSONException
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.URL

/** A problem with a message written for the user. */
open class BaseException(message: String) : IOException(message)

/** The laptop answered, but said no. */
class RefusedException(val code: Int, message: String) : BaseException(message)

/** Remembers the Wi-Fi link, because Android may prefer mobile data when the Wi-Fi has no internet. */
class WifiLink(context: Context) {
    @Volatile var network: Network? = null
        private set
    private val connectivity = context.getSystemService(ConnectivityManager::class.java)
    private val callback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) { this@WifiLink.network = network }
        override fun onLost(network: Network) { if (this@WifiLink.network == network) this@WifiLink.network = null }
    }

    init {
        val wifi = NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
            .removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET).build()
        connectivity.registerNetworkCallback(wifi, callback)
    }

    fun close() = connectivity.unregisterNetworkCallback(callback)
}

/** The three calls to the laptop. */
class HomeBase(private val settings: Settings, private val wifi: WifiLink) {

    /** Laptop clock minus phone clock, in ms. Uses the fastest of three tries. */
    fun clockOffsetMs(): Long = (1..3).map {
        val asked = System.currentTimeMillis()
        val laptop = call("GET", "/time").getLong("now_ms")
        val answered = System.currentTimeMillis()
        (answered - asked) to laptop - (asked + answered) / 2
    }.minBy { it.first }.second

    fun sendAlert(alert: JSONObject) {
        val body = alert.toString().toByteArray()
        call("POST", "/alerts", "application/json", body.size.toLong()) { it.write(body) }
    }

    /** Returns true only when the laptop says the clip is on its disk. */
    fun sendClip(details: JSONObject, sound: File): Boolean {
        val line = "bark-collar-part"
        val head = ("--$line\r\nContent-Disposition: form-data; name=\"details\"\r\nContent-Type: application/json\r\n\r\n" +
            "$details\r\n--$line\r\nContent-Disposition: form-data; name=\"sound\"; filename=\"${sound.name}\"\r\n" +
            "Content-Type: audio/wav\r\n\r\n").toByteArray()
        val tail = "\r\n--$line--\r\n".toByteArray()
        return call("POST", "/clips", "multipart/form-data; boundary=$line", head.size + sound.length() + tail.size) { out ->
            out.write(head)
            sound.inputStream().use { it.copyTo(out) }
            out.write(tail)
        }.optBoolean("saved")
    }

    private fun call(
        method: String, path: String, type: String? = null, length: Long = 0, write: ((OutputStream) -> Unit)? = null
    ): JSONObject {
        val connection = open(path)
        try {
            connection.requestMethod = method
            connection.connectTimeout = 5000
            connection.readTimeout = 20_000
            connection.setRequestProperty("X-Pairing-Code", settings.pairingCode)
            if (write != null) {
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", type)
                connection.setFixedLengthStreamingMode(length)
                connection.outputStream.use(write)
            }
            val code = connection.responseCode
            if (code == 401) throw RefusedException(code, "The pairing code is wrong")
            if (code !in 200..299) throw RefusedException(code, "The laptop refused it (error $code)")
            Status.lastContact = SystemClock.elapsedRealtime()
            return JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
        } catch (e: JSONException) {
            throw BaseException("Something answered, but it is not the Bark Collar receiver")
        } finally {
            connection.disconnect()
        }
    }

    private fun open(path: String): HttpURLConnection {
        val typed = settings.address.trimEnd('/')
        if (typed.isEmpty()) throw BaseException("Enter the laptop's address first")
        val url = URL((if ("://" in typed) typed else "http://$typed") + path)
        val host = InetAddress.getByName(url.host)
        if (host.isLoopbackAddress) return url.openConnection() as HttpURLConnection      // USB cable
        // Plain HTTP is not encrypted, so it may only go to an address inside the home.
        if (url.protocol != "https" && !host.isSiteLocalAddress) throw BaseException("${url.host} is not an address inside your home")
        return (wifi.network?.openConnection(url) ?: url.openConnection()) as HttpURLConnection
    }
}
