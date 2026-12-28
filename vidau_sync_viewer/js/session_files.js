// Reads the text files of a session and builds its sources. Says what is missing instead of failing.
// No page elements here, so Node can test it. Needs time.js and vendor/sync_player.plain.js.
//
// session = { name, sources, problems }
// source  = { id, name, colour, streams: { sound, picture }, verdict, uncertainty, lag, origin, linedUp, media }
//   linedUp: on the shared clock. Otherwise the source has a clock of its own, from its first recording.
(function (root) {
'use strict';
const Vidau = root.Vidau = root.Vidau || {};
const { makeStream, makeClip, soundClip, pictureClip, carryOn } = Vidau.time;
const COLOURS = { A: '#e07a2f', B: '#2a8f83', Old: '#7a5bc0', New: '#64748b' };
const MORE_COLOURS = ['#c2417c', '#3f7fbf', '#8a7a1f', '#4d8b3a', '#a4523a', '#5a6fd0'];
const VIDEO = /\.(mp4|m4v|mov|webm|mkv|avi|mts|m2ts|ts)$/i, SOUND = /\.(wav|wave|w64|flac|mat|mp3|m4a|ogg|opus)$/i;

/** CSV with quoted fields (RFC 4180). Returns one object per line, by column name, all values as text. */
function parseCSV(text) {
  const rows = []; let row = [], field = '', quoted = false;
  text = String(text).replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) { if (ch !== '"') field += ch; else if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false; }
    else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(field); rows.push(row); row = []; field = ''; }
    else field += ch;
  }
  if (quoted) throw Error('A quoted field has no end.');
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const head = (rows.shift() || []).map(h => h.trim());
  return { head, rows: rows.filter(r => r.some(v => v !== '')).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? '']))) };
}

/** Empty means "not known" and becomes null, never 0. */
function number(text, what) {
  if (text === undefined || String(text).trim() === '') return null;
  const n = Number(text);
  if (!Number.isFinite(n)) throw Error(`${what} is not a number: ${text}`);
  return n;
}

function need(head, columns, what) {
  const missing = columns.filter(c => !head.includes(c));
  if (missing.length) throw Error(`${what} has no column ${missing.join(', ')}`);
}

function parseSessionSync(text) {
  const { head, rows } = parseCSV(text);
  need(head, ['rig', 'recorder_file', 'rig_folder', 'duration_s', 'start_s'], 'session_sync.csv');
  return rows.map((r, i) => {
    const at = `session_sync.csv, line ${i + 2}`, duration = number(r.duration_s, `${at}, duration_s`);
    if (!(duration > 0)) throw Error(`${at}: ${r.recorder_file} has no length`);
    const start = number(r.start_s, `${at}, start_s`);
    return { rig: r.rig, recording: number(r.recording, `${at}, recording`), recorder_file: r.recorder_file, rig_folder: r.rig_folder || '.',
      duration_s: duration, start_s: start, drift_ppm: number(r.drift_ppm, `${at}, drift_ppm`) ?? 0, picture_lag_s: number(r.picture_lag_s, `${at}, picture_lag_s`) ?? 0,
      verdict: r.verdict || (start === null ? 'failed' : 'ok'), source: r.source || '', uncertainty_s: number(r.uncertainty_s, `${at}, uncertainty_s`), evidence: r.evidence || '' };
  });
}

/** The unchanged parseSyncDelay, after checking what it would pass over in silence: missing columns, empty cells, quotes. */
function parseDelay(text) {
  const { head, rows } = parseCSV(text), numbers = ['recorder_from_s', 'recorder_to_s', 'offset_s', 'drift_ppm', 'video_lag_s', 'recorder_file_start_s', 'video_file_start_s'];
  if (head.includes('delay_s') && !head.includes('offset_s')) throw Error('it comes from an old runner and holds one constant delay. Run the folder again with src/runners.jl');
  need(head, ['recorder_file', 'video_file', ...numbers], 'it');
  rows.forEach((r, i) => { for (const c of numbers) if (number(r[c], `line ${i + 2}, ${c}`) === null) throw Error(`line ${i + 2} has no ${c}`); });
  if (/"/.test(text)) throw Error('it has quoted fields, which sync_player.js can\'t read');
  const all = Vidau.syncPlayer.parseSyncDelay(text.replace(/^\uFEFF/, ''));
  return { rows: all.filter(r => r.videoFile !== '*' && r.to > r.from), unusable: all.filter(r => r.videoFile === '*').length };
}

const parts = path => path.split('/').filter(p => p && p !== '.');
const baseName = path => parts(path).pop() || '';

/** Finds the media file `name` of a source among all opened paths. The rig's folder decides, since rigs can use the same names.
 *  shared: another source has a file of this name too. Then a single hit counts only when its folder fits, or one rig would show the other's video. */
function findMedia(name, rigFolder, paths, shared = false) {
  const same = paths.filter(p => baseName(p) === name), want = parts(rigFolder);
  if (!same.length || same.length === 1 && !shared) return { path: same[0] ?? null };
  const fits = n => same.filter(p => { const dir = parts(p).slice(0, -1); return want.slice(-n).every((w, i) => dir[dir.length - Math.min(n, want.length) + i] === w); });
  for (let n = want.length; n > 0; n--) { const hit = fits(n); if (hit.length === 1) return { path: hit[0] }; if (hit.length > 1) return { path: null, several: hit }; }
  return same.length > 1 ? { path: null, several: same } : { path: null };
}

/**
 * entries: [{ path, text }] for text files and [{ path }] for media, paths with '/', as the browser gives them.
 */
function readSession(entries) {
  const problems = [], tell = (kind, message) => problems.push({ kind, message });
  const paths = entries.map(e => e.path), named = name => entries.filter(e => baseName(e.path) === name && e.text !== undefined);
  let table = [], folderName = '', name = '';

  const jsons = named('session_sync.json');
  if (jsons.length) try { folderName = baseName(String(JSON.parse(jsons[0].text).session_folder || '').replace(/\\/g, '/')); } catch { tell('warning', 'session_sync.json can\'t be read. It isn\'t needed.'); }
  const syncs = named('session_sync.csv');
  if (syncs.length > 1) tell('warning', `${syncs.length} files are named session_sync.csv. Using ${syncs[0].path}.`);
  if (syncs.length) {
    try { table = parseSessionSync(syncs[0].text); } catch (e) { tell('error', `session_sync.csv can't be used: ${e.message}.`); }
    const dir = parts(syncs[0].path).slice(0, -1); name = folderName || dir[dir.length - 1] || '';
  }

  // the camera link of each rig: <result folder>/sync_delay.csv
  const delays = named('sync_delay.csv').map(e => {
    const dir = parts(e.path).slice(0, -1), d = { path: e.path, folder: dir[dir.length - 1] || '', rows: [], used: false };
    try { const p = parseDelay(e.text); d.rows = p.rows; if (p.unusable) tell('warning', `${e.path}: ${p.unusable} rows have a constant delay only and are not used.`); }
    catch (err) { tell('error', `${e.path} can't be used: ${err.message}.`); d.bad = true; }
    return d;
  });

  // rigs of session_sync.csv, in its order
  const rigs = new Map();
  for (const row of table) {
    const key = row.rig_folder;
    if (!rigs.has(key)) rigs.set(key, { key, rig: row.rig, folder: parts(key).pop() || folderName, rows: [] });
    rigs.get(key).rows.push(row);
  }
  for (const rig of rigs.values()) {
    rig.delay = delays.find(d => !d.used && d.folder === rig.folder) || null;
    if (rig.delay) rig.delay.used = true;
  }
  for (const rig of rigs.values()) if (!rig.delay) {        // another folder name: only when the recorder files leave no doubt
    const files = new Set(rig.rows.map(r => r.recorder_file)), fits = delays.filter(d => !d.used && d.rows.length && d.rows.every(r => files.has(r.recorderFile)));
    if (fits.length === 1) { rig.delay = fits[0]; fits[0].used = true; tell('note', `${rig.rig}: no result folder is named ${rig.folder}. Using ${fits[0].folder}, which has the same recordings.`); }
    else tell('warning', `${rig.rig}: no sync_delay.csv found, so there is no picture.`);
  }
  if (!table.length && delays.some(d => d.rows.length)) tell(delays.filter(d => d.rows.length).length > 1 ? 'warning' : 'note', 'session_sync.csv is missing, so each rig has a clock of its own.');

  const sources = [], ids = new Set();
  const addSource = s => { let id = s.name, n = 2; while (ids.has(id)) id = `${s.name} ${n++}`; ids.add(id); s.id = s.name = id;
    s.colour = COLOURS[s.rig] && !sources.some(o => o.colour === COLOURS[s.rig]) ? COLOURS[s.rig] : MORE_COLOURS[sources.length % MORE_COLOURS.length]; sources.push(s); };

  for (const rig of rigs.values()) {
    const linedUp = rig.rows.every(r => r.start_s !== null && r.verdict !== 'failed'), some = rig.rows.filter(r => r.start_s !== null && r.verdict !== 'failed');
    let rows = linedUp ? rig.rows : some;
    if (!linedUp && some.length) tell('warning', `${rig.rig}: ${rig.rows.length - some.length} of ${rig.rows.length} recordings are not lined up and are left out.`);
    const own = !some.length;
    if (own) { let at = 0; rows = rig.rows.map(r => { const o = { ...r, start_s: at, drift_ppm: 0 }; at += r.duration_s; return o; });
      tell('warning', `${rig.rig} is not lined up with the others, so it is kept out of the shared view.`); }
    const sound = rows.map(r => soundClip(r, { verdict: r.verdict, uncertainty: r.uncertainty_s }));
    const picture = pictures(rows, sound, rig.delay, rig.rig, tell);
    const order = ['ok', 'check', 'failed'], verdict = own ? 'failed' : rows.reduce((w, r) => order.indexOf(r.verdict) > order.indexOf(w) ? r.verdict : w, 'ok');
    const worst = rows.map(r => r.uncertainty_s).filter(u => u !== null);
    addSource({ name: rig.rig || rig.folder, rig: rig.rig, folder: rig.key, verdict, uncertainty: worst.length ? Math.max(...worst) : null, linedUp: !own,
      origin: { rigs: own ? 'none' : [...new Set(rows.map(r => r.source).filter(Boolean))].join(', '), camera: rig.delay ? rig.delay.path : null, evidence: rows.find(r => r.evidence)?.evidence || '' },
      streams: { sound: makeStream({ kind: 'sound' }, sound), picture: makeStream({ kind: 'picture' }, picture) } });
  }
  // results without session_sync.csv: the rig's own joined recorder time is its clock
  for (const d of delays) if (!d.used && d.rows.length) {
    const seen = new Map();
    for (const r of d.rows) { const s = seen.get(r.recorderFile) || { start: r.recorderStart, to: 0 }; s.to = Math.max(s.to, r.to); seen.set(r.recorderFile, s); }
    const rows = [...seen].map(([file, s]) => ({ recorder_file: file, start_s: s.start, drift_ppm: 0, duration_s: s.to, picture_lag_s: 0 }));   // the true end is known once the file is open
    const sound = rows.map(r => soundClip(r));
    if (table.length) tell('warning', `${d.path} belongs to no rig of session_sync.csv.`);
    addSource({ name: d.folder || 'Rig', rig: d.folder, folder: d.folder, verdict: 'own clock', uncertainty: null, linedUp: false, origin: { rigs: 'none', camera: d.path, evidence: '' },
      streams: { sound: makeStream({ kind: 'sound' }, sound), picture: makeStream({ kind: 'picture' }, pictures(rows, sound, d, d.folder, () => {})) } });
  }
  // a single source needs no lining up
  if (sources.length === 1 && !sources[0].linedUp) { sources[0].linedUp = true; sources[0].alone = true; }

  // where the media are
  const media = paths.filter(p => VIDEO.test(p) || SOUND.test(p)), used = new Set(), names = s => new Set([...s.streams.sound.clips, ...s.streams.picture.clips].map(c => c.file)), owners = new Map();
  for (const s of sources) for (const file of names(s)) owners.set(file, (owners.get(file) || 0) + 1);
  for (const s of sources) {
    s.media = new Map();
    for (const file of names(s)) {
      const hit = findMedia(file, s.folder, media, owners.get(file) > 1); s.media.set(file, hit.path); if (hit.path) used.add(hit.path);
      if (hit.several) tell('warning', `${s.name}: ${file} is there ${hit.several.length} times, and the folders don't say which one belongs to ${s.name}.`);
    }
    const missing = [...s.media].filter(([, p]) => !p).map(([f]) => f);
    if (media.length && missing.length) tell('warning', `${s.name}: ${missing.length === s.media.size ? 'none of its files is in the opened folders' : `not in the opened folders: ${missing.join(', ')}`}.`);
  }
  const loose = media.filter(p => !used.has(p));
  if (sources.length && loose.length) tell('note', `${loose.length === 1 ? '1 opened file has' : `${loose.length} opened files have`} no place on the clock: ${loose.slice(0, 4).map(baseName).join(', ')}${loose.length > 4 ? ', …' : ''}.`);
  return { name: name || 'Session', sources, problems, loose };
}

/** Picture clips of one rig, and what sync_delay.csv leaves out. */
function pictures(rows, sound, delay, rig, tell) {
  if (!delay) return [];
  const clips = [], byFile = new Map(rows.map((r, i) => [r.recorder_file, { row: r, clip: sound[i] }]));
  let unknown = 0;
  for (const d of delay.rows) { const s = byFile.get(d.recorderFile); if (s) clips.push(pictureClip(s.clip, d, s.row.picture_lag_s)); else unknown++; }
  if (unknown) tell('warning', `${rig}: ${unknown} rows of ${delay.path} name recordings that session_sync.csv doesn't have.`);
  const without = rows.filter(r => !delay.rows.some(d => d.recorderFile === r.recorder_file)).map(r => r.recorder_file);
  if (without.length && !delay.bad) tell('warning', `${rig}: ${without.join(', ')} ${without.length === 1 ? 'has' : 'have'} no row in sync_delay.csv, so there is sound but no picture.`);
  return carryOn(clips);
}

Vidau.files = { parseCSV, parseSessionSync, parseDelay, findMedia, readSession, baseName, isText: p => /\.(csv|json)$/i.test(p), isMedia: p => VIDEO.test(p) || SOUND.test(p), makeClip };
if (typeof module === 'object' && module.exports) module.exports = Vidau.files;
})(typeof self !== 'undefined' ? self : globalThis);
