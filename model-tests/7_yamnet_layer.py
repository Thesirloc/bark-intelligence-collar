"""YAMNet + trained layer: what a model small enough for a collar-size chip would catch."""
import os
import time
from multiprocessing import Pool

import numpy as np

from common import (DATA, RATE, SCORES, STEP, YAMNET, build_clips, clip_info, cross_validate, make_clip,
                    save_results, show, to_logit, trained_layer)

FEATURES = DATA / "yamnet_features.npz"
WINDOW = 15600                  # 0.975 s, fixed by the model


def open_yamnet():
    from ai_edge_litert.interpreter import Interpreter
    model = Interpreter(str(YAMNET), num_threads=1, experimental_preserve_all_tensors=True)
    model.allocate_tensors()
    return model


def find_features(model):
    """The layer reads YAMNet's 1,024 internal features, just before its final list of sounds."""
    return max(t["index"] for t in model.get_tensor_details() if list(t["shape"]) == [1, 1, 1, 1024])


def start_worker(index):
    global yamnet, features
    yamnet, features = open_yamnet(), index


def read_clip(clip):
    audio, level = make_clip(clip)
    out, loud = [], []
    for s in range(0, len(audio) - RATE + 1, STEP):
        yamnet.set_tensor(yamnet.get_input_details()[0]["index"], audio[s:s + WINDOW].copy())
        yamnet.invoke()
        out.append(yamnet.get_tensor(features).ravel().copy())
        loud.append(20 * np.log10(level[s:s + RATE].max() / (level.max() + 1e-9) + 1e-9))
    return np.array(out, np.float32), np.array(loud, np.float32)


if __name__ == "__main__":
    clips = build_clips()
    if not FEATURES.exists():
        began = time.time()
        with Pool(max(1, (os.cpu_count() or 2) - 1), start_worker, (find_features(open_yamnet()),)) as pool:
            done = pool.map(read_clip, clips, chunksize=20)
        np.savez(FEATURES, x=np.stack([d[0] for d in done]), loud=np.stack([d[1] for d in done]))
        print(f"Read {len(clips)} clips in {time.time() - began:.0f} s")
    dog, fold, level, _, _ = clip_info(clips)
    small, big = np.load(FEATURES), np.load(SCORES)
    scores = {"YAMNet + trained layer": cross_validate(small["x"], small["loud"], dog, fold, trained_layer),
              "CED-tiny + trained layer": cross_validate(to_logit(big["ced_tiny"]), big["loud"], dog, fold, trained_layer)}
    save_results("yamnet_layer", [show(n, s, dog, level) for n, s in scores.items()], clips, scores)
