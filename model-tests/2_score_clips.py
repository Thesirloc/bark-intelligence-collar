"""Run YAMNet, CED-tiny and CED-mini on all 4,760 test clips and save their raw scores."""
import os
import time
from multiprocessing import Pool

import numpy as np

from common import RATE, SCORES, STEP, YAMNET, build_clips, ced_folder, make_clip

YAMNET_WINDOW = 15600           # 0.975 s, fixed by the model
CED_WINDOW = 2 * RATE           # 2 s


def start_worker():
    global yamnet, ced
    import sherpa_onnx
    from ai_edge_litert.interpreter import Interpreter
    yamnet = Interpreter(str(YAMNET), num_threads=1)
    yamnet.allocate_tensors()
    ced = {}
    for size in ("tiny", "mini"):
        folder = ced_folder(size)
        ced[size] = sherpa_onnx.AudioTagging(sherpa_onnx.AudioTaggingConfig(
            model=sherpa_onnx.AudioTaggingModelConfig(ced=str(folder / "model.int8.onnx"), num_threads=1),
            labels=str(folder / "class_labels_indices.csv"), top_k=527))


def run_yamnet(x):
    yamnet.set_tensor(yamnet.get_input_details()[0]["index"], x)
    yamnet.invoke()
    return yamnet.get_tensor(yamnet.get_output_details()[0]["index"])[0].copy()


def run_ced(size, x):
    stream = ced[size].create_stream()
    stream.accept_waveform(RATE, x)
    scores = np.zeros(527, np.float32)
    for event in ced[size].compute(stream):
        scores[event.index] = event.prob
    return scores


def score_clip(clip):
    audio, level = make_clip(clip)
    peak = level.max() + 1e-9
    one_second = range(0, len(audio) - RATE + 1, STEP)
    two_seconds = range(0, len(audio) - CED_WINDOW + 1, STEP)
    loud = np.array([20 * np.log10(level[s:s + RATE].max() / peak + 1e-9) for s in one_second], np.float32)
    n = len(two_seconds)
    return (np.stack([run_yamnet(audio[s:s + YAMNET_WINDOW].copy()) for s in one_second]),
            np.stack([run_ced("tiny", audio[s:s + CED_WINDOW]) for s in two_seconds]),
            np.stack([run_ced("mini", audio[s:s + CED_WINDOW]) for s in two_seconds]),
            np.maximum(loud[:n], loud[2:2 + n]))


if __name__ == "__main__":
    clips = build_clips()
    began = time.time()
    done = []
    with Pool(max(1, (os.cpu_count() or 2) - 1), start_worker) as pool:
        for result in pool.imap(score_clip, clips, chunksize=10):
            done.append(result)
            if len(done) % 500 == 0:
                print(f"{len(done)} of {len(clips)} clips, {time.time() - began:.0f} s", flush=True)
    yam, tiny, mini, loud = (np.stack(part) for part in zip(*done))
    np.savez(SCORES, yamnet=yam, ced_tiny=tiny, ced_mini=mini, loud=loud)
    print(f"Saved scores for {len(clips)} clips in {time.time() - began:.0f} s")
