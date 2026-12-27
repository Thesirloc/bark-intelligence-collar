package com.barkcollar.app

import android.content.res.AssetManager
import com.k2fsa.sherpa.onnx.AudioTagging
import com.k2fsa.sherpa.onnx.AudioTaggingConfig
import com.k2fsa.sherpa.onnx.AudioTaggingModelConfig
import org.json.JSONObject
import kotlin.math.exp
import kotlin.math.ln

/** Our own trained layer: one weight for each of the 527 sounds CED-tiny knows. */
class BarkLayer(json: String) {
    private val file = JSONObject(json)
    val cutoff = file.getDouble("cutoff").toFloat()
    val bias = file.getDouble("bias").toFloat()
    val weights = file.getJSONArray("weights").let { list -> FloatArray(list.length()) { list.getDouble(it).toFloat() } }

    companion object {
        fun load(assets: AssetManager) = BarkLayer(assets.open("bark_layer.json").bufferedReader().use { it.readText() })
    }
}

/** A sound other than a bark that may explain it, such as a knock. */
class Hint(val name: String, val score: Float)

class Reading(val bark: Float, val hints: List<Hint>)

/** Gives 2 s of sound a bark score from 0 to 1. */
class BarkDetector(assets: AssetManager?, private val layer: BarkLayer, folder: String = "ced-tiny") {
    private val model = AudioTagging(
        assets,
        AudioTaggingConfig(
            model = AudioTaggingModelConfig(ced = "$folder/model.int8.onnx"),
            labels = "$folder/class_labels_indices.csv",
            topK = layer.weights.size               // return every score, not just the best few
        )
    )

    fun check(sound: ShortArray): Reading {
        val stream = model.createStream()
        try {
            stream.acceptWaveform(FloatArray(sound.size) { sound[it] / 32768f }, RATE)
            var sum = layer.bias
            val hints = mutableListOf<Hint>()
            for (event in model.compute(stream)) {
                val p = event.prob.coerceIn(1e-6f, 1 - 1e-6f)
                sum += layer.weights[event.index] * ln(p / (1 - p))
                if (event.prob >= 0.3f) HINTS[event.index]?.let { hints += Hint(it, event.prob) }
            }
            return Reading(1 / (1 + exp(-sum)), hints)
        } finally {
            stream.release()
        }
    }

    fun close() = model.release()

    private companion object {
        /** Numbers are rows in class_labels_indices.csv. */
        val HINTS = mapOf(
            0 to "Speech", 3 to "Child speaking", 8 to "Shout", 13 to "Children shouting", 16 to "Laughter",
            47 to "Cough", 81 to "Cat", 300 to "Vehicle", 326 to "Motorcycle", 354 to "Door", 355 to "Doorbell",
            356 to "Doorbell", 358 to "Door slam", 359 to "Knock", 377 to "Vacuum cleaner", 388 to "Alarm",
            389 to "Phone", 390 to "Phone", 396 to "Siren", 432 to "Fireworks", 524 to "TV"
        )
    }
}
