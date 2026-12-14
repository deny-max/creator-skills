# Is the story already told? Searches YouTube with yt-dlp and prints each result's views.
# Usage: python story_check.py "rented pineapples georgian" [--n 20]
import argparse, subprocess

ap = argparse.ArgumentParser()
ap.add_argument("query")
ap.add_argument("--n", type=int, default=20)
o = ap.parse_args()
out = subprocess.run(["yt-dlp", "--flat-playlist", "--print", "%(view_count)s|%(duration)s|%(title)s",
                      f"ytsearch{o.n}:{o.query}"], capture_output=True, text=True).stdout
rows = []
for line in out.strip().splitlines():
    v, d, t = line.split("|", 2)
    rows.append((int(v) if v.isdigit() else 0, d, t))
for v, d, t in rows:
    print(f"{v:>12,}  {d:>6}s  {t}")
print("\nRead the titles: count only videos that tell THIS story. If the best of those is under ~10,000 views, the story is free.")
