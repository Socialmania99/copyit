# Copyit

Private clipboard history for **Chrome and Windows**. Save text, links, code and images, copy them back in one click, copy text out of pictures and videos, and keep everything on your device. No account, no ads, no tracking.

[Get it for Windows](https://socialmania99.com/copyit/windows.html) · [Install from the Chrome Web Store](https://chromewebstore.google.com/detail/copyit/phokgcdobnnnphlgjdolipokigmmlgfh) · [Website](https://socialmania99.com/copyit/) · [Privacy](https://socialmania99.com/copyit/privacy.html) · Support: socialmania99@gmail.com

**Watch the full walkthrough (A to Z):** [YouTube](https://www.youtube.com/watch?v=yBsWLqtX6pM) · [copyit-demo.mp4](docs/copyit-demo.mp4) · [1 minute Short](https://www.youtube.com/shorts/EUDZ5jeeSEk)

## Get Copyit
| Platform | Status | Get it |
|---|---|---|
| Chrome extension 1.2.3 | Available | [Chrome Web Store](https://chromewebstore.google.com/detail/copyit/phokgcdobnnnphlgjdolipokigmmlgfh) |
| Windows app 1.2.3 (10 and 11) | Pre-release | [GitHub Releases](https://github.com/Socialmania99/Copyit/releases) · [details](https://socialmania99.com/copyit/windows.html) |
| Android app 1.2.3 (8.0+) | Pre-release | [GitHub Releases](https://github.com/Socialmania99/Copyit/releases) · [details](https://socialmania99.com/copyit/android.html) |

## What's new in 1.2.3 (Chrome)
- Store name: **Copyit: Free Private Clipboard History**.
- Screenshot tool, Share page, Privacy mode (Alt+B), 12 colour themes, redesigned interface.
- After uninstalling, an optional feedback form opens (no data sent).

## What's new in 1.2.3 (Windows)
- **Movable camera bubble.** While you record the screen or stream live, your webcam appears as a small always-on-top bubble on the screen. Drag it anywhere with the mouse while recording, scroll to resize, double-click to change the shape. It is part of the picture, so it is in the video and the stream. Recording a single window draws the camera at the place chosen in Studio instead.
- **Webcam shapes.** Circle, squircle, rounded, square, portrait, hexagon and wide strip, with size, border colour and width, shadow and mirror, and a live placement preview in Capture Studio.
- **Capture Studio button** on the dashboard.
- **Blurred pictures.** Saved pictures and video thumbnails are blurred like sensitive text (eye icon, Reveal, or point to reveal). One switch in Settings turns it off.
- **Copy text from saved pictures.** Open a picture in Preview, press *Copy text from image*, and the text appears under the picture to copy or save as a clip.
- **Formatted previews.** Preview shows a clip the way its format is meant to be seen, with a Preview / Source switch: web pages (HTML, scripts off), Markdown, JSON and XML trees, tables, CSS, colour codes, settings files, YAML and tokens.
- **New look.** A cleaner layout with spring animations, ten theme colours with Light, Dark and Auto, and fixes for the language menu overlap and the webcam missing from recordings.

## What's new in 1.2.3 (Android)
- **Clean recordings.** Copyit draws nothing on screen while it records or streams, so there is no control bar or black box in your video. A "Ready?" card counts 3, 2, 1 and leaves before the first frame. Stop from the notification, the new **Record screen** Quick Settings tile, or by shaking the phone (switch in Settings).
- **Camera window shapes** for recording and live streaming: rounded portrait, rounded square, circle, squircle, wide pill and hexagon.
- **Copy text from screen** in Capture Studio: select an area or read the whole screen, then pick the words and copy. Read on your phone.
- **Floating Copyit:** tap for the full popup, or switch on **Minimal** for just the shortcut icons. Drag the button to the cross at the bottom to close it.
- **Select text** in pictures, video frames and screenshots; **Visual / Plain text / Split** preview with zoom; 11 gradient themes with a **gradient angle** slider; screenshot sheet that stays until Save or Discard; stricter security checks.
- Latest screenshots of all three platforms are on the [website](https://socialmania99.com/copyit/).

## What's new in 1.2.1
- **Side panel**: keep Copyit open beside any page. Use the side panel button, the toolbar icon's right-click menu, or switch on *Settings > Side panel* so the toolbar icon opens it.
- **Stronger text reader**: reads the original picture (not a screenshot), handles colours, outlines, photos, columns and buttons, with several passes and a quality check.
- **Copy from protected pages** (off by default): select, right-click and copy on sites that block it.
- **Custom colour gradient builder (buttons and highlights only; backgrounds stay plain light or dark)** in Settings: 2 colours, 2 styles (Linear, Diagonal), spectrum, saturation, brightness, hex, swap and angle. Recolours every Copyit page.
- **About Copyit** now has its own page in Settings, under Docs & Guide: version, support email, website, GitHub, privacy policy, Buy me a coffee.
- Send feedback opens an email to socialmania99@gmail.com.
- New permission: `sidePanel`. Minimum Chrome version is now 114.

## Copyit for Windows
The same dashboard, popup, side panel and settings as the extension, as a native Windows app (Windows 10 1809 or later, x64 and ARM64). Source is in [`windows/`](windows/).

- **Copy text from screen**: `Ctrl+Shift+O`, drag a box, text is read on your PC and copied.
- **Capture Studio**: screenshots (full screen, one window, or a dragged region) and screen recording (full screen, window or region) with system audio, microphone narration or both, optional webcam picture-in-picture in seven shapes (a movable camera bubble you can drag while recording), and live streaming to any RTMP service (needs the free ffmpeg program). `Ctrl+Alt+S` screenshot, `Ctrl+Alt+R` start or stop recording.
- **Floating Copyit**: a small always-on-top window (`Ctrl+Shift+F`) with search, one-click copy, save, screen text, screenshot, record and privacy screen. Drag it anywhere, shrink it to a bar, make it see-through.
- **Sensitive-content blur** with a Reveal button: passwords, API keys, cards, bank accounts, Aadhaar, PAN, social security numbers, recovery phrases, one-time codes. Switch it off or choose categories any time. An eye icon on each clip shows or hides it again; point-to-reveal is available when the icon is switched off.
- **Pictures and previews**: saved pictures are blurred until you reveal them, *Copy text from image* in Preview, and formatted previews for web pages, Markdown, JSON, tables, XML and more.
- **Optional automatic clipboard saving** (off by default); copies from password managers are skipped.
- Quick panel from anywhere (`Ctrl+Shift+Y`), tray icon, side panel, privacy screen, hide from screen sharing, auto-clear of copied secrets, auto-delete of sensitive clips.
- No account, no server, no analytics. Data stays in a folder on your PC.

Download: [Microsoft Store](https://socialmania99.com/copyit/windows.html) or the installer on the [Releases](https://github.com/Socialmania99/Copyit/releases) page. Build it yourself: see [windows/README.md](windows/README.md).

## Features
Save clipboard, search and #tags, pins and stars, folders, preview and edit window, dashboard, click to copy, copy text from images and videos (OCR), copy from protected pages, picture in picture player, right-click copy image or video frame, 13 languages, light/dark themes and accent colours, backup and restore, blur sensitive clips.

## Install from source
1. Download or clone this repo.
2. Open `chrome://extensions`, switch on **Developer mode**.
3. **Load unpacked** and choose the `extension` folder.

See [INSTALL.md](INSTALL.md) and [FEATURES.md](FEATURES.md).

## Privacy
Everything stays in your browser (Chrome) or in a folder on your PC (Windows). The text reader (Tesseract, WebAssembly) and its English data are bundled; nothing is downloaded and no remote code runs. See [THIRD_PARTY.md](THIRD_PARTY.md).

## License
MIT. See [LICENSE](LICENSE).
