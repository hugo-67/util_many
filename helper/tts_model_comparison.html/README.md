# Markdown read-aloud and browser TTS comparison

Open `tts_model_comparison.html` using the repository's static hosting or a local static server. It needs `tts_markdown_speech.js` and (for Pocket) `tts_pocket18_worker.js` in the same directory. No server inference, npm install or build step. Only the selected voice engine downloads model assets. Native browser voices may themselves be online services.

## Reading documents

1. Select a backend and voice (the existing spoken announcements remain).
2. Paste/write Markdown in the editor, or select/drop a UTF-8 Markdown or text file (maximum 2 MiB). Plain .txt defaults to plain mode. Import never starts playback.
3. Choose Markdown or Plain text. Open the pronunciation settings, adjust the options and preview/copy the exact normalized speech text. The preview is capped at 20,000 characters; playback uses the complete document (maximum 2 million characters).
4. Play, pause, resume or stop. Editing the source/options/speed affects the next reading, not the current snapshot. For neural engines choose fast, balanced (4 seconds), or smooth (10 seconds) initial buffering. Turn off WAV retention for very long readings or low-memory phones.

## Default pronunciation rules

| Markdown construct | Spoken form |
| --- | --- |
| ATX/setext headings, emphasis | Heading/content without formatting markers, punctuation at block boundaries |
| Ordered/bullet lists and tasks | Numbered items retain their numbers; bullets become sentences; tasks announce completed/to do |
| Quotes and GitHub callouts | Read content; announce Warning, Note, Tip etc. |
| Inline/reference links and bare URLs | Read link labels; bare links use their domain. Optional domain or full address |
| Images | Speak alt text; skip optional; never fetch images |
| Tables | Announce column headings, then row values with their column labels |
| Fenced/indented code | Brief code-block announcement with language and line count; optional skip/read |
| Inline code | Pronounce meaningful symbols, paths and command flags |
| Math | Verbalize simple TeX/inline formulas, fractions, powers, comparisons and Greek letters; optional omit |
| Strikethrough | Skip deleted text by default; optional read |
| Front matter, comments, rules, hidden HTML | Skip; preserve readable HTML text and decode common entities |
| Footnotes | Omit markers; append referenced notes once at the end |
| Emoji and technical prose | Remove decorative emoji; announce common status symbols, expand acronyms, units, percentages, dates, scientific notation, and common operators |

These are deterministic English-oriented speech rules, not an exhaustive CommonMark/GFM parser, a complete LaTeX-to-speech system or an AI summarizer. Ambiguous syntax, deeply nested lists, exotic HTML and complex formulas can need manual correction. Preview before listening. Plain mode preserves literal source text, while still chunking long text.

## Playback design

- The shared chunker chooses sentence, paragraph, clause, then word boundaries. It bounds chunks per engine (smaller for Kokoro); extreme unbroken tokens may require a hard split, preserving surrogate pairs.
- Native browser speech queues at most two utterances. It uses the browser's own timing and cannot guarantee exact gapless playback or export WAV.
- For WAV engines, generate and decode one chunk at a time, using a shared Web Audio clock to schedule contiguous buffers. Upcoming synthesis overlaps playback; this is not a guarantee that every engine executes off the UI thread.
- Pocket streams PCM packets; generation requests are serialized and tagged. Stop cancels the current request and late packets cannot enter a new reading.
- Optional startup buffering delays playback to accumulate 4 or 10 seconds. Subsequent lookahead is about 20 seconds plus one in-flight chunk. A phone whose synthesis is slower than playback can still underrun. The progress display reports prepared chunks, buffered seconds and observed gaps.
- Pause suspends audio and further chunk requests. One in-flight inference can finish; stop removes queued audio and ignores its late results. Noncancelable engines serialize remaining inference rather than overlapping calls.
- WAV export retains packed PCM16, limited to 10 minutes or 32 MiB, whichever is reached first. Longer documents continue playing but do not produce a complete downloadable WAV. For engines using playback-rate adjustment (Piper/Pocket), exported audio is at its original synthesis rate.
- Keep the page foregrounded. Browser autoplay, background tab throttling, storage restrictions, CDN availability and device memory can affect inference. Neural model compatibility (including the pre-existing Pocket 7M export limitation) is unchanged.

## Regression tests

From the repository root:

```sh
node tests/tts_model_comparison/test_markdown.cjs
node tests/tts_model_comparison/test_ui.cjs
python3 -m http.server 8000
```

The first test covers Markdown rules, long/Unicode chunks and model serialization. The second uses a simulated audio clock, native speech queue and fake inference to exercise the actual HTML controller, including import/drop/preview, contiguous scheduling, pause/restart, startup prebuffering and late Pocket audio. Neither downloads models. For end-to-end listening, open http://localhost:8000/tts_model_comparison.html in a real browser and compare the same long document across engines. Actual device latency and audio quality require that test.
