#!/usr/bin/env python3
"""E03: where the picture sits. The ground is magenta (255,0,255), which the sources never use, so everything else is
the picture. Prints the measured box and the contain-fit box the project asks for, for the wide part and the square part.
  geom.py <file> [<file> ...]"""
import json, subprocess, sys


def frame(path, t):
    j = json.loads(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "json", path], capture_output=True).stdout)
    W, H = j["streams"][0]["width"], j["streams"][0]["height"]
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t), "-i", path, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:"], capture_output=True).stdout
    return W, H, raw


def box(W, H, raw):
    xs, ys = [], []
    for y in range(0, H, 2):
        row = raw[y * W * 3:(y + 1) * W * 3]
        for x in range(0, W, 2):
            r, g, b = row[x * 3], row[x * 3 + 1], row[x * 3 + 2]
            if not (r > 200 and g < 70 and b > 200):
                xs.append(x); ys.append(y)
    return (min(xs), min(ys), max(xs) + 2 - min(xs), max(ys) + 2 - min(ys)) if xs else None


def contain(W, H, w, h):
    s = min(W / w, H / h)
    return (round((W - w * s) / 2), round((H - h * s) / 2), round(w * s), round(h * s))


ok = True
for path in sys.argv[1:]:
    for t, (w, h), label in ((1.0, (960, 540), "wide"), (3.0, (720, 720), "square")):
        W, H, raw = frame(path, t)
        got, want = box(W, H, raw), contain(W, H, w, h)
        off = max(abs(a - b) for a, b in zip(got, want)) if got else None
        good = off is not None and off <= 3
        ok &= good
        print(path.rsplit("/", 1)[-1].ljust(28), label.ljust(6), "got", got, "want", want, "off", off, "ok" if good else "WRONG")
sys.exit(0 if ok else 1)
