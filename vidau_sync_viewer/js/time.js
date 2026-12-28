// Clips on one session clock T, and the clock itself. No page elements here, so Node can test it.
//
// clip   = { file, from, to, start, speed, ... }   a stretch of one file; times in seconds
//          T = start + speed * t                   t = time in the file, from <= t < to
// stream = { kind: 'picture' | 'sound', clips }    clips sorted by T
(function (root) {
'use strict';
const Vidau = root.Vidau = root.Vidau || {};

function makeClip(fields) {
  const c = { ...fields };
  if (![c.from, c.to, c.start, c.speed].every(Number.isFinite) || !(c.to > c.from) || !(c.speed > 0))
    throw Error(`Not a usable stretch of ${c.file}: ${c.from} to ${c.to} s, start ${c.start}, speed ${c.speed}`);
  c.T0 = c.start + c.speed * c.from;
  c.T1 = c.start + c.speed * c.to;
  return c;
}

/** Session time of a moment in the clip's file. */
const timeOf = (clip, t) => clip.start + clip.speed * t;
/** Time in the clip's file at a session time. */
const fileTime = (clip, T) => (T - clip.start) / clip.speed;

/** Sorts clips and prepares the look-up. `latest` = the latest end of this clip and all before it. */
function makeStream(fields, clips) {
  const sorted = clips.slice().sort((a, b) => a.T0 - b.T0 || a.T1 - b.T1);
  let end = -Infinity;
  return { ...fields, clips: sorted, latest: sorted.map(c => (end = Math.max(end, c.T1))) };
}

/** Index of the last clip that starts at or before T, or -1. */
function lastStarted(clips, T) {
  let lo = 0, hi = clips.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (clips[m].T0 <= T) lo = m + 1; else hi = m; }
  return lo - 1;
}

/** What the stream shows or plays at T: { clip, t } or null. Where clips overlap, the one that started last wins. */
function clipAt(stream, T) {
  for (let i = lastStarted(stream.clips, T); i >= 0 && stream.latest[i] > T; i--)
    if (T < stream.clips[i].T1) return { clip: stream.clips[i], t: fileTime(stream.clips[i], T) };
  return null;
}

/** Around a T without a clip: the end of the clip before and the start of the one after (null at the edges). */
function gapAt(stream, T) {
  const i = lastStarted(stream.clips, T);
  return { since: i >= 0 ? stream.latest[i] : null, until: stream.clips[i + 1] ? stream.clips[i + 1].T0 : null };
}

/** First and last session time of some streams, or null when they hold no clip. */
function extent(streams) {
  let T0 = Infinity, T1 = -Infinity;
  for (const s of streams) if (s.clips.length) { T0 = Math.min(T0, s.clips[0].T0); T1 = Math.max(T1, s.latest[s.latest.length - 1]); }
  return T1 > T0 ? { T0, T1 } : null;
}

/** A recorder file on the session clock. row: start_s, drift_ppm, duration_s of session_sync.csv. */
function soundClip(row, more = {}) {
  return makeClip({ ...more, file: row.recorder_file, from: 0, to: row.duration_s, start: row.start_s, speed: 1 + row.drift_ppm / 1e6 });
}

/**
 * A stretch of a video file on the session clock.
 *   sound:  T = start + ks * r          (soundClip)
 *   camera: v = offset + kd * r + lag   (one row of sync_delay.csv, as parseSyncDelay gives it)
 *   so      T = start - ks * (offset + lag) / kd + (ks / kd) * v
 */
function pictureClip(sound, row, lag, more = {}) {
  const v = r => row.offset + row.k * r + lag;
  return makeClip({ ...more, file: row.videoFile, recorderFile: row.recorderFile, from: v(row.from), to: v(row.to),
    start: sound.start - sound.speed * (row.offset + lag) / row.k, speed: sound.speed / row.k });
}

/**
 * Pictures from before the recorder started or after it stopped have no row in sync_delay.csv. They are placed by carrying on the
 * nearest clip, up to the ends of the video file and never over another clip. `durations`: Map file name -> seconds.
 */
function carryOn(clips, durations = new Map(), least = 0.02) {
  const byFile = new Map(), sorted = clips.slice().sort((a, b) => a.T0 - b.T0), extra = [];
  for (const c of sorted) byFile.set(c.file, [...(byFile.get(c.file) || []), c]);
  for (const [file, own] of byFile) {
    const first = own[0], last = own[own.length - 1], length = durations.get(file);
    const others = sorted.filter(c => c.file !== file);
    const before = Math.max(-Infinity, ...others.filter(c => c.T0 < first.T0).map(c => c.T1));
    const after = Math.min(Infinity, ...others.filter(c => c.T0 >= last.T0).map(c => c.T0));
    const from = Math.max(0, fileTime(first, before)), to = Math.min(length ?? last.to, fileTime(last, after));
    if (first.from - from > least) extra.push(makeClip({ ...first, from, to: first.from, outside: true }));
    if (to - last.to > least) extra.push(makeClip({ ...last, from: last.to, to, outside: true }));
  }
  return [...sorted, ...extra];
}

/**
 * The session clock. Everything else follows it; nothing else moves T.
 * `source` = { name, now() } gives seconds that never go back: the sound output when it runs, else the computer's clock.
 */
class Clock {
  constructor(source, { T0 = 0, T1 = 0 } = {}) { this.source = source; this.speed = 1; this.playing = false; this.setRange(T0, T1); this.anchorT = T0; this.anchorNow = 0; }
  setRange(T0, T1) { this.T0 = T0; this.T1 = T1; }
  limit(T) { return Math.min(this.T1, Math.max(this.T0, T)); }
  get T() { return this.playing ? this.limit(this.anchorT + (this.source.now() - this.anchorNow) * this.speed) : this.anchorT; }
  hold(T = this.T) { this.anchorT = this.limit(T); this.anchorNow = this.source.now(); }
  play() { if (this.playing) return; if (this.anchorT >= this.T1) this.anchorT = this.T0; this.anchorNow = this.source.now(); this.playing = true; }
  pause() { const T = this.T; this.playing = false; this.anchorT = T; }
  seek(T) { this.hold(T); }
  setSpeed(speed) { if (!(speed > 0)) throw Error('Speed must be above 0.'); this.hold(); this.speed = speed; }
  /** Changing what drives the clock doesn't move T. */
  setSource(source) { const T = this.T; this.source = source; this.anchorT = T; this.anchorNow = source.now(); }
  get atEnd() { return this.T >= this.T1; }
}

/** 0:01:04.771, also for times before zero. */
function clockText(T, digits = 3) {
  const unit = 10 ** digits, n = Math.round(Math.abs(T) * unit), s = Math.floor(n / unit);
  const two = x => String(x).padStart(2, '0');
  return (T < 0 && n ? '−' : '') + `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` + (digits ? '.' + String(n % unit).padStart(digits, '0') : '');
}

Vidau.time = { makeClip, makeStream, timeOf, fileTime, clipAt, gapAt, extent, soundClip, pictureClip, carryOn, Clock, clockText };
if (typeof module === 'object' && module.exports) module.exports = Vidau.time;
})(typeof self !== 'undefined' ? self : globalThis);
