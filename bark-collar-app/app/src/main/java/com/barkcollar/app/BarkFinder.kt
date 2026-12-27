package com.barkcollar.app

import java.util.UUID

private const val WINDOW = 2 * RATE         // the model listens to 2 s at a time
private const val STEP = RATE / 2           // and checks every 0.5 s
private const val AROUND = 10 * RATE        // sound kept before and after a bark
private const val SAME_BARK = RATE * 4 / 10 // two loud points closer than 0.4 s are one bark

class Bark(val position: Long, val score: Float)
class HeardHint(val position: Long, val name: String, val score: Float)

/** Up to 20 s of sound with the first bark in the middle. */
class Clip(val id: String, val start: Long, var end: Long) {
    val barks = mutableListOf<Bark>()
    var hints = listOf<HeardHint>()
    var sound = ShortArray(0)
}

/**
 * Checks the sound buffer every 0.5 s, and cuts a clip around each bark.
 * It is a bark when 2 of the last 3 checks beat the cut-off. A single high score is often a cough or a laugh.
 */
class BarkFinder(
    private val buffer: SoundBuffer,
    private val check: (ShortArray) -> Reading,
    private val cutoff: () -> Float,
    private val onBark: (Clip, Bark) -> Unit,
    private val onClip: (Clip) -> Unit
) : Thread("detector") {
    @Volatile private var running = true
    private var open: Clip? = null
    private var lastBark = -1L
    private val lastScores = floatArrayOf(0f, 0f, 0f)
    private val hints = ArrayDeque<HeardHint>()

    /** Stops, and saves a clip that is still open with the sound there is so far. */
    fun finish() {
        running = false
        join(5000)
    }

    override fun run() {
        var next = WINDOW.toLong()
        while (running) {
            if (!buffer.waitFor(next)) continue
            if (buffer.end - next > WINDOW) {       // the phone is too slow, so jump to the newest sound
                Status.skippedChecks += ((buffer.end - next) / STEP).toInt()
                next = buffer.end
            }
            step(next)
            next += STEP
        }
        open?.let { close(it, buffer.end) }
    }

    private fun step(now: Long) {
        val sound = buffer.read(now - WINDOW, now)
        val began = System.nanoTime()
        val reading = check(sound)
        val ms = (System.nanoTime() - began) / 1e6f
        Status.modelMs = if (Status.modelMs == 0f) ms else Status.modelMs * 0.95f + ms * 0.05f
        lastScores[0] = lastScores[1]
        lastScores[1] = lastScores[2]
        lastScores[2] = reading.bark
        val score = lastScores.sorted()[1]          // the second best of three
        Status.score = score

        reading.hints.forEach { hints += HeardHint(now - WINDOW / 2, it.name, it.score) }
        while (hints.isNotEmpty() && hints.first().position < now - 3 * AROUND) hints.removeFirst()

        if (minOf(score, reading.bark) > cutoff()) {
            val at = now - WINDOW + loudestPoint(sound)
            if (lastBark < 0 || at - lastBark > SAME_BARK) {
                lastBark = at
                open?.let { if (at >= it.end) close(it, it.end) }
                val clip = open ?: Clip(UUID.randomUUID().toString(), maxOf(at - AROUND, 0), at + AROUND)
                open = clip
                Bark(at, score).let { clip.barks += it; onBark(clip, it) }
            }
        }
        open?.let { if (now >= it.end) close(it, it.end) }
    }

    private fun close(clip: Clip, end: Long) {
        open = null
        clip.end = minOf(clip.end, end)
        if (buffer.oldest() >= clip.barks.first().position) {      // the phone froze for over 20 s, so the bark is gone
            Status.problem = "The phone was too slow, so a clip was lost."
            return
        }
        clip.sound = buffer.read(clip.start, clip.end)
        clip.hints = hints.filter { it.position in clip.start..clip.end }
            .groupBy { it.name }.map { (_, same) -> same.maxBy { it.score } }.sortedBy { it.position }
        onClip(clip)
    }

    /** The middle of the loudest 0.1 s. */
    private fun loudestPoint(sound: ShortArray): Int {
        val size = RATE / 10
        return (0..sound.size - size step size / 4).maxBy { from ->
            (from until from + size).sumOf { sound[it].toLong() * sound[it] }
        } + size / 2
    }
}
