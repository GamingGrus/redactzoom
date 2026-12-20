# Validation

Date: 2026-12-20
Browser: Chrome / Chromium 159.0.8154.59 (headless, Windows).

Tests used a local HTTP server with the production Content-Security-Policy. Generated fixtures contained known email/IP text, Arabic text, and a non-silent tone. No user videos were included in this archive.

## Passed

- Public pages and links
- Mobile landing layout
- Demo scan — 7
- Project JSON download — 11
- Demo autosave reload
- Project JSON import
- Malformed project rejected
- Demo export — {"bytes": 6140994, "type": "video/mp4", "name": "RedactZoom-redacted.mp4"}
- Local video input with audio
- English + Arabic local OCR — 2
- Arabic text recognition — "مرحبا بالعالم"
- Uploaded project relink after reload — 2
- Export audible sound, timing and solid-black pixels — {"bytes": 65214, "type": "video/webm", "audio": 1, "rms": 0.10572586823382579, "audioDuration": 1.813, "name": "ocr-audio-redacted.webm", "pixel": [0, 0, 0, 255]}
- Audio failure warning and matching output extension — {"name": "ocr-audio-redacted.mp4", "type": "video/mp4"}
- Export cancellation and editor recovery
- Reimport exported WebM and preserve duration — 1.82
- No external requests or browser errors

## Export settings validation

- 297 combinations of resolution, FPS, bitrate, aspect ratio, and source size, plus 1–2 pixel edge cases. Confirmed 1080p/60fps caps, no upscaling, safe even dimensions, and 30fps when original FPS is unavailable.
- Real H.264 exports at 1920 × 1080 / 60fps / 10 Mbps and 1280 × 720 / 30fps / 5 Mbps; output frame counts and configured encoder values matched the selections.
- Portrait 720 × 1280 / 60fps / 16 Mbps, square, ultrawide, odd-sized, and smaller-than-target sources. Checked sample pixels at the frame edges for cropping and aspect-ratio regressions.
- Original 24fps detection, 24-to-60fps frame repetition, and audible audio retained in a 60fps WebM export.
- Solid black masks, optional pixelation and blur, persisted preferences, malformed storage values, and blocked localStorage.
- Responsive export dialog across eight interface languages and four viewport widths; software encoder retry, unsupported-target error, cancellation, and local-only requests.
- Recorder-fallback option forwarding is tested with a simulated MediaRecorder. Actual WebCodecs MP4/WebM files are decoded for dimensions, FPS, redaction pixels, and audible audio; this does not establish recorder timing on every device.

## Security and interface audit

- Used the exact response headers from `vercel.json` on the local test server; confirmed all eight header values match `_headers`, including CSP, COOP, COEP and CORP.
- Verified all 19 bundled dependencies against the checksum manifest, including all eight OCR language files and the host's 25 MiB asset limit.
- Checked metadata, unique canonical URLs, sitemap coverage, one H1, local links and script/style assets on the five public pages.
- Verified Before/After changes actual preview pixels and updates its text, accessible name and pressed state in all eight languages. Exporting while Before is active still burns solid-black masks into the downloaded video.
- Verified editor and language-menu layouts at widths 320, 390, 768 and 1440. Fixed the German comparison-control overflow on narrow screens.
- Executed a deliberately expensive rule in the local worker. It timed out after approximately 2.1 seconds while the main interface remained responsive; cancellation terminated it immediately.
- Cancelled an export with a deliberately stalled frame seek and confirmed prompt editor recovery.
- Confirmed concurrent project imports and Load Demo discard stale file reads, imported rule names render as text, and Escape releases the export Blob URL.
- Rechecked language persistence, keyboard menu navigation, RTL, unsupported stored values and blocked localStorage. No uncaught browser errors or off-origin requests occurred in the passing audit runs.
- JavaScript, Python and JSON syntax checks passed. The source development ZIP was kept unchanged (SHA-256: `5B18CA67FB47ABD317584C4342200052027FDEA1144747DEDE5ECC866A8ED7AD`).

## Production verification

- After pushing `f2df731`, the live site at `https://redactzoom.gaminggrus.workers.dev` served all five public pages with HTTP 200. Their response bodies and `app.js` matched the committed files after normalizing line endings.
- The new `rule-worker.js` returned HTTP 200. The editor showed seven demo masks, eight interface languages, the Before/After control and the new export settings.
- Production returned the updated CSP, COOP, COEP and CORP headers. The browser check recorded no uncaught JavaScript errors or off-origin requests.
- GitHub's public API confirmed that `main` points to the pushed revision. No manual deployment or DNS change was needed for the update to appear.

## Limits

- Safari, Firefox, mobile browsers, a full 60-minute video, and real screen-sharing permission dialogs were not validated by this automated run.
- Headless checks do not prove every codec/device combination. Use current desktop Chrome or Edge; manually review every exported video. Realtime recording may be unavailable on a browser build without MediaRecorder and will show an unsupported-export message.
- Browser exports were validated locally with production headers; the live-site check verified deployed file contents, headers and editor startup. It did not repeat every export case against the public host.
