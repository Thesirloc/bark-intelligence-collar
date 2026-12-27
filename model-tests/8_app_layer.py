"""Train the layer that goes into the phone app, and save it as bark_layer.json.

The other scripts score clips one at a time. The app hears something harder: any volume, and sounds that start
suddenly in a quiet room. So the layer also learns from two extra copies of the clips:
  quiet    every clip at a random lower volume (0 to 40 dB quieter)
  arriving the clip starts 2 s into a quiet recording, and is checked every 0.5 s, as the app does

The app calls it a bark when 2 of the last 3 checks beat the cut-off. The test below uses the same rule.
Run 1_download.py and 2_score_clips.py first. The first run takes about 10 minutes.
"""
import json
import os
from multiprocessing import Pool

import numpy as np

from common import (CLEAN, DATA, FALSE_ALARMS, RATE, RESULTS, SCORES, STEP, build_clips, ced_folder, clip_info,
                    make_clip, to_logit, trained_layer, training_rows)

EXTRA = DATA / "app_scores.npz"
WINDOW = 2 * RATE
LENGTH = 9 * RATE + STEP        # one "arriving" recording


def start_worker():
    global ced
    import sherpa_onnx
    folder = ced_folder("tiny")
    ced = sherpa_onnx.AudioTagging(sherpa_onnx.AudioTaggingConfig(
        model=sherpa_onnx.AudioTaggingModelConfig(ced=str(folder / "model.int8.onnx"), num_threads=1),
        labels=str(folder / "class_labels_indices.csv"), top_k=527))


def sixteen_bit(x):
    return (np.round(np.clip(x, -1, 1) * 32767) / 32768).astype(np.float32)


def check_all(audio):
    """All 527 scores for each 2 s window, every 0.5 s."""
    rows = []
    for s in range(0, len(audio) - WINDOW + 1, STEP):
        stream = ced.create_stream()
        stream.accept_waveform(RATE, audio[s:s + WINDOW])
        row = np.zeros(527, np.float32)
        for event in ced.compute(stream):
            row[event.index] = event.prob
        rows.append(row)
    return np.stack(rows)


def score_quiet(job):
    clip, db = job
    return check_all(sixteen_bit(make_clip(clip)[0] * 10 ** (db / 20)))


def score_arriving(job):
    i, clip = job
    rng = np.random.default_rng(1000 + i)
    audio, level = make_clip(clip)
    volume, hiss = 10 ** (rng.uniform(-30, 0) / 20), 10 ** (rng.uniform(-75, -45) / 20)
    start = 2 * RATE + int(rng.integers(0, STEP))
    x = rng.normal(0, hiss, LENGTH).astype(np.float32)
    x[start:start + len(audio)] += (audio * volume)[:LENGTH - start]
    x = sixteen_bit(x)
    loud = np.zeros(LENGTH)
    loud[start:start + len(level)] = level[:LENGTH - start]
    # How loud the bark is in each window. A bark cut off at the edge does not count, so it is not used to train.
    peak = level.max() + 1e-9
    inside = [20 * np.log10(loud[s + 1600:s + WINDOW - 4800].max() / peak + 1e-9) for s in range(0, LENGTH - WINDOW + 1, STEP)]
    return check_all(x), np.array(inside, np.float32)


def two_of_three(p):
    """The app's rule: the second-best of each 3 checks in a row. A recording's score is its highest."""
    return np.stack([np.sort(p[:, i:i + 3], 1)[:, 1] for i in range(p.shape[1] - 2)], 1).max(1)


if __name__ == "__main__":
    clips = build_clips()
    dog, fold, level, _, category = clip_info(clips)
    kept = np.where(~dog | np.isin(level, (CLEAN, 10, 0)))[0]
    if not EXTRA.exists():
        db = np.random.default_rng(5).uniform(-40, 0, len(clips))
        with Pool(os.cpu_count(), start_worker) as pool:
            quiet = np.stack(pool.map(score_quiet, list(zip(clips, db)), chunksize=20))
            arriving, loud = (np.stack(x) for x in zip(*pool.map(score_arriving, [(i, clips[i]) for i in kept], chunksize=20)))
        np.savez(EXTRA, quiet=quiet, arriving=arriving, loud=loud)
    data, extra = np.load(SCORES), np.load(EXTRA)
    normal, quiet, arriving = to_logit(data["ced_tiny"]), to_logit(extra["quiet"]), to_logit(extra["arriving"])

    def train(use):
        parts = [training_rows(x, data["loud"], dog, use) for x in (normal, quiet)]
        parts.append(training_rows(arriving, extra["loud"], dog[kept], use[kept]))
        return trained_layer().fit(np.concatenate([p[0] for p in parts]), np.concatenate([p[1] for p in parts]))

    # Test on recordings the layer has not heard: train on 4 folds, score the 5th, five times
    checks = np.zeros(arriving.shape[:2])
    for f in range(1, 6):
        test = fold[kept] == f
        checks[test] = train(fold != f).predict_proba(arriving[test].reshape(-1, 527))[:, 1].reshape(test.sum(), -1)
    score, is_dog = two_of_three(checks), dog[kept]
    others = np.sort(score[~is_dog])[::-1]
    cutoff = float(others[int(FALSE_ALARMS * len(others))])
    hit = [(score > cutoff)[is_dog & (level[kept] == k)].mean() for k in (CLEAN, 10, 0)]
    print(f"Cut-off {cutoff:.3f}, set to let through {FALSE_ALARMS:.0%} of {len(others)} other sounds")
    print(f"Barks caught: clean {hit[0]:.1%}   medium noise {hit[1]:.1%}   noise as loud as the bark {hit[2]:.1%}")
    print("False alarms by sound (each has 80 recordings):")
    wrong = {c: int((score > cutoff)[category[kept] == c].sum()) for c in sorted(set(category[kept][~is_dog]))}
    for name in ("door_wood_knock", "vacuum_cleaner", "coughing", "crying_baby", "laughing"):
        print(f"  {name:16s} {wrong[name]}")
    print("  worst:", ", ".join(f"{c} {n}" for c, n in sorted(wrong.items(), key=lambda x: -x[1])[:5]))

    # The app's layer learns from every clip. The scaling is folded into the weights, so the app only multiplies and adds.
    model = train(np.ones(len(clips), bool))
    scaler, layer = model.steps[0][1], model.steps[1][1]
    weights = layer.coef_[0] / scaler.scale_
    bias = float(layer.intercept_[0] - (weights * scaler.mean_).sum())
    saved = dict(cutoff=round(cutoff, 3), bias=round(bias, 6), weights=[round(float(w), 7) for w in weights])
    RESULTS.mkdir(exist_ok=True)
    (RESULTS / "bark_layer.json").write_text(json.dumps(saved))
    rows = normal[:300].reshape(-1, 527)
    gap = np.abs(1 / (1 + np.exp(-(rows @ np.array(saved["weights"]) + saved["bias"]))) - model.predict_proba(rows)[:, 1]).max()
    print(f"Saved results/bark_layer.json. Largest gap from the trained layer: {gap:.6f}")
    print("Copy it to bark-collar-app/app/src/main/assets/ and build the app again.")
