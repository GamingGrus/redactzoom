# Validation

Date: 2026-12-19T20:19:15.680Z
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

## Limits

- Safari, Firefox, mobile browsers, a full 60-minute video, and real screen-sharing permission dialogs were not validated by this automated run.
- Headless checks do not prove every codec/device combination. Use current desktop Chrome or Edge; manually review every exported video.
- No public deployment or DNS change was performed.
