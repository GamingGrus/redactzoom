<a href="https://redactzoom.gaminggrus.workers.dev"><img src="assets/hero-banner.png" alt="RedactZoom — blur leaked info and stay 100% local" width="1280"></a>

<p>
  <a href="https://redactzoom.gaminggrus.workers.dev"><img src="https://img.shields.io/badge/Live_Demo-Open-4b92ff?style=flat-square&logo=googlechrome&logoColor=white" alt="Live Demo"></a>
  <a href="#why-redactzoom"><img src="https://img.shields.io/badge/100%25_Local-No_upload-7568ff?style=flat-square" alt="100% Local"></a>
  <a href="https://redactzoom.gaminggrus.workers.dev"><img src="https://img.shields.io/badge/Free-No_login-22c55e?style=flat-square" alt="Free and no login"></a>
</p>

RedactZoom is a free browser editor for hiding sensitive information in screen recordings. OCR, editing, and export run locally in your browser, so there is no account or media upload step.

**Current version: v0.3.0.** Video media, OCR results, edits, and exports stay in the browser and are not uploaded to an application server.

## Why RedactZoom?

Screen recordings often expose emails, phone numbers, API keys, tokens, and other private text. RedactZoom finds those details in the recording and lets you blur, pixelate, or cover them before you share the video.

## Features

- Scan for secrets with bundled Tesseract.js OCR in eight languages, including Arabic and Chinese; extend OCR matching with local blocklist, allowlist, and guarded custom regex patterns
- Add detected or manual redaction regions, animate masks with timeline keyframes, tune 0–24 px safety padding and 0–3 frame lead/trail, or clear all regions with confirmation
- Use **Blur**, **Pixelate**, or **Solid Box**; adjust effect intensity, mask opacity, and corner radius
- Compare the Before and After preview before exporting
- Record the screen in the browser and export MP4 or WebM up to 4K at 60 fps when this browser reports a supported encoder configuration
- Trim export in/out points or mute audio; redaction effects are burned permanently into the exported video
- See export progress and an approximate time remaining estimate
- Adjust frame style and redaction settings in grouped controls with live slider values
- Apply Smart Presets to OCR results to redact emails, phone numbers, API keys, and tokens
- Save editing and export preferences in browser storage; autosave edits or save and reopen project JSON files
- Use the interface in eight languages: English, Arabic, Chinese, Spanish, French, German, Russian, and Turkish
- Process video, OCR, editing, and export locally without uploading media to an application server

Run the local checks with `npm test` and `npm run build` (Node.js 18 or newer; no package install is required).

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Space` | Play or pause |
| `Ctrl+Z` / `Cmd+Z` | Undo |
| `Ctrl+Y` / `Cmd+Shift+Z` | Redo |
| `Ctrl+D` / `Cmd+D` | Duplicate the selected redaction |
| Arrow keys | Move the selected redaction by 1 px; left/right step one frame when no redaction is selected |
| `Shift` + arrow | Move the selected redaction by 10 px |
| `Delete` / `Backspace` | Delete the selected item |
| `Escape` | Exit expanded preview, return to Select, and clear the selection |

Click the `?` button beside the editor tools to open the shortcut reference.

## Live Demo

**[Open RedactZoom](https://redactzoom.gaminggrus.workers.dev)**

## Screenshots

![RedactZoom main editor](assets/screenshot-main.png)

## Quick Start

1. Open the [live editor](https://redactzoom.gaminggrus.workers.dev).
2. Upload an MP4 or WebM file, or record your screen in the browser.
3. Run **Scan Secrets**, review the regions, and adjust masks on the timeline.
4. Choose an export resolution and quality, then inspect the downloaded video before sharing it.

## Run Locally

```sh
python -m http.server 8765 --bind 127.0.0.1
```

Open <http://localhost:8765/app.html> in a recent desktop Chrome or Edge. The app uses JavaScript modules, workers, WebAssembly, and browser media APIs, so serve the folder over HTTP instead of opening `app.html` directly.

## Privacy

Video frames, OCR results, edits, and exports are processed in the browser. The host receives ordinary website requests and may process operational request metadata, but the application does not send video media or OCR results to an application server.

## Project Structure

- `app.html`, `app.js`, `rule-worker.js`, `editor.css`, and `studio.css`: editor and visual interface
- `locales/` and `i18n.*`: bundled interface translations
- `vendor/`: local OCR, media, WebAssembly, and language-model files
- `VALIDATION.md`: browser and export verification notes

Third-party notices and licenses are listed in `THIRD_PARTY.md` and alongside the bundled libraries.
