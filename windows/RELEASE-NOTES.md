# Copyit v1.2.3: Chrome, Windows and Android

**One version, three platforms.** Private clipboard history that stays on your device. No account, no ads, no tracking, no server. Free and open source (MIT).

| Platform | Get it | Status |
|---|---|---|
| Chrome extension | [Chrome Web Store](https://chromewebstore.google.com/detail/copyit/phokgcdobnnnphlgjdolipokigmmlgfh) | Version 1.2.3 (no feature changes) |
| Windows app | `Copyit Setup 1.2.3.exe` or `Copyit-Portable-1.2.3.exe` below, [Microsoft Store: coming soon](https://socialmania99.com/copyit/windows.html) | **Updated in 1.2.3** |
| Android app | `Copyit-Android-1.2.3.apk` below, **Google Play: coming soon** | Version 1.2.3 (no feature changes, test build) |

Website: https://socialmania99.com/copyit/ · Privacy policy: https://socialmania99.com/copyit/privacy.html · Support: socialmania99@gmail.com

---

## Copyit for Windows 1.2.3

A redesign and a round of fixes. Every feature from 1.2.1 is still there.

### New
- **Movable camera bubble.** While you record a screen or region, or stream live, your webcam appears as a small always-on-top bubble on the screen. Drag it anywhere with the mouse while recording, scroll to resize, double-click to change its shape, or use the small toolbar that appears when you point at it. The bubble is part of the screen, so it is in the video and the stream. When you record a single window, the camera is drawn into the picture at the place chosen in Studio. The bubble can be switched off in Studio.
- **Webcam picture-in-picture shapes.** Choose circle, squircle, rounded, square, portrait, hexagon or wide strip.
- **Place the camera anywhere.** Drag it inside a live preview in Capture Studio, or tap a quick spot (corners and edges). Set size, border colour and width, shadow and mirror. The preview matches the recording exactly.
- **New look.** A cleaner, more professional layout with smooth spring animations. The dashboard has a side column with your stats and a main column with your clips, and it adapts from wide screens down to small windows. Animations switch off when Windows "reduce motion" is on.
- **Capture Studio button on the dashboard.** One click from the top bar opens screenshots, screen recording and live streaming.
- **Blurred pictures.** Saved pictures and video thumbnails are blurred like sensitive text, with the eye icon, Reveal button and hover-to-reveal. A new switch in Settings > Privacy (Blur saved pictures and videos) turns it off. The preview window keeps the picture blurred until you press Reveal picture.
- **Text from saved pictures.** Open a picture in Preview and press Copy text from image. The text is read on your PC, shown in a box under the picture, and copied. Copy it again or save it as its own clip.
- **Formatted previews.** Preview now shows a clip the way its format is meant to be seen, with a Preview / Source switch: web pages (HTML, shown in a locked frame with scripts off), Markdown, JSON (collapsible tree), tables (CSV), XML (tree), CSS (applied to a sample page), colour codes (swatches), settings files (.ini / .env), YAML and decoded tokens (JWT).
- **Theme colours.** Settings now has only **Appearance** (Light, Dark, Auto) and **ten theme colours**. The colour is used for buttons, active filters and highlights. Backgrounds stay plain light or dark. This replaces the custom gradient builder.

### Fixed
- The webcam picture could be missing from screen recordings. The camera is now opened once, shared by the preview and the recording, and a clear message appears if it cannot be opened.
- The language menu showed behind the search box and filter chips in the quick panel and side panel.
- The panel header text was cut off in narrow windows, and the list now clears the floating + button.
- Arabic and other right-to-left languages no longer clip tooltips at the page edge.
- Microsoft Store screenshots now show the real, uncropped Windows window.

### Requirements
Windows 10 (1809) or later, Windows 11, 64-bit Intel or AMD (x64) or ARM64. About 4 GB RAM.

### Downloads (Assets below)
- `Copyit Setup 1.2.3.exe`: installer
- `Copyit-Portable-1.2.3.exe`: no install needed
- Microsoft Store: coming soon, see https://socialmania99.com/copyit/windows.html

The installer is not code-signed, so Windows SmartScreen may ask you to confirm: choose **More info**, then **Run anyway**.

### Good to know
- The Windows app makes no network requests of its own. Live streaming is only started by you and needs the optional ffmpeg download.
- Your saved clips and settings are kept when you update. A previously chosen custom gradient is replaced by the default theme colour.

---

## Copyit for Chrome 1.2.3

Version number aligned with Windows and Android. **No feature changes** since 1.2.1: side panel, stronger text reader, copy from protected pages, custom colour gradient builder, About page and feedback link all work as before.

- Everything stays in Chrome storage on your computer. The text reader (Tesseract, WebAssembly) and its English data are bundled; nothing is downloaded and no remote code runs.
- Minimum Chrome version: **114**. Permission added in 1.2.1: `sidePanel`.
- Easiest: [Chrome Web Store](https://chromewebstore.google.com/detail/copyit/phokgcdobnnnphlgjdolipokigmmlgfh), then Add to Chrome and pin it. Press `Ctrl+Shift+Y` to open it.
- From source: open `chrome://extensions`, switch on Developer mode, choose Load unpacked and pick the `extension` folder.

---

## Copyit for Android 1.2.3 (test build)

Version number aligned with Windows and Chrome. **No feature changes** since 1.2.1. Everything stays inside the app on your device and is excluded from Android cloud backup.

**Google Play: coming soon.** This APK is for early testing.

- Save when you ask, sensitive-content blur with Reveal and an eye icon, Capture Studio (screenshots, screen recording, front-camera picture-in-picture), live streaming to RTMP or RTMPS, Floating Copyit, copy text from pictures, privacy tools with their own switches, 13 languages, themes and backup.
- Install: download `Copyit-Android-1.2.3.apk` on your phone, allow **Install unknown apps** when Android asks, then open Copyit and follow the welcome.
- Requirements: Android 8.0 (API 26) or later, about 16 MB. System audio needs Android 10+. Recording one app window needs Android 14+.
- Please report problems at https://github.com/Socialmania99/Copyit/issues or socialmania99@gmail.com.

---

## Privacy in one minute (all platforms)
- No account, no server, no analytics, no ads, no crash reporting.
- Clips, pictures and settings never leave your device.
- Automatic saving, picture scanning, floating button, privacy screen and similar tools are **off by default** or have their own switch.
- Network use: only links you open and a live stream you start yourself.
- Full policy: https://socialmania99.com/copyit/privacy.html

## Support Copyit
Copyit is free. If it saves you time: [Buy me a coffee](https://www.buymeacoffee.com/Socialmania99) · [Ko-fi](https://ko-fi.com/socialmania99) · [PayPal](https://www.paypal.me/Adityak3)

**Full changelog:** [CHANGELOG.md](https://github.com/Socialmania99/Copyit/blob/main/CHANGELOG.md)
