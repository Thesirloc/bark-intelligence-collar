# Labelled barks

**137 barks in 40 clips,** recorded by the prototype itself: heard by the phone app, sent to the home base, and saved with their context.

| File | What it holds |
|---|---|
| `clips.csv` | One row for each clip: time, how the bark was confirmed, the second of every bark, motion, place, and other sounds heard. 20 clips also have a cause |
| `sound/` | 20 s of 16 kHz sound for each clip |
| `motion/` | Accelerometer and gyroscope for the same 20 s |

## How the clips were collected

- **When:** 27 and 28 December 2026, at home.
- **Phones:** a Motorola phone first, then a Samsung Galaxy S10+.
- **Barks:** mostly bark recordings played near the phone, and a few real dogs nearby.
- **How:** the app listened all the time and saved 10 s before and after each sound it took for a bark.

## How they were labelled

1. **Bark or not:** the app recorded 118 clips. Each was checked by software other than the collar's detector: two sound models
   (YAMNet and CED-mini), and a search for the same recording played at another time. Only clips that passed one of these checks are here. The
   `confirmed_by` column says which.
2. **Cause and emotions:** one person labelled 20 of these clips on the home base's web page. The others have no cause, rather than a guessed one.

## Limits

- **Few different dogs.** 23 clips hold a recording that was played more than once.
- **Causes are the labeller's own answers.** For a played recording nobody knows the real cause, so treat them as a test of the labelling page.
- **The software check is not perfect.** It can pass a clip that has no bark, and it can drop a faint one.
- GPS positions were removed, because they show where the home is.
