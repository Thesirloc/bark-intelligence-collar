# Home base

Runs on the laptop. It stores the clips the Bark Collar app sends, and serves a web page where the owner plays each bark and labels
what caused it. The laptop does not record anything itself.

## Set it up

You need [Node.js](https://nodejs.org) 22.14 or newer. If you use nvm, run `nvm install 24.24.0` and `nvm use 24.24.0`. In this folder, run:

```
npm install --ignore-scripts
npm run build
npm start
```

`--ignore-scripts` stops older npm versions from compiling the database package, which would need Visual Studio on Windows. It comes ready-built.

After the first time, `npm start` is enough. If you change your Node version later, delete `node_modules` and install again. If Windows Firewall asks, allow **Private networks**.

It shows two things:

- **For the web page:** an address and a PIN. The page works on any phone or laptop on the same Wi-Fi. You enter the PIN once on
  each device.
- **For the Bark Collar app:** the laptop address and the pairing code. If the test receiver was used before, its code is kept, so nothing
  changes on the phone.

Stop the test receiver first, because both use port 8080. To use another port, set `PORT` before starting.

Keep the laptop awake: **Settings > System > Power > Screen, sleep & hibernate timeouts**, and set sleep to **Never** when plugged in.

### Bring in clips from the test receiver

```
npm run import
```

It copies everything from `..\test-receiver\received`. Clips that are already here are skipped, so it is safe to run again.

## Label clips

**To label** shows the waiting barks on one line of time, six hours at a time.

1. Drag the line left and right, or pick a day. The line runs on past midnight.
2. Choose a mark. A number means several barks close together, and opens a panel with a dot for each one. The arrows beside the title step through
   the barks one by one.
3. Play the clip and read its details.
4. Choose what caused it, and every emotion that fits. **Add new cause** adds your own.
5. Press **Save and go to next**. The bark leaves the line, and **Undo** brings it back.

- **Use the same label for the other barks within 2 minutes** saves time when the dog barks again and again.
- On a laptop, keys **1 to 9** choose a cause, **Space** plays the sound and **Enter** saves.
- A hollow mark was labelled before emotions were added. It only needs an emotion.
- **CCTV snapshot** and **Video footage** are marked "Coming soon". They will help the owner remember what happened.

Emotions are what the person hears in the bark, not proof of what the dog felt. They are collected so a later version can learn from them.

**All clips** finds any clip by cause, emotion or date, and changes its label. **Charts** has the charts and the ZIP of labelled clips. The ZIP
holds `clips.csv` with a 1 or 0 column for each emotion, the sound, the motion data and every label ever given.

## How it works

| Part | Job |
|---|---|
| `server/index.ts` | All addresses, for the phone and for the page |
| `server/clips.ts` | Checks, saves and finds clips and labels |
| `server/db.ts` | The SQLite tables |
| `server/auth.ts` | Pairing code for the phone, PIN for people |
| `server/report.ts` | Numbers for the charts, and the ZIP |
| `web/src` | The React page |

Everything is saved in `data`: `barks.db`, `sound`, `motion`, and `secrets.json` with the PIN and pairing code. Copy that folder to back up.

| Table | Holds |
|---|---|
| `alerts` | Each bark, the moment the phone hears it |
| `clips` | Time, length, place, GPS, motion, bark times and sounds heard nearby |
| `labels` | Main cause, extra causes, emotions, note, who and when. A changed label is a new row, so the history stays |
| `own_causes` | Causes the owner added |
| `sessions` | Devices that have entered the PIN |

- **Updates:** a database from before emotions were added is upgraded on the first start. A copy is kept in `data/barks-before-emotions.db`.
  App 1.1 and older could send a GPS position that was hours old. Those are cleared from saved clips once, and the motion files still hold them.
- **Nothing is lost:** the phone deletes a clip only after this server says it is saved. A clip sent twice is stored once.
- **Time:** the phone measures how far its clock is from this laptop's. The difference is added before saving.
- **Privacy:** only the 20 s around a bark is stored, on this laptop only. The page is for home Wi-Fi and is not encrypted, so do not open
  the port to the internet.

While changing the page, run `npm start` and `npm run dev` side by side.

## Planned for later versions

These are left out of the first version because of time and budget. The design already has a place for them.

- **Home sound:** the laptop, or a small mic, saves the same 20 s from inside the room. The phone already sends an alert the moment it
  hears a bark, and both clocks are matched, so a recorder only needs that time.
- **CCTV video:** the same 20 s from the home's camera recorder, matched by time, and used only to help label. For example,
  [Frigate](https://docs.frigate.video/integrations/api/export-recording-export-camera-name-start-start-time-end-end-time-post/) already
  exports video by start and end time.
- **Vitals:** a collar sensor for heart and breathing rate, to show whether the dog was calm or stressed before it barked.
  [Invoxia's collar](https://www.biorxiv.org/content/10.1101/2023.06.09.544347.full.pdf) already measures both from motion sensors, but only
  while the dog rests.
- **More context:** doorbell and door sensors, and who is at home.

Each would be a new table and file folder that point to the same clip ID.
