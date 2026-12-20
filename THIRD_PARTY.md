# Third-party software

- Tesseract.js 5.1.1 — Apache-2.0 — https://github.com/naptha/tesseract.js
- Tesseract.js-core 5.1.1 — Apache-2.0 — https://github.com/naptha/tesseract.js-core
- Tesseract English and Arabic traineddata, @tesseract.js-data 1.0.0 — Apache-2.0 — https://github.com/naptha/tessdata
- Tesseract Simplified Chinese, Spanish, French, German, Russian, and Turkish traineddata — `tessdata_fast`, distributed by Tesseract.js as `4.0.0_fast` at revision `806cd9adc8c6e8abc11c782db1818c990576bebc` — Apache-2.0 — https://github.com/naptha/tessdata and https://github.com/tesseract-ocr/tessdata_fast (license in `vendor/lang/LICENSE`).
- Mediabunny 1.66.5 — MPL-2.0 — https://github.com/Vanilagy/mediabunny

Distributed libraries are unmodified, with license copies in `vendor`. Sources and checksums are listed in `vendor/manifest.json`. OCR code and language data are downloaded at release preparation time, then served from the same origin as the application. The dependency list does not grant a license to the RedactZoom application itself.
