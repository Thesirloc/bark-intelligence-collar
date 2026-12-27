"""Download the test recordings and models into the data folder. Add --tabpfn for the TabPFN test."""
import sys
import tarfile
import urllib.request
import zipfile

from common import DATA, ESC50, TABPFN, YAMNET, ced_folder

ESC50_URL = "https://github.com/karolpiczak/ESC-50/archive/refs/heads/master.zip"
YAMNET_URL = "https://storage.googleapis.com/mediapipe-models/audio_classifier/yamnet/float32/1/yamnet.tflite"
CED_URL = "https://github.com/k2-fsa/sherpa-onnx/releases/download/audio-tagging-models/{}.tar.bz2"
TABPFN_URL = "https://huggingface.co/Prior-Labs/TabPFN-v2-clf/resolve/main/tabpfn-v2-classifier.ckpt"


def download(url, path):
    if path.exists():
        return
    print("Downloading", path.name)
    part = path.with_name(path.name + ".part")
    with urllib.request.urlopen(url) as r, open(part, "wb") as f:
        while block := r.read(1 << 20):
            f.write(block)
    part.rename(path)


DATA.mkdir(exist_ok=True)
download(YAMNET_URL, YAMNET)

for size in ("tiny", "mini"):
    folder = ced_folder(size)
    if not folder.exists():
        archive = DATA / f"{folder.name}.tar.bz2"
        download(CED_URL.format(folder.name), archive)
        with tarfile.open(archive) as t:
            t.extractall(DATA, filter="data")

if not (ESC50 / "audio").exists():
    archive = DATA / "esc50.zip"
    download(ESC50_URL, archive)
    with zipfile.ZipFile(archive) as z:
        z.extractall(DATA, [n for n in z.namelist() if n.endswith((".wav", "esc50.csv", "LICENSE"))])

if "--tabpfn" in sys.argv:
    download(TABPFN_URL, TABPFN)
print("Ready.")
