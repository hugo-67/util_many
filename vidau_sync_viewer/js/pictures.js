// One panel per source. Step 0 shows which file and which moment belongs to T. The videos themselves come in step 1.
(function (root) {
'use strict';
const Vidau = root.Vidau = root.Vidau || {};
const { clipAt, gapAt } = Vidau.time;

function el(tag, className, textContent) { const e = document.createElement(tag); if (className) e.className = className; if (textContent !== undefined) e.textContent = textContent; return e; }

/** hasVideo(path) tells whether an opened file is behind a path; the made-up session has names only. */
function panel(source, onEnlarge, hasVideo) {
  const box = el('article', 'picture'), head = el('header'), file = el('span'), big = el('button', '', '⛶'), stage = el('div', 'stage'), title = el('b'), line = el('p', 'time'), more = el('p');
  box.style.setProperty('--colour', source.colour); big.title = 'Make this the large picture, or show all again'; big.setAttribute('aria-label', `Enlarge ${source.name}`); big.addEventListener('click', onEnlarge);
  head.append(el('strong', '', source.name), file, big); stage.append(title, line, more); box.append(head, stage);
  const put = (node, t) => { if (node.textContent !== t) node.textContent = t; };
  return { box, source, update(T) {
    const hit = clipAt(source.streams.picture, T); box.classList.toggle('none', !hit);
    if (hit) {
      put(file, hit.clip.file); put(title, hit.clip.file); put(line, `${hit.t.toFixed(3)} s`);
      put(more, (hit.clip.outside ? 'Filmed while the recorder was off. ' : '') + (!source.media.get(hit.clip.file) ? 'This video isn\'t in the opened folders.' : hasVideo(source.media.get(hit.clip.file)) ? 'Video found. It plays from build step 1 on.' : 'Made-up session: a name without a video.'));
      return;
    }
    const gap = gapAt(source.streams.picture, T), sound = clipAt(source.streams.sound, T);
    put(file, ''); put(line, gap.until !== null ? `on in ${(gap.until - T).toFixed(1)} s` : '');
    put(title, !source.streams.picture.clips.length ? 'No picture for this source' : gap.since === null ? 'The camera has not started yet' : gap.until === null ? 'The camera has stopped' : 'Not filming');
    put(more, sound ? 'Its sound is there.' : 'Its recorder is not running either.');
  } };
}

/** Places the panels and returns the height they use. Grid: as large as possible at 16:9. Focus: one large, the others in a column beside it. */
function arrange(area, panels, view, focused) {
  const W = area.clientWidth, H = area.clientHeight, gap = 6, head = 26, n = panels.length;
  const place = (p, x, y, w, h) => Object.assign(p.box.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
  if (!n || !W || !H) return H;
  const main = view === 'focus' && n > 1 ? panels.find(p => p.source.id === focused) || panels[0] : null;
  if (main) {
    const others = panels.filter(p => p !== main), h = (H - gap * (others.length - 1)) / others.length, side = Math.min(W * .32, Math.max(110, (h - head) * 16 / 9));
    place(main, 0, 0, W - side - gap, H); others.forEach((p, i) => place(p, W - side, i * (h + gap), side, h)); return H;
  }
  let best = { w: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols), w = Math.min((W - gap * (cols - 1)) / cols, ((H - gap * (rows - 1)) / rows - head) * 16 / 9);
    if (w > best.w) best = { w, cols, rows };
  }
  if (!(best.w > 0)) best = { w: W / n - gap, cols: n, rows: 1 };
  const h = Math.min(best.w * 9 / 16 + head, (H - gap * (best.rows - 1)) / best.rows), x0 = Math.max(0, (W - best.cols * best.w - gap * (best.cols - 1)) / 2);
  panels.forEach((p, i) => place(p, x0 + i % best.cols * (best.w + gap), Math.floor(i / best.cols) * (h + gap), best.w, h));
  return best.rows * h + gap * (best.rows - 1);
}

Vidau.pictures = { panel, arrange, el };
})(typeof self !== 'undefined' ? self : globalThis);
