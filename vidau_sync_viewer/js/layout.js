// Borders that can be dragged or moved with the arrow keys. Sizes are remembered on this device where the browser allows it.
(function (root) {
'use strict';
const Vidau = root.Vidau = root.Vidau || {};
const KEY = 'vidau-sync-viewer-layout';

function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }
function save(sizes) { try { localStorage.setItem(KEY, JSON.stringify(sizes)); } catch { /* private window: the sizes last until it is closed */ } }

function make(onChange) {
  let sizes = load();
  const style = document.documentElement.style, parts = [];
  const apply = name => { const v = sizes[name]; if (Number.isFinite(v)) style.setProperty('--' + name, v + 'px'); else style.removeProperty('--' + name); };
  const set = (name, v) => { sizes[name] = v; apply(name); save(sizes); onChange(); };

  /** border: the handle; box: what changes size; sign: +1 when moving right or down makes it larger. */
  function border(border, box, name, { across = true, sign = 1, least = 120, most = () => 900 } = {}) {
    parts.push(name); apply(name);
    const now = () => across ? box.offsetWidth : box.offsetHeight, limit = v => Math.round(Math.min(most(), Math.max(least, v)));
    border.addEventListener('pointerdown', e => {
      if (e.button) return;
      const from = across ? e.clientX : e.clientY, size = now(); border.setPointerCapture(e.pointerId); border.classList.add('moving'); e.preventDefault();
      const move = m => set(name, limit(size + sign * ((across ? m.clientX : m.clientY) - from)));
      const stop = () => { border.classList.remove('moving'); border.removeEventListener('pointermove', move); border.removeEventListener('pointerup', stop); border.removeEventListener('pointercancel', stop); };
      border.addEventListener('pointermove', move); border.addEventListener('pointerup', stop); border.addEventListener('pointercancel', stop);
    });
    border.addEventListener('keydown', e => {
      const d = { ArrowLeft: across ? -16 : 0, ArrowRight: across ? 16 : 0, ArrowUp: across ? 0 : -16, ArrowDown: across ? 0 : 16 }[e.key];
      if (d) { set(name, limit(now() + sign * d)); e.preventDefault(); e.stopPropagation(); }
    });
    border.addEventListener('dblclick', () => { delete sizes[name]; apply(name); save(sizes); onChange(); });
  }
  return { border, get: (name, otherwise) => Number.isFinite(sizes[name]) ? sizes[name] : otherwise, set, reset() { sizes = {}; save(sizes); parts.forEach(apply); onChange(); } };
}
Vidau.layout = { make };
})(typeof self !== 'undefined' ? self : globalThis);
