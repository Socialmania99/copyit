# Copyit

<p align="center"><img src="docs/logo.png" alt="Copyit logo" width="110"></p>

Free Chrome extension. Save text, links, code, images and videos once. Find them forever. Everything stays on your device. No account, no tracking, no server.

**Website:** [https://socialmania99.com/copyit/](https://socialmania99.com/copyit/)

**Install:** [**Add to Chrome (Chrome Web Store)**](https://chromewebstore.google.com/detail/copyit/phokgcdobnnnphlgjdolipokigmmlgfh)

**Other downloads:** [Releases](https://github.com/Socialmania99/copyit/releases/latest) or [Google Drive](https://drive.google.com/file/d/1RxlnzMSdSZsIr42oWVV7r6P7LsoFYRQT/view?usp=sharing) (for installing by hand)

**Support and feedback:** [socialmania99@gmail.com](mailto:socialmania99@gmail.com)

## Watch the video
<p align="center">
  <video src="https://github.com/Socialmania99/Copyit/raw/main/docs/copyit-demo.mp4" controls muted playsinline width="100%"></video>
</p>

Download, install and every main feature in about 2 minutes. Player not showing? [Watch it on YouTube](https://youtu.be/6jOjqSzReSs) or on the [website](https://socialmania99.com/copyit/#watch).

## Features
- Save, search, tag and sort clips into folders. Filters: All, Links, Code, Multimedia.
- **New in 1.2 - Preview and edit:** open any text, link, code or rich text clip in a window, edit it, then discard or save.
- **New in 1.2.1 - Copy from protected pages:** works on sites that block selecting, copying or right-click. Off by default.
- **New in 1.2 - Click to copy:** hover text, click once, copied. Paragraph, sentence or selection. Has an on/off switch.
- **New in 1.2 - Copy text from images and videos:** hover a picture or paused video, press Copy text. Works offline on your device.
- Preview button opens a small viewer window.
- **Scan to open:** QR code for short clips (text or links, up to 5 KB). Offline. Longer text becomes numbered QR codes. Images, videos, files too big.
- Import and export: JSON, CSV, TXT, Markdown.
- Light / Dark / Auto, a custom colour picker and 13 languages. No animations.
- Shortcut: `Ctrl+Shift+Y` (`Cmd+Shift+Y` on Mac).

Full list: [FEATURES.md](FEATURES.md).

## Install (short)
**Easiest:** open [Copyit on the Chrome Web Store](https://chromewebstore.google.com/detail/copyit/phokgcdobnnnphlgjdolipokigmmlgfh), press **Add to Chrome**, then **Add extension**. Pin it from the puzzle-piece menu. Done.

**By hand (optional):**
1. Get `copyit-v1.2.1.zip` from Releases (or Drive). Unzip.
2. Chrome: `chrome://extensions`. Turn on **Developer mode**.
3. **Load unpacked**. Pick the `copyit` folder (the one with `manifest.json`).
4. Pin it from the puzzle-piece menu.

Beginner guide with pictures-free steps and fixes: [INSTALL.md](INSTALL.md).

## Run from source
```bash
git clone https://github.com/YOUR-NAME/copyit.git
```
Then in Chrome, **Load unpacked**, pick the `extension` folder. No build step. No dependencies.

## Repo layout
| Path | What |
|---|---|
| `extension/` | The Chrome extension (Manifest V3) |
| `docs/` | Website (GitHub Pages) |
| `INSTALL.md` | Beginner install guide |
| `FEATURES.md` | Full feature notes |
| `.github/workflows/release.yml` | Builds a zip when you push a `v*` tag |

## Privacy
Clips live in Chrome storage on your computer. QR codes are made on your device. Nothing is uploaded.

## Support
Donate links are inside the extension (Donate button) and on the website.

## License
MIT. See [LICENSE](LICENSE) and [THIRD_PARTY.md](THIRD_PARTY.md).

## Support and feedback
Email [socialmania99@gmail.com](mailto:socialmania99@gmail.com). Bugs and ideas are also welcome as [GitHub issues](https://github.com/Socialmania99/Copyit/issues).
