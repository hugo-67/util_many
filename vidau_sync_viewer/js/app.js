// Puts the parts together: the state, the clock's source, buttons and keys.
(function (root) {
'use strict';
const Vidau = root.Vidau, { time, files, media, plots, pictures } = Vidau, { el } = pictures;
const $ = id => document.getElementById(id);
const ROW = 64;

const state = { items: [], session: null, shared: true, only: null, shown: new Set(), heard: null, view: 'grid', focused: null, panel: null, window: { T0: 0, T1: 1 }, range: { T0: 0, T1: 1 } };
const computer = { name: 'the computer\'s clock', now: () => performance.now() / 1000 };
const clock = new time.Clock(computer);
let panels = [], rows = [], drawing = false, sound = null;

const status = text => { $('status').textContent = text; };
/** The sources on the clock in use: all that are lined up, or one that was opened on its own. */
const onClock = () => !state.session ? [] : state.only ? state.session.sources.filter(s => s.id === state.only) : state.session.sources.filter(s => s.linedUp);
const visible = () => onClock().filter(s => state.shown.has(s.id));

// ---------------------------------------------------------------- the clock
/** The sound output runs the clock once the browser allows it, which needs a click or a key. Without it the computer's clock goes on. */
function wakeSound() {
  const Context = root.AudioContext || root.webkitAudioContext; if (!Context) return;
  if (!sound) {
    try { sound = new Context({ latencyHint: 'playback' }); } catch { return; }
    sound.addEventListener('statechange', chooseSource);
  }
  if (sound.state !== 'running') sound.resume().catch(() => {}); else chooseSource();
}
function chooseSource() {
  const running = sound && sound.state === 'running', name = running ? 'the sound output' : computer.name;
  if (clock.source.name !== name) clock.setSource(running ? { name, now: () => sound.currentTime } : computer);
  $('clockSource').textContent = `Clock: ${name}`;
}

function play() { wakeSound(); clock.play(); draw(); }
function pause() { clock.pause(); draw(); }
function jump(T, show = true) { clock.seek(T); if (show) reveal(clock.T); draw(); }

// ---------------------------------------------------------------- opening
async function open(items) {
  if (!items.length) return status('Nothing to read there.');
  status(`Reading ${items.length} files…`);
  const known = new Set(items.map(i => i.path));
  state.items = [...state.items.filter(i => !known.has(i.path)), ...await media.withText(items)];
  build(files.readSession(state.items));
}

function build(session) {
  const first = !state.session; state.session = session; if (!session.sources.some(s => s.id === state.only)) state.only = null;
  if (!session.sources.length) {
    status(session.problems[0]?.message || 'No session_sync.csv or sync_delay.csv there. Playing files without them comes in a later build step.'); state.session = null; return;
  }
  if (!session.sources.some(s => s.linedUp) && !state.only) state.only = session.sources[0].id;
  state.shown = new Set(session.sources.map(s => s.id)); state.heard = onClock()[0]?.id ?? null;
  $('sessionName').textContent = session.name; $('sessionName').title = session.name; document.title = `${session.name}: Video + Audio Sync Viewer`;
  useClock(first); const clips = session.sources.reduce((n, s) => n + s.streams.sound.clips.length + s.streams.picture.clips.length, 0);
  status(`${session.sources.length} sources with ${clips} clips.`);
}

/** After the set of sources on the clock has changed. */
function useClock(fromStart) {
  const range = time.extent(onClock().flatMap(s => [s.streams.sound, s.streams.picture])) || { T0: 0, T1: 1 };
  state.range = range; clock.setRange(range.T0, range.T1); clock.seek(fromStart ? Math.max(range.T0, Math.min(0, range.T1)) : clock.T); state.window = { ...range };
  renderSources(); renderPanels(); renderRows(); renderClips(); renderView(); draw();
}

// ---------------------------------------------------------------- the lists
function renderSources() {
  $('sources').replaceChildren(...state.session.sources.map(s => {
    const box = el('section', 'source'), head = el('header'), kind = { ok: 'ok', check: 'check', failed: 'failed', 'own clock': 'own' }[s.verdict] || '';
    box.style.setProperty('--colour', s.colour); const badge = el('span', `badge ${kind}`, s.verdict === 'failed' ? 'not lined up' : s.verdict); badge.title = s.origin.evidence;
    head.append(el('strong', '', s.name), badge); box.append(head);
    const count = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`, videos = new Set(s.streams.picture.clips.map(c => c.file)).size, sounds = s.streams.sound.clips.length;
    box.append(el('p', '', `${count(videos, 'video')}, ${count(sounds, 'recording')}`));
    if (s.uncertainty !== null) box.append(el('p', '', s.origin.rigs === 'reference' ? 'It is the clock.' : `Lined up by ${s.origin.rigs || 'an unknown method'}, ±${Math.round(s.uncertainty * 1000)} ms`));
    const missing = [...s.media.values()].filter(p => !p).length; if (missing) box.append(el('p', '', missing === s.media.size ? 'Its files aren\'t opened yet.' : `${count(missing, 'file')} missing`));
    const choices = el('div', 'choices');
    if (onClock().includes(s)) {
      const show = el('input'), hear = el('input'), a = el('label'), b = el('label'); show.type = 'checkbox'; show.checked = state.shown.has(s.id); hear.type = 'radio'; hear.name = 'heard'; hear.checked = state.heard === s.id;
      show.addEventListener('change', () => { if (show.checked) state.shown.add(s.id); else state.shown.delete(s.id); renderPanels(); renderRows(); draw(); });
      hear.addEventListener('change', () => { state.heard = s.id; status(`${s.name} will be heard once sound plays, from the next build step on.`); });
      a.append(show, 'shown'); b.append(hear, 'sound'); choices.append(a, b);
    } else { const b = el('button', '', 'Open on its own'); b.addEventListener('click', () => alone(s.id)); choices.append(b); }
    box.append(choices); return box;
  }));
  if (state.only && state.session.sources.some(s => s.linedUp && s.id !== state.only)) { const b = el('button', '', 'Back to the shared view'); b.addEventListener('click', () => alone(null)); $('sources').append(b); }
  const list = state.session.problems; $('problems').hidden = !list.length; $('problemsTitle').textContent = list.length === 1 ? 'One thing to know' : `${list.length} things to know`;
  $('problemList').replaceChildren(...list.map(p => el('li', p.kind, p.message)));
}
function alone(id) { clock.pause(); state.only = id; if (id) state.shown.add(id); state.heard = onClock()[0]?.id ?? null; useClock(true); }

function renderPanels() {
  panels = visible().map(s => pictures.panel(s, () => { if (state.view === 'focus' && state.focused === s.id) setView('grid'); else { state.focused = s.id; setView('focus'); } }, path => state.items.some(i => i.path === path && i.file)));
  $('pictures').replaceChildren(...panels.map(p => p.box)); arrange();
}
/** Until the person sets a height, the pictures take what they need, so that no empty strip is left under them. */
function arrange() {
  const area = $('pictures'); area.style.height = '';
  const used = pictures.arrange(area, panels, state.view, state.focused);
  if (layout.get('pictures', null) === null && used < area.clientHeight - 1) area.style.height = `${Math.ceil(used)}px`;
}

function renderRows() {
  const list = visible().map(s => { const canvas = el('canvas', 'row'); canvas.setAttribute('aria-label', `Sound of ${s.name}. Click to jump.`); return { source: s, canvas }; }); rows = list;
  const apart = state.only ? [] : state.session.sources.filter(s => !s.linedUp).map(s => {
    const box = el('div', 'apart'), b = el('button', '', 'Open it on its own'); box.style.setProperty('--colour', s.colour); b.addEventListener('click', () => alone(s.id));
    box.append(el('span', '', `${s.name} is not lined up, so it is kept out of the shared view.`), b); return box; });
  $('rowList').replaceChildren(...list.map(r => r.canvas), ...apart);
}

function renderClips() {
  const body = $('clipTable').tBodies[0], all = onClock().flatMap(s => ['sound', 'picture'].flatMap(kind => s.streams[kind].clips.map(c => ({ s, kind, c }))));
  body.replaceChildren(...all.map(({ s, kind, c }) => {
    const tr = el('tr', c.outside ? 'outside' : ''), name = el('td', '', s.name), cell = t => el('td', 'num', t); name.style.color = s.colour; name.style.fontWeight = 600; tr.clip = c; tr.stream = s.streams[kind];
    tr.title = c.outside ? 'Filmed while the recorder was off. Placed by carrying on the clip beside it.' : s.media.get(c.file) || 'Not in the opened folders';
    tr.append(name, el('td', '', c.file + (c.outside ? ' (carried on)' : '')), cell(c.T0.toFixed(3)), cell(c.T1.toFixed(3)), cell(c.from.toFixed(3)), cell(((c.speed - 1) * 1e6).toFixed(2).replace('-', '−')));
    tr.addEventListener('click', () => jump(c.T0)); return tr;
  }));
}

function setView(view) { state.view = view; if (view === 'focus' && !visible().some(s => s.id === state.focused)) state.focused = visible()[0]?.id ?? null; renderView(); draw(); }
function setPanel(name) { state.panel = state.panel === name ? null : name; renderView(); draw(); }
function renderView() {
  const on = !!state.session, seen = on && state.view !== 'sound';
  $('empty').hidden = on; for (const id of ['transport', 'overview', 'rows']) $(id).hidden = !on; $('pictures').hidden = $('pictureBorder').hidden = !seen;
  $('right').hidden = $('rightBorder').hidden = !state.panel;
  for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', b.dataset.view === state.view); for (const b of document.querySelectorAll('[data-panel]')) b.setAttribute('aria-pressed', b.dataset.panel === state.panel);
  for (const p of document.querySelectorAll('[data-page]')) p.hidden = p.dataset.page !== state.panel; arrange();
}

// ---------------------------------------------------------------- the visible part of the sound rows
function setWindow(T0, span) {
  const all = state.range.T1 - state.range.T0; span = Math.min(all, Math.max(.01, span)); T0 = Math.min(state.range.T1 - span, Math.max(state.range.T0, T0)); state.window = { T0, T1: T0 + span }; draw();
}
function zoom(factor, at = clock.T) { const { T0, T1 } = state.window, span = Math.max(.01, (T1 - T0) * factor); at = Math.min(T1, Math.max(T0, at)); setWindow(at - (at - T0) / (T1 - T0) * span, span); }
function reveal(T) { const { T0, T1 } = state.window; if (T < T0 || T > T1) setWindow(T - (T1 - T0) * .1, T1 - T0); }

// ---------------------------------------------------------------- drawing, at most once per screen refresh
function draw() { if (!drawing) { drawing = true; requestAnimationFrame(paint); } }
function paint() {
  drawing = false; if (!state.session) return;
  if (clock.playing && clock.atEnd) clock.pause();
  const T = clock.T; if (clock.playing && $('follow').checked) { const { T0, T1 } = state.window; if (T < T0 || T > T1) { const span = T1 - T0; state.window.T0 = Math.min(state.range.T1 - span, T); state.window.T1 = state.window.T0 + span; } }
  $('clock').textContent = time.clockText(T); $('clockEnd').textContent = `/ ${time.clockText(state.range.T1, 0)}`; const word = clock.playing ? 'Pause' : 'Play'; if ($('play').textContent !== word) $('play').textContent = word;
  if (state.view !== 'sound') for (const p of panels) p.update(T);
  plots.overview($('overview'), onClock(), state.range, state.window, T); plots.ruler($('ruler'), state.window); const height = layout.get('row', ROW);
  for (const r of rows) plots.row(r.canvas, r.source, state.window, T, height);
  if (state.panel === 'files') for (const tr of $('clipTable').tBodies[0].rows) tr.classList.toggle('now', time.clipAt(tr.stream, T)?.clip === tr.clip);
  if (clock.playing) draw();
}

// ---------------------------------------------------------------- buttons, mouse, keys
const layout = Vidau.layout.make(() => { arrange(); $('rowHeight').value = layoutRow(); draw(); });
function layoutRow() { return layout ? layout.get('row', ROW) : ROW; }
layout.border($('leftBorder'), $('left'), 'left', { least: 150, most: () => innerWidth * .4 });
layout.border($('rightBorder'), $('right'), 'right', { sign: -1, least: 220, most: () => innerWidth * .6 });
layout.border($('pictureBorder'), $('pictures'), 'pictures', { across: false, least: 90, most: () => Math.max(120, $('main').clientHeight - 170) });
$('rowHeight').value = layoutRow(); $('rowHeight').addEventListener('input', () => layout.set('row', Number($('rowHeight').value))); $('resetLayout').addEventListener('click', () => layout.reset());

for (const id of ['openFolder', 'emptyOpen']) $(id).addEventListener('click', () => $('folderInput').click()); $('addFiles').addEventListener('click', () => $('filesInput').click());
for (const id of ['folderInput', 'filesInput']) $(id).addEventListener('change', () => { const items = media.chosen($(id).files); $(id).value = ''; open(items).catch(fail); });
$('tryBtn').addEventListener('click', () => open(Vidau.madeUpSession).catch(fail));
const fail = e => { console.error(e); status(`That didn't work: ${e.message}`); };
let over = 0;
addEventListener('dragenter', e => { e.preventDefault(); over++; document.body.classList.add('dropping'); }); addEventListener('dragover', e => e.preventDefault());
addEventListener('dragleave', () => { if (--over <= 0) { over = 0; document.body.classList.remove('dropping'); } });
addEventListener('drop', e => { e.preventDefault(); over = 0; document.body.classList.remove('dropping'); media.dropped(e.dataTransfer).then(open).catch(fail); });

for (const b of document.querySelectorAll('[data-view]')) b.addEventListener('click', () => setView(b.dataset.view)); for (const b of document.querySelectorAll('[data-panel]')) b.addEventListener('click', () => setPanel(b.dataset.panel));
const step = n => jump(clock.T + n * Number($('step').value)), toggle = () => clock.playing ? pause() : play();
$('play').addEventListener('click', toggle); $('toStart').addEventListener('click', () => jump(state.range.T0)); $('toEnd').addEventListener('click', () => jump(state.range.T1)); $('stepBack').addEventListener('click', () => step(-1)); $('stepOn').addEventListener('click', () => step(1));
$('speed').addEventListener('change', () => { clock.setSpeed(Number($('speed').value)); draw(); }); $('helpBtn').addEventListener('click', () => $('help').showModal());
/** 72.5, 1:12.5 or 0:01:12.5 */
function readTime(text) { const m = text.trim().replace('−', '-').match(/^(-?)(?:(\d+):)?(?:(\d+):)?(\d+(?:\.\d*)?)$/); if (!m) return null; const [, sign, a, b, s] = m, T = b === undefined ? Number(a || 0) * 60 + Number(s) : Number(a) * 3600 + Number(b) * 60 + Number(s); return sign ? -T : T; }
$('goTo').addEventListener('keydown', e => { if (e.key !== 'Enter') return; const T = readTime($('goTo').value); if (T === null) status('Write a time like 60.72 or 1:00.72.'); else { jump(T); $('goTo').blur(); } });

function follow(canvas, at) { canvas.addEventListener('pointerdown', e => { if (e.button) return; canvas.setPointerCapture(e.pointerId); const go = m => jump(at(m.offsetX), false), stop = () => { canvas.removeEventListener('pointermove', go); canvas.removeEventListener('pointerup', stop); canvas.removeEventListener('pointercancel', stop); reveal(clock.T); };
  go(e); canvas.addEventListener('pointermove', go); canvas.addEventListener('pointerup', stop); canvas.addEventListener('pointercancel', stop); }); }
follow($('overview'), x => plots.overviewT($('overview'), x, state.range));
$('rowList').addEventListener('pointerdown', e => { if (e.button || !e.target.classList.contains('row') || e.offsetX < plots.GUTTER) return; jump(plots.rowT(e.target, e.offsetX, state.window)); });
$('rows').addEventListener('wheel', e => {
  if (!state.session) return; const { T0, T1 } = state.window, box = $('ruler').getBoundingClientRect(), x = e.clientX - box.left, size = e.deltaMode === 1 ? 20 : e.deltaMode === 2 ? 400 : 1;
  if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(Math.exp(Math.max(-200, Math.min(200, e.deltaY * size)) * .003), plots.rowT($('ruler'), x, state.window)); return; }
  if (T1 - T0 >= state.range.T1 - state.range.T0 - 1e-9) return;       // everything is in view: let the list scroll
  e.preventDefault(); setWindow(T0 + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * size / Math.max(100, box.width - plots.GUTTER) * (T1 - T0), T1 - T0);
}, { passive: false });

addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || $('help').open) return; if (e.key === '?') { $('help').showModal(); return; } if (!state.session || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  const n = e.shiftKey ? 10 : 1, act = { ' ': toggle, ArrowLeft: () => step(-n), ArrowRight: () => step(n), Home: () => jump(state.range.T0), End: () => jump(state.range.T1), g: () => setView('grid'), G: () => setView('grid'), '+': () => zoom(.5), '=': () => zoom(.5), '-': () => zoom(2), 0: () => setWindow(state.range.T0, Infinity) }[e.key];
  if (act) { if (e.key === ' ' && e.target.tagName === 'BUTTON') return; e.preventDefault(); act(); return; }
  if (/^[1-9]$/.test(e.key) && visible()[e.key - 1]) { state.focused = visible()[e.key - 1].id; setView('focus'); }
});
// After a mouse click the keys belong to the player again. Someone who moves with Tab keeps the focus.
let mouse = false;
addEventListener('pointerdown', () => { mouse = true; }, true); addEventListener('keydown', () => { mouse = false; }, true);
addEventListener('click', () => { const a = document.activeElement; if (mouse && !$('help').open && a?.matches('button, input[type=checkbox], input[type=radio]')) a.blur(); });
addEventListener('change', e => { if (mouse && e.target.matches('select, input[type=range]')) e.target.blur(); });
new ResizeObserver(() => { arrange(); draw(); }).observe($('main'));
chooseSource();
Vidau.app = { state, clock, open, jump, play, pause, setView, readTime };
})(typeof self !== 'undefined' ? self : globalThis);
