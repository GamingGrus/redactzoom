# Changelog

All notable changes to RedactZoom are documented in this file.

This project follows [Semantic Versioning](https://semver.org/). During pre-release development, versions use the `v0.X.Y` format.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Planned

- Add installable PWA support with offline use.

## [0.3.0] - 2026-12-28

### Added

- Local custom OCR blocklist and allowlist terms, bounded custom regex patterns, and per-result exclusion.
- Interpolated redaction keyframes, configurable 0–24 px safety padding, and up to three lead/trail frames.
- Solid-box secure defaults for Smart Presets and an export notice that redactions are burned in.
- Exact WebCodecs export-configuration checks, device-gated 4K, local trim in/out, and audio mute.
- Project v1-to-v2 migration and regression/build checks without runtime dependencies.

### Improved

- Persisted new OCR rules and redaction safety settings in browser preferences and project autosaves.

## [0.2.0] - 2026-12-21

### Added

- Grouped frame style and redaction controls, with live values beside adjustable sliders.
- Smart Presets for emails, phone numbers, API keys, and tokens detected by OCR.

### Improved

- Kept the export progress, percentage, and time estimate aligned in narrow and RTL layouts.

## [0.1.7] - 2026-12-21

### Added

- Added a translated keyboard shortcuts dialog for editing and playback controls.

## [0.1.6] - 2026-12-21

### Added

- Added an export time remaining estimate based on elapsed time and reported progress.

### Fixed

- Corrected mask control translations and kept forced solid black masks fully opaque with square corners.

## [0.1.5] - 2026-12-21

### Added

- Added Ctrl+D to duplicate a selected redaction and arrow key movement in 1 px or 10 px steps with Shift.

## [0.1.4] - 2026-12-21

### Added

- Added redaction opacity and corner radius controls, applied in preview and export and saved as user defaults.

## [0.1.3] - 2026-12-21

### Added

- Added a translated Clear All control with confirmation to remove redaction areas; Undo restores cleared areas.

## [0.1.2] - 2026-12-20

### Added

- Added Undo and Redo for redaction edits, with toolbar buttons and keyboard shortcuts.
- Limited undo and redo history to 30 steps.

## [0.1.1] - 2026-12-20

### Added

- Added Pixelate and Solid Box redaction styles alongside Blur, available in the preview and exported video.
- Added localized redaction style names for all seven interface languages.

## [0.1.0] - 2026-12-20

### Added

- Browser-based video editing, OCR scanning, redaction, and export processed locally on the user's device.
- Screen recording through browser sharing, plus MP4 and WebM export up to 1080p and 60 fps.
- Local Tesseract.js OCR with eight bundled languages: English, Arabic, Simplified Chinese, Spanish, French, German, Russian, and Turkish.
- Smart Presets that use regular expressions to find email addresses, phone numbers, API keys, and tokens in OCR results.
- Manual redaction regions, timeline editing, and blur, pixelation, or solid black effects.
- Before/After preview controls for reviewing redactions before export.
- WebCodecs-based local export with a MediaRecorder fallback and visible progress tracking.
- Saved editing, OCR, redaction-style, and export settings in browser storage, plus project save and reopen support.
- `Space` for play/pause and `Ctrl+Z` / `Cmd+Z` for undo, with redo support.
