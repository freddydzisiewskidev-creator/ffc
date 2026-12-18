# Free File Converter (FFC)

Convert PDFs, iPhone photos, video, audio, spreadsheets and Word files. Free, no ads, and nothing is uploaded:
every conversion happens inside your own browser, on your own device. Works offline once it has been opened.

**Use it:** https://freddydzisiewskidev-creator.github.io/ffc/

**Keep it as an app on your computer:** open the link in Chrome or Edge and press "Install on this computer".
On a Mac in Safari: File → Add to Dock.

## What it converts
| From | To |
|---|---|
| Photos: HEIC (iPhone), JPG, PNG, WebP, GIF, BMP, AVIF | JPG, PNG, WebP, PDF, or several photos into one PDF |
| PDF | merge, split into pages, smaller (compress), JPG or PNG per page, text |
| Video: MP4, MOV, WebM, MKV, AVI | MP4, MOV, WebM, GIF, MP3 or WAV (sound only) |
| Audio: MP3, WAV, M4A, AAC, OGG, FLAC | MP3, WAV, M4A, FLAC, OGG |
| Spreadsheets: XLSX, XLS, CSV, ODS | Excel (.xlsx), CSV |
| Word (.docx) | PDF (basic: words, headings and lists, not the exact layout), text, web page |

Limits: compressing a PDF turns each page into a picture, so its text can't be selected afterwards.
Very large videos can be slow or too big for the browser.

Made by [@fred.does.ai](https://instagram.com/fred.does.ai), built with Claude.

## Licences
FFC's own code (`index.html`, `app.js`, `style.css`, `sw.js`, the icons) is MIT licensed.
The libraries in `vendor/` are unchanged copies and keep their own licences:

| Library | Version | Licence | Source |
|---|---|---|---|
| ffmpeg.wasm (`@ffmpeg/ffmpeg`) | 0.12.15 | MIT | https://github.com/ffmpegwasm/ffmpeg.wasm |
| ffmpeg.wasm core (`@ffmpeg/core`, includes FFmpeg) | 0.12.10 | GPL-2.0-or-later | https://github.com/ffmpegwasm/ffmpeg.wasm and https://ffmpeg.org |
| PDF.js (`pdfjs-dist`) | 4.10.38 | Apache-2.0 | https://github.com/mozilla/pdf.js |
| pdf-lib | 1.17.1 | MIT | https://github.com/Hopding/pdf-lib |
| heic2any | 0.0.4 | MIT | https://github.com/alexcorvi/heic2any |
| SheetJS (`xlsx`) | 0.18.5 | Apache-2.0 | https://git.sheetjs.com/sheetjs/sheetjs |
| mammoth | 1.13.1 | BSD-2-Clause | https://github.com/mwilliamson/mammoth.js |
| jsPDF | 4.2.1 | MIT | https://github.com/parallax/jsPDF |
| JSZip | 3.10.2 | MIT (or GPL-3.0) | https://github.com/Stuk/jszip |

The FFmpeg core's full source code for the version included here is available at the ffmpeg.wasm link above
(tag `v0.12.10`).
