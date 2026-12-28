// The session overview, the ruler and the sound rows. All axes are session time T.
// Step 0 draws where sound exists. Waveform and spectrogram come in step 4.
(function (root) {
'use strict';
const Vidau = root.Vidau = root.Vidau || {};
const { clockText } = Vidau.time;
const GUTTER = 92, FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** A canvas in CSS pixels, sharp on any screen. */
function begin(canvas, height) {
  const w = canvas.clientWidth, h = height, ratio = root.devicePixelRatio || 1;
  if (canvas.style.height !== h + 'px') canvas.style.height = h + 'px';
  const W = Math.round(w * ratio), H = Math.round(h * ratio);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const g = canvas.getContext('2d'); g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, w, h);
  return { g, w, h };
}

function text(g, t, x, y, colour, font = '12px', most = Infinity) {
  g.fillStyle = colour; g.font = `${font} ${FONT}`;
  if (g.measureText(t).width > most) { while (t.length > 1 && g.measureText(t + '…').width > most) t = t.slice(0, -1); t = most > 14 ? t + '…' : ''; }
  g.fillText(t, x, y);
}

const STEPS = [.001, .002, .005, .01, .02, .05, .1, .2, .5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600];
function ruler(canvas, view) {
  const { g, w, h } = begin(canvas, 20), pw = w - GUTTER, span = view.T1 - view.T0;
  g.fillStyle = '#e9edf1'; g.fillRect(0, 0, w, h);
  const step = STEPS.find(s => s / span * pw >= 74) ?? 7200, digits = step >= 1 ? 0 : step >= .1 ? 1 : step >= .01 ? 2 : 3;
  for (let i = Math.ceil(view.T0 / step); i * step <= view.T1; i++) {
    const x = GUTTER + (i * step - view.T0) / span * pw;
    g.fillStyle = '#8d99a5'; g.fillRect(x, 4, 1, 16); text(g, clockText(i * step, digits).replace(/^(−?)0:0?/, '$1'), x + 4, 14, '#5b6773', '11px', w - x - 6);
  }
}

function cursor(g, x, h) { g.fillStyle = '#ff3b30'; g.fillRect(Math.round(x) - .75, 0, 1.5, h); }

function row(canvas, source, view, T, height) {
  const { g, w, h } = begin(canvas, height), pw = w - GUTTER, X = t => GUTTER + (t - view.T0) / (view.T1 - view.T0) * pw;
  g.fillStyle = '#24313e'; g.fillRect(GUTTER, 0, pw, h);
  g.save(); g.beginPath(); g.rect(GUTTER, 0, pw, h); g.clip();
  for (const c of source.streams.sound.clips) {
    if (c.T1 < view.T0 || c.T0 > view.T1) continue;
    const a = Math.max(X(c.T0), GUTTER), b = Math.min(X(c.T1), w);
    g.fillStyle = '#16222e'; g.fillRect(a, 0, b - a, h); g.fillStyle = source.colour; g.globalAlpha = .32; g.fillRect(a, 3, Math.max(1, b - a - 1), h - 6); g.globalAlpha = 1;
    text(g, c.file, a + 7, Math.min(h - 5, 17), '#e6ebf0', '12px', b - a - 12);
  }
  g.restore();
  g.fillStyle = '#fff'; g.fillRect(0, 0, GUTTER, h); g.fillStyle = source.colour; g.fillRect(0, 0, 4, h);
  text(g, source.name, 11, 16, '#20252b', '600 12px', GUTTER - 16);
  const now = Vidau.time.clipAt(source.streams.sound, T); if (h > 34) text(g, now ? `${now.t.toFixed(3)} s` : 'no sound', 11, 31, '#5b6773', '11px', GUTTER - 14);
  if (T >= view.T0 && T <= view.T1) cursor(g, X(T), h);
}

const LANE = 17;
function overview(canvas, sources, range, view, T) {
  const { g, w, h } = begin(canvas, sources.length * LANE + 11), left = 48, pw = w - left - 8, X = t => left + (t - range.T0) / (range.T1 - range.T0) * pw;
  sources.forEach((s, i) => {
    const y = 6 + i * LANE; text(g, s.name, 7, y + 11, s.colour, '600 11px', left - 10); g.fillStyle = s.colour;
    g.globalAlpha = .25; for (const c of s.streams.sound.clips) g.fillRect(X(c.T0), y, Math.max(1, X(c.T1) - X(c.T0) - 1), 13);
    for (const c of s.streams.picture.clips) { g.globalAlpha = c.outside ? .3 : .75; g.fillRect(X(c.T0), y + 9, Math.max(1, X(c.T1) - X(c.T0)), 4); }
    g.globalAlpha = 1;
  });
  g.strokeStyle = '#20252b'; g.lineWidth = 1.5; g.strokeRect(Math.max(left, X(view.T0)), 2, Math.max(3, Math.min(w - 8, X(view.T1)) - Math.max(left, X(view.T0))), h - 4);
  cursor(g, X(T), h);
}
/** Session time at a point of a canvas. */
const overviewT = (canvas, x, range) => range.T0 + (x - 48) / (canvas.clientWidth - 56) * (range.T1 - range.T0);
const rowT = (canvas, x, view) => view.T0 + (x - GUTTER) / (canvas.clientWidth - GUTTER) * (view.T1 - view.T0);

Vidau.plots = { ruler, row, overview, overviewT, rowT, GUTTER };
})(typeof self !== 'undefined' ? self : globalThis);
