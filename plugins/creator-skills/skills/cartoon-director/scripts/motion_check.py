# The critic: run on a finished render. Fails on frozen stretches and on shots that are too long.
# Usage: python motion_check.py <render.mp4> [--freeze 1.0] [--max-shot 3.2]
import argparse, re, subprocess, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from shot_length import frames, shot_changes

ap = argparse.ArgumentParser()
ap.add_argument("video")
ap.add_argument("--freeze", type=float, default=1.0, help="seconds of still picture that count as frozen")
ap.add_argument("--max-shot", type=float, default=3.2, help="target: average seconds per shot")
o = ap.parse_args()

log = subprocess.run(["ffmpeg", "-hide_banner", "-i", o.video, "-vf", f"freezedetect=n=0.001:d={o.freeze}",
                      "-map", "0:v", "-f", "null", "-"], capture_output=True, text=True).stderr
freezes = re.findall(r"freeze_start: ([\d.]+)", log)
a = frames(o.video)
ev = shot_changes(a)
sps = len(a) / 30 / (len(ev) + 1)
print(f"frames            {len(a)}")
print(f"frozen stretches  {len(freezes)}  {' '.join(freezes)}")
print(f"seconds per shot  {sps:.2f}  (target <= {o.max_shot})")
ok = not freezes and sps <= o.max_shot
print("PASS" if ok else "FAIL")
sys.exit(0 if ok else 1)
