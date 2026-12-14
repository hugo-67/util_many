// Run: node tests/vid_audio_v0.test.js
// Dependency-free checks for vid-audio-v0.html: page structure, the pure helpers (sync fit, WAV
// parser, CSV parser) and the inline worker (auto sync on synthetic recordings, spectrogram render).
// They do NOT exercise real media decoding, Web Audio output or the DOM UI in a browser.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'vid-audio-v0.html'), 'utf8');
let failed = 0;
const check = (ok, name, extra = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (extra ? ' (' + extra + ')' : '')); if (!ok) failed++; };

// ---- structure
const wi = html.indexOf('<script type="text/plain" id="workerSrc">\n');
const workerSrc = html.slice(wi + '<script type="text/plain" id="workerSrc">\n'.length, html.indexOf('</script>', wi));
const mi = html.indexOf('<script>\n', html.indexOf('</script>', wi));
const mainSrc = html.slice(mi + 9, html.lastIndexOf('</script>'));
for (const [n, s] of [['worker', workerSrc], ['main', mainSrc]]) { let ok = true; try { new Function(s); } catch (e) { ok = false; console.log(e.message); } check(ok, n + ' script parses'); }
check(/^<!--\s*\nProgrammer Reference Summary/.test(html), 'programmer reference summary at the top');
check(/<meta name="description" content="[^"]{80,}">/.test(html), 'meta description');
check(/<meta name="keywords" content="[^"]+">/.test(html), 'meta keywords');
const body = html.slice(html.indexOf('<body>'));
const ids = [...body.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
check(!dup.length, 'element ids are unique', dup.join(','));
const refs = [...new Set([...mainSrc.matchAll(/\$\('([A-Za-z0-9_-]+)'\)/g)].map(m => m[1]))];
const missing = refs.filter(r => !ids.includes(r));
check(!missing.length, 'every $(id) used by the script exists', missing.join(','));
check(/dragover/.test(mainSrc) && /drop/.test(mainSrc), 'drag and drop supported');
check(/window\.vidAudio\s*=/.test(mainSrc), 'inspection API exposed');

// ---- pure helpers (fitSync, parseWav, parseCsv, csvField)
const helpersSrc = mainSrc.slice(mainSrc.indexOf('// ---------------------------------------------------------------- pure helpers'), mainSrc.indexOf('async function inspectVideoFPS'));
const H = new Function('clamp', helpersSrc + '; return { fitSync, parseWav, parseCsv, csvField, fmtTime };')((v, a, b) => Math.min(b, Math.max(a, v)));
{
  const f1 = H.fitSync([{ v: 2, a: 5.5 }], true, 1.0001);
  check(Math.abs(f1.offset - (5.5 - 1.0001 * 2)) < 1e-12 && f1.rate === 1.0001, 'one sync point sets the offset and keeps the rate');
  const truth = { o: -1.234, r: 1 + 87e-6 }, pts = [0.5, 40, 333.3, 1200].map(v => ({ v, a: truth.o + truth.r * v }));
  const f2 = H.fitSync(pts, true, 1);
  check(Math.abs(f2.offset - truth.o) < 1e-9 && Math.abs(f2.rate - truth.r) < 1e-12 && Math.max(...f2.residuals.map(Math.abs)) < 1e-9, 'several points fit offset and drift');
  const f3 = H.fitSync(pts, false, 1);
  check(Math.abs(f3.rate - 1) < 1e-15, 'drift fit off keeps the rate');
}
{
  // 24-bit stereo WAV with a LIST chunk before data
  const n = 5, sr = 44100, ch = 2, data = Buffer.alloc(n * ch * 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) data.writeIntLE((c ? -1 : 1) * (i * 1000000), (i * ch + c) * 3, 3);
  const list = Buffer.from('LIST\x04\x00\x00\x00INFO', 'binary');
  const fmt = Buffer.alloc(24); fmt.write('fmt ', 0); fmt.writeUInt32LE(16, 4); fmt.writeUInt16LE(1, 8); fmt.writeUInt16LE(ch, 10); fmt.writeUInt32LE(sr, 12); fmt.writeUInt32LE(sr * ch * 3, 16); fmt.writeUInt16LE(ch * 3, 20); fmt.writeUInt16LE(24, 22);
  const dh = Buffer.alloc(8); dh.write('data', 0); dh.writeUInt32LE(data.length, 4);
  const body2 = Buffer.concat([Buffer.from('WAVE'), fmt, list, dh, data]);
  const head = Buffer.alloc(8); head.write('RIFF', 0); head.writeUInt32LE(body2.length, 4);
  const buf = Buffer.concat([head, body2]);
  const w = H.parseWav(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
  check(w.sr === sr && w.channels.length === 2 && w.channels[0].length === n && Math.abs(w.channels[0][3] - 3000000 / 8388608) < 1e-6 && Math.abs(w.channels[1][3] + 3000000 / 8388608) < 1e-6, 'WAV parser reads 24-bit stereo after a LIST chunk');
}
{
  const rows = H.parseCsv('a,b,c\r\n1,"x, ""y""",\n2,"multi\nline",z\n');
  check(rows.length === 3 && rows[1][1] === 'x, "y"' && rows[2][1] === 'multi\nline' && rows[1][2] === '', 'CSV parser handles quotes, commas and newlines');
  check(H.csvField('a,b') === '"a,b"' && H.csvField('plain') === 'plain', 'CSV field quoting');
  check(H.fmtTime(3725.5) === '1:02:05.500' && H.fmtTime(-1.25) === '-0:01.250', 'time formatting');
}

// ---- worker: auto sync and spectrogram
const out = [];
const ctx = { performance, setTimeout, console, postMessage: m => out.push(m) };
vm.createContext(ctx); vm.runInContext(workerSrc, ctx);
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function synth(sr, T, events, map, seed, noise) {
  const r = rng(seed), x = new Float32Array(Math.round(T * sr));
  for (let i = 0; i < x.length; i++) x[i] = (r() * 2 - 1) * noise;
  for (const e of events) {
    const s0 = Math.round(map(e.t) * sr), n = Math.round(e.d * sr);
    for (let i = 0; i < n; i++) if (s0 + i >= 0 && s0 + i < x.length) x[s0 + i] += e.a * Math.sin(2 * Math.PI * e.f * i / sr) * Math.exp(-i / (0.3 * n));
  }
  return x;
}
async function autosyncCase(name, { Tv, Ta, offset, ppm, search, drift = true }) {
  const r = rng(7), events = [];
  for (let t = 0.3; t < Math.max(Tv, Ta) + 10; t += 0.15 + r() * 0.9) events.push({ t, d: 0.03 + r() * 0.15, a: 0.2 + r() * 0.7, f: 300 + r() * 2000 });
  const rate = 1 + ppm / 1e6;
  ctx.onmessage({ data: { type: 'load', id: 'vtrack', sr: 8000, x: synth(8000, Tv, events, t => t, 1, 0.01) } });
  ctx.onmessage({ data: { type: 'load', id: 'extmono', sr: 16000, x: synth(16000, Ta, events, t => offset + rate * t, 2, 0.03) } });
  out.length = 0;
  await ctx.onmessage({ data: { type: 'autosync', id: 1, duration: Tv, offset: 0, rate: 1, search, windows: 8, drift } });
  const res = out.find(m => m.type === 'autosync'), err = out.find(m => m.type === 'error');
  if (!res) { check(false, 'auto sync: ' + name, err && err.message); return; }
  const a = res.result, startErr = (a.offset - offset) * 1000, endErr = ((a.offset + a.rate * Tv) - (offset + rate * Tv)) * 1000;
  check(Math.abs(startErr) < 3 && Math.abs(endErr) < 3, 'auto sync: ' + name, 'error ' + startErr.toFixed(2) + ' ms at start, ' + endErr.toFixed(2) + ' ms at end, drift ' + ((a.rate - 1) * 1e6).toFixed(1) + ' ppm');
}
(async () => {
  await autosyncCase('audio started earlier, +80 ppm', { Tv: 120, Ta: 140, offset: 3.217, ppm: 80, search: 0 });
  await autosyncCase('audio started later, -150 ppm, limited search', { Tv: 90, Ta: 80, offset: -4.5, ppm: -150, search: 30 });
  await autosyncCase('offset only', { Tv: 60, Ta: 70, offset: 0.25, ppm: 0, search: 120, drift: false });
  out.length = 0;
  await ctx.onmessage({ data: { type: 'render', id: 'vtrack', token: 1, a0: 1, a1: 3, cols: 300, rows: 100, fft: 1024, window: 'hann', overlap: 75, pad: 1, scale: 'linear', fmin: 0, fmax: 4000, dbMin: -110, dbMax: -20, autoContrast: false, denoise: false, cmap: 'ember', reverse: false } });
  const sp = out.find(m => m.type === 'spec');
  check(sp && sp.px.length === 300 * 100 * 4 && sp.grid.length === 300 * 100, 'spectrogram render returns pixels and a dB grid');
  for (const opt of [{ scale: 'log', denoise: true, autoContrast: true, cmap: 'viridis' }, { scale: 'mel', pad: 4, window: 'blackman-harris', overlap: 87.5 }]) {
    out.length = 0;
    await ctx.onmessage({ data: { type: 'render', id: 'extmono', token: 2, a0: -1, a1: 100, cols: 256, rows: 64, fft: 2048, window: 'hann', overlap: 75, pad: 1, scale: 'linear', fmin: 20, fmax: 8000, dbMin: -110, dbMax: -20, autoContrast: false, denoise: false, cmap: 'ember', reverse: true, ...opt } });
    check(out.some(m => m.type === 'spec'), 'spectrogram render ' + JSON.stringify(opt), (out.find(m => m.type === 'error') || {}).message);
  }
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
