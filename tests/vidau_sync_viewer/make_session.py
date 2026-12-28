#!/usr/bin/env python3
"""Writes a made-up recording session, so that the viewer can be checked without real recordings.

    python3 tests/vidau_sync_viewer/make_session.py OUTPUT_FOLDER      # about 260 MB, needs numpy and ffmpeg
    python3 tests/vidau_sync_viewer/make_session.py --page             # only renews vidau_sync_viewer/js/made_up_session.js

It has what makes real sessions hard: rigs that start at different moments and run at different speeds, 59.94 and 20 pictures per second
with some missing, files that change at different moments, a pause, a recording without a picture link, another name for a result
folder, and a rig that nobody lined up. Known truth, on the session clock T:
  - every sound has a short click at each full second,
  - every picture is white in its middle from each full second on for 0.1 s,
  - the row of blocks at the top of a picture is its number n in binary (white = 1, highest first); its time in the file is n / fps.
"""
import csv, io, json, math, pathlib, subprocess, sys

REPO = pathlib.Path(__file__).resolve().parents[2]
NAME = "Made-up session"
GOPRO, OLD_FPS = 60000 / 1001, 20.0
W, H, BITS = 320, 180, 16

# recorder files: (name, length s, start on T or None); cameras: file, start in joined recorder time or in its recording, length
RIGS = [
    dict(rig="A", folder="New_device/A", results="A", ppm=0.0, verdict="ok", source="reference", unc=0.0, evidence="reference", rate=192000, channels=5, hyd=4,
         files=[("261216_001_0001.WAV", 14.0), ("261216_001_0002.WAV", 14.0), ("261216_001_0003.WAV", 9.0)], start=0.0,
         camera_ppm=63.0, fps=GOPRO, videos=[("GH010001.MP4", 4.2, 12.0), ("GH020001.MP4", 16.21, 12.0), ("GH030001.MP4", 28.22, 7.5)]),
    dict(rig="B", folder="New_device/B", results="B", ppm=-3.66, verdict="ok", source="sound+lighter", unc=0.01, evidence='sound 53/63 windows, rival 1, "clear"', rate=192000, channels=5, hyd=4,
         files=[("261216_001_0001.WAV", 13.0), ("261216_001_0002.WAV", 14.0), ("261216_001_0003.WAV", 9.0)], start=0.3462,
         camera_ppm=65.8, fps=GOPRO, videos=[("GH010001.MP4", 4.4, 12.0), ("GH020001.MP4", 16.41, 12.0), ("GH030001.MP4", 28.42, 7.0)]),
    # every recording has its own video; one pause of 0.81 s between recordings; the last one has no row in sync_delay.csv
    dict(rig="Old", folder="Old_device", results="Old_device_temp", ppm=8.495, verdict="ok", source="sound", unc=0.01, evidence="sound 33/34 windows, rival 0", rate=500000, channels=4, hyd=2,
         files=[("20261214_15.33.43_log.flac", 11.0), ("20261214_15.33.55_log.flac", 11.0), ("20261214_15.34.07_log.flac", 11.0)], start=0.3167, pause=0.81,
         camera_ppm=-40.0, fps=OLD_FPS, videos=[("20261214_15.33.43.mkv", 0.148, 10.8), ("20261214_15.33.55.mkv", -0.35, 11.2), ("20261214_15.34.07.mkv", 0.1, 10.7)], unlinked=1),
    dict(rig="New", folder="New_device/C", results=None, ppm=0.0, verdict="failed", source="none", unc=None, evidence="no match with the others", rate=48000, channels=1, hyd=0,
         files=[("261216_009_0001.WAV", 8.0)], start=None, camera_ppm=0.0, fps=GOPRO, videos=[]),
]


def missing(n):
    """Pictures that the old device lost: about one in twenty, never the first."""
    return n > 0 and (n * 7919) % 100 < 5


def tables():
    """The text files of the session, and for every file where it really lies on T."""
    sync, files, truth = [], {}, []
    for g in RIGS:
        ks, at, joined = 1 + g["ppm"] / 1e6, g["start"], 0.0
        starts = []
        for i, (name, length) in enumerate(g["files"]):
            starts.append((name, length, at, joined))
            own = g.get("pause") is not None
            sync.append([g["rig"], i + 1 if own else 1, name, g["folder"], f"{length:.4f}", "" if at is None else f"{at:.4f}", f"{g['ppm']:.3f}", "0", g["verdict"], g["source"],
                         "" if g["unc"] is None else g["unc"], g["evidence"]])
            truth.append(dict(rig=g["rig"], folder=g["folder"], file=name, kind="sound", start=at, speed=ks, length=length, rate=g["rate"], channels=g["channels"], hydrophone=g["hyd"]))
            if at is not None: at = round(at + ks * length + g.get("pause", 0.0), 4)      # the table has 4 decimals, so the truth has them too
            joined += length
        if not g["videos"]: continue
        kd, rows, video_joined, own = 1 + g["camera_ppm"] / 1e6, [], 0.0, g.get("pause") is not None
        for i, (video, first, length) in enumerate(g["videos"]):
            # v = 0 is at `first` in joined recorder time (GoPro) or in this recording (old device)
            spans = [starts[i]] if own else starts
            for name, dur, T, j in spans:
                r0 = first if own else first - j                       # recorder file time of v = 0
                lo, hi = max(0.0, r0), min(dur, r0 + length / kd)
                if hi - lo < 1e-3: continue
                offset = -kd * r0
                if i < len(g["videos"]) - g.get("unlinked", 0):
                    rows.append([g["folder"].split("/")[-1], repr(offset), "", name, video, repr(lo), repr(hi), repr(offset), repr((kd - 1) * 1e6), "0.207" if own else "0.0", repr(j), repr(video_joined)])
                truth.append(dict(rig=g["rig"], folder=g["folder"], file=video, kind="picture", start=T + ks * r0, speed=ks / kd, length=length, fps=g["fps"], losses=own, linked=i < len(g["videos"]) - g.get("unlinked", 0)))
            video_joined += length
        head = "foldername,delay_s,confidence,recorder_file,video_file,recorder_from_s,recorder_to_s,offset_s,drift_ppm,video_lag_s,recorder_file_start_s,video_file_start_s"
        files[f"results/{g['results']}/sync_delay.csv"] = "\n".join([head] + [",".join(map(str, r)) for r in rows]) + "\n"
    out = io.StringIO(); w = csv.writer(out, lineterminator="\n")
    w.writerow("rig,recording,recorder_file,rig_folder,duration_s,start_s,drift_ppm,picture_lag_s,verdict,source,uncertainty_s,evidence".split(",")); w.writerows(sync)
    files["results/session_sync.csv"] = out.getvalue()
    files["results/session_sync.json"] = json.dumps(dict(format="session_sync", format_version=1, program="make_session.py", session_folder="/made/up/" + NAME, verdict="failed"), indent=1) + "\n"
    return files, truth


def page_script():
    """The same session for the page's "Try the made-up session": the text files, and the names of the media."""
    files, truth = tables()
    entries = [dict(path=f"{NAME}/{p}", text=t) for p, t in sorted(files.items())]
    entries += [dict(path=p) for p in dict.fromkeys(f"{NAME}/session/{t['folder']}/{t['file']}" for t in truth)]
    return ("// MADE BY tests/vidau_sync_viewer/make_session.py --page. DO NOT EDIT.\n// A made-up session for trying the page: text files and names only, no recordings.\n"
            "(function (root) {\n(root.Vidau = root.Vidau || {}).madeUpSession = " + json.dumps(entries, indent=1) + ";\n})(typeof self !== 'undefined' ? self : globalThis);\n")


def ffmpeg(args, data):
    subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-y", *args], input=data, check=True)


def write_sound(path, t):
    import numpy as np
    n, rate = round(t["length"] * t["rate"]), t["rate"]
    rng = np.random.default_rng(len(t["file"]) + n)
    x = (rng.standard_normal(n) * 0.002).astype("float32")
    start = t["start"] if t["start"] is not None else 0.0
    for T in range(math.ceil(start), math.ceil(start + t["speed"] * t["length"])):
        i = round((T - start) / t["speed"] * rate)
        k = np.arange(min(round(rate * 0.0004), n - i)); x[i:i + len(k)] += 0.7 * np.cos(2 * np.pi * 9000 * k / rate) * np.exp(-k / (rate * 0.0001))
    y = np.zeros((n, t["channels"]), "<i4"); y[:, t["hydrophone"]] = np.clip(x, -1, 1) * (2 ** 31 - 1)
    for c in range(t["channels"]):
        if c != t["hydrophone"]: y[:, c] = rng.standard_normal(n) * 0.001 * 2 ** 31
    codec = ["-c:a", "pcm_s24le"] if path.suffix.upper() == ".WAV" else ["-c:a", "flac", "-compression_level", "2"]
    ffmpeg(["-f", "s32le", "-ar", str(rate), "-ac", str(t["channels"]), "-i", "pipe:0", *codec, str(path)], y.tobytes())


def write_video(path, t):
    import numpy as np
    count, fps = math.ceil(t["length"] * t["fps"] - 1e-6), t["fps"]
    frames = np.full((count, H, W), 40, "uint8"); bw = W // BITS
    for n in range(count):
        for b in range(BITS):
            if n >> (BITS - 1 - b) & 1: frames[n, :20, b * bw:(b + 1) * bw] = 235
        T = t["start"] + t["speed"] * n / fps
        if T - math.floor(T + 1e-9) < 0.1: frames[n, 60:120, 100:220] = 235
        frames[n, 140:160, :int(W * (T % 1))] = 160
    rate = "60000/1001" if fps == GOPRO else str(int(fps))
    lost = ["-vf", "select='not(gt(n,0)*lt(mod(n*7919,100),5))'", "-fps_mode", "passthrough"] if t["losses"] else []
    ffmpeg(["-f", "rawvideo", "-pix_fmt", "gray", "-s", f"{W}x{H}", "-r", rate, "-i", "pipe:0", *lost, "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-g", "30", str(path)], frames.tobytes())


def main():
    if sys.argv[1:] == ["--page"]:
        out = REPO / "vidau_sync_viewer/js/made_up_session.js"; out.write_text(page_script()); print(out); return
    if len(sys.argv) != 2 or sys.argv[1].startswith("-"): sys.exit(__doc__)
    root = pathlib.Path(sys.argv[1]).resolve()
    if REPO in root.parents or root == REPO: sys.exit("Choose a folder outside the repository, so that no recording gets into it.")
    if root.exists() and any(root.iterdir()): sys.exit(f"{root} is not empty.")
    files, truth = tables()
    for p, text in files.items(): (root / p).parent.mkdir(parents=True, exist_ok=True); (root / p).write_text(text)
    (root / "truth.json").write_text(json.dumps(truth, indent=1))
    done = set()
    for t in truth:
        path = root / "session" / t["folder"] / t["file"]
        if path in done: continue
        done.add(path); path.parent.mkdir(parents=True, exist_ok=True)
        (write_sound if t["kind"] == "sound" else write_video)(path, t); print(path.relative_to(root))


if __name__ == "__main__":
    main()
