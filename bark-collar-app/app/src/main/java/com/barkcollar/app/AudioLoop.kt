package com.barkcollar.app

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.AudioTimestamp
import android.media.MediaRecorder
import android.os.Process
import android.os.SystemClock

/** Reads the microphone into the sound buffer until stopped. */
class AudioLoop(private val buffer: SoundBuffer, private val onFailure: (String) -> Unit) : Thread("audio") {
    @Volatile private var running = true

    fun finish() {
        running = false
        join(2000)
    }

    @SuppressLint("MissingPermission")      // the screen asks for the microphone before the service starts
    override fun run() {
        Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO)
        val fourSeconds = RATE * 2 * 4      // room for a slow moment without losing sound
        val recorder = AudioRecord(
            MediaRecorder.AudioSource.VOICE_RECOGNITION,    // the mic without automatic volume changes
            RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, fourSeconds
        )
        try {
            check(recorder.state == AudioRecord.STATE_INITIALIZED) { "The microphone could not be opened" }
            recorder.startRecording()
            check(recorder.recordingState == AudioRecord.RECORDSTATE_RECORDING) { "Another app is using the microphone" }
            val block = ShortArray(RATE / 10)
            var silentBlocks = 0
            while (running) {
                val count = recorder.read(block, 0, block.size)
                check(count >= 0) { "The microphone stopped (error $count)" }
                buffer.write(block, count)
                updateClock(recorder)
                silentBlocks = if ((0 until count).all { block[it].toInt() == 0 }) silentBlocks + 1 else 0
                if (silentBlocks == 30) Status.problem = SILENT
                if (silentBlocks == 0 && Status.problem == SILENT) Status.problem = null
            }
        } catch (e: IllegalStateException) {
            if (running) onFailure(e.message ?: "The microphone stopped")
        } finally {
            recorder.release()
        }
    }

    /** Uses the audio system's own time for each sample, or the time now if that looks wrong. */
    private fun updateClock(recorder: AudioRecord) {
        val now = SystemClock.elapsedRealtimeNanos()
        val time = AudioTimestamp()
        if (recorder.getTimestamp(time, AudioTimestamp.TIMEBASE_BOOTTIME) == AudioRecord.SUCCESS) {
            val endNs = time.nanoTime + (buffer.end - time.framePosition) * 1_000_000_000L / RATE
            if (endNs in now - 5_000_000_000L..now + 500_000_000L) return buffer.setClock(buffer.end, endNs)
        }
        buffer.setClock(buffer.end, now)
    }

    private companion object {
        const val SILENT = "No sound is coming from the microphone. Another app may be using it, or it may be blocked."
    }
}
