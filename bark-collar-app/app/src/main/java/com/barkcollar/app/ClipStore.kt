package com.barkcollar.app

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import java.io.File
import java.io.IOException
import java.nio.ByteBuffer
import java.nio.ByteOrder

class WaitingClip(val id: String, val details: String, val sound: File)

/**
 * Clips waiting to be sent. Sound is a WAV file and everything else is a row in SQLite.
 * After sending, the sound and details are deleted and one short row stays as a record.
 */
class ClipStore(context: Context) : SQLiteOpenHelper(context, "barks.db", null, 1) {
    private val folder = File(context.filesDir, "clips").apply { mkdirs() }

    override fun onCreate(db: SQLiteDatabase) = db.execSQL(
        "CREATE TABLE clips (id TEXT PRIMARY KEY, barked_at INTEGER NOT NULL, details TEXT, sent_at INTEGER)"
    )

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {}

    /** Removes half-written files left by a crash. */
    fun tidy() {
        val waiting = waiting().map { it.sound.name }.toSet()
        folder.listFiles()?.filter { it.name !in waiting }?.forEach { it.delete() }
        updateCounts()
    }

    fun add(id: String, barkedAt: Long, details: String, sound: ShortArray) {
        if (folder.usableSpace < 100_000_000) throw IOException("The phone is almost full, so new clips are not saved")
        writeWav(file(id), sound)
        writableDatabase.insertOrThrow("clips", null, ContentValues().apply {
            put("id", id)
            put("barked_at", barkedAt)
            put("details", details)
        })
        updateCounts()
    }

    fun waiting(): List<WaitingClip> =
        readableDatabase.rawQuery("SELECT id, details FROM clips WHERE sent_at IS NULL ORDER BY barked_at", null).use {
            buildList { while (it.moveToNext()) add(WaitingClip(it.getString(0), it.getString(1), file(it.getString(0)))) }
        }

    /** Call only after the laptop has said the clip is saved. */
    fun markSent(clip: WaitingClip) {
        writableDatabase.execSQL(
            "UPDATE clips SET sent_at = ?, details = NULL WHERE id = ?", arrayOf<Any>(System.currentTimeMillis(), clip.id)
        )
        clip.sound.delete()
        updateCounts()
    }

    private fun updateCounts() = readableDatabase.rawQuery("SELECT COUNT(*), COUNT(sent_at) FROM clips", null).use {
        it.moveToFirst()
        Status.found = it.getInt(0)
        Status.sent = it.getInt(1)
        Status.waiting = Status.found - Status.sent
    }

    private fun file(id: String) = File(folder, "$id.wav")

    private fun writeWav(file: File, sound: ShortArray) {
        val size = sound.size * 2
        val bytes = ByteBuffer.allocate(44 + size).order(ByteOrder.LITTLE_ENDIAN)
        bytes.put("RIFF".toByteArray()).putInt(36 + size).put("WAVEfmt ".toByteArray())
            .putInt(16).putShort(1).putShort(1).putInt(RATE).putInt(RATE * 2).putShort(2).putShort(16)
            .put("data".toByteArray()).putInt(size)
        bytes.asShortBuffer().put(sound)
        file.outputStream().use {
            it.write(bytes.array())
            it.fd.sync()
        }
    }
}
