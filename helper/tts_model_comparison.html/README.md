# Markdown read-aloud and browser TTS comparison

Open `tts_model_comparison.html` using the repository's static hosting or a local static server. It needs `tts_markdown_speech.js`, `tts_markdown_prepare_worker.js` (for large Markdown files), and (for Pocket) `tts_pocket18_worker.js` in the same directory. No server inference, npm install or build step. Only the selected voice engine downloads model assets. Native browser voices may themselves be online services.

## Reading documents

1. Select a backend and voice (the existing spoken announcements remain).
2. Paste/write Markdown in the editor, or select/drop a UTF-8 Markdown or text file (maximum 2 MiB). Plain .txt defaults to plain mode. Import never starts playback.
3. Choose Markdown or Plain text. Open the pronunciation settings, adjust the options and preview/copy the exact normalized speech text. The preview is capped at 20,000 characters; playback uses the complete document (maximum 2 million characters).
4. Play, pause, resume or stop. Editing the source/options/speed affects the next reading, not the current snapshot. Imported Markdown/text files default to **Continuous — prepare complete document first**. This delays the first sound, but no model synthesis runs during playback. For a faster start, choose Adaptive balanced or Adaptive larger reserve. Fast mode prioritizes first sound rather than continuity.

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

## Playback design and memory

- Large Markdown (32 KiB and above) is normalized in a same-origin Web Worker. Import and pronunciation preview reuse the cached result instead of parsing twice. The chunker uses a cursor and bounded, sentence-aware slices rather than repeatedly slicing the whole remainder.
- **Continuous mode (upload default):** generate the whole document, in bounded chunks, into one temporary PCM16 WAV. Play the completed file with a single HTML audio element. Inference, per-chunk decoding and Markdown normalization do not run during playback. If autoplay is blocked, tap Resume.
- Continuous mode prefers Origin Private File System (OPFS) storage, with a 1 GiB temporary audio limit. Browsers without writable OPFS use a 96 MiB bounded memory fallback. Temporary files are released when stopping or starting another reading; cleanup on page close is best effort. If the limit is exceeded, split the document or use adaptive streaming. WAV export is optional; in this mode it uses the already-prepared file.
- **Adaptive streaming:** use measured wall-clock synthesis/decoding time relative to audio duration to calculate a startup reserve, recent throughput and forecast remaining audio deficit. Balanced starts at 12 seconds (up to 90 seconds), Smooth at 25 seconds (up to 120 seconds), Fast has no fixed startup minimum (up to 45 seconds reserve). High/low watermarks reduce repeated throttling; after an underrun the player accumulates a larger reserve rather than playing each arriving fragment immediately. Streaming cannot guarantee uninterrupted speech when inference is slower than playback.
- Audio buffers use one Web Audio clock and contiguous start times. For independently synthesized WAV/PCM chunks, abnormally long leading/trailing silence is shortened while retaining short natural pauses. Internal speech pauses and Pocket streaming PCM are not trimmed. Native PCM paths avoid unnecessary WAV encoding and decoding when the SDK exposes samples.
- Native browser speech has no PCM export API. It queues two utterances, prefers a local English voice when no previous voice is selected, and remains subject to native engine pauses; Continuous mode cannot pre-render it. Select a local audio-generating model for the full-file mode.
- Pocket streams PCM packets; generation requests are serialized and tagged. Stop cancels the current request and late packets cannot enter a new reading.
- Pause suspends playback and further chunk requests; an active inference can finish. Stop clears queued audio and ignores late results. Progress and diagnostic UI updates are throttled to avoid unnecessary work.
- Adaptive WAV export retains packed PCM16, limited to 10 minutes or 32 MiB. Longer readings keep playing but do not produce a complete export. For playback-rate adjustment engines (Piper/Pocket), the exported audio is at the original synthesis rate.
- Keep the page foregrounded. Browser autoplay, background suspension, storage quotas, CDN/model availability and device memory can still affect playback. Existing neural model compatibility (including Pocket 7M's export limitation) is unchanged.

## Regression tests

From the repository root:

```sh
node tests/tts_model_comparison/test_markdown.cjs
node tests/tts_model_comparison/test_ui.cjs
node tests/tts_model_comparison/test_buffering.cjs
python3 -m http.server 8000
```

The first test covers Markdown rules, long/Unicode chunks and model serialization. The second uses a simulated audio clock, native speech queue and fake inference to exercise the actual HTML controller, including import/drop/preview, contiguous scheduling, pause/restart, startup prebuffering and late Pocket audio. The buffering test covers adaptive policy, silence handling and mock OPFS/memory WAV spooling. The UI test also checks slow-inference underrun recovery, complete audio before playback and large-upload preparation caching. None downloads models. For end-to-end listening, open http://localhost:8000/tts_model_comparison.html in a real browser and compare the same long document across engines. Actual device latency and audio quality require that test.
