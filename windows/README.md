# Copyit for Windows

Same Copyit you know from Chrome (same dashboard, popup, side panel, settings, 13 languages), as a Windows desktop app with Microsoft Store packaging.
The original UI files are used unchanged. A small `chrome.*` compatibility layer (`app/shim.js`) lets them run on the desktop.

## What is new on Windows (1.2.3)
- Camera bubble you can drag anywhere on the screen while recording or streaming; seven webcam shapes; Studio button on the dashboard; blurred pictures; *Copy text from image*; formatted previews (web page, Markdown, JSON, table, XML, CSS, colours, settings files, YAML, tokens). See the [release notes](RELEASE-NOTES.md).

## Features
| Feature | Default |
|---|---|
| Save what I copy automatically (clipboard watcher) | **Off** |
| Skip password-manager copies (Windows "do not store" flags) | On |
| Copy text from screen (drag a box, on-device OCR), `Ctrl+Shift+O` | Manual |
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
| Blur saved pictures and videos | On |
| Movable camera bubble while recording or streaming a screen | On (when the camera is switched on) |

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
3. Run `build-windows.bat` (or the Action). Upload `dist\Copyit-1.2.3-x64.appx` and `-arm64.appx` in a new submission. The Store signs it.
4. Fill the listing from `STORE-LISTING.md`.

The Action also makes a normal installer (`Copyit Setup.exe`) and a portable `.exe` for use outside the Store.

## Notes
* Store builds cannot use the registry Run key; the manifest has a StartupTask. The app opens Windows *Startup apps* for the user to switch it on.
* Updating the UI from the Chrome extension: copy the new extension files over `app/`, keep `shim.js desktop.* snip.* sensitive.js`, run `npm run sync-ui`.
* New desktop strings are English only for now; the original 13 languages still apply to the rest of the UI.
* Not implemented: Windows Hello / PIN lock (needs a native module).
