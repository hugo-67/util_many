// Checks the time code against sound and pictures, not only against other formulas.
//   python3 tests/vidau_sync_viewer/make_session.py FOLDER
//   node tests/vidau_sync_viewer/made_up_session_test.cjs FOLDER        needs ffmpeg
// Every click in every sound must fall on a full second of T, and every picture must turn white at a full second of T.
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process');
const { time, files } = require('./load.cjs'), root = path.resolve(process.argv[2] || '.');
const W = 320, H = 180, BITS = 16;
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
const entries = walk(root).filter(f => !f.endsWith('truth.json')).map(f => { const p = path.relative(root, f).split(path.sep).join('/'); return files.isText(p) ? { path: p, text: fs.readFileSync(f, 'utf8') } : { path: p }; });
const session = files.readSession(entries), truth = JSON.parse(fs.readFileSync(path.join(root, 'truth.json')));
const run = args => execFileSync('ffmpeg', ['-v', 'error', '-nostdin', ...args, 'pipe:1'], { maxBuffer: 2 ** 31 });

let clicks = 0, worstClick = 0, flashes = 0, worstFlash = 0;
for (const s of session.sources.filter(x => x.linedUp)) {
  for (const clip of s.streams.sound.clips) {
    const t = truth.find(x => x.rig === s.name && x.file === clip.file), raw = run(['-i', path.join(root, s.media.get(clip.file)), '-af', `pan=mono|c0=c${t.hydrophone}`, '-f', 'f32le', '-ar', String(t.rate)]);
    const x = new Float32Array(raw.buffer, raw.byteOffset, raw.length >> 2);
    for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > .35) { const T = time.timeOf(clip, i / t.rate), off = Math.abs(T - Math.round(T)); worstClick = Math.max(worstClick, off); clicks++; i += t.rate >> 1; }
  }
  const done = new Set();
  for (const clip of s.streams.picture.clips) if (!done.has(clip.file)) {
    done.add(clip.file); const t = truth.find(x => x.rig === s.name && x.file === clip.file), file = path.join(root, s.media.get(clip.file)), own = s.streams.picture.clips.filter(c => c.file === clip.file);
    const pts = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'frame=pts_time', '-of', 'csv=p=0', file], { encoding: 'utf8' }).split(/\s+/).map(v => parseFloat(v)).filter(Number.isFinite);
    const px = run(['-i', file, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'gray']); assert.equal(px.length, pts.length * W * H);
    let white = true;
    pts.forEach((v, i) => {
      let n = 0; for (let b = 0; b < BITS; b++) n = n * 2 + (px[i * W * H + 10 * W + b * (W / BITS) + 10] > 128 ? 1 : 0);
      assert.ok(Math.abs(n / t.fps - v) < .002, `${clip.file}: the frame at ${v} s says ${n}`);
      const now = px[i * W * H + 90 * W + 160] > 128, c = own.find(k => v >= k.from && v < k.to);
      if (now && !white && c) { const T = time.timeOf(c, v), late = T - Math.floor(T + 1e-3); worstFlash = Math.max(worstFlash, late * t.fps); flashes++; }
      white = now;
    });
  }
}
console.log(`${clicks} clicks, at most ${(worstClick * 1e6).toFixed(1)} µs from a full second of T`);
console.log(`${flashes} flashes, at most ${worstFlash.toFixed(2)} frames after a full second of T`);
assert.ok(clicks > 90 && worstClick < 2e-5); assert.ok(flashes > 50 && worstFlash < 2.01);
console.log('ALL PASS');
