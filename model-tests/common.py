"""Shared pieces: file locations, how test clips are built, and how methods are scored."""
import csv
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
RESULTS = ROOT / "results"
ESC50 = DATA / "ESC-50-master"
YAMNET = DATA / "yamnet.tflite"
TABPFN = DATA / "tabpfn-v2-classifier.ckpt"
SCORES = DATA / "scores.npz"

RATE = 16000                    # samples per second used by every model
STEP = 8000                     # check every 0.5 s
CLEAN = 99                      # marks a clip with no noise added
LEVELS = (20, 10, 5, 0)         # bark loudness minus noise loudness, in dB
NOISES = ("vacuum_cleaner", "rain", "washing_machine", "engine", "wind")
FALSE_ALARMS = 0.02             # every method may wrongly flag 2% of non-bark clips

# Positions of Dog, Bark, Yip and Bow-wow in each model's list of sounds
YAMNET_DOG = [69, 70, 71, 73]
CED_DOG = [74, 75, 76, 78]


def ced_folder(size):
    return DATA / f"sherpa-onnx-ced-{size}-audio-tagging-2024-04-19"


def load_meta():
    with open(ESC50 / "meta" / "esc50.csv", newline="") as f:
        return list(csv.DictReader(f))


def build_clips():
    """List every test clip: all 2,000 originals, then noisy versions.

    Each dog clip is mixed with 5 noises at 4 levels. Every other clip gets one random noise.
    Noise always comes from the same fold as the clip, so training never hears test noise.
    """
    meta = load_meta()
    rng = np.random.default_rng(0)
    pool = {(m["fold"], n): [x["filename"] for x in meta if x["fold"] == m["fold"] and x["category"] == n]
            for m in meta for n in NOISES}
    clips = [dict(file=m["filename"], noise_file=None, noise="", level=CLEAN) for m in meta]
    source = list(meta)
    for m in meta:
        if m["category"] == "dog":
            for noise in NOISES:
                noise_file = str(rng.choice(pool[(m["fold"], noise)]))
                for level in LEVELS:
                    clips.append(dict(file=m["filename"], noise_file=noise_file, noise=noise, level=level))
                    source.append(m)
        else:
            noise = str(rng.choice(NOISES))
            noise_file = str(rng.choice(pool[(m["fold"], noise)]))
            level = int(rng.choice(LEVELS))
            clips.append(dict(file=m["filename"], noise_file=noise_file, noise=noise, level=level))
            source.append(m)
    for clip, m in zip(clips, source):
        clip["category"], clip["fold"] = m["category"], int(m["fold"])
    return clips


def clip_info(clips):
    """The clip list as arrays: is it a dog, fold, noise level, noise type, category."""
    category = np.array([c["category"] for c in clips])
    return (category == "dog", np.array([c["fold"] for c in clips]), np.array([c["level"] for c in clips]),
            np.array([c["noise"] for c in clips]), category)


def load_audio(name):
    rate, x = wavfile.read(ESC50 / "audio" / name)
    return resample_poly(x.astype(np.float32) / 32768, 160, 441).astype(np.float32)   # 44.1 kHz to 16 kHz


def loudness(x):
    """Loudness over time, measured in 0.1 s windows."""
    return np.sqrt(np.maximum(np.convolve(x ** 2, np.ones(1600) / 1600, "same"), 0))


def make_clip(clip):
    """Return (audio to test, loudness of the original without noise)."""
    x = load_audio(clip["file"])
    level = loudness(x)
    if clip["noise_file"] is None:
        return x, level
    noise = load_audio(clip["noise_file"])
    scale = (level.max() + 1e-9) / (np.sqrt((noise ** 2).mean()) + 1e-9) / 10 ** (clip["level"] / 20)
    y = x + noise * scale
    return (y / max(1, np.abs(y).max())).astype(np.float32), level


def to_logit(p):
    p = np.clip(p, 1e-6, 1 - 1e-6)
    return np.log(p / (1 - p))


def training_rows(x, loud, dog, use, rng=None, limit=None):
    """Pick training windows: loud parts of dog clips are barks, all windows of other clips are not."""
    barks = np.argwhere(use[:, None] & dog[:, None] & (loud >= -10))
    others = np.argwhere(use[:, None] & ~dog[:, None] & np.ones_like(loud, bool))
    if limit:
        barks = barks[rng.permutation(len(barks))[:limit * 2 // 5]]
        others = others[rng.permutation(len(others))[:limit - len(barks)]]
    pick = np.r_[barks, others]
    return x[pick[:, 0], pick[:, 1]], np.r_[np.ones(len(barks)), np.zeros(len(others))]


def trained_layer():
    from sklearn.linear_model import LogisticRegression
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import StandardScaler
    return make_pipeline(StandardScaler(), LogisticRegression(C=0.01, max_iter=3000, class_weight="balanced"))


def cross_validate(x, loud, dog, fold, make_model, limit=None):
    """Train on 4 folds and score the 5th, five times. A clip's score is its best window."""
    rng = np.random.default_rng(1)
    score = np.zeros(len(x))
    for f in range(1, 6):
        rows, answers = training_rows(x, loud, dog, fold != f, rng, limit)
        model = make_model().fit(rows, answers)
        test = fold == f
        score[test] = model.predict_proba(x[test].reshape(-1, x.shape[2]))[:, 1].reshape(test.sum(), -1).max(1)
    return score


def caught(score, dog, level):
    """Share of barks caught at each noise level, with the cut-off set to allow 2% false alarms."""
    others = np.sort(score[~dog])[::-1]
    cutoff = others[int(FALSE_ALARMS * len(others))]
    return {k: float((score > cutoff)[dog & (level == k)].mean()) for k in (CLEAN, 10, 0)}, cutoff


def show(name, score, dog, level):
    r, cutoff = caught(score, dog, level)
    print(f"{name:40s} clean {r[CLEAN]:6.1%}   medium {r[10]:6.1%}   loud {r[0]:6.1%}   (cut-off {cutoff:.3f})", flush=True)
    return dict(method=name, clean=round(r[CLEAN], 4), medium_noise=round(r[10], 4),
                noise_as_loud_as_bark=round(r[0], 4), cutoff=round(float(cutoff), 4))


def save_results(name, table, clips, scores):
    """Save the summary and the raw score of every clip."""
    RESULTS.mkdir(exist_ok=True)
    with open(RESULTS / f"{name}_table.csv", "w", newline="") as f:
        w = csv.DictWriter(f, table[0].keys())
        w.writeheader()
        w.writerows(table)
    with open(RESULTS / f"{name}_clip_scores.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["file", "category", "fold", "noise", "noise_file", "level_db", *scores])
        for i, c in enumerate(clips):
            w.writerow([c["file"], c["category"], c["fold"], c["noise"], c["noise_file"] or "",
                        "clean" if c["level"] == CLEAN else c["level"], *(f"{s[i]:.5f}" for s in scores.values())])
    print(f"Saved results/{name}_table.csv and results/{name}_clip_scores.csv")
