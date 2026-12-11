# Third-party software

- **tesseract.js** and **tesseract.js-core** (Apache-2.0), bundled in `extension/vendor/tesseract/`. Licence files included.
- **eng.traineddata** (tessdata_best_int 4.0.0, Apache-2.0), bundled as `eng.traineddata.gz`.
- **qrcode.js** (MIT), bundled for QR sharing.
- **Electron** (MIT) and **Chromium** (BSD-3-Clause and others), runtime of the Windows app. Licence files ship inside the app (`LICENSE.electron.txt`, `LICENSES.chromium.html`).
- **electron-builder** (MIT), used only at build time to make the installer and Store package.

All files are packaged inside the extension or the Windows app. Nothing is loaded from the internet. The Windows app makes no network requests of its own; it only opens a link in your browser, or a preview window, when you choose to.

## ffmpeg (optional, not included)
Copyit for Windows can send a live stream through ffmpeg if the user has installed it separately (https://ffmpeg.org/). Copyit does not ship or modify ffmpeg and runs it only when the user starts a live stream or presses "Convert to MP4".
