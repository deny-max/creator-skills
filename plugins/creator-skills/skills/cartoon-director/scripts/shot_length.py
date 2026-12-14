# Seconds per shot in short videos. Soft cuts (dissolves, fast slides) are counted, which ffmpeg's
# scene filter misses: a shot change is a 32-bin gray histogram distance > 0.5 between frames 0.2 s apart.
# Usage: python shot_length.py <video.mp4> [more.mp4 ...]   -> one line per file + median
import subprocess, sys, statistics
import numpy as np

W, H, GAP, SKIP, THR = 96, 170, 6, 12, 0.5


def frames(f):
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", f, "-vf", f"scale={W}:{H},fps=30",
                                   "-f", "rawvideo", "-pix_fmt", "gray", "-"])
    return np.frombuffer(raw, np.uint8).reshape(-1, H, W)


def shot_changes(a):
    hist = [np.histogram(x, 32, (0, 255))[0] for x in a]
    d = [np.abs(hist[k] - hist[k + GAP]).sum() / (W * H) for k in range(len(a) - GAP)]
    ev, k = [], 0
    while k < len(d):
        if d[k] > THR:
            ev.append(k / 30)
            k += SKIP
        else:
            k += 1
    return ev


if __name__ == "__main__":
    vals = []
    for f in sys.argv[1:]:
        a = frames(f)
        ev = shot_changes(a)
        sps = round(len(a) / 30 / (len(ev) + 1), 2)
        vals.append(sps)
        print(f"{f}\tdur {len(a) / 30:.1f}s\tchanges {len(ev)}\tsec/shot {sps}")
    if len(vals) > 1:
        print("median sec/shot", round(statistics.median(vals), 2))
