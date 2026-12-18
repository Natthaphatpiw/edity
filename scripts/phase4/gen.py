#!/usr/bin/env python3
"""Phase 4 test media. Every frame carries its own index as a block code, every whole source second a beep.

Code: an 8 x 12 grid scaled up with nearest neighbour. Rows 0-1 hold the frame index (16 bits, MSB first,
white = 1), rows 2-3 hold the same bits inverted, so a reader compares each cell with its twin and no
threshold is needed. Rows 4-11 are a colour field that changes every second, with a bar that moves every frame.
Usage: gen.py <out dir>
"""
import colorsys, json, os, subprocess, sys

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)


def frame(index, fps, green=False):
    px = []
    second = index // fps
    r, g, b = (int(v * 255) for v in colorsys.hsv_to_rgb((second * 0.13) % 1, 0.65, 0.85))
    for row in range(12):
        for col in range(8):
            if row < 4:
                bit = (index >> (15 - ((row % 2) * 8 + col))) & 1
                if row >= 2:
                    bit ^= 1
                v = 255 if bit else 0
                px += [v, v, v]
            elif green:
                # a green screen: green everywhere but a red square that walks across
                px += [230, 30, 40] if (row in (7, 8) and col == index % 8) else [0, 177, 64]
            elif col == index % 8 and row >= 10:
                px += [250, 250, 250]
            else:
                px += [r, g, b]
    return bytes(px)


def make(name, w, h, fps, seconds, audio=True, keep=None, rotate=False, green=False, crf=18, gop=None):
    """keep(n, t) -> bool drops frames for a variable frame rate file"""
    path = os.path.join(OUT, name)
    n = int(round(seconds * fps))
    vf = f"scale={w}:{h}:flags=neighbor,format=yuv420p"
    if keep is not None:
        vf = f"select='{keep}'," + vf
    if rotate:
        vf += ",transpose=clock"
    cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
           "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "8x12", "-r", str(fps), "-i", "-"]
    if audio:
        cmd += ["-f", "lavfi", "-i", f"aevalsrc=0.6*sin(2*PI*1000*t)*lt(mod(t\\,1)\\,0.03):s=48000:d={seconds}"]
    cmd += ["-vf", vf, "-c:v", "libx264", "-preset", "veryfast", "-crf", str(crf), "-g", str(gop or fps * 2), "-bf", "2",
            "-profile:v", "high", "-movflags", "+faststart"]
    if keep is not None:
        cmd += ["-fps_mode", "vfr"]
    if audio:
        cmd += ["-c:a", "aac", "-b:a", "128k", "-ac", "2", "-shortest"]
    tmp = path + (".tmp.mp4" if rotate else "")
    cmd += [tmp]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for i in range(n):
        p.stdin.write(frame(i, fps, green))
    p.stdin.close()
    if p.wait():
        raise SystemExit(f"ffmpeg failed for {name}")
    if rotate:
        # pixels were turned clockwise, so the player must turn them back: 90 degrees counter-clockwise
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-display_rotation:v:0", "90", "-i", tmp,
                        "-c", "copy", "-movflags", "+faststart", path], check=True)
        os.remove(tmp)
    return path


def tone(name, seconds, hz, offset, length=0.03, every=1.0):
    path = os.path.join(OUT, name)
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i",
                    f"aevalsrc=0.6*sin(2*PI*{hz}*t)*gte(mod(t-{offset}\\,{every})\\,0)*lt(mod(t-{offset}\\,{every})\\,{length})*gte(t\\,{offset}):s=48000:d={seconds}",
                    "-c:a", "aac", "-b:a", "128k", "-ac", "2", path], check=True)
    return path


def picture(name, w, h):
    path = os.path.join(OUT, name)
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i",
                    f"color=c=0xF2B705:s={w}x{h},format=rgba,geq=r='if(lt(hypot(X-W/2\\,Y-H/2)\\,W*0.42)\\,242\\,30)':g='if(lt(hypot(X-W/2\\,Y-H/2)\\,W*0.42)\\,183\\,60)':b='if(lt(hypot(X-W/2\\,Y-H/2)\\,W*0.42)\\,5\\,200)':a='if(lt(hypot(X-W/2\\,Y-H/2)\\,W*0.48)\\,255\\,0)'",
                    "-frames:v", "1", path], check=True)
    return path


def tagged(name, source, matrix):
    """the first 3 seconds of a file again, with a colour tag: 6 = BT.601, 1 = BT.709. The pixels stay the same"""
    path = os.path.join(OUT, name)
    tag = {6: "smpte170m", 1: "bt709"}[matrix]
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", os.path.join(OUT, source), "-t", "3", "-c", "copy",
                    "-bsf:v", f"h264_metadata=colour_primaries={matrix}:transfer_characteristics={matrix}:matrix_coefficients={matrix}",
                    "-color_primaries", tag, "-color_trc", tag, "-colorspace", tag, "-movflags", "+faststart", path], check=True)
    return path


made = {}
made["e01-2s-60.mp4"] = make("e01-2s-60.mp4", 360, 640, 60, 2)
made["e02-15s-30.mp4"] = make("e02-15s-30.mp4", 540, 960, 30, 15)
made["e03-wide-5s.mp4"] = make("e03-wide-5s.mp4", 960, 540, 30, 5)
made["e03-square-5s.mp4"] = make("e03-square-5s.mp4", 720, 720, 30, 5)
made["e04-60s-30.mp4"] = make("e04-60s-30.mp4", 540, 960, 30, 60)
made["e04-green-6s.mp4"] = make("e04-green-6s.mp4", 540, 960, 30, 6, audio=False, green=True)
made["e04-picture.png"] = picture("e04-picture.png", 400, 400)
made["e05-300s-30.mp4"] = make("e05-300s-30.mp4", 540, 960, 30, 300, crf=23, gop=150)
# drop every third frame in odd seconds: frames last 1/60 or 1/30 s
made["e05-vfr-10s.mp4"] = make("e05-vfr-10s.mp4", 540, 960, 60, 10, keep="not(eq(mod(n\\,3)\\,2)*eq(mod(floor(t)\\,2)\\,1))")
made["e05-rotated-10s.mp4"] = make("e05-rotated-10s.mp4", 540, 960, 30, 10, rotate=True)
made["e05-silent-5s.mp4"] = make("e05-silent-5s.mp4", 540, 960, 30, 5, audio=False)
made["e05-music-20s.m4a"] = tone("e05-music-20s.m4a", 20, 2000, 0.5)
made["e05-sfx.m4a"] = tone("e05-sfx.m4a", 0.5, 3000, 0.1, length=0.05, every=10)
made["e07-720.mp4"] = make("e07-720.mp4", 720, 1280, 30, 5)
made["e07-1080.mp4"] = make("e07-1080.mp4", 1080, 1920, 30, 5)
made["e07-4k.mp4"] = make("e07-4k.mp4", 2160, 3840, 30, 5, crf=24)
made["e08-tag601.mp4"] = tagged("e08-tag601.mp4", "e04-green-6s.mp4", 6)
made["e08-tag709.mp4"] = tagged("e08-tag709.mp4", "e04-green-6s.mp4", 1)
json.dump({k: os.path.basename(v) for k, v in made.items()}, open(os.path.join(OUT, "media.json"), "w"), indent=1)
print("made", len(made))
