# Measure camera behaviour in short videos: pan + zoom per frame (phase correlation over a small scale search),
# hard cuts, holds (camera still), share of frames with the camera moving, fast moves.
# Usage: python camera_measure.py <dir with <id>.mp4 [+ pick.txt id|date|views|title]> <out.json> [more files...]
import json, os, subprocess, sys
import numpy as np

W, H = 96, 170
SCALES = [0.97, 0.98, 0.99, 1.0, 1.01, 1.02, 1.03]


def frames(f):
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", f, "-vf", f"scale={W}:{H},fps=30",
                                   "-f", "rawvideo", "-pix_fmt", "gray", "-"])
    return np.frombuffer(raw, np.uint8).reshape(-1, H, W).astype(np.float32)


WIN = np.outer(np.hanning(H), np.hanning(W)).astype(np.float32)


def zoom(img, s):
    # centre zoom by s with bilinear sampling
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    cy, cx = (H - 1) / 2, (W - 1) / 2
    y = (yy - cy) / s + cy
    x = (xx - cx) / s + cx
    y0 = np.clip(np.floor(y).astype(int), 0, H - 2); x0 = np.clip(np.floor(x).astype(int), 0, W - 2)
    fy = np.clip(y - y0, 0, 1); fx = np.clip(x - x0, 0, 1)
    a = img[y0, x0]; b = img[y0, x0 + 1]; c = img[y0 + 1, x0]; d = img[y0 + 1, x0 + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def phase(a, b):
    A = np.fft.fft2((a - a.mean()) * WIN); B = np.fft.fft2((b - b.mean()) * WIN)
    R = A * np.conj(B); R /= np.abs(R) + 1e-6
    r = np.fft.ifft2(R).real
    i = np.unravel_index(np.argmax(r), r.shape)
    dy, dx = [(v if v < n // 2 else v - n) for v, n in zip(i, r.shape)]
    return r[i], dx, dy


def measure(f):
    fr = frames(f)
    n = len(fr)
    diff = np.abs(np.diff(fr, axis=0)).mean(axis=(1, 2))
    cuts = diff > 30
    pan, zm = np.zeros(n - 1), np.zeros(n - 1)
    for k in range(n - 1):
        if cuts[k]:
            continue
        best = (-1, 0, 0, 1.0)
        for s in SCALES:
            p, dx, dy = phase(zoom(fr[k], s), fr[k + 1])
            if p > best[0]:
                best = (p, dx, dy, s)
        pan[k] = np.hypot(best[1], best[2]) / W * 100   # % of frame width per frame
        zm[k] = abs(best[3] - 1) * 100                  # % zoom per frame
    move = ((pan > 0.5) | (zm > 0.5)) & ~cuts
    fast = ((pan > 3) | (zm > 1.5)) & ~cuts
    # holds: runs of >= 15 frames with the camera still
    holds, run = [], 0
    for m, c in zip(move, cuts):
        if not m and not c:
            run += 1
        else:
            if run >= 15:
                holds.append(run)
            run = 0
    if run >= 15:
        holds.append(run)
    valid = (~cuts).sum()
    return dict(dur=round(n / 30, 1), cuts=int(cuts.sum()),
                camera_moving_pct=round(100 * move.sum() / valid), fast_pct=round(100 * fast.sum() / valid, 1),
                holds=len(holds), longest_hold_s=round(max(holds) / 30, 2) if holds else 0,
                mean_pan=round(float(pan[move].mean()), 2) if move.any() else 0)


if __name__ == "__main__":
    src, out = sys.argv[1], sys.argv[2]
    meta = {}
    pick = os.path.join(src, "pick.txt")
    if os.path.exists(pick):
        for line in open(pick, encoding="utf8"):
            vid, date, views, title = line.strip().split("|", 3)
            meta[vid] = dict(date=date, views=int(views), title=title)
    files = [os.path.join(src, x) for x in sorted(os.listdir(src)) if x.endswith(".mp4")] + sys.argv[3:]
    rows = []
    for f in files:
        vid = os.path.splitext(os.path.basename(f))[0]
        r = dict(id=vid, **meta.get(vid, {}), **measure(f))
        rows.append(r)
        print(r, flush=True)
    keys = ["cuts", "camera_moving_pct", "fast_pct", "holds", "longest_hold_s", "mean_pan"]
    summ = {k: float(np.median([r[k] for r in rows])) for k in keys}
    summ["n"] = len(rows)
    print("median", summ)
    json.dump(dict(rows=rows, median=summ), open(out, "w"), indent=1)
