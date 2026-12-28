"""Retrain the layer with what went wrong at home, and compare it with the old one.

The desk test had no TV and no speech. At home the detector also saved clips of people and TV. So this version also learns from:
  home     clips the app recorded. Real barks count as barks, false alarms count as other sounds. Each at four volumes
  speech   400 pieces from 40 English speakers (LibriSpeech) and 200 Hindi pieces (FLEURS), both CC BY 4.0

    python 10_retrain_home.py <folder>      the folder holds clips.csv (clip_id, kind, bark_seconds), oldest first, and sound/<clip_id>.wav

kind is "bark", "not a bark" or "unsure". The home recordings hold private talk, so they are not in this repository.
Run 8_app_layer.py first. Needs: pip install pyarrow soundfile. Downloads 470 MB of speech the first time.
Saves results/bark_layer.json for the app, and results/home_clip_scores.csv and results/speech_scores.csv.
"""
import collections
import csv
import importlib
import io
import json
import os
import sys
import tarfile
import urllib.request
import wave
from multiprocessing import Pool
from pathlib import Path

import numpy as np

from common import CLEAN, DATA, FALSE_ALARMS, RATE, RESULTS, SCORES, STEP, build_clips, clip_info, to_logit, training_rows

app = importlib.import_module("8_app_layer")
CUTOFF = 0.88           # stricter than the 2% rule gives, because false alarms at home are the bigger problem
VOLUMES = (None, "loud", 10, -10)       # as recorded, as loud as it can be, 10 dB louder, 10 dB quieter
SPEECH = {"english.parquet": "https://huggingface.co/datasets/openslr/librispeech_asr/resolve/main/clean/validation/0000.parquet",
          "hindi.tar.gz": "https://huggingface.co/datasets/google/fleurs/resolve/main/data/hi_in/audio/dev.tar.gz"}


def at_volume(x, volume):
    if volume is None:
        return x
    gain = 0.7 / (np.abs(x).max() + 1e-6) if volume == "loud" else 10 ** (volume / 20)
    return app.sixteen_bit(np.clip(x * gain, -1, 1).astype(np.float32))


def score_home(job):
    file, volume = job
    with wave.open(str(file)) as wav:
        x = np.frombuffer(wav.readframes(wav.getnframes()), np.int16).astype(np.float32) / 32768
    return to_logit(app.check_all(at_volume(x, volume)))


def score_speech(job):
    """The voice starts in a quiet room, from close by to far away."""
    i, x = job
    rng = np.random.default_rng(i)
    x = x / (np.abs(x).max() + 1e-6) * 10 ** (rng.uniform(-35, -1) / 20)
    y = rng.normal(0, 10 ** (rng.uniform(-75, -45) / 20), 9 * RATE + STEP).astype(np.float32)
    start = 2 * RATE + int(rng.integers(0, STEP))
    y[start:start + len(x)] += x
    return app.check_all(app.sixteen_bit(np.clip(y, -1, 1)))


def speech_pieces():
    """5 s pieces: 10 from each English speaker, and 200 in Hindi."""
    import pyarrow.parquet as parquet
    import soundfile
    from scipy.signal import resample_poly
    folder = DATA / "speech"
    folder.mkdir(parents=True, exist_ok=True)
    for name, url in SPEECH.items():
        if not (folder / name).exists():
            print("Downloading", name)
            urllib.request.urlretrieve(url, folder / name)
    rng, pieces = np.random.default_rng(0), []
    table = parquet.read_table(folder / "english.parquet")
    speakers = collections.defaultdict(list)
    for i, speaker in enumerate(table["speaker_id"].to_pylist()):
        speakers[speaker].append(i)
    for speaker in sorted(speakers):
        kept = 0
        for i in rng.permutation(speakers[speaker]):
            x, rate = soundfile.read(io.BytesIO(table["audio"][int(i)].as_py()["bytes"]), dtype="float32")
            if len(x) >= 5 * rate and kept < 10:
                pieces.append(("English", str(speaker), x[:5 * rate]))
                kept += 1
    with tarfile.open(folder / "hindi.tar.gz") as pack:
        files, kept = [m for m in pack.getmembers() if m.isfile() and m.name.endswith(".wav")], 0
        for j in rng.permutation(len(files)):
            x, rate = soundfile.read(io.BytesIO(pack.extractfile(files[j]).read()), dtype="float32")
            x = x if x.ndim == 1 else x.mean(1)
            x = x if rate == RATE else resample_poly(x, RATE, rate).astype(np.float32)
            if len(x) >= 6 * RATE and kept < 200:
                pieces.append(("Hindi", f"hindi-{kept}", x[RATE // 2:RATE // 2 + 5 * RATE]))
                kept += 1
    return pieces


if __name__ == "__main__":
    from sklearn.linear_model import LogisticRegression
    from sklearn.preprocessing import StandardScaler

    home = Path(sys.argv[1])
    clips = build_clips()
    dog, fold, level, _, category = clip_info(clips)
    kept = np.where(~dog | np.isin(level, (CLEAN, 10, 0)))[0]
    data, extra = np.load(SCORES), np.load(DATA / "app_scores.npz")
    normal, quiet, arriving = (to_logit(x).astype(np.float32) for x in (data["ced_tiny"], extra["quiet"], extra["arriving"]))

    rows = list(csv.DictReader(open(home / "clips.csv", encoding="utf-8-sig")))
    kind = np.array([row["kind"] for row in rows])
    part = np.minimum(np.arange(len(rows)) * 5 // len(rows) + 1, 5)         # five stretches of time
    if not (DATA / "speech_scores.npz").exists():
        pieces = speech_pieces()
        with Pool(os.cpu_count(), app.start_worker) as pool:
            scored = np.stack(pool.map(score_speech, [(i, p[2]) for i, p in enumerate(pieces)], chunksize=10))
        np.savez(DATA / "speech_scores.npz", scores=scored, language=[p[0] for p in pieces], speaker=[p[1] for p in pieces])
    speech = np.load(DATA / "speech_scores.npz")
    voices, english, speaker = to_logit(speech["scores"]).astype(np.float32), speech["language"] == "English", speech["speaker"]
    group = np.zeros(len(voices), int)                                      # English speakers in five groups. Hindi stays 0
    for j, name in enumerate(sorted(set(speaker[english]))):
        group[speaker == name] = j % 5 + 1
    with Pool(os.cpu_count(), app.start_worker) as pool:
        at_home = {v: pool.map(score_home, [(home / "sound" / f"{row['clip_id']}.wav", v) for row in rows], chunksize=4) for v in VOLUMES}

    def holds_bark(i):
        barks, starts = [float(t) for t in rows[i]["bark_seconds"].split()], np.arange(len(at_home[None][i])) / 2
        return np.array([any(s + 0.2 <= t <= s + 1.6 for t in barks) for s in starts])

    def train(use, use_home=None, use_voices=None):
        parts = [training_rows(x, data["loud"], dog, use) for x in (normal, quiet)]
        parts.append(training_rows(arriving, extra["loud"], dog[kept], use[kept]))
        for scores in at_home.values() if use_home is not None else ():
            for i in np.flatnonzero(use_home):
                if kind[i] == "not a bark":
                    parts.append((scores[i], np.zeros(len(scores[i]))))
                elif kind[i] == "bark" and holds_bark(i).any():
                    parts.append((scores[i][holds_bark(i)], np.ones(holds_bark(i).sum())))
        if use_voices is not None:
            chosen = voices[use_voices].reshape(-1, 527)
            parts.append((chosen, np.zeros(len(chosen))))
        x, y = np.concatenate([p[0] for p in parts]), np.concatenate([p[1] for p in parts])
        scaler = StandardScaler().fit(x)
        return scaler, LogisticRegression(C=0.01, max_iter=3000, class_weight="balanced").fit(scaler.transform(x), y)

    def bark(model, x):
        return model[1].predict_proba(model[0].transform(x))[:, 1]

    def held_out(new):
        """Every score comes from a layer that has not met that recording, that stretch of time or that speaker."""
        desk, talk = np.zeros(arriving.shape[:2]), np.zeros(len(voices))
        house = {v: np.zeros(len(rows)) for v in (None, "loud")}
        for f in range(1, 6):
            model = train(fold != f, part != f, english & (group != f)) if new else train(fold != f)
            test = fold[kept] == f
            desk[test] = bark(model, arriving[test].reshape(-1, 527)).reshape(test.sum(), -1)
            for i in np.flatnonzero(part == f):
                for v in house:
                    house[v][i] = app.two_of_three(bark(model, at_home[v][i])[None])[0]
            for mine in (group == f, ~english):
                score = app.two_of_three(bark(model, voices[mine].reshape(-1, 527)).reshape(mine.sum(), -1))
                talk[mine] = score if mine[english].any() else talk[mine] + score / 5
        return app.two_of_three(desk), house, talk

    is_dog, loud = dog[kept], level[kept]
    results = {}
    for name, new, cutoff in (("old", False, None), ("new", True, CUTOFF)):
        desk, house, talk = held_out(new)
        if cutoff is None:
            others = np.sort(desk[~is_dog])[::-1]
            cutoff = float(others[int(FALSE_ALARMS * len(others))])
        results[name] = (house, talk, cutoff)
        real, false = kind == "bark", kind == "not a bark"
        print(f"\n{name}, cut-off {cutoff:.3f}")
        print(f"  Desk barks caught   {(desk > cutoff)[is_dog].sum()} of {is_dog.sum()}   clean {(desk > cutoff)[is_dog & (loud == CLEAN)].sum()}/40"
              f"   medium {(desk > cutoff)[is_dog & (loud == 10)].sum()}/200   loud noise {(desk > cutoff)[is_dog & (loud == 0)].sum()}/200")
        print(f"  Other desk sounds   {(desk > cutoff)[~is_dog].sum()} of {(~is_dog).sum()}   laughing {(desk > cutoff)[category[kept] == 'laughing'].sum()}/80")
        for v, label in ((None, "Home"), ("loud", "Home, made loud")):
            print(f"  {label:18s}  barks {(house[v] > cutoff)[real].sum()} of {real.sum()}   false alarms {(house[v] > cutoff)[false].sum()} of {false.sum()}")
        print(f"  New speakers        English {(talk > cutoff)[english].sum()} of {english.sum()}   Hindi {(talk > cutoff)[~english].sum()} of {(~english).sum()}")

    RESULTS.mkdir(exist_ok=True)
    (old_house, old_talk, old_cut), (new_house, new_talk, new_cut) = results["old"], results["new"]
    with open(RESULTS / "home_clip_scores.csv", "w", newline="") as out:
        table = csv.writer(out)
        table.writerow(["clip", "kind", "old_score", "old_score_made_loud", "new_score", "new_score_made_loud"])
        for i in range(len(rows)):
            table.writerow([i + 1, kind[i], *(f"{h[v][i]:.4f}" for h in (old_house, new_house) for v in (None, "loud"))])
    with open(RESULTS / "speech_scores.csv", "w", newline="") as out:
        table = csv.writer(out)
        table.writerow(["language", "speaker", "old_score", "new_score"])
        table.writerows([l, s, f"{a:.4f}", f"{b:.4f}"] for l, s, a, b in zip(speech["language"], speaker, old_talk, new_talk))

    # The app's layer learns from everything. The scaling is folded into the weights, so the app only multiplies and adds.
    scaler, layer = train(np.ones(len(clips), bool), np.ones(len(rows), bool), np.ones(len(voices), bool))
    weights = layer.coef_[0] / scaler.scale_
    bias = float(layer.intercept_[0] - (weights * scaler.mean_).sum())
    (RESULTS / "bark_layer.json").write_text(json.dumps(dict(cutoff=CUTOFF, bias=round(bias, 6), weights=[round(float(w), 7) for w in weights])))
    check = normal[:300].reshape(-1, 527)
    gap = np.abs(1 / (1 + np.exp(-(check @ weights + bias))) - bark((scaler, layer), check)).max()
    print(f"\nSaved results/bark_layer.json. Largest gap from the trained layer: {gap:.6f}")
    print("Copy it to bark-collar-app/app/src/main/assets/ and build the app again.")
