# RedactZoom — Static Website Package

A video editor for redacting sensitive information from screen recordings. Processing runs in the browser, without user accounts or a backend.

## Run Locally

From this folder, run `python -m http.server 8765 --bind 127.0.0.1`, then open `http://localhost:8765/` in a recent version of Chrome or Edge. Opening `app.html` through `file://` is unsupported because the application uses workers and JavaScript modules.

## Usage

Use the globe menu at the top of any page to choose the interface language: English, Arabic, Simplified Chinese, Spanish, French, German, Russian, or Turkish. The menu opens below the button and supports arrow keys, Home/End, Enter, and Escape. The choice is saved in `redactzoom-ui-language-v1` when local storage is available and follows you between pages. Arabic uses right-to-left layout. Interface language is independent of OCR language selection in Rules and is not part of project files.

1. Open the editor and upload a browser-supported MP4 or WebM file, up to 750 MiB and 60 minutes. These limits do not guarantee performance on every device.
2. In Rules, choose one or more OCR languages: English, Arabic, Simplified Chinese, Spanish, French, German, Russian, or Turkish. Select a scan interval; fewer languages generally scan faster. Language choices and default redaction style/intensity are saved locally when browser storage is available. Detecting specific text requires suitable rules; the default rules target API keys, tokens, email addresses, and IP addresses.
3. Run Scan Secrets and review the redaction regions and their timing. Add manual redactions as needed.
4. Export the video. Solid Black is enabled by default in the export dialog. Blur and Pixelate remain available in the editor preview.
5. Exporting with audio uses local frame processing through WebCodecs when available. A recording fallback runs in real time and requires the tab to remain visible. An explicit message appears if the export contains no audio.

## Saving Projects

Autosave keeps your edits in the browser. After reloading, select the same video file to restore the project. Matching uses the file name, size, and duration; it does not verify the file's contents. Selecting a different video starts a new project. Save project downloads your edits as a JSON file. Open project loads that file, after which you may need to select the original video again. The video itself is not saved automatically.

## Deployment

- Netlify: Upload the entire folder to Netlify Drop. No build command is required.
- Cloudflare Pages: Create a Direct Upload project and upload the website files, including the complete `vendor` folder.
- Vercel: Import the files, select Other, leave the Build Command empty, and use the project root as the output directory.
- HTTPS is included with the hosting provider's address. Connect your own domain later through the provider's settings.
- `_headers` and `vercel.json` configure security policies for resource loading. No API keys or database are required.
- The OCR and export libraries and all eight language models are included in `vendor`. The application does not require an external CDN at runtime. It is not a fully offline application; no service worker is included.
- `_headers` caches all `/vendor/*` files, including `.traineddata.gz`, for one year. Change asset URLs when replacing a cached model. Each bundled model is below the 25 MiB per-file limit for Cloudflare Workers Static Assets and Pages.
- No placeholder contact email is provided. Add your actual contact details and the relevant hosting privacy information before promoting the site publicly. This package does not create a hosting account, register a domain, or publish the site automatically.

## Release Limitations

- Exports use 1280 × 720 resolution at 30 FPS. Video with audio uses WebM and frame processing through WebCodecs, with MediaRecorder/captureStream as a fallback. Silent exports use MP4 when supported, or WebM as a fallback.
- Scanning samples frames and may miss text or secrets that appear briefly. It does not replace manual review. Blur and Pixelate are not recommended for sensitive secrets.
- The target browsers are desktop Chrome and Edge. This package does not claim testing on Safari, Firefox, or mobile browsers; functionality varies between them.
- Screen recording requires screen-sharing permission and HTTPS or localhost. Audio availability depends on the shared source and browser.
- This release does not include accounts, payments, cloud storage, or tracking tools.

## Maintenance

The Matte Studio Utility theme is bundled in `studio.css`: shared charcoal/amber tokens, public-page layouts, and editor presentation. Editor geometry lives in `editor.css`; `i18n.css` supplies dropdown positioning and responsive language controls. Keep canvas dimensions, timeline geometry, element IDs, and hidden-state rules intact when changing styles. System sans-serif and monospace fonts are used without font downloads. The landing-page editor illustration is HTML/CSS, not an interactive editor or a screenshot of user media.

Interface translations are bundled in `locales/editor.js` and `locales/pages.js`. `i18n.js` handles language selection and text lookup; `site.js` translates marked public-page content. No external translation service is used. Keep all language columns and dynamic placeholders in sync when adding messages. Editor content entered by the user, including callouts and custom rules, is not translated when changing the interface language.

`app.js` contains the distributed editor code. `tools/prepare-release.py` uses Python to download pinned library versions and prepare the initial build. After that build exists, edit `app.js` directly. `vendor/manifest.json` records dependency sources, file sizes, and checksums. License files are stored alongside the libraries; see `THIRD_PARTY.md`.

The six additional languages use the official Tesseract.js `4.0.0_fast` distribution of `tessdata_fast`, pinned to a Git revision in the release script. English and Arabic retain their existing `4.0.0_best_int` models. Run `python tools/prepare-release.py` to restore missing bundled assets and regenerate the manifest; it validates gzip data and rejects files above 25 MiB.

Before an OCR scan, the browser checks the selected same-origin language files against the sizes and SHA-256 checksums in `vendor/manifest.json`. Tesseract uses the HTTP-cached files directly instead of a separate IndexedDB language cache. A missing, truncated, or changed model stops the scan with a language-specific message and keeps existing redactions. Restore the correct file and manifest, or select another language in Rules, then retry. OCR language combinations are also preserved in saved project JSON files.
