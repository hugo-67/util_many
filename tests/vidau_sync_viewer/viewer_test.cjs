// Run: node --test tests/vidau_sync_viewer/viewer_test.cjs        No packages, no browser, no recordings needed.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { time, files, syncPlayer, madeUpSession, dir } = require('./load.cjs');
const { plain } = require('./make_plain_sync_player.cjs');
const near = (a, b, tolerance, what) => assert.ok(Math.abs(a - b) <= tolerance, `${what}: ${a} is not within ${tolerance} of ${b}`);

test('sync_player.js: the plain version belongs to the unchanged file', () => {
  const read = f => fs.readFileSync(path.join(dir, 'vendor', f), 'utf8');
  assert.equal(read('sync_player.plain.js'), plain(read('sync_player.js')), 'run make_plain_sync_player.cjs');
  assert.deepEqual(Object.keys(syncPlayer), ['parseSyncDelay', 'recorderAt', 'pictureAt', 'videoFiles', 'sessionToVideo', 'SyncedPlayer']);
});

// The example of docs/session_sync_format.md (16 Dec 2026), sections 3 and 4.
const HEAD = 'rig,recording,recorder_file,rig_folder,duration_s,start_s,drift_ppm,picture_lag_s,verdict,source,uncertainty_s,evidence\n';
const EXAMPLE = HEAD + `A,1,261216_001_0001.WAV,New_device/A,745.0109,0.0000,0.000,0,ok,reference,0,reference
A,1,261216_001_0002.WAV,New_device/A,744.9442,745.0109,0.000,0,ok,reference,0,reference
B,1,261216_001_0001.WAV,New_device/B,744.9442,0.3462,-3.660,0,ok,sound+lighter,0.01,"sound 53/63 windows, rival 1, ..."
B,1,261216_001_0002.WAV,New_device/B,745.0109,745.2877,-3.660,0,ok,sound+lighter,0.01,"sound 53/63 windows, rival 1, ..."
Old,1,20261214_15.33.43_log.flac,Old_device,360.0000,0.3167,8.495,0,ok,sound+lighter,0.01,"sound 14/34 windows, rival 1, ..."
Old,2,20261214_15.39.44_log.flac,Old_device,360.0000,361.1297,8.495,0,ok,sound,0.01,"sound 33/34 windows, rival 0, ..."
`;

test('worked example of the format page: recorder times', () => {
  // The shortened table lacks the third files, which start where the second ones end.
  const third = `A,1,3.WAV,New_device/A,700,${745.0109 + 744.9442},0,0,ok,reference,0,r\nB,1,3.WAV,New_device/B,700,${745.2877 + 745.0109 * (1 - 3.66e-6)},-3.660,0,ok,sound,0.01,s\n`;
  const session = files.readSession([{ path: 'r/session_sync.csv', text: EXAMPLE + third }]);
  const at = (rig, T) => time.clipAt(session.sources.find(s => s.name === rig).streams.sound, T);
  for (const [T, rig, r] of [[60.722, 'A', 60.722], [60.722, 'B', 60.376], [60.722, 'Old', 60.405], [62.187, 'A', 62.187], [62.187, 'B', 61.841], [62.187, 'Old', 61.870], [1832.709, 'A', 342.754], [1832.709, 'B', 342.414]])
    near(at(rig, T).t, r, 0.0006, `${rig} at T = ${T}`);
  assert.equal(at('A', 1832.709).clip.file, '3.WAV');
  assert.equal(at('Old', 360.7), null, 'the pause of the old device holds no sound');
  const gap = time.gapAt(session.sources[2].streams.sound, 360.7); near(gap.until - gap.since, 0.81, 0.001, 'length of the pause');
});

test('examples of sync_delay.md: rig B, 6 Feb 2026', () => {
  const rows = [['260206_002_0001.WAV', 'GH010059.MP4', 38.665, 570.161, -38.667], ['260206_002_0001.WAV', 'GH020059.MP4', 570.171, 745.011, -570.209], ['260206_002_0002.WAV', 'GH020059.MP4', 0, 356.657, 174.851],
    ['260206_002_0002.WAV', 'GH030059.MP4', 356.667, 745.011, -356.690], ['260206_002_0003.WAV', 'GH030059.MP4', 0, 143.152, 388.369]];
  const text = 'foldername,delay_s,confidence,recorder_file,video_file,recorder_from_s,recorder_to_s,offset_s,drift_ppm,video_lag_s,recorder_file_start_s,video_file_start_s\n' +
    rows.map(([r, v, a, b, o]) => `B,0,,${r},${v},${a},${b},${o},65.756,0,${745.011 * (Number(r.slice(-5, -4)) - 1)},0`).join('\n') + '\n';
  const session = files.readSession([{ path: 'B/sync_delay.csv', text }]), { sound, picture } = session.sources[0].streams;
  const clip = picture.clips.find(c => c.file === 'GH020059.MP4' && c.recorderFile === '260206_002_0002.WAV'), T = time.timeOf(clip, 300), hit = time.clipAt(sound, T);
  assert.equal(hit.clip.file, '260206_002_0002.WAV'); near(hit.t, 125.141, 0.001, 'example 1');
  assert.equal(time.clipAt(picture, 38.6), null, 'example 2: not filmed'); assert.ok(time.clipAt(picture, 38.67));
});

/** Every row of every rig, both ways, against the unchanged formulas of sync_player.js. */
function sameAsSyncPlayer(entries, session) {
  let checked = 0;
  for (const s of session.sources) {
    const delay = entries.find(e => e.path === s.origin.camera); if (!delay) continue;
    const rows = files.parseDelay(delay.text).rows; rows.forEach(r => { r.lag = 0; });      // as the hand-off page says
    for (const sound of s.streams.sound.clips) for (let k = 0; k <= 200; k++) {
      const r = sound.to * k / 200 * (1 - 1e-12), T = time.timeOf(sound, r), theirs = syncPlayer.pictureAt(rows, sound.file, r), ours = time.clipAt(s.streams.picture, T);
      if (theirs) { assert.ok(ours, `${s.name}: no picture at ${T}`); assert.equal(ours.clip.file, theirs.videoFile); near(ours.t, theirs.v, 1e-4, `${s.name} picture at ${T}`); checked++;
        const back = syncPlayer.recorderAt(rows, ours.clip.file, ours.t); if (back && back.recorderFile === sound.file) near(back.r, r, 1e-4, 'and back'); }
      else assert.ok(!ours || ours.clip.outside || ours.clip.recorderFile !== sound.file, `${s.name}: a picture at ${T} that sync_player.js doesn't have`);
    }
  }
  return checked;
}
module.exports = { sameAsSyncPlayer };

test('the made-up session: clips, names, and what is missing', () => {
  const s = files.readSession(madeUpSession), get = n => s.sources.find(x => x.name === n);
  assert.deepEqual(s.sources.map(x => [x.name, x.verdict, x.linedUp]), [['A', 'ok', true], ['B', 'ok', true], ['Old', 'ok', true], ['New', 'failed', false]]);
  assert.equal(sameAsSyncPlayer(madeUpSession, s) > 1000, true);
  // A and B use the same file names. The folder decides.
  assert.match(get('A').media.get('GH010001.MP4'), /New_device\/A\/GH/); assert.match(get('B').media.get('GH010001.MP4'), /New_device\/B\/GH/);
  const said = s.problems.map(p => p.message).join('\n');
  for (const text of [/no result folder is named Old_device\. Using Old_device_temp/, /20261214_15\.34\.07_log\.flac has no row in sync_delay\.csv/, /New is not lined up/, /New: no sync_delay\.csv/]) assert.match(said, text);
  assert.deepEqual(s.loose.map(files.baseName), ['20261214_15.34.07.mkv'], 'the video without a link is not lost in silence');
  assert.match(said, /^1 opened file has no place on the clock: 20261214_15\.34\.07\.mkv\.$/m); assert.doesNotMatch(said, /New.*Its sound/);
  assert.equal(time.clipAt(get('Old').streams.picture, 30), null); assert.ok(time.clipAt(get('Old').streams.sound, 30));
  assert.equal(time.clipAt(get('A').streams.picture, 2), null); assert.ok(time.clipAt(get('A').streams.sound, 2), 'sound before the camera starts');
  near(time.clipAt(get('Old').streams.picture, 5).t, (5 - .3167) / (1 + 8.495e-6) * (1 - 40e-6) - .14799408, 1e-9, 'the lag of the run (0.207 s) is not used');
});

test('missing files leave the rest standing', () => {
  const without = (...names) => files.readSession(madeUpSession.filter(e => !names.some(n => e.path.includes(n))));
  const own = without('session_sync.csv');
  assert.deepEqual(own.sources.map(x => x.linedUp), [false, false, false]); assert.match(own.problems[0].message, /a clock of its own/);
  assert.ok(own.sources.every(x => x.streams.picture.clips.length && x.streams.sound.clips.length));
  const noB = without('results/B/'); assert.equal(noB.sources[1].streams.picture.clips.length, 0); assert.equal(noB.sources[1].streams.sound.clips.length, 3); assert.equal(noB.sources[0].streams.picture.clips.length > 0, true);
  const one = files.readSession(madeUpSession.filter(e => e.path.includes('results/B/'))); assert.equal(one.sources[0].linedUp, true, 'one rig needs no lining up');
  assert.match(without('/session/New_device/A/GH020001').problems.map(p => p.message).join('\n'), /^A: not in the opened folders: GH020001\.MP4\.$/m);
  assert.match(files.readSession(madeUpSession.filter(e => e.text).concat({ path: 'x/other.mp4' })).problems.map(p => p.message).join('\n'), /^B: none of its files is in the opened folders\.$/m);
  // B's file of the same name must never stand in for A's missing one, and a file without a folder is nobody's when two rigs use its name.
  const noA = without('/session/New_device/A/GH020001').sources; assert.equal(noA[0].media.get('GH020001.MP4'), null); assert.match(noA[1].media.get('GH020001.MP4'), /New_device\/B/);
  const bare = files.readSession(madeUpSession.filter(e => e.text).concat({ path: 'GH010001.MP4' }, { path: '20261214_15.33.43.mkv' })).sources;
  assert.deepEqual([bare[0].media.get('GH010001.MP4'), bare[1].media.get('GH010001.MP4'), bare[2].media.get('20261214_15.33.43.mkv')], [null, null, '20261214_15.33.43.mkv']);
  assert.deepEqual(files.readSession([]).sources, []);
});

test('tables that sync_player.js would misread are refused, with the reason', () => {
  const bad = text => files.readSession([{ path: 'X/sync_delay.csv', text }]).problems[0].message, head = 'recorder_file,video_file,recorder_from_s,recorder_to_s,offset_s,drift_ppm,video_lag_s,recorder_file_start_s,video_file_start_s\n';
  assert.match(bad('foldername,delay_s,confidence\nX,1.5,0.9\n'), /old runner/);
  assert.match(bad(head + 'a.wav,v.mp4,0,10,,5,0,0,0\n'), /line 2 has no offset_s/);
  assert.match(bad(head + '"a, b.wav",v.mp4,0,10,1,5,0,0,0\n'), /quoted/);
  assert.match(bad(head + 'a.wav,v.mp4,0,ten,1,5,0,0,0\n'), /not a number/);
  assert.match(files.readSession([{ path: 'X/sync_delay.csv', text: head + 'a.wav,*,0,10,1,5,0,0,0\n' }]).problems[0].message, /constant delay/);
  const odd = files.parseSessionSync('\uFEFF' + HEAD.trim() + ',later\r\nA,1,"a, ""b"".WAV",.,10,-2.5,0,0,ok,sound,0.01,"x\ny",new\r\n')[0];
  assert.equal(odd.recorder_file, 'a, "b".WAV'); assert.equal(odd.start_s, -2.5); assert.equal(odd.evidence, 'x\ny');
});

test('a rig that is partly lined up keeps only those recordings', () => {
  const s = files.readSession([{ path: 'r/session_sync.csv', text: EXAMPLE + 'Old,3,later.flac,Old_device,360,,0,0,failed,none,,nothing\n' }]);
  assert.equal(s.sources[2].streams.sound.clips.length, 2); assert.equal(s.sources[2].linedUp, true); assert.match(s.problems.map(p => p.message).join(), /1 of 3 recordings are not lined up/);
});

test('looking up clips: gaps, overlaps, edges', () => {
  const c = (file, T0, T1) => time.makeClip({ file, from: 0, to: T1 - T0, start: T0, speed: 1 }), at = (s, T) => time.clipAt(s, T)?.clip.file ?? null;
  const s = time.makeStream({}, [c('c', 20, 21), c('a', 0, 10), c('long', 5, 40), c('b', 12, 13)]);
  assert.deepEqual([-1, 0, 4.9, 5, 9.9, 12.5, 13, 20, 21, 39.9, 40].map(T => at(s, T)), [null, 'a', 'a', 'long', 'long', 'b', 'long', 'c', 'long', 'long', null]);
  assert.deepEqual(time.gapAt(s, 50), { since: 40, until: null }); assert.deepEqual(time.gapAt(s, -1), { since: null, until: 0 }); assert.equal(time.extent([time.makeStream({}, [])]), null);
  assert.throws(() => time.makeClip({ file: 'x', from: 1, to: 1, start: 0, speed: 1 })); assert.throws(() => time.makeClip({ file: 'x', from: 0, to: 1, start: NaN, speed: 1 }));
});

test('pictures outside the recording carry on the nearest clip, and never run over another', () => {
  const c = (file, from, to, start) => time.makeClip({ file, from, to, start, speed: 1.0001 });
  const got = time.carryOn([c('v1', 2, 8, 0), c('v2', 1, 5, 8)], new Map([['v1', 9.5], ['v2', 9]])).filter(x => x.outside).map(x => [x.file, x.from, x.to]);
  assert.equal(got.length, 4); assert.deepEqual(got[0], ['v1', 0, 2]);
  const v1 = got.find(x => x[0] === 'v1' && x[1] === 8), v2 = got.find(x => x[0] === 'v2' && x[2] === 1);
  near(v1[2], 9 * 1 + 0.0000, 0.01, 'v1 stops where v2 starts'); near(v2[1], 0.0008, 0.01, 'v2 begins after v1'); assert.deepEqual(got.find(x => x[1] === 5), ['v2', 5, 9]);
});

test('the clock: play, pause, jump, speed and another source never lose T', () => {
  let a = 100, b = 5; const clock = new time.Clock({ name: 'a', now: () => a }, { T0: -2, T1: 50 });
  assert.equal(clock.T, -2); clock.seek(10); clock.play(); a += 3; near(clock.T, 13, 1e-9, 'plays');
  clock.setSpeed(.5); a += 4; near(clock.T, 15, 1e-9, 'half speed'); clock.setSource({ name: 'b', now: () => b }); near(clock.T, 15, 1e-9, 'no jump at a new source'); b += 2; near(clock.T, 16, 1e-9, 'follows the new source');
  clock.pause(); b += 9; near(clock.T, 16, 1e-9, 'pause holds'); clock.seek(99); assert.equal(clock.T, 50); assert.ok(clock.atEnd); clock.play(); near(clock.T, -2, 1e-9, 'plays again from the start');
  assert.throws(() => clock.setSpeed(0)); assert.equal(time.clockText(64.7714), '0:01:04.771'); assert.equal(time.clockText(-0.5), '−0:00:00.500'); assert.equal(time.clockText(59.9996), '0:01:00.000'); assert.equal(time.clockText(3661, 0), '1:01:01');
});

test('opening folders: paths, and only the small tables are read as text', async () => {
  globalThis.Vidau ||= {}; require(path.join(dir, 'js/media.js')); const { media } = globalThis.Vidau;
  // the entries of a dropped folder, handed out in portions as Chrome does
  const leaf = (name, text) => ({ name, isFile: true, file: ok => ok(new File([text], name)) }), folder = (name, ...inside) => ({ name, isDirectory: true, createReader: () => ({ readEntries: ok => ok(inside.splice(0, 2)) }) });
  const root = folder('S', leaf('a.mp4', ''), folder('results', leaf('session_sync.csv', EXAMPLE), folder('B', leaf('sync_delay.csv', 'x'))), folder('.hidden', leaf('b.mp4', '')), leaf('detections.csv', 'big'), leaf('c.wav', ''));
  const items = await media.withText(await media.dropped({ items: [{ webkitGetAsEntry: () => root }], files: [] }));
  assert.deepEqual(items.map(i => [i.path, i.text === undefined ? null : i.text.length]), [['S/a.mp4', null], ['S/results/session_sync.csv', EXAMPLE.length], ['S/results/B/sync_delay.csv', 1], ['S/detections.csv', null], ['S/c.wav', null]]);
  assert.deepEqual(media.chosen([{ name: 'a', webkitRelativePath: 'S/a' }, { name: 'b', webkitRelativePath: '' }]).map(i => i.path), ['S/a', 'b']);
});

test('the page follows the rules of the repository and works from disk', () => {
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8'), forward = fs.readFileSync(path.join(dir, '../vidau_sync_viewer.html'), 'utf8');
  assert.match(html, /^<!--[\s\S]{300,}?-->\s*<!doctype html>/i); for (const page of [html, forward]) { assert.match(page, /<meta name="description" content=".{40,}"/); assert.match(page, /<meta name="keywords"/); assert.match(page, /<title>.+<\/title>/); }
  assert.match(forward, /url=vidau_sync_viewer\/index\.html/);
  const scripts = [...html.matchAll(/<script\b([^>]*)>/g)].map(m => m[1]);
  assert.ok(scripts.length > 4 && scripts.every(s => /src="(js|vendor)\/[\w.]+"/.test(s) && !/type=/.test(s)), 'plain scripts from this folder only');
  const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]));
  for (const f of fs.readdirSync(path.join(dir, 'js'))) { const js = fs.readFileSync(path.join(dir, 'js', f), 'utf8');
    assert.ok(html.includes(`src="js/${f}"`), `${f} is not loaded`); assert.doesNotMatch(js, /\bfetch\(|importScripts|^import |innerHTML/m, f);
    for (const m of js.matchAll(/\$\('([\w-]+)'\)/g)) assert.ok(ids.has(m[1]), `${f} looks for #${m[1]}`); }
});
