package com.barkcollar.app

import android.os.SystemClock

/** Live values the service writes and the screen shows. */
object Status {
    @Volatile var running = false
    @Volatile var state = "Stopped"
    @Volatile var problem: String? = null

    @Volatile var score = 0f
    @Volatile var modelMs = 0f          // average time for one check
    @Volatile var skippedChecks = 0     // checks missed because the phone was too slow
    @Volatile var lastBark = ""

    @Volatile var found = 0
    @Volatile var waiting = 0
    @Volatile var sent = 0

    @Volatile var base = ""
    @Volatile var lastContact = 0L      // boot clock, in ms

    /** The dog counts as home while the laptop has answered in the last 2 minutes. */
    val atHome get() = lastContact > 0 && SystemClock.elapsedRealtime() - lastContact < 120_000
}
