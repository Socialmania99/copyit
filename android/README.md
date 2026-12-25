# Copyit

Private clipboard history for **Chrome, Windows and Android**. Save text, links, code and images, copy them back in one click, copy text out of pictures and videos, and keep everything on your device. No account, no ads, no tracking.

[Get it for Windows](https://socialmania99.com/copyit/windows.html) · [Copyit for Android](https://socialmania99.com/copyit/android.html) (Google Play: coming soon) · [Install from the Chrome Web Store](https://chromewebstore.google.com/detail/copyit/phokgcdobnnnphlgjdolipokigmmlgfh) · [Website](https://socialmania99.com/copyit/) · [Privacy](https://socialmania99.com/copyit/privacy.html) · Support: socialmania99@gmail.com

**Watch the full walkthrough (A to Z):** [YouTube](https://www.youtube.com/watch?v=yBsWLqtX6pM) · [copyit-demo.mp4](docs/copyit-demo.mp4) · [1 minute Short](https://www.youtube.com/shorts/EUDZ5jeeSEk)

## What's new in 1.2.3
- **One version everywhere**: Chrome extension, Windows app and Android app are all 1.2.3.
- **Android: new design and animations**: cleaner header, bento stats, redesigned clip cards, bottom-sheet dialogs, floating dock, spring animations, and a fix so every screen fits every phone width.
- **Side panel**: keep Copyit open beside any page. Use the side panel button, the toolbar icon's right-click menu, or switch on *Settings > Side panel* so the toolbar icon opens it.
- **Stronger text reader**: reads the original picture (not a screenshot), handles colours, outlines, photos, columns and buttons, with several passes and a quality check.
- **Copy from protected pages** (off by default): select, right-click and copy on sites that block it.
- **Screenshot (Chrome extension)**: selected area, visible part, full page, or any screen/window/tab, with timer, crop, blur, save to Copyit and a private-code or public share page (.html file).
- **Appearance in Settings**: Light, Dark or Auto, plus 12 ready-made theme colours. Pick one and buttons and highlights follow on every Copyit page.
- **About Copyit** now has its own page in Settings, under Docs & Guide: version, support email, website, GitHub, privacy policy, Buy me a coffee.
- Send feedback opens an email to socialmania99@gmail.com.
- New permission: `sidePanel`. Minimum Chrome version is now 114.

## Copyit for Windows
The same dashboard, popup, side panel and settings as the extension, as a native Windows app (Windows 10 1809 or later, x64 and ARM64). Source is in [`windows/`](windows/).

- **Copy text from screen**: `Ctrl+Shift+O`, drag a box, text is read on your PC and copied.
- **Capture Studio**: screenshots (full screen, one window, or a dragged region) and screen recording (full screen, window or region) with system audio, microphone narration or both, optional webcam picture-in-picture, and live streaming to any RTMP service (needs the free ffmpeg program). `Ctrl+Alt+S` screenshot, `Ctrl+Alt+R` start or stop recording.
- **Floating Copyit**: a small always-on-top window (`Ctrl+Shift+F`) with search, one-click copy, save, screen text, screenshot, record and privacy screen. Drag it anywhere, shrink it to a bar, make it see-through.
- **Sensitive-content blur** with a Reveal button: passwords, API keys, cards, bank accounts, Aadhaar, PAN, social security numbers, recovery phrases, one-time codes. Switch it off or choose categories any time. An eye icon on each clip shows or hides it again; point-to-reveal is available when the icon is switched off.
- **Optional automatic clipboard saving** (off by default); copies from password managers are skipped.
- Quick panel from anywhere (`Ctrl+Shift+Y`), tray icon, side panel, privacy screen, hide from screen sharing, auto-clear of copied secrets, auto-delete of sensitive clips.
- No account, no server, no analytics. Data stays in a folder on your PC.

Download: [Microsoft Store](https://socialmania99.com/copyit/windows.html) or the installer on the [Releases](https://github.com/Socialmania99/Copyit/releases) page. Build it yourself: see [windows/README.md](windows/README.md).

## Copyit for Android (Google Play: coming soon)
The same Copyit dashboard and settings as a native Android app for phones, tablets and Chromebooks (Android 8.0 or later). Source is in [`android/`](android/). Free, no account, no ads, no analytics.

- **Save when you ask**: Android does not let apps read the clipboard in the background, so Copyit saves with the **Save clipboard** button, the Quick Settings tile, the Share menu, the text-selection menu, or the floating button. Optional *save on open*.
- **Sensitive-content blur** with a Reveal button and an **eye icon** on every saved clip. Every privacy feature has its own on/off switch.
- **Capture Studio**: screenshots (full screen, one app window or a region) and screen recording with system audio, microphone narration or both, optional front-camera picture-in-picture, and **live streaming** to any RTMP server.
- **Floating Copyit**: a round button over any app. Tap it for shortcuts (clips, screenshot, record, live, Studio). Swipe it to the screen edge to hide it, tap the arrow to bring it back. It hides itself while you capture.
- Privacy screen, hide from screen capture, cover on focus loss, auto-clear of copied secrets, auto-delete of sensitive clips, delete-all-data button.
- Light, dark and auto themes, 13 languages, 12 theme colours, backup and restore.
- No account, no server, no analytics. Data stays inside the app on your phone.

Test build: download the APK from the [Releases](https://github.com/Socialmania99/Copyit/releases) page (turn on *Install unknown apps* for your browser or file manager). Google Play listing: coming soon. Build it yourself: see [android/README.md](android/README.md).

## Features
Save clipboard, search and #tags, pins and stars, folders, preview and edit window, dashboard, click to copy, copy text from images and videos (OCR), copy from protected pages, picture in picture player, right-click copy image or video frame, 13 languages, light/dark themes and accent colours, backup and restore, blur sensitive clips.

## Install from source
1. Download or clone this repo.
2. Open `chrome://extensions`, switch on **Developer mode**.
3. **Load unpacked** and choose the `extension` folder.

See [INSTALL.md](INSTALL.md) and [FEATURES.md](FEATURES.md).

## Privacy
Everything stays in your browser (Chrome), in a folder on your PC (Windows) or inside the app on your phone (Android). The text reader (Tesseract, WebAssembly) and its English data are bundled; nothing is downloaded and no remote code runs. See [THIRD_PARTY.md](THIRD_PARTY.md).

## License
MIT. See [LICENSE](LICENSE).
