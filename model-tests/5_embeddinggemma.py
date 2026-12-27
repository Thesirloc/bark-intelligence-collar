"""EmbeddingGemma 2 + trained layer on a smaller set of clips, next to CED-tiny on the same clips."""
import time

import numpy as np

from common import (CLEAN, DATA, RATE, SCORES, build_clips, clip_info, cross_validate, make_clip, save_results, show,
                    to_logit, trained_layer)

EMBEDDINGS = DATA / "embeddinggemma.npz"
WINDOWS = [0, 2, 4, 6]          # one 2 s window every second, to save time


def smaller_set(clips):
    """All dog clips (clean, medium, loud), 735 clean other clips and 400 noisy ones."""
    dog, fold, level, _, category = clip_info(clips)
    rng = np.random.default_rng(5)
    pick = [i for i in range(len(clips)) if dog[i] and level[i] in (CLEAN, 10, 0)]
    for name in sorted(set(category) - {"dog"}):
        for f in range(1, 6):
            pick += list(rng.choice(np.flatnonzero((category == name) & (fold == f) & (level == CLEAN)), 3, replace=False))
    pick += list(rng.choice(np.flatnonzero(~dog & (level != CLEAN)), 400, replace=False))
    return np.array(pick)


def embed(clips):
    import torch
    from sentence_transformers import SentenceTransformer
    model = SentenceTransformer("google/embeddinggemma-2", device="cpu", config_kwargs={"vision_config": None},
                                model_kwargs={"dtype": torch.float32})
    out, began = [], time.time()
    for start in range(0, len(clips), 16):
        audio = [make_clip(c)[0] for c in clips[start:start + 16]]
        windows = [{"audio": a[s * RATE:s * RATE + 2 * RATE]} for a in audio for s in range(4)]
        out.append(model.encode(windows, batch_size=16, normalize_embeddings=True).reshape(len(audio), 4, -1))
        print(f"{start + len(audio)} of {len(clips)} clips, {time.time() - began:.0f} s", flush=True)
    return np.concatenate(out)


all_clips = build_clips()
pick = smaller_set(all_clips)
clips = [all_clips[i] for i in pick]
if not EMBEDDINGS.exists():
    np.savez(EMBEDDINGS, embeddings=embed(clips))
dog, fold, level, _, _ = clip_info(clips)
data = np.load(SCORES)
loud = data["loud"][pick][:, WINDOWS]
print(f"\n{(~dog).sum()} non-bark clips")
scores = {"EmbeddingGemma 2 + trained layer": cross_validate(np.load(EMBEDDINGS)["embeddings"], loud, dog, fold, trained_layer),
          "CED-tiny + trained layer": cross_validate(to_logit(data["ced_tiny"][pick][:, WINDOWS]), loud, dog, fold, trained_layer)}
save_results("embeddinggemma", [show(n, s, dog, level) for n, s in scores.items()], clips, scores)
