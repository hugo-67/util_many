// MADE BY tests/vidau_sync_viewer/make_plain_sync_player.cjs FROM sync_player.js. DO NOT EDIT.
(function (root) {
'use strict';
// Play raw camera files and raw recorder files in sync in a browser, from sync_delay.csv (docs/sync_browser.md).
// No pre-joining: the video files play one after another (a playlist), and the recorder sound follows the video.
// Works for rigs A/B (one sync per session, rows per recorder-file x video-file stretch) and for the old device
// (one sync per recording, with its picture lag), because both are described the same way in sync_delay.csv.

/** Parse sync_delay.csv text into rows (numbers as numbers; k = 1 + drift_ppm / 1e6). */
function parseSyncDelay(text) {
  const lines = text.trim().split(/\r?\n/);
  const head = lines[0].split(",");
  const col = (name) => head.indexOf(name);
  return lines.slice(1).map((line) => {
    const c = line.split(",");
    const num = (name) => Number(c[col(name)]);
    return {
      recorderFile: c[col("recorder_file")], videoFile: c[col("video_file")],
      from: num("recorder_from_s"), to: num("recorder_to_s"),
      offset: num("offset_s"), k: 1 + num("drift_ppm") / 1e6, lag: num("video_lag_s"),
      recorderStart: num("recorder_file_start_s"), videoStart: num("video_file_start_s"),
    };
  });
}

/** The recorder sound for the picture at time v (s) of videoFile: {recorderFile, r, k} or null (not recorded). */
function recorderAt(rows, videoFile, v) {
  for (const row of rows) {
    if (row.videoFile !== videoFile) continue;
    const r = (v - row.lag - row.offset) / row.k;
    if (r >= row.from && r < row.to) return { recorderFile: row.recorderFile, r, k: row.k };
  }
  return null;
}

/** The picture showing recorder time r (s) of recorderFile: {videoFile, v} or null (not filmed). */
function pictureAt(rows, recorderFile, r) {
  for (const row of rows) {
    if (row.recorderFile === recorderFile && r >= row.from && r < row.to)
      return { videoFile: row.videoFile, v: row.offset + row.k * r + row.lag };
  }
  return null;
}

/** The video files in order with their start on the joined video timeline: [{file, start}]. */
function videoFiles(rows) {
  const seen = new Map();
  for (const row of rows) if (!seen.has(row.videoFile)) seen.set(row.videoFile, row.videoStart);
  return [...seen].map(([file, start]) => ({ file, start })).sort((a, b) => a.start - b.start);
}

/** A time T on the joined video timeline (a session-wide seek bar) as {file, v}. */
function sessionToVideo(files, T) {
  let hit = files[0];
  for (const f of files) if (f.start <= T) hit = f;
  return { file: hit.file, v: Math.max(0, T - hit.start) };
}

/**
 * Plays `files` (from videoFiles) in a <video> element and keeps an <audio> element on the matching recorder sound.
 * videoUrl(name) / audioUrl(name) give the URLs of the files (e.g. 48 kHz playback copies of the recorder files).
 * The video is the master clock; the sound plays at video rate / k and is corrected when it drifts.
 */
class SyncedPlayer {
  constructor(video, audio, rows, { videoUrl, audioUrl, files = videoFiles(rows), tolerance = 0.02, seekBeyond = 0.25 } = {}) {
    Object.assign(this, { video, audio, rows, videoUrl, audioUrl, files, tolerance, seekBeyond });
    this.index = 0; this.audioFile = null; this.nudging = false; this.mediaTime = null;
    audio.preservesPitch = false;                       // tiny rate changes: no time-stretch processing
    video.addEventListener("ended", () => this.next());
    video.addEventListener("play", () => this.tick());
    video.addEventListener("pause", () => audio.pause());
    video.addEventListener("seeked", () => { this.mediaTime = null; this.resync(); });
    video.addEventListener("ratechange", () => this.resync());
    this.timer = setInterval(() => this.tick(), 200);
    if (video.requestVideoFrameCallback) {               // the time of the frame actually shown, when available
      const onFrame = (_now, meta) => { this.mediaTime = meta.mediaTime; video.requestVideoFrameCallback(onFrame); };
      video.requestVideoFrameCallback(onFrame);
    }
  }

  get videoFile() { return this.files[this.index].file; }
  get pictureTime() { return this.mediaTime ?? this.video.currentTime; }

  /** Open video file number i at time v (s). */
  open(i, v = 0, play = !this.video.paused) {
    this.index = i; this.mediaTime = null;
    this.video.src = this.videoUrl(this.videoFile);
    this.video.addEventListener("loadedmetadata", () => {
      this.video.currentTime = v;
      if (play) this.video.play();
    }, { once: true });
  }

  next() { if (this.index + 1 < this.files.length) this.open(this.index + 1, 0, true); }

  /** Seek on the joined video timeline (a seek bar over the whole session). */
  seekSession(T) {
    const { file, v } = sessionToVideo(this.files, T);
    const i = this.files.findIndex((f) => f.file === file);
    if (i === this.index) this.video.currentTime = v; else this.open(i, v);
  }

  /** Hard re-alignment (after a seek, a rate change, a new file). */
  resync() { this.nudging = false; this.tick(true); }

  tick(hard = false) {
    if (this.video.paused) return;
    const hit = recorderAt(this.rows, this.videoFile, this.pictureTime);
    if (!hit) { this.audio.pause(); return; }                        // this moment has no recorder sound
    const base = this.video.playbackRate / hit.k;
    if (hit.recorderFile !== this.audioFile) {                       // another recorder file: load it, then align
      this.audioFile = hit.recorderFile;
      this.audio.src = this.audioUrl(hit.recorderFile);
      this.audio.addEventListener("loadedmetadata", () => this.resync(), { once: true });
      return;
    }
    if (this.audio.readyState < 1) return;                           // still loading
    const err = this.audio.currentTime - hit.r;                      // > 0: the sound is ahead of the picture
    if (hard || this.audio.paused || Math.abs(err) > this.seekBeyond) {
      this.audio.currentTime = hit.r; this.audio.playbackRate = base; this.nudging = false;
    } else if (Math.abs(err) > this.tolerance || (this.nudging && Math.abs(err) > 0.005)) {
      this.nudging = true;                                           // catch up gently: err s in about 1 s
      this.audio.playbackRate = base * (1 - Math.max(-0.05, Math.min(0.05, err)));
    } else {
      this.nudging = false; this.audio.playbackRate = base;
    }
    if (this.audio.paused) this.audio.play();
  }

  destroy() { clearInterval(this.timer); this.audio.pause(); }
}

root.Vidau = root.Vidau || {};
root.Vidau.syncPlayer = { parseSyncDelay, recorderAt, pictureAt, videoFiles, sessionToVideo, SyncedPlayer };
})(typeof self !== 'undefined' ? self : globalThis);
