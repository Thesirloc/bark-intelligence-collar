# Bark Collar app

An Android app in Kotlin. It listens with the screen off, finds dog barks on the phone, and saves 20 s of sound,
motion and GPS around each one. It then sends each clip to a laptop on the same Wi-Fi.

It needs Android 10 or newer on a 64-bit phone.

## Install it

1. On the phone, open **Settings > About phone** and tap **Build number** seven times. Then turn on **USB debugging** in
   **Developer options**.
2. Connect the phone to the laptop with a USB cable, and accept the question on the phone.
3. In the folder with the APK, run:

   ```
   adb install -r bark-collar.apk
   ```

`adb` comes with Android Studio, in `%LOCALAPPDATA%\Android\Sdk\platform-tools`. It is also a separate download called
[SDK Platform-Tools](https://developer.android.com/tools/releases/platform-tools).

## Use it

1. On the laptop, start the home base (see `home-base/README.md`). If Windows Firewall asks, allow **Private networks**.
2. In the app, enter the laptop address and pairing code that it shows. Press **Test connection**.
3. Press **Start listening**. Allow the microphone, **precise** location, notifications, and running in the background.
4. Turn the screen off. Each bark shows up on the laptop at once, and its clip follows within about a minute.

Some phone brands still close background apps. On Motorola phones, open **Settings > Apps > Bark Collar > App battery usage**, tap
the words (not the switch), and choose **Unrestricted**. If listening still stops, turn off **Improve battery while inactive** in the
battery settings.

**If the Wi-Fi blocks the connection,** use the USB cable. Run `adb reverse tcp:8080 tcp:8080`, and enter `127.0.0.1:8080` as
the laptop address.

## Copy the test logs

```
adb pull /sdcard/Android/data/com.barkcollar.app/files/test-log
```

| File | One row for | Used for |
|---|---|---|
| `battery.csv` | each minute | battery drain, temperature, time per check |
| `route.csv` | each GPS fix, about every 5 s | GPS accuracy against a known route |
| `barks.csv` | each bark | time, score, motion and location of every event |

## Build it

**Android Studio:** open this folder, let it sync, then choose **Build > Generate APKs**. If it complains about the Java
version, choose version 17 or 21 under **Settings > Build Tools > Gradle**.

**Command line:** you need Java 17 or 21 and the Android SDK, with `ANDROID_HOME` set to the SDK folder.

```
gradlew.bat assembleRelease
```

The APK is saved as `app\build\outputs\apk\release\app-release.apk`. The first build downloads the model library, about 58 MB.
To run on the Android emulator, add `-Pabis=x86_64`.

## How it works

| File | Job |
|---|---|
| `MainActivity` | The screen and permission requests |
| `BarkService` | Keeps everything running with the screen off, and pauses when the phone is hot |
| `AudioLoop`, `SoundBuffer` | Read the microphone, and keep the last 30 s in memory |
| `BarkDetector` | CED-tiny plus our trained layer, giving a bark score |
| `BarkFinder` | Checks every 0.5 s, and cuts 10 s before and after a bark |
| `SensorLog` | Motion about 50 times a second, and GPS every 5 s |
| `ClipStore` | Sound as WAV files, everything else in SQLite |
| `Uploader`, `HomeBase` | Bark alerts at once, clips every minute |
| `TestLog` | The CSV files above |

- **A bark** is when 2 of the last 3 checks beat the cut-off. The cut-off and weights are in `app/src/main/assets/bark_layer.json`,
  made by `model-tests/10_retrain_home.py`.
- **One clock:** sound, motion and GPS are all stamped with the phone's boot clock, then turned into UTC together.
- **GPS** is used only if it is at most 30 s old. Otherwise the clip has no position, because the dog may have moved.
- **Nothing is lost:** a clip is deleted from the phone only after the laptop says it is saved. Each clip has its own ID, so a
  repeat is ignored.
- **Privacy:** sound stays in memory unless there is a bark. The app sends clips over plain HTTP, and only to an address inside
  the home.

## Known limits

- The motion limits (resting, walking, running, shaking) in `SensorLog.kt` are starting guesses. Tune them with real recordings.
- Home Wi-Fi traffic is not encrypted by the app.
- `app/prototype.keystore` is shared in this repository, so any computer can build an update for the phone. A real release needs a
  private key.

The model is [CED-tiny](https://github.com/RicherMans/CED), run with [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx).
