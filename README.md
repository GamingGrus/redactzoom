# RedactZoom

RedactZoom is a free, browser-based editor for finding and redacting sensitive information in screen recordings. Videos stay on your device: OCR, editing, and export run locally, with no account or upload step.

**Open the editor:** <https://redactzoom.gaminggrus.workers.dev>

## Features

- Local video processing with no sign-in, tracking, or server-side media upload
- OCR in eight bundled languages: English, Arabic, Simplified Chinese, Spanish, French, German, Russian, and Turkish
- Automatic text scanning and manual redaction regions
- Blur, solid black boxes, and pixelation, with a Before/After preview
- Timeline editing, autosave, downloadable project files, undo, and redo
- `Space` to play or pause; `Ctrl+Z` to undo
- MP4 and WebM export up to 1080p and 60 fps, with selectable frame rate and bitrate
- English, Arabic, Chinese, Spanish, French, German, Russian, and Turkish interface

OCR is a review aid and can miss text. Inspect the exported video before sharing. Use solid black masks for secrets; blur and pixelation can leave details recognizable.

## How to Use

1. Open the editor and choose an MP4 or WebM file, or record a screen in the browser.
2. In **Rules**, choose one or more OCR languages and a scan interval.
3. Run **Scan Secrets**. Review the detected regions, then add or adjust masks on the preview and timeline.
4. Choose **Before/After** to check the result. Select solid black for values that must be hidden.
5. Export at the desired resolution, frame rate, and bitrate. Review the downloaded file before sharing it.

Projects save editing data in browser storage. The source video is not included; select the same source again after reloading. You can also save and reopen a project JSON file.

Custom detection rules run in a local worker with a time limit. Invalid, oversized, or excessively expensive rules stop the scan while keeping the current edits.

## Local Development

Use Python 3 to serve the folder over localhost:

```sh
python -m http.server 8765 --bind 127.0.0.1
```

Then open <http://localhost:8765/> in a recent desktop Chrome or Edge. The editor uses JavaScript modules, workers, WebAssembly, and browser media APIs, so opening `app.html` directly with `file://` is not supported.

The deployed app uses bundled files from `vendor/`; it does not load runtime libraries, fonts, or OCR data from a CDN. `tools/prepare-release.py` is a maintainer script that can download the pinned upstream dependencies when rebuilding or restoring the vendor bundle, then writes a checksum manifest.

## Deployment

Deploy the repository as a static site and keep the full `vendor/` directory. No build command, API key, database, or application server is required. Cloudflare Pages and other static hosts can serve the files directly. `_headers` contains the Cloudflare security and cache rules; `vercel.json` contains equivalent response headers for Vercel.

## Privacy

The editor processes video, frames, recognized text, and exports in the browser. It does not send media or OCR results to an application server. The host still receives ordinary website requests and may process request metadata such as IP addresses in its operational logs. Language settings, project edits, and export preferences use local browser storage when available.

## Export and Compatibility Notes

- Resolution options are Original (capped at 1080p), 720p, and 1080p. Frame rate is Original (capped at 60 fps), 30 fps, or 60 fps. Bitrate targets are 5, 10, and 16 Mbps.
- The source aspect ratio is preserved without spatial upscaling. Encoder dimensions are even; rounding can add a narrow edge pad. Square and ultrawide sources fit within the selected bounds.
- Original frame rate is estimated from local source packets. If it cannot be determined, the app uses 30 fps. Choosing 60 fps for a slower source repeats frames; it does not create new motion. Bitrate is an encoder target, not a guaranteed file size.
- Export uses local WebCodecs when supported. The real-time MediaRecorder fallback requires the tab to stay visible, and its frame cadence and bitrate may vary. Unsupported configurations produce an error instead of silently lowering the selected settings.
- Audio preservation depends on the source and browser. The editor reports when audio cannot be retained.
- Screen recording requires browser permission and HTTPS or localhost. OCR and encoding performance depend on the device. Safari, Firefox, and mobile browsers have not been validated for this release.

## Project Structure

- `app.html`, `app.js`, `rule-worker.js`, `editor.css`, and `studio.css`: editor, local rule matching, and shared visual styles
- `i18n.js`, `i18n.css`, and `locales/`: bundled interface translations
- `vendor/`: locally served OCR, media, WebAssembly, and language-model files
- `tools/prepare-release.py`: dependency preparation and checksum manifest generation
- `VALIDATION.md`: recorded browser and export verification

Third-party notices and licenses are listed in `THIRD_PARTY.md` and alongside the bundled libraries.
