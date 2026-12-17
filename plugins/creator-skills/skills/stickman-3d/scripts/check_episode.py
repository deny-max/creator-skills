#!/usr/bin/env python3
"""Check a rendered film with numbers: frozen pictures, black frames, seconds per shot, loudness, length.

  python check_episode.py film.mp4
  python check_episode.py film.mp4 --episode .      # takes the cuts from episode.js instead of guessing them
Prints one line per check and PASS or FAIL. Needs ffmpeg; Node only for --episode.
"""
import argparse, json, re, subprocess, sys
from pathlib import Path

W, H = 64, 36


def ff(args):
    return subprocess.run(["ffmpeg", "-hide_banner", "-nostats", *args], capture_output=True)


def probe(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height,avg_frame_rate:format=duration", "-of", "json", path], capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"cannot read {path}: {r.stderr.strip()}")
    return json.loads(r.stdout)


def cuts_from_picture(path, fps):
    raw = ff(["-v", "error", "-i", path, "-vf", f"scale={W}:{H}", "-f", "rawvideo", "-pix_fmt", "gray", "-"]).stdout
    n, size = len(raw) // (W * H), W * H
    diff = [0.0] + [sum(abs(a - b) for a, b in zip(raw[(i - 1) * size:i * size], raw[i * size:(i + 1) * size])) / size for i in range(1, n)]
    out = []
    for i in range(2, n - 1):  # a cut is one big jump between two calm neighbours
        near = max(diff[i - 2], diff[i - 1], diff[i + 1])
        if diff[i] > 9 and diff[i] > near * 2.2 and (not out or i / fps - out[-1] > 0.4):
            out.append(i / fps)
    return out


def cuts_from_episode(folder):
    js = ("import('%s').then(m=>{const {ep,words}=m.readEpisode(process.argv[1]);console.log(JSON.stringify(m.shotTimes(ep,words).slice(1).map(s=>s.a)))})"
          % (Path(__file__).resolve().parent / "sync.mjs").as_uri())
    r = subprocess.run(["node", "--input-type=module", "-e", js, str(Path(folder).resolve())], capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"cannot read {folder}/episode.js: {r.stderr.strip()[-400:]}")
    return json.loads(r.stdout)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("video"); p.add_argument("--episode"); p.add_argument("--freeze", type=float, default=0.7); p.add_argument("--max-average", type=float, default=3.2)
    p.add_argument("--max-shot", type=float, default=5.0); p.add_argument("--lufs", type=float, default=-14.0)
    a = p.parse_args()
    info = probe(a.video); v = next(s for s in info["streams"] if s["codec_type"] == "video"); sound = any(s["codec_type"] == "audio" for s in info["streams"])
    num, den = map(int, v["avg_frame_rate"].split("/")); fps, dur, rows = num / den, float(info["format"]["duration"]), []

    log = ff(["-i", a.video, "-vf", f"freezedetect=n=0.0006:d={a.freeze},blackdetect=d=0.1:pix_th=0.06:pic_th=0.995", "-an", "-f", "null", "-"]).stderr.decode(errors="replace")
    frozen = [f"{float(x):.2f}" for x in re.findall(r"freeze_start: ([\d.]+)", log)]
    black = [(float(x), float(y)) for x, y in re.findall(r"black_start:([\d.]+) black_end:([\d.]+)", log)]
    inside = [f"{x:.2f}-{y:.2f}" for x, y in black if x > 0.3 and y < dur - 0.6]
    cuts = cuts_from_episode(a.episode) if a.episode else cuts_from_picture(a.video, fps)
    edges = [0.0, *cuts, dur]; shots = [b - x for x, b in zip(edges, edges[1:])]; average, longest = sum(shots) / len(shots), max(shots)

    rows.append((True, "picture", f"{v['width']}x{v['height']}, {fps:g} fps, {dur:.2f} s"))
    rows.append((not frozen, "frozen pictures", "none" if not frozen else "at " + " ".join(frozen)))
    rows.append((not inside, "black inside the film", "none" if not inside else " ".join(inside)))
    rows.append((average <= a.max_average, "seconds per shot", f"{average:.2f} on average over {len(shots)} shots (limit {a.max_average})"))
    rows.append((longest <= a.max_shot, "longest shot", f"{longest:.2f} s, starts at {edges[shots.index(longest)]:.2f} (limit {a.max_shot})"))
    if sound:
        out = ff(["-i", a.video, "-af", "ebur128=peak=true", "-vn", "-f", "null", "-"]).stderr.decode(errors="replace").rsplit("Summary:", 1)[-1]
        lufs, peak = float(re.search(r"I:\s+(-?[\d.]+) LUFS", out).group(1)), float(re.search(r"Peak:\s+(-?[\d.]+|-inf) dBFS", out).group(1))
        rows.append((abs(lufs - a.lufs) <= 1.5, "loudness", f"{lufs:.1f} LUFS (target {a.lufs:g} +- 1.5)")); rows.append((peak <= -0.5, "highest peak", f"{peak:.1f} dBTP (limit -0.5)"))
    else:
        rows.append((None, "sound", "no sound track: the film is silent, add a voice before you publish"))
    for ok, name, text in rows:
        print(f"{'WARN' if ok is None else 'ok  ' if ok else 'FAIL'}  {name:<24}{text}")
    if any(not ok and name in ("loudness", "highest peak") for ok, name, _ in rows):
        print(f'      fix the sound without a new render: ffmpeg -i "{a.video}" -c:v copy -af "volume={a.lufs - lufs:.1f}dB,alimiter=limit=0.8:level=false" -ar 48000 -c:a aac -b:a 192k loud.mp4')
    good = all(r[0] is not False for r in rows); print("PASS" if good else "FAIL"); sys.exit(0 if good else 1)


if __name__ == "__main__":
    main()
