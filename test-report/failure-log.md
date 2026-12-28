# Failure log

Six things that broke, what I learned, and what I changed.

## 1. The detector missed quiet barks and jumped at sudden sounds

- **What happened:** the first trained layer did well on the desk test, but not when a sound started suddenly in a quiet room. 5.8% of other sounds
  set it off, and it missed quiet barks.
- **Why:** it had learned only from full-volume clips that were already playing. The phone hears any volume, and silence before each sound.
- **What I changed:** I trained it again with quiet copies and copies that start in a silent room. Two of the last three checks must now agree.
- **Result:** in the desk test, false alarms fell to 2.0%, with 97.7% of barks caught. That was not the whole story: see the next one.
- **Lesson:** test the way the device really listens, not the way the dataset is stored.

## 2. At home, TV and people set the detector off

- **What happened:** of 118 clips recorded at home, 70 held no bark. The desk test had promised 2% false alarms.
- **Why:** the desk recordings have no speech and no TV, so the detector had never learned that they are not barks.
- **What I changed:** App 1.3 has a layer retrained on those false alarms and on 40 English speakers and 200 Hindi pieces.
- **Result:** on recordings it had not learned from, home false alarms fell from 43 to 8 of 70. It caught 427 of 440 desk barks, against 430 before.
- **Lesson:** a desk test only covers the sounds in it. And learning from one home alone made it worse for other people's voices.

## 3. App 1.0 crashed when the phone froze

- **What happened:** if Android paused the app for more than about 10 s, it crashed.
- **Why:** it asked for sound that had already left the 30 s buffer.
- **What I changed:** App 1.1 jumps to the newest sound and counts the checks it skipped. It passed freezes of 3, 12 and 45 s.
- **Result:** in the 6 h 37 min battery run it skipped no checks.
- **Lesson:** a phone can pause any app, so plan for lost time.

## 4. Clips showed a GPS position that was hours old

- **What happened:** one position from 2:39 am was attached to every clip until 8:05 am, and the page showed it as current.
- **Why:** the app sent its last known position, however old it was. The phone was indoors and found no new one.
- **What I changed:** App 1.2 and the home base accept a position only from the last 30 s. Older ones are cleared from saved clips.
- **Result:** in a test of 85 sounds, every position was less than 29 s old, and later sounds had none.
- **Lesson:** "no position" is a better answer than an old one. I found this only by comparing the raw log with the page.

## 5. The home base would not install on Windows

- **What happened:** `npm install` failed on the laptop.
- **Why:** Node.js was too old, and npm tried to compile the database package, which needs Visual Studio.
- **What I changed:** the setup steps now ask for Node.js 22.14 or newer, and use `--ignore-scripts` so the ready-built package is used.
- **Lesson:** test the setup on the computer it will really run on.

## 6. "Join barks close together" confused the person labelling

- **What happened:** the page joined nearby barks into one item, so single barks were hard to find and label.
- **What I changed:** a timeline now shows six hours at a time. A numbered circle opens to show every bark, and sharing a label is a tick box.
- **Lesson:** watch someone use the page with a full night of barks, not with three.
