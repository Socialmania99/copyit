# Copyit for Windows

Same Copyit you know from Chrome (same dashboard, popup, side panel, settings, 13 languages), as a Windows desktop app with Microsoft Store packaging.
The original UI files are used unchanged. A small `chrome.*` compatibility layer (`app/shim.js`) lets them run on the desktop.

## What is new on Windows
| Feature | Default |
|---|---|
| Save what I copy automatically (clipboard watcher) | **Off** |
| Skip password-manager copies (Windows "do not store" flags) | On |
| Copy text from screen (drag a box, on-device OCR), `Ctrl+Shift+O` | Manual |
| Capture Studio: screenshots, screen recording (screen, window, region), system audio or mic, webcam picture-in-picture, live streaming | Manual |
| Screenshot `Ctrl+Alt+S`, record or stop `Ctrl+Alt+R`, floating window `Ctrl+Shift+F` | On (change in Settings) |
| Eye icon on blurred clips: click to reveal and hide again | On |
| Webcam in recordings | Off |
| Quick panel from anywhere, `Ctrl+Shift+Y`, tray icon | On |
| Sensitive-content detection + blur + Reveal button | On |
| Detects: keys/tokens/passwords, cards, bank/IBAN/UPI, Aadhaar, PAN, SSN, recovery phrases, OTP, (email/phone optional), your own words | per category |
| Scan pictures for sensitive text (OCR) | Off |
| Privacy screen (blur all until hover) | Off |
| Hide from screenshots and screen sharing | Off |
| Cover window when it loses focus | Off |
| Clear clipboard N s after copying a sensitive clip | 30 s |
| Auto-delete sensitive clips after N min | Never |
| Start with Windows, keep in tray | Off / On |

Every switch is in **Settings > Desktop & privacy tools** and **Settings > Capture tools**. No account, no server, no analytics. Data: `%APPDATA%\Copyit` (Store build: package-local folder). *Delete all Copyit data* button is in the same page.

## Run / test
```
npm install
npm start          # run
npm test           # 41 unit tests (detector, storage, retention)
npm run e2e        # needs xvfb on Linux; drives the real app (UI, OCR, watcher, panels)
```

## Build for the Microsoft Store (on Windows, or the included GitHub Action)
1. Reserve the name **Copyit** in Partner Center. Open *Product identity* and copy the three values.
2. `set APPX_IDENTITY_NAME=...`, `set APPX_PUBLISHER=CN=...`, `set APPX_PUBLISHER_NAME=...` (or add them as GitHub secrets).
3. Run `build-windows.bat` (or the Action). Upload `dist\Copyit-1.2.1-x64.appx` and `-arm64.appx` in a new submission. The Store signs it.
4. Fill the listing from `STORE-LISTING.md`.

The Action also makes a normal installer (`Copyit Setup.exe`) and a portable `.exe` for use outside the Store.

## Notes
* Store builds cannot use the registry Run key; the manifest has a StartupTask. The app opens Windows *Startup apps* for the user to switch it on.
* Updating the UI from the Chrome extension: copy the new extension files over `app/`, keep `shim.js desktop.* snip.* sensitive.js`, run `npm run sync-ui`.
* New desktop strings are English only for now; the original 13 languages still apply to the rest of the UI.
* Not implemented: Windows Hello / PIN lock (needs a native module).

## Capture Studio notes
- Screenshots go to `Pictures\Copyit`, recordings to `Videos\Copyit` (change the folder in Settings > Desktop & privacy tools). Recordings are MP4 when the system encoder allows it, otherwise WebM; a "Convert to MP4" button appears for WebM when ffmpeg is installed.
- System audio is available when you record a whole screen (a Windows limit for window recordings). Microphone narration and the webcam are used only when you choose them.
- **Live streaming needs [ffmpeg](https://ffmpeg.org/)**, which is not bundled (its builds are GPL). Install with `winget install ffmpeg`, or point Copyit at `ffmpeg.exe` on the Live stream tab. Supported addresses: `rtmp://`, `rtmps://`, `srt://`. The stream key is never saved.
- Tests: `npm test` (48 unit tests), `npm run e2e` and `npm run e2e:capture` (real app under a virtual display).
