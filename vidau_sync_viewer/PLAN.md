# Plan: a viewer that plays many videos and sounds in sync

**Status: plan only.** Nothing is built yet. The pictures are drawings with invented data.

`vidau_sync_viewer` plays any number of videos and audio files on one clock, shows a waveform and spectrogram for each sound, and
lets you mark things on both. It merges [`video_frame_annotator.html`](../video_frame_annotator.html) and
[`audio_annotatorv2.html`](../audio_annotatorv2.html). A dolphin session with rigs A, B and the old device is the worked example, not a
fixed rule.

| Section | |
|---|---|
| [1. Decisions](#1-decisions-in-short) | what I recommend, and what I need from you |
| [2. How it looks](#2-how-it-looks) | six drawings |
| [3. Folder or single file](#3-folder-or-single-file) | the answer to your question |
| [4. The model](#4-the-model-clips-on-one-clock) | how rigs, gaps, frame rates and drift all become one thing |
| [5. Keeping it in sync](#5-keeping-it-in-sync) | method, accuracy, how it is measured, browser limits |
| [6. Files it reads](#6-files-it-reads) | sessions, media, playback copies |
| [7. Marks, import, export](#7-marks-import-and-export) | how it stays compatible with both annotators |
| [8. Features](#8-features-of-both-annotators) | every feature: keep, merge, change or drop |
| [9. Build steps](#9-build-steps) | what you see after each, and how it is checked |
| [10. Problems in the docs](#10-what-is-unclear-or-wrong-in-the-docs) | with places |
| [11. What I measured](#11-what-i-measured) | and what I could not |

## 1. Decisions, in short

| | Recommendation |
|---|---|
| Form | A **folder**, `vidau_sync_viewer/`. It still opens with a double click and has no build step |
| Server | **None.** The page reads files straight from disk, also the recorders' original files |
| Clock | **One clock for everything**, run by the computer's sound output. Every picture and sound follows it |
| `sync_player.js` | Copied unchanged. Its time formulas are used; its playing loop is not ([why](#why-not-the-playing-loop-of-sync_playerjs)) |
| Playback copies | Smaller copies of the videos, made by a script that the page writes and you run |
| Marks | Kept with the file they were made on, so a later change of the sync moves them along |

### Questions only you can answer

1. **May the viewer use only the formulas of `sync_player.js`, not its playing loop?** The page says to build on it. I recommend yes: the file
   stays as it is, but its loop can't play a rig before its camera starts or through the old device's pauses.
2. **Where should the building happen?** The test session is on a drive that I can't reach from here. Each step should be shown on real
   recordings, so I suggest building on the computer that has them. With invented recordings alone I can check the numbers, not the
   lighter or the clicker.
3. **Is it all right that you run a script for the playback copies?** The page can't start ffmpeg by itself. The alternative is a small
   program that runs next to the page. It would give you a button, but the viewer would then need it installed.
4. **Where is the program that writes `session_sync.csv`?** `src/sync_rigs.jl` and `sync_xdevice/` are named in the docs but are in no
   branch. Without them only the 16 Dec session has that file. For others the viewer would line up the rigs itself ([section 6](#lining-things-up-without-those-files)).

### What I will do unless you say otherwise

- Chrome or Edge on a computer is the main target. Firefox and Safari should work with MP4 copies, but they don't play `.mkv`.
- Only one hydrophone of a rig is heard at a time. The audio annotator plays the average of all shown channels, and that cancels parts of the clicks.
- `.mat` recordings are converted by the script, not read by the page.
- Noise reduction and audio export are kept, because both are in `main` now.
- The picture lag stays 0, with a field per camera to change it. You decided that on 28 Dec.

## 2. How it looks

All parts sit in one window that doesn't scroll. Both annotators are long pages today, where settings push the picture and the plots apart. Here the
pictures, the sound and the cursor are always in view, and settings open on the right only when you need them. Every border can be dragged.

### Many rigs

![Mockup: three videos side by side, one seek bar, waveforms and spectrograms on a shared axis](plan/1_grid.jpg)

- **Left:** the sources. Show or hide each one, and choose which one is heard. The colour of a rig is the same everywhere.
- **Middle:** pictures, the controls, then the whole session with one lane per rig. Gaps between files are visible there. The box is the part shown below.
- **Bottom:** the sound of each rig on the same time axis, with one cursor through all of them.
- **On each picture:** the frame number, and how far it is from where it should be.

### Focus on one

![Mockup: one large video, two small ones, one sound row open](plan/2_focus.jpg)

Click the corner sign of a picture, or press its number. The large one uses the original file, the small ones keep the copies. Zoom, pan
and frame steps work on the large one, and the others follow.

### Marking

![Mockup: a box on the video and a box on the spectrogram, with the editor and the table on the right](plan/3_mark.jpg)

One set of tools for both. The first five draw on a picture and the next three on a sound. The table lists all marks together and can be filtered.
Marking pauses the video first, so that a mark always belongs to an exact frame.

### Adjusting the sync

![Mockup: two pictures of a lighter, two sound curves mirrored, and the sync panel](plan/4_sync.jpg)

Three ways that can be mixed: let it find the match by sound, set sync points on something that both recorded, or drag. The panel always
says where the current sync comes from. A shift by hand goes into its own file. `session_sync.csv` is never changed.

### When something is missing

![Mockup: one rig marked as check, one without a picture, one not lined up](plan/5_missing.jpg)

Missing files are normal, so each source fails on its own. A `check` rig carries a warning. A `failed` rig is kept out of the shared view
until you line it up. The list on the left says what is missing.

### Small screen

![Mockup: two phone screens, watching and marking](plan/6_small.jpg)

## 3. Folder or single file

**A folder.** This is the one time that a single file costs more than it gives.

| | Single file | Folder |
|---|---|---|
| Size | The two annotators are 599 KB and 264 KB today. Merged, with sync added, I expect about 1 MB in one file | About 15 files, most under 100 KB |
| GitHub search | Files over 350 KB [are not indexed](https://docs.github.com/en/search-github/github-code-search/about-github-code-search). `audio_annotatorv2.html` is already too big | All files are searchable |
| Several people or agents at work | Everyone changes the same file. 22 branches changed the two annotators so far, most of them the same page | Work on sound and work on pictures rarely meet |
| Reading it | An agent can't read a 1 MB file in one go, so it works on parts it can't see whole | One file per topic |
| Using `sync_player.js` | Pasted in, and it drifts from the original | A copy next to a test that compares the two |
| Opening by double click | Yes | Yes, if written for it (below) |
| Sending it to someone | One file | A zip, or a link |

**Opening by double click** needs some care, because browsers treat a page from disk [as a stranger to its own neighbours](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS/Errors/CORSRequestNotHTTP).
Plain `<script src>` files still load. Script modules (`import`), workers in their own file and `fetch` do not. So the viewer uses plain scripts, and starts
its workers from text inside the page, as both annotators do today. `sync_player.js` is a module, so the folder holds a plain version
made from it, plus the untouched original that the test compares with.

**What it does to the rules in `AGENTS.md`**

| Rule | |
|---|---|
| No build step, no packages, all in the browser | Kept |
| Drag and drop for every input, description and keywords, summary at the top | Kept |
| One HTML file per tool, with at most a `.js` file | **Broken.** I'd add one line to `AGENTS.md` that names this tool as the exception |
| README is generated | Its workflow only looks at `*.html` in the main folder, so it would miss the tool. A tiny `vidau_sync_viewer.html` there, which only forwards to the folder, solves it |

```
vidau_sync_viewer.html          forwards to the folder, so that the README lists the tool
vidau_sync_viewer/
  index.html  style.css         the page, its summary for programmers
  js/time.js                    clips, the clock, all time conversions
  js/session_files.js           reads session_sync.csv, sync_delay.csv, detections; matches names; says what is missing
  js/media.js                   opening folders, playback copies, exact frame times of a video
  js/pictures.js                video panels, following the clock, zoom
  js/sound_worker.js            reading WAV and FLAC, spectrograms, filters (from the audio annotator)
  js/sound.js                   playing, volume, choice of channel
  js/plots.js                   waveform, spectrogram, ruler, session overview
  js/marks.js  mark_tools.js    all marks, tags, undo; drawing and editing them
  js/mark_files.js              import and export
  js/sync_panel.js              match by sound, sync points, shift by hand, report
  js/layout.js  app.js          borders, panels, small screens; start
  vendor/sync_player.js         unchanged copy, and the plain version made from it
tests/vidau_sync_viewer/        made-up recordings, checks for Node and for a real browser
```

## 4. The model: clips on one clock

![Diagram: every file is a clip on the session clock T](plan/0_clock.jpg)

The viewer knows only four things:

- **Source**: something with a name and a colour. A rig, a phone, a microphone.
- **Stream**: a picture or a sound of a source. A source can have several.
- **Clip**: a stretch of one file with its place on the session clock `T`: `T = start + speed × time in the file`.
- **Mark**: something you or a detector noted, on a clip or on the whole session.

This covers the cases without special rules:

| Case | How |
|---|---|
| Files one after another (GoPro chapters, Zoom files) | Several clips in one stream |
| Gaps, pauses, late start | No clip there. The panel says so and the clock goes on |
| Different frame rates, missing frames | Each video keeps its own list of frame times. Nothing uses `frame / fps` |
| Different sample rates | Each sound is read at its own rate. The audio annotator's rule that all rates must match goes away |
| Clock drift | `speed` of the clip |
| One video with its own sound, no recorder | Two streams of one file, same place |
| A sound without a picture, or the reverse | One stream |
| Many microphones in one file | Pick a channel per row, or show several rows |
| A source that nobody lined up | Its own clock, shown apart until it is lined up |

**The dolphin session.** One row of `session_sync.csv` (`s`) and one row of `sync_delay.csv` (`d`) give a clip:

```
sound:    T = s.start_s + ks × r                                        ks = 1 + s.drift_ppm / 1e6
picture:  T = s.start_s + ks × (v − d.offset_s − s.picture_lag_s) / kd   kd = 1 + d.drift_ppm / 1e6
```

`r` is the time in the recorder file and `v` the time in the video file. These are the formulas of the format page, solved for `T`. The interface in section 3 of
the hand-off page (`soundAt`, `pictureAt`, `timeOf`, `detections`) stays, and is answered from the clips.

**One addition.** `sync_delay.csv` has no row for a moment that the camera filmed while the recorder was off. The viewer can still place it by
carrying on the last clip. It does so, and marks that stretch as "outside the recording".

## 5. Keeping it in sync

### The method

1. **The clock is the computer's sound output.** It runs all the time, also when nothing is heard. So a pause of the old device, the end of a rig, or
   changing the audible rig never moves `T`. Without sound permission, the normal computer clock takes over.
2. **Sound is placed, not chased.** Samples are read from the original file and handed over ahead of time for their exact `T`. The drift is taken out
   while converting the sample rate. There is no reloading at a file change, so no gap.
3. **Pictures follow.** For each shown frame the browser reports its time in the file and when it appears. The viewer compares that with the clock:

   | Off by | Do |
   |---|---|
   | less than half a frame of that camera | nothing |
   | up to 0.25 s | play up to 5 % faster or slower until it fits |
   | more, or another file | jump |
4. **After a jump** the clock waits until every visible picture shows its new frame, then all start together. If one takes longer than two seconds, the others
   start and that panel says that it is catching up.
5. **Paused**, each video jumps to the middle of the frame that belongs to `T`, and the viewer checks that this frame is really the one on screen.
   Until then the panel says "loading", and marking is off.
6. **Hidden pictures are not decoded.** The next file of a stream is opened early, so that the change is short.

### Why not the playing loop of `sync_player.js`

`SyncedPlayer` is right for what it was made for: one rig, with the video leading. With several rigs four things stand in the way. I ran its code
in Node to check them.

| | What happens | In the 16 Dec example |
|---|---|---|
| Sound before the camera starts | It looks up the sound for a picture. No picture, no sound | The first 39.2 s of A and 39.4 s of B can't be played |
| Pause between two files | It opens the next file at once, so the session time skips the pause | 0.81 s at each old-device file, and all other rigs must jump |
| Rig without a `sync_delay.csv` | It needs those rows | The page wants its sound to work |
| Time of the picture | It uses the time of the last shown frame, which can be a whole frame old | In my simulation the sound settled up to 17 ms late at 60 fps and up to 41 ms at 20 fps. The page allows 20 ms |

It also makes the sound follow the picture, although section 4 of the hand-off page picks the master by the opposite idea: a jump in the sound is the most annoying.
In the plan, `parseSyncDelay`, `recorderAt`, `pictureAt` and `videoFiles` are used unchanged and serve as the check for the viewer's own clips.

### How exact it can be

| | Expected | Limit |
|---|---|---|
| Sound against the clock | below 1 ms | the browser's report of the output delay; Bluetooth headphones can be off by far more |
| Two sounds against each other | below 1 ms | both are placed by the same clock |
| Playing picture | within half a frame, mostly | one screen refresh, 17 ms at 60 Hz |
| Paused picture | the exact frame | none, if the frame list could be read |
| Rig against rig | ±10 ms | `session_sync.csv` itself. Sound travels 7 ms per 10 m in water |
| Picture against its own sound | 0.04 to 0.12 s off | the picture lag, known and not corrected |

So the viewer adds less error than the data already has. It is good for watching rigs side by side, not for calculating positions.

### How it is measured

- **While you watch:** each panel shows its own error. "All within 1 frame" turns into a warning when it isn't.
- **Report:** a button saves a table with the error of every shown frame, and the usual and the worst value per rig. Section 10.4 of the hand-off page (10 minutes, 20 jumps) is
  judged from this file.
- **Independent check:** made-up videos carry their frame number as a pattern of black and white blocks. A test page reads that pattern back from the screen,
  so it doesn't trust the browser's own numbers.
- **By eye:** the lighter at `T` = 60.72 and the clicker at 64.77 and 65.15.

### What browsers can take

| Three videos at once | Pixels per second | Compared with one 4K video at 60 fps |
|---|---|---|
| Originals: 2 × 2704×1520 at 59.94, 1 × 3840×2160 at 20 | 659 million | 1.3 × |
| Copies, 1280 wide | 129 million | 0.26 × |

- Three originals are at the edge of what a graphics chip decodes, and many computers will drop frames. Copies are the normal way, with the original for the enlarged picture.
- Chrome allows [75 videos in a page, 40 on phones](https://groups.google.com/a/chromium.org/g/feature-media-reviews/c/ej_x3Ovqltw). Decoding runs out long before that. The viewer counts dropped frames, and
  offers to hide pictures or use copies.
- Speeds below 0.0625× aren't available for video in Chrome. The audio annotator goes down to 0.01×. There, pictures step from frame to frame.
- The frame report used here (`requestVideoFrameCallback`) has been in [all current browsers since October 2024](https://developer.mozilla.org/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback).

## 6. Files it reads

**Open folder** or drop anything: a session folder, a results folder, single files. The page only gets to read them. It can't write into the media folders at all.

| | Read as |
|---|---|
| `session_sync.csv` | places the recorder files. Real CSV reading, columns by name |
| `<rig>/sync_delay.csv` | links pictures to recorder files, through the unchanged `parseSyncDelay`, after checking the header and empty cells |
| `<rig>/<method>_status.csv`, `detection_pixels__color255_webui__<method>.csv` | detections. Read in a worker into compact arrays, sorted by `T` |
| `frame_map.json`, `calibration_used.json`, `rig.json`, `session_sync.json` | checks, warnings, hydrophone channels, where the media were |
| `.wav` (also over 4 GB), `.flac` | sound, original files, in small pieces |
| `.mp4`, `.mov`, `.webm`, `.mkv`, `.avi` | pictures, as far as the browser can decode them |
| `*.vidau.json` | a saved session of this viewer: sources, clips, shifts, marks, layout |

**No server needed.** The hand-off page plans one, for good reasons: a browser can't put a 192 kHz five-channel WAV or a 500 kHz FLAC into an `<audio>` element. But the audio
annotator already reads both by itself, in small pieces. I fed it made-up files of both kinds, and every sample came back right ([section 11](#11-what-i-measured)). Two changes are needed:

- Its FLAC reader is too slow for the old device: 1.4 times real time, and 12 s for a 10 s spectrogram. A trial version of the reader reached 17 times. That comes first in step 4.
- Wide views need an overview that is built once in the background and kept.

**Detections.** 210,000 rows and 50 MB per rig fit in memory. The audio annotator handles a million marks today. They are drawn on a canvas, by `T`, fading over
100 to 300 ms or on the exact frame only, with the filters of the hand-off page. Rows that weren't filmed appear on the sound only. Rigs are never merged.

**Playback copies.** The page looks for copies in a second folder, by name. If they are missing, it writes `make_copies.sh` (or `.ps1`) for exactly the files that are open, with the commands of the hand-off page
and a limit on parallel jobs. Its output folder can't be inside the session folder. The page compares the frame times of copy and original, and refuses a copy that is shifted.

### Lining things up without those files

For any other set of recordings, in this order:

1. **By sound.** The onsets in two sounds are compared, first over the whole length, then in many short pieces. A line through the pieces gives start and drift, and pieces that don't fit are dropped. This exists in
   [`vid-audio-v0.html`](https://github.com/hugo-67/util_many/blob/feat/vid-audio-v0/vid-audio-v0.html) and was within 1 ms on made-up sound. It says "not sure" when too few pieces agree.
2. **By sync points.** Mark the same event in two sources. One point sets the start, two or more also the drift. What is left over is shown for each point.
3. **By hand.** Drag, use the arrow keys, or type.
4. **By file time.** Only as a first guess, and labelled as one.

## 7. Marks, import and export

- A mark stores **the file and the time in that file**, plus the frame number or the channel. `T` is calculated, never stored as the truth.
- **Kinds.** On a picture: point, box, circle, square, triangle. On a sound: instant, time range, time and frequency. On the whole session: instant or range.
- **One list** for tags, undo, table and filter, for both kinds.
- Detections and other imported sets are layers. They can be hidden, and copied into your own marks to edit them.

| Format | Import | Export |
|---|---|---|
| This viewer, `*.vidau.json` | everything | everything |
| Video annotator JSON and CSV | by `source_file` and `source_frame`. Older files without those columns ask which video they belong to | one file per camera, in the same columns. `frame` follows that tool's own rule, so it opens on the same picture |
| Audio annotator JSON and CSV | by recording name and offset | one file per recorder, `audio-annotator-v2` version 1 |
| Raven tables | by `Begin File` and `File Offset`, with the present rules for unclear tables | one table per recorder |
| Audacity labels | asks for the time base: session `T`, joined recorder time, joined video time, or one file. Recognises the names `combined_*__audacity*.txt` | in any of these, or one per recording as a zip |
| `detection_pixels*.csv`, `*_status.csv` | as a layer | no |

Some things have no place in the older formats: marks on the whole session, marks on several rigs in one file, and exact frame numbers of videos with missing frames. The export dialog says how many marks a format would leave out.

**Test:** a file from each annotator goes in, comes out, and must be read by the annotator it came from with the same marks.

## 8. Features of both annotators

Compared with `main` at `a903828`. The four branches named in earlier notes (`feat/video-annotator-v2-features`, `…-scroll-scrub-save-copy`, `feat/audio-annotator-v2-resizable-rows`, `…-noise-reduction-export`) are all in `main`.
**Only on branches:** a long-term spectrogram for whale recordings (`feature/ltsa-audio-annotator`), and an older way to play HEVC (`feature/hevc-mkv-video-annotator`), which `main` has since replaced. Neither is planned here.

### From the video annotator

| Feature | | |
|---|---|---|
| Open or drop videos, several joined into one timeline | merge | One "Arrange" dialog for pictures and sound, per source |
| Frame rate detection, box to correct it, warning for uneven rates | change | The real frame times are read. The box stays for files where that fails |
| Frame steps, step size, first and last, go to frame, `[` and `]` to marked frames | keep | You choose whose frames are counted |
| Scrubbing with the wheel or trackpad, and its lock | merge | Same gesture over pictures and sound |
| Speed 0.1 to 4× | merge | With the audio annotator's 0.01 to 4× |
| Volume to 1000 % with limiter | merge | One control in dB, with the limiter |
| Time in seconds on hover, right click copies time or frame | keep | Also copies `T` |
| Point, box, circle, square, triangle, select, move, resize | keep | |
| Zoom, pan, sharp pixels | keep | On the large picture, and in the grid |
| Tags by held key, tag box, label, colours, names, show and hide, counts | merge | One tag list. Tags work on both kinds |
| Editor with Save, Enter and Esc, nudging with Alt and arrows | keep | |
| Track forward, copy the previous frame, copy and paste, ghost | keep | |
| Marker timeline with hover | merge | Becomes the session overview |
| List of this frame's marks | merge | A filter of the table, "In view" |
| Table with filter and pages | merge | One table |
| Undo and redo of everything | merge | One history, sync changes included |
| Autosave and restore | merge | Per session |
| JSON and CSV, merge or replace | merge | [Section 7](#7-marks-import-and-export) |
| Save the frame as PNG | keep | One picture, or all visible ones side by side |
| HEVC decoder in software | change | Only for the large picture. It is too slow for three videos, and copies solve it better |
| Joined frame number over all clips | change | Marks belong to a file. The number is still exported |
| Help dialog and "Teach Me!" | merge | One help |
| Reading very old JSON shapes | keep | Costs little |

### From the audio annotator

| Feature | | |
|---|---|---|
| WAV, RF64, BW64 and FLAC read in pieces at their own rate | keep | Faster FLAC reader |
| Recordings joined into one timeline | merge | "Arrange", with gaps allowed |
| All recordings must have the same rate | drop | Each clip is read on its own |
| Waveform and spectrogram per channel, chosen in two columns | change | Chosen per source, in its row |
| Playback averages all shown channels | change | One channel by default. The average stays as a choice |
| Zoom, pan, follow, window length, gestures, lock | keep | All rows move together |
| FFT size, window, overlap, detail, contrast, background, colours, dB readout | keep | In "Display", for all rows or for one. FFT size can also be set in milliseconds, so that A and the old device compare fairly |
| Linear, logarithmic, mel, bark, ERB and period axis, frequency range | keep | |
| Overviews, kept on this device | keep | Built for all shown sources |
| High-pass and low-pass filter | keep | Per source |
| Noise reduction with all settings | keep | Per source, in "Display" |
| Highlight a stretch, play only that or only its band | keep | |
| Point, time range, frequency range | keep | |
| Tags, inline editing, table, undo, autosave | merge | See above |
| Up to a million marks | keep | |
| JSON, CSV, Raven, Audacity, zip per recording | keep | [Section 7](#7-marks-import-and-export) |
| Import with merge, replace or stack, keyword tags, bracketed tags | keep | Stack adds a label row to its source |
| Sets of imported labels, hide and remove | merge | Same list as the detections |
| Audio export: range, channels, original or processed, WAV and FLAC | keep | Also for a range of `T`, one file per rig, cut at the same moment |
| Row heights, hide and remove rows, side panel | merge | One system of borders |
| Smaller, Larger, Fit and Reset for the plot frame | drop | The window always fits, so only "Reset layout" is left |
| Opening from the first audio annotator inside a frame | drop | It only helps the older tool with large files |
| Settings in rows above the plots | change | Moved to "Display" on the right |

**Three drops in all,** each because the new layout or model makes it pointless.

## 9. Build steps

The order is the one in section 10 of the hand-off page. The marking tools come after it. **I stop after each step** and show it to you in a real browser. "Check 4" means item 4 in section 10 of that page.

| # | Step | What you see | How it is checked |
|---|---|---|---|
| 0 | Folder, clips, made-up session | An empty window with the layout. The made-up session is listed with its clips | The worked example of the format page within 5 ms (**check 1**). Same results as `sync_player.js`. Opens by double click in Chrome, Firefox and Safari |
| 1 | One rig | Rig A plays with recorder sound, also before the camera starts and over file changes. Seek bar over the session | Pattern test: every shown frame against the clock. Sound within 20 ms |
| 2 | A second picture follows | A and B side by side. Error on each panel | Error stays under one frame for 10 minutes. Late in the session too, because mixed-up clocks only show there |
| 3 | All three, pause and jump exact | Three pictures, exact when paused. The old device's pause is shown and the rest goes on. Missing parts are named | 20 random jumps (**check 4**). Pauses, file changes, before and after a rig (**check 5**). Changing the audible rig (**check 6**). Files removed one by one (**check 7**). Lighter in all pictures (**check 2**, first half) |
| 4 | Waveforms and spectrograms | Rows on one axis with one cursor | Lighter line at 35.2 kHz (**check 2**, second half). Clicker in all rigs (**check 3**). A 10 s window redraws within a second on all rows |
| 5 | Detections | Dots on pictures and sound in the same colours. Click one to jump. Filters | Positions against `px`, `py` at two picture sizes. Row count against the file. Exact frame against `frame_pts_s`, with the lag of the run |
| 6 | Playback copies | "Make copies" writes the script. The page finds the results | Frame times of each copy equal the original's. A shifted copy is refused. Nothing is written to the session folder |
| 7 | Marks on pictures | All picture tools, tags, undo, table | The video annotator's own tests, moved over |
| 8 | Marks on sound and session | All sound tools in the same table | The audio annotator's own tests, moved over |
| 9 | Import and export | Files from both annotators open here, and the reverse | Round trips through both annotators |
| 10 | Sync panel | Match by sound, sync points, shift by hand in its own file, report | Known shifts and drifts in made-up sound. On the 16 Dec session, against `session_sync.csv` |
| 11 | The rest of the sound tools | Filters, noise reduction, audio export, overviews | Their present tests. Exported ranges of two rigs line up |
| 12 | Small screens, help | Phone and tablet layout, one help dialog | Touch in a phone-size window, keyboard only, and a look at contrast |

Steps 0 to 6 give a complete viewer. If you want to use it early, that is the point to do so.

**The made-up session** is written by a script, so that no recording enters the repository. It has three rigs with different starts and drifts, 59.94 and 20 fps with missing
frames, files that change at different moments, a pause, a recording without a row, a five-channel 192 kHz WAV and a four-channel 500 kHz FLAC. Pictures carry their frame number as a pattern, and sounds carry a click at each full second of `T`.

**What could go wrong**

| Risk | What I'd do |
|---|---|
| Three pictures are too much even as copies | Measured in step 3, before anything is built on it. Then 960-wide copies, or a lower rate for the small pictures |
| A browser reports frame times badly | The pattern test shows it. That browser then gets "jump and check" when paused, and a note while playing |
| The slow external drive (about 150 MB/s) can't feed three originals and the spectrograms | Copies on the internal disk. Sound is read first, because a gap there is heard |
| The merge takes over old mistakes | Code moves over with its tests, one part per step |

## 10. What is unclear or wrong in the docs

Pages in [`DolphinSpeaker.jl`, branch `dev2`, folder `docs`](https://github.com/hugo-67/DolphinSpeaker.jl/tree/dev2/docs), read at `d6190a7`. I changed nothing there.

**These change what gets built**

| # | Where | Problem | What the plan does |
|---|---|---|---|
| 1 | `session_sync_format.md`, top and section 8; `sync_guide.md`, section 4 | `src/sync_rigs.jl` and `sync_xdevice/` are described as ready, but are in no branch. The project's own plan says "Step 4 (Julia) in progress" | [Question 4](#questions-only-you-can-answer) |
| 2 | `multi_rig_viewer.md`, section 4, against `sync_browser.md` | The first picks the master so that the sound never jumps. The player that it tells you to use makes the sound follow the video | One clock, both follow |
| 3 | `multi_rig_viewer.md`, sections 2 and 4 | Sound without a picture must work, but `SyncedPlayer` can't do it | [Section 5](#why-not-the-playing-loop-of-sync_playerjs) |
| 4 | `sync_browser.md`, "Accuracy" | "Within 4.3 ms" comes from a test without frame reports. With them, the sound can settle up to a frame late | Own loop, measured from what is on screen |
| 5 | `multi_rig_viewer.md`, section 3 | A detection needs `recorder_file_start_s` from `sync_delay.csv`. A recorder file that was never filmed has no row there. `calibration_used.json` has the starts, but as a list without file names | Uses that list when the number of files fits, otherwise says that these rows can't be placed. **Better:** write the names next to it |
| 6 | `multi_rig_viewer.md`, sections 6 and 7 | Assumes a server, while this repository has none by rule | Reads from disk |

**These are smaller**

| # | Where | Problem |
|---|---|---|
| 7 | `multi_rig_viewer.md`, section 7 | "None of these shifts any time" holds only when the first frame has time 0. In my test a video that starts at 0.05 s moved by 0.05 s. Adding `-copyts` prevents it |
| 8 | the same, sections 5 and 6 | A detection should show until the next frame. While playing, the browser doesn't say when that is, and `frame_map.json` holds only the first and last time. The viewer reads the frame times from the video itself |
| 9 | the same, section 9 | The February session has "no runner results yet", but `test_sync_player.mjs` and `sync_delay.md` use results of its rig B and old device |
| 10 | the same, section 10.2 | The LED must come on "within 0.12 s", but the example itself is at 0.117 s for B and `start_s` may be off by 10 ms. A correct viewer could fail. I suggest 0.15 s |
| 11 | the same, section 4 | Jump beyond 0.3 s here, 0.25 s in `sync_player.js`. The plan uses 0.25 s |
| 12 | the same, section 8 | The old device pauses "0.75 s". The example gives 0.81 s. The pause isn't fixed, so nothing may rely on it |
| 13 | `sync_player.js`, `parseSyncDelay` | An empty cell becomes 0, and an old file with three columns gives rows without numbers, both without a message. The viewer checks first |
| 14 | `session_sync_format.md`, section 3 | `rig_folder` can be `.`, which has no last part to name the result folder. The runner then uses the session folder's own name. With `--mirror` the result folders sit deeper |
| 15 | `sync_delay.md`, `session_sync_format.md` | The `sync_delay.csv` files behind the worked example aren't in the repository, so only its session half can be checked without your drive. That half is right to the millisecond |

**In this repository:** the README links point to `AbelHo.github.io`, and `hugo-67/util_many` has no web page of its own. The new tool would only be reachable by link after it is merged there, or after you turn on Pages here.

## 11. What I measured

On a cloud computer with 4 cores and Node 22, with made-up files. **No real browser and no real recordings were used**, so speeds in Chrome may differ.

| | Result |
|---|---|
| Audio annotator's reader, five-channel 24-bit WAV at 192 kHz | Right to 1 part in 10 million. 75 × real time. A 10 s spectrogram takes 0.8 s |
| The same, four-channel FLAC at 500 kHz | Right to 1 part in 10 million. **1.4 × real time.** A 10 s spectrogram takes **12 s** |
| Trial FLAC reader in plain JavaScript | 17 × real time, same samples |
| Copy commands of the hand-off page, ffmpeg 6.1 | No shift over 1,138 frames at 20 fps with missing ones, and 1,799 frames at 59.94 fps. A shift of 0.05 s when the first frame is at 0.05 s |
| `SyncedPlayer` with frame reports, 10 simulated minutes | Sound 0 to 17 ms late at 59.94 fps, 12 to 41 ms late at 20 fps, depending on where in a frame it looks |
| Its own test, `test_sync_player.mjs` | Passes. The part on real results was skipped, because they aren't here |
| Session half of the worked example | All values equal to the millisecond |

Not checked: opening the folder by double click, decoding three videos at once, `.mkv` and HEVC in your browser, and anything on the 16 Dec session. Steps 0 to 3 do that first.

The drawings are made by [`plan/draw_mockups.py`](plan/draw_mockups.py).
