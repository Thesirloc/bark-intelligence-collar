# Failure log

Five things that broke, what we learned, and what we changed.

## 1. The detector missed quiet barks and jumped at sudden sounds

- **What happened:** the first trained layer did well on the desk test, but not when a sound started suddenly in a quiet room. 5.8% of other sounds
  set it off, and it missed quiet barks.
- **Why:** it had learned only from full-volume clips that were already playing. The phone hears any volume, and silence before each sound.
- **What we changed:** we trained it again with quiet copies and copies that start in a silent room. Two of the last three checks must now agree.
- **Result:** in the desk test, false alarms fell to 2.0%, with 97.7% of barks caught.
- **Lesson:** test the way the device really listens, not the way the dataset is stored.

## 2. App 1.0 crashed when the phone froze

- **What happened:** if Android paused the app for more than about 10 s, it crashed.
- **Why:** it asked for sound that had already left the 30 s buffer.
- **What we changed:** App 1.1 jumps to the newest sound and counts the checks it skipped. It passed freezes of 3, 12 and 45 s.
- **Result:** in the 6 h 37 min battery run it skipped no checks.
- **Lesson:** a phone can pause any app, so plan for lost time.

## 3. Clips showed a GPS position that was hours old

- **What happened:** one position from 2:39 am was attached to every clip until 8:05 am, and the page showed it as current.
- **Why:** the app sent its last known position, however old it was. The phone was indoors and found no new one.
- **What we changed:** App 1.2 and the home base accept a position only from the last 30 s. Older ones are cleared from saved clips.
- **Result:** in a test of 85 sounds, every position was less than 29 s old, and later sounds had none.
- **Lesson:** "no position" is a better answer than an old one. We found this only by comparing the raw log with the page.

## 4. The home base would not install on Windows

- **What happened:** `npm install` failed on the laptop.
- **Why:** Node.js was too old, and npm tried to compile the database package, which needs Visual Studio.
- **What we changed:** the setup steps now ask for Node.js 22.14 or newer, and use `--ignore-scripts` so the ready-built package is used.
- **Lesson:** test the setup on the computer it will really run on.

## 5. "Join barks close together" confused the person labelling

- **What happened:** the page joined nearby barks into one item, so single barks were hard to find and label.
- **What we changed:** a timeline now shows six hours at a time. A numbered circle opens to show every bark, and sharing a label is a tick box.
- **Lesson:** watch someone use the page with a full night of barks, not with three.
