#!/usr/bin/env python3
"""Find when every word of a voice file is spoken and how loud it is. Writes assets/words.js for the film.

  python words.py assets/voice.wav                      # listens to the voice (faster-whisper, openai-whisper or whisper.cpp)
  python words.py assets/voice.wav --script script.txt  # also corrects the spelling with your script
  python words.py assets/voice.wav --script script.txt --even   # no whisper at all: spreads the words over the parts where somebody speaks
  python words.py --script script.txt --even --wpm 160  # no voice yet: a silent timing to block the shots with
  python words.py assets/voice.wav --from ww.json       # reuse word times made by whisper.cpp or another tool

No key, no account, no network call by this script (a whisper package may download its model once).
"""
import argparse, array, difflib, json, math, re, shutil, subprocess, sys, tempfile, wave
from pathlib import Path

FPS = 30
HELP = """No speech recogniser found. Pick one, then run this command again:
  pip install faster-whisper          (recommended: fast on a CPU, no extra setup)
  pip install openai-whisper          (the original)
  whisper.cpp: put whisper-cli on PATH and pass --model-file path/to/ggml-base.en.bin
Or skip recognition: add  --script script.txt --even  to spread the words of your script over the voice."""


def norm(w):
    return re.sub(r"[^a-z0-9]", "", w.lower())


def read_mono(path, rate=16000):
    if not shutil.which("ffmpeg"):
        sys.exit("ffmpeg is not on PATH. Install it (winget install ffmpeg / brew install ffmpeg / apt install ffmpeg).")
    out = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(rate), "-f", "s16le", "-"], capture_output=True)
    if out.returncode:
        sys.exit(f"ffmpeg cannot read {path}: {out.stderr.decode(errors='replace').strip()}")
    return array.array("h", out.stdout), rate


def loudness(samples, rate):
    n, env = rate // FPS, []
    for i in range(0, len(samples), n):
        chunk = samples[i:i + n]
        env.append(math.sqrt(sum(s * s for s in chunk) / max(1, len(chunk))))
    top = sorted(env)[int(len(env) * 0.97)] or 1.0
    return [round(min(1.0, e / top), 3) for e in env]


def listen(path, args):
    try:
        from faster_whisper import WhisperModel
        print(f"listening with faster-whisper ({args.model}) ...")
        segs, _ = WhisperModel(args.model, device="cpu", compute_type="int8").transcribe(str(path), word_timestamps=True, language=args.lang)
        return [{"w": w.word.strip(), "a": w.start, "b": w.end} for s in segs for w in s.words]
    except ImportError:
        pass
    try:
        import whisper
        print(f"listening with openai-whisper ({args.model}) ...")
        res = whisper.load_model(args.model).transcribe(str(path), word_timestamps=True, language=args.lang)
        return [{"w": w["word"].strip(), "a": float(w["start"]), "b": float(w["end"])} for s in res["segments"] for w in s["words"]]
    except ImportError:
        pass
    exe = shutil.which("whisper-cli") or shutil.which("whisper-cpp")
    if exe and args.model_file:
        print("listening with whisper.cpp ...")
        with tempfile.TemporaryDirectory() as td:
            wav = Path(td) / "v.wav"
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(path), "-ac", "1", "-ar", "16000", str(wav)], check=True)
            subprocess.run([exe, "-m", args.model_file, "-f", str(wav), "-ml", "1", "-sow", "-oj", "-of", str(Path(td) / "v")], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            return from_json(Path(td) / "v.json")
    sys.exit(HELP)


def from_json(path):
    d, out = json.loads(Path(path).read_text(encoding="utf8")), []
    for w in d.get("transcription") or d.get("words") or (d if isinstance(d, list) else []):
        t = (w.get("text") or w.get("word") or w.get("w") or "").strip()
        o = w.get("offsets")
        a, b = (o["from"] / 1000, o["to"] / 1000) if o else (w.get("start", w.get("a")), w.get("end", w.get("b")))
        if norm(t):
            out.append({"w": t, "a": float(a), "b": float(b)})
    return out


def fix_spelling(heard, script):
    """Keep the times that were heard, take the words from the script wherever the two line up."""
    a, b, out = [norm(w["w"]) for w in heard], [norm(w) for w in script], []
    for tag, i0, i1, j0, j1 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if tag == "equal":
            out += [{**heard[i0 + k], "w": script[j0 + k]} for k in range(i1 - i0)]
        elif j1 > j0:  # spread the script words over the time of the words that were heard here
            t0 = heard[i0]["a"] if i1 > i0 else (out[-1]["b"] if out else 0.0)
            t1 = heard[i1 - 1]["b"] if i1 > i0 else (heard[i0]["a"] if i0 < len(heard) else t0 + 0.25 * (j1 - j0))
            out += spread(script[j0:j1], [(t0, max(t1, t0 + 0.05 * (j1 - j0)))])
    return out


def spread(words, spans):
    weight = [len(norm(w)) + 2 + (5 if re.search(r"[.!?]$", w) else 2 if re.search(r"[,;:]$", w) else 0) for w in words]
    total, room, out, acc = sum(weight), sum(b - a for a, b in spans), [], 0.0

    def at(x):
        for a, b in spans:
            if x <= b - a + 1e-9:
                return a + x
            x -= b - a
        return spans[-1][1]
    for w, k in zip(words, weight):
        a = at(acc / total * room)
        acc += k
        out.append({"w": w, "a": a, "b": max(a + 0.04, min(at(acc / total * room), a + 0.09 * (len(w) + 2)))})
    return out


def speaking_spans(env):
    spans, start, quiet = [], None, 0
    for i, e in enumerate(env + [0.0] * 12):
        if e > 0.07:
            start, quiet = (i if start is None else start), 0
        elif start is not None:
            quiet += 1
            if quiet > 8:
                spans.append((start / FPS, (i - quiet + 1) / FPS))
                start, quiet = None, 0
    return [s for s in spans if s[1] - s[0] > 0.1] or [(0.0, len(env) / FPS)]


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("voice", nargs="?"); p.add_argument("--script"); p.add_argument("--even", action="store_true"); p.add_argument("--from", dest="src"); p.add_argument("--wpm", type=float, default=160)
    p.add_argument("--model", default="base.en"); p.add_argument("--model-file"); p.add_argument("--lang", default="en"); p.add_argument("--tail", type=float, default=0.0, help="seconds of film after the voice"); p.add_argument("-o", "--out")
    args = p.parse_args()
    # lines in [brackets] are stage directions, not words
    script = re.sub(r"\[[^\]]*\]|<[^>]*>", " ", Path(args.script).read_text(encoding="utf8")).split() if args.script else []
    script = [w for w in script if norm(w)]
    if args.voice:
        samples, rate = read_mono(args.voice); env = loudness(samples, rate); dur = len(samples) / rate
    elif script and args.even:
        dur = len(script) / args.wpm * 60 + 0.8; env = [0.0] * int(dur * FPS)
    else:
        p.error("give a voice file, or --script with --even")
    if args.src:
        words = from_json(args.src)
    elif args.even:
        if not script:
            p.error("--even needs --script")
        words = spread(script, speaking_spans(env) if args.voice else [(0.3, dur - 0.5)])
        if not args.voice:
            env = [0.75 if any(w["a"] <= i / FPS < w["b"] for w in words) and i % 5 < 3 else 0.1 for i in range(len(env))]
    else:
        words = listen(args.voice, args)
    if script and not args.even:
        words = fix_spelling(words, script)
    words = [{"w": w["w"], "a": round(w["a"], 3), "b": round(w["b"], 3)} for w in words]
    out = Path(args.out) if args.out else (Path(args.voice).parent if args.voice else Path("assets")) / "words.js"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text("// made by scripts/words.py: when each word is spoken (seconds) and how loud the voice is, 30 values a second\nwindow.WORDS = " + json.dumps({"duration": round(dur + args.tail, 3), "fps": FPS, "words": words, "env": env}, ensure_ascii=False) + ";\n", encoding="utf8")
    print(f"{len(words)} words, {dur:.2f} s -> {out}")
    line = ""
    for w in words:
        line += f"{w['w']}@{w['a']:.2f} "
        if re.search(r"[.!?]$", w["w"]):
            print("  " + line); line = ""
    if line:
        print("  " + line)


if __name__ == "__main__":
    main()
