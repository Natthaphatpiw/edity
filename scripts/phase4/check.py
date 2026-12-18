#!/usr/bin/env python3
"""Phase 4 checker. Reads the frame code of every output frame and every beep, and compares both with what the
project says should be there.

  check.py calibrate <evidence dir>                     reads every source file: code == frame index, beeps on whole seconds
  check.py export <evidence dir> <case> <file> [--json out]   checks one export against projects/<case>.json

A frame code is 16 bits in rows 0-1 of an 8 x 12 grid, the same bits inverted in rows 2-3: a bit is 1 when its cell is
brighter than its twin, so no threshold is needed; a pair closer than 40 grey levels is unreadable (a blend, a cut).
Beeps: 1 kHz on each whole source second (30 ms), music 2 kHz at k + 0.5 s, sound effect 3 kHz.
"""
import array, bisect, json, os, subprocess, sys
from fractions import Fraction as Q


def q(x):
    """an exact number for a time or speed written in the project"""
    return Q(x).limit_denominator(1_000_000)

FF = ["ffmpeg", "-hide_banner", "-v", "error", "-nostdin"]


def probe(path):
    j = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", path], capture_output=True, check=True).stdout)
    v = next((s for s in j["streams"] if s["codec_type"] == "video"), None)
    a = next((s for s in j["streams"] if s["codec_type"] == "audio"), None)
    return j, v, a


def shown_size(v):
    """width and height as a player shows them (a 90 degree turn swaps them)"""
    w, h = v["width"], v["height"]
    rot = 0
    for sd in v.get("side_data_list", []):
        if "rotation" in sd:
            rot = int(sd["rotation"])
    if "rotate" in v.get("tags", {}):
        rot = int(v["tags"]["rotate"])
    return (h, w) if abs(rot) % 180 == 90 else (w, h)


def frame_times(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "frame=best_effort_timestamp_time", "-of", "csv=p=0", path],
                         capture_output=True, text=True, check=True).stdout.split()
    return [float(x.strip(",")) for x in out if x.strip(",") not in ("", "N/A")]


def codes(path, rect=None):
    """(time, code or None, weakest pair) for every frame. rect = (x, y, w, h) of the picture inside the frame"""
    vf = ("crop=%d:%d:%d:%d," % (rect[2], rect[3], rect[0], rect[1]) if rect else "") + "scale=8:12:flags=area,format=gray"
    raw = subprocess.run(FF + ["-i", path, "-vf", vf, "-fps_mode", "passthrough", "-f", "rawvideo", "pipe:"], capture_output=True, check=True).stdout
    times = frame_times(path)
    n = len(raw) // 96
    out = []
    for i in range(n):
        g = raw[i * 96:(i + 1) * 96]
        value, weakest = 0, 255
        for b in range(16):
            row, col = b // 8, b % 8
            top, twin = g[row * 8 + col], g[(row + 2) * 8 + col]
            weakest = min(weakest, abs(top - twin))
            value = (value << 1) | (1 if top > twin else 0)
        out.append((times[i] if i < len(times) else None, value if weakest >= 40 else None, weakest))
    return out


def samples(path, rate=48000):
    raw = subprocess.run(FF + ["-i", path, "-vn", "-ac", "1", "-ar", str(rate), "-f", "s16le", "pipe:"], capture_output=True, check=True).stdout
    a = array.array("h")
    a.frombytes(raw)
    return a


def beeps(a, rate=48000, threshold=0.06, quiet=0.05):
    """onsets of tones: (time, frequency, peak). A tone starts when the signal passes the threshold after `quiet` seconds below half of it"""
    thr = int(threshold * 32768)
    block = rate // 1000
    peaks = [max(max(a[i:i + block]), -min(a[i:i + block])) for i in range(0, len(a) - block, block)]
    found, last = [], -10 ** 9
    for k, p in enumerate(peaks):
        if p < thr:
            continue
        # a new tone when nothing was loud for `quiet` seconds (a soft start that rises through the line still counts)
        fresh = k - last > quiet * 1000
        last = k
        if fresh:
            start = k * block
            first = next(j for j in range(start, start + block) if abs(a[j]) >= thr)
            # back up to where the tone really begins (the first swing above a tenth of the threshold)
            j = first
            while j > start - block and abs(a[j - 1]) >= thr // 10:
                j -= 1
            seg = a[first:first + int(rate * 0.012)]
            crossings = sum(1 for i in range(1, len(seg)) if (seg[i - 1] < 0) != (seg[i] < 0))
            freq = crossings / 2 / (len(seg) / rate) if len(seg) > 10 else 0
            found.append((j / rate, round(freq, -1), max(peaks[k:k + 30]) / 32768))
    return found


def rect_for(W, H, w, h, fit):
    s = min(W / w, H / h) if fit == "contain" else max(W / w, H / h)
    rw, rh = w * s, h * s
    x, y = (W - rw) / 2, (H - rh) / 2
    # crop to what is on screen
    x0, y0, x1, y1 = max(0, x), max(0, y), min(W, x + rw), min(H, y + rh)
    return (round(x0), round(y0), round(x1 - x0), round(y1 - y0))


# ---------------------------------------------------------------- calibration of the sources

def source_table(path):
    """code of every source frame and its time from the first frame; cached next to the media"""
    cache = path + ".codes.json"
    if os.path.exists(cache) and os.path.getmtime(cache) > os.path.getmtime(path):
        return json.load(open(cache))
    rows = codes(path)
    t0 = rows[0][0] or 0
    table = [[round(t - t0, 6), c] for t, c, _ in rows]
    json.dump(table, open(cache, "w"))
    return table


def calibrate(d):
    media = os.path.join(d, "media")
    report = {}
    for f in sorted(os.listdir(media)):
        if not f.endswith(".mp4"):
            continue
        path = os.path.join(media, f)
        _, v, a = probe(path)
        table = source_table(path)
        bad = sum(1 for _, c in table if c is None)
        fps = eval(v["r_frame_rate"])
        # a constant rate file: code i at frame i; the variable one keeps its original 60 fps numbers
        wrong = sum(1 for i, (t, c) in enumerate(table) if c is not None and ("vfr" not in f and c != i or "vfr" in f and abs(c / 60 - t) > 0.001))
        line = {"frames": len(table), "unreadable": bad, "wrong": wrong, "shown": shown_size(v), "fps": round(fps, 3)}
        if a:
            bs = beeps(samples(path))
            line["beeps"] = len(bs)
            line["beep_error_ms"] = round(max(abs(t - round(t)) for t, _, _ in bs) * 1000, 2) if bs else None
            line["freqs"] = sorted({fq for _, fq, _ in bs})
        report[f] = line
        print(f.ljust(24), line)
    for f in sorted(os.listdir(media)):
        if f.endswith(".m4a"):
            bs = beeps(samples(os.path.join(media, f)))
            print(f.ljust(24), {"beeps": len(bs), "first": [round(t, 4) for t, _, _ in bs[:3]], "freqs": sorted({fq for _, fq, _ in bs})})
    return report


# ---------------------------------------------------------------- one export

RATES = {}

def check(d, case, path):
    spec = json.load(open(os.path.join(d, "projects", case + ".json")))
    p = spec["project"]
    assets = {a["id"]: a for a in p["assets"]}
    main_id = next(t["id"] for t in p["tracks"] if t["kind"] == "video")
    main = sorted([c for c in p["clips"] if c["trackId"] == main_id], key=lambda c: c["start"])
    length = max(c["start"] + c["duration"] for c in p["clips"])
    j, v, a = probe(path)
    W, H = v["width"], v["height"]
    fps = eval(v["r_frame_rate"])
    frames = frame_times(path)
    res = {"case": case, "file": os.path.basename(path), "size": [W, H], "fps": round(fps, 3), "frames": len(frames),
           "duration": round(float(j["format"]["duration"]), 4), "project_length": round(length, 4), "has_audio": a is not None}
    res["expected_frames"] = int(-(-round(length * fps, 6) // 1))
    # transitions blend two pictures: those frames are not read
    blends = [(c["start"], c["start"] + c["transition"]["duration"]) for c in main if c.get("transition") and c["transition"]["type"] != "none"]

    # ---- pictures: read each frame inside the rect its clip is drawn in
    groups = {}
    for c in main:
        src = assets[c["assetId"]]
        sw, sh = src["width"], src["height"]
        rect = rect_for(W, H, sw, sh, c.get("fit", "cover"))
        groups.setdefault(rect, []).append(c)
    read = {}
    for rect, clips in groups.items():
        rows = codes(path, rect if rect != (0, 0, W, H) else None)
        for i, (t, code, weak) in enumerate(rows):
            if any(c["start"] - 1e-6 <= t < c["start"] + c["duration"] - 1e-6 for c in clips):
                read[i] = (t, code, weak)
    checked = exact = unread = grace = 0
    worst = []
    deltas = {}
    t0 = frames[0] if frames else 0
    rate = Q(v["r_frame_rate"])
    # a constant rate file: frame i is at i / rate exactly; anything else is reported
    res["uneven_frames"] = sum(1 for i, t in enumerate(frames) if abs((t - t0) - float(i / rate)) > 0.0015)
    for i, t in enumerate(frames):
        tt = Q(i) / rate
        c = next((c for c in main if q(c["start"]) <= tt < q(c["start"]) + q(c["duration"])), None)
        if c is None or any(q(a0) <= tt < q(b0) for a0, b0 in blends):
            continue
        src = assets[c["assetId"]]
        sp = os.path.join(d, "media", src["name"])
        table = source_table(sp)
        s = q(c["trimStart"]) + (tt - q(c["start"])) * q(c["speed"])
        srate = Q(probe(sp)[1]["r_frame_rate"]) if sp not in RATES else RATES[sp]
        RATES[sp] = srate
        if "vfr" in src["name"]:
            k = bisect.bisect_right([x[0] for x in table], float(s) + 5e-6) - 1
        else:
            k = min(len(table) - 1, int(s * srate))
        want = table[max(0, k)][1]
        # the same rule with 2 ms of grace: a source time that falls just short of a frame takes that frame
        if "vfr" in src["name"]:
            kg = bisect.bisect_right([x[0] for x in table], float(s) + 0.002) - 1
        else:
            kg = min(len(table) - 1, int((s + Q(1, 500)) * srate))
        want_grace = table[max(0, kg)][1]
        got = read.get(i, (tt, None, 0))[1]
        checked += 1
        if got is None:
            unread += 1
            continue
        tt = float(tt)
        if got == want:
            exact += 1
        if got in (want, want_grace):
            grace += 1
        if got != want:
            # how far off, in source frames
            gi = next((n for n, x in enumerate(table) if x[1] == got), None)
            dk = (gi - k) if gi is not None else None
            deltas[dk] = deltas.get(dk, 0) + 1
            if len(worst) < 8:
                worst.append({"frame": i, "t": round(tt, 4), "clip_src": round(float(s), 4), "want": want, "got": got, "off_frames": dk})
    res["video"] = {"checked": checked, "exact": exact, "exact_with_2ms_grace": grace, "unreadable": unread, "off_by": {str(k): v for k, v in sorted(deltas.items(), key=lambda x: (x[0] is None, x[0] or 0))}, "examples": worst}

    # ---- sound: every tone the project should make, and every tone the file has
    want = []
    for c in p["clips"]:
        if c["type"] not in ("video", "audio") or c.get("muted"):
            continue
        track = next(t for t in p["tracks"] if t["id"] == c["trackId"])
        if track.get("muted"):
            continue
        src = assets[c["assetId"]]
        if c["type"] == "video" and not src.get("hasAudio"):
            continue
        name = src["name"]
        sp = c.get("speed", 1)
        if name.startswith("e05-music"):
            kind, first, every, span = "music", 0.5, 1.0, src["duration"]
        elif name.startswith("e05-sfx"):
            kind, first, every, span = "sfx", 0.1, 10.0, src["duration"]
        else:
            kind, first, every, span = "beep", 0.0, 1.0, src["duration"]
        end = c["start"] + c["duration"]
        loop = c.get("loop", False)
        base = 0.0
        while True:
            n = first
            while n < span - 1e-6:
                if loop or (c["trimStart"] - 1e-6 <= n < c["trimStart"] + c["duration"] * sp - 1e-6):
                    t = c["start"] + base + ((n - c["trimStart"]) / sp if not loop else n)
                    if c["start"] - 1e-6 <= t < end - 0.02:
                        fade = 1.0
                        if c.get("fadeIn") and t - c["start"] < c["fadeIn"]:
                            fade = (t - c["start"]) / c["fadeIn"]
                        if c.get("fadeOut") and end - t < c["fadeOut"]:
                            fade = min(fade, (end - t) / c["fadeOut"])
                        want.append({"t": t, "kind": kind, "gain": fade * c.get("volume", 1)})
                n += every
            if not loop:
                break
            base += span
            if c["start"] + base >= end:
                break
    want.sort(key=lambda x: x["t"])
    got = beeps(samples(path)) if a else []
    used, errs = set(), {"beep": [], "music": [], "sfx": []}
    missing = []
    for w in want:
        best = None
        for gi, (t, fq, pk) in enumerate(got):
            if gi in used or abs(t - w["t"]) > 0.06:
                continue
            if best is None or abs(t - w["t"]) < abs(got[best][0] - w["t"]):
                best = gi
        if best is None:
            # a tone under the fades can be too quiet to find; only a clear one counts as missing
            if w["gain"] * 0.6 >= 0.12:
                missing.append({"t": round(w["t"], 4), "kind": w["kind"]})
            continue
        used.add(best)
        errs[w["kind"]].append((w["t"], got[best][0] - w["t"]))
    extra = [{"t": round(t, 4), "hz": fq} for gi, (t, fq, pk) in enumerate(got) if gi not in used]
    audio = {"wanted": len(want), "found": len(got), "missing": missing[:12], "missing_count": len(missing), "extra": extra[:12], "extra_count": len(extra)}
    for k, e in errs.items():
        if e:
            ms = [x * 1000 for _, x in e]
            audio[k] = {"n": len(e), "mean_ms": round(sum(ms) / len(ms), 2), "min_ms": round(min(ms), 2), "max_ms": round(max(ms), 2)}
            if len(e) > 20:
                # drift: error at the end against error at the start
                head = [x for t, x in e if t < 30]
                tail = [x for t, x in e if t > length - 30]
                if head and tail:
                    audio[k]["drift_ms"] = round((sum(tail) / len(tail) - sum(head) / len(head)) * 1000, 2)
    res["audio"] = audio
    frame_ms = 1000 / fps
    off = [abs(x) for k in errs for _, x in errs[k]]
    res["verdict"] = {
        "frames_exact": checked > 0 and grace == checked - unread and unread <= max(1, checked // 200),
        "length_ok": abs(len(frames) - res["expected_frames"]) <= 1,
        "sound_in_sync": (max(off) * 1000 <= frame_ms) if off else not want,
        "no_missing_sound": not missing,
    }
    return res


if __name__ == "__main__":
    if sys.argv[1] == "calibrate":
        calibrate(sys.argv[2])
    elif sys.argv[1] == "export":
        r = check(sys.argv[2], sys.argv[3], sys.argv[4])
        if "--json" in sys.argv:
            json.dump(r, open(sys.argv[sys.argv.index("--json") + 1], "w"), ensure_ascii=False, indent=1)
        print(json.dumps({k: r[k] for k in ("case", "file", "size", "fps", "frames", "expected_frames", "verdict")}, ensure_ascii=False))
        print(" video", json.dumps(r["video"], ensure_ascii=False))
        print(" audio", json.dumps(r["audio"], ensure_ascii=False))
