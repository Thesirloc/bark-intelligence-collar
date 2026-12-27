package com.barkcollar.app

const val RATE = 16_000                     // samples per second
private const val NS_PER_SAMPLE = 62_500L   // 1 second / 16,000

/**
 * The last 30 s of sound, kept in memory only.
 * A position is the number of samples since listening started.
 */
class SoundBuffer(seconds: Int = 30) {
    private val data = ShortArray(seconds * RATE)
    private val lock = Object()
    private var clockPosition = 0L
    private var clockNs = 0L

    @Volatile var end = 0L
        private set

    fun write(samples: ShortArray, count: Int) = synchronized(lock) {
        for (i in 0 until count) data[((end + i) % data.size).toInt()] = samples[i]
        end += count
        lock.notifyAll()
    }

    /** Waits until sound up to this position has arrived. Returns false if it takes longer than a second. */
    fun waitFor(position: Long): Boolean = synchronized(lock) {
        if (end < position) lock.wait(1000)
        end >= position
    }

    /** The oldest position still in memory. */
    fun oldest(): Long = synchronized(lock) { maxOf(0, end - data.size) }

    /** Any part that is no longer in memory comes back as silence, so a slow moment cannot crash the app. */
    fun read(from: Long, to: Long): ShortArray = synchronized(lock) {
        val oldest = oldest()
        ShortArray((to - from).toInt()) {
            val position = from + it
            if (position in oldest until end) data[(position % data.size).toInt()] else 0
        }
    }

    /** Ties a position to the phone's boot clock, which the motion and GPS readings also use. */
    fun setClock(position: Long, bootNs: Long) = synchronized(lock) {
        clockPosition = position
        clockNs = bootNs
    }

    fun bootNs(position: Long): Long = synchronized(lock) { clockNs + (position - clockPosition) * NS_PER_SAMPLE }
}
