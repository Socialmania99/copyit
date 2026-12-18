# Copyit

Private clipboard history for Chrome, Windows and Android. Save text, links, code and images, copy them back in one click, copy text out of pictures and videos, and keep everything on your device. No account, no ads, no tracking.

[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/copyit/phokgcdobnnnphlgjdolipokigmmlgfh) · [Website](https://socialmania99.com/copyit/) · [Privacy](https://socialmania99.com/copyit/privacy.html) · Support: socialmania99@gmail.com

**Watch the full walkthrough (A to Z):** [YouTube](https://www.youtube.com/watch?v=yBsWLqtX6pM) · [copyit-demo.mp4](docs/copyit-demo.mp4) · [1 minute Short](https://www.youtube.com/shorts/EUDZ5jeeSEk)

## Get Copyit
| Platform | Status | Get it |
|---|---|---|
| Chrome extension | Available | [Chrome Web Store](https://chromewebstore.google.com/detail/copyit/phokgcdobnnnphlgjdolipokigmmlgfh) |
| Windows app (10 and 11) | Pre-release 1.2.3 | [GitHub Releases](https://github.com/Socialmania99/Copyit/releases) · [details](https://socialmania99.com/copyit/windows.html) · source in `windows/` |
| Android app (8.0+) | Pre-release 1.2.3 | [GitHub Releases](https://github.com/Socialmania99/Copyit/releases) · [details](https://socialmania99.com/copyit/android.html) · source in `android/` |

Microsoft Store and Google Play: coming soon.

## What's new in 1.2.3
- **Side panel**: keep Copyit open beside any page. Use the side panel button, the toolbar icon's right-click menu, or switch on *Settings > Side panel* so the toolbar icon opens it.
- **Stronger text reader**: reads the original picture (not a screenshot), handles colours, outlines, photos, columns and buttons, with several passes and a quality check.
- **Copy from protected pages** (off by default): select, right-click and copy on sites that block it.
- **Redesigned interface** with spring-physics motion (press ripple, cursor spotlight, magnetic buttons, animated counters), calmer neutral surfaces and reduced-motion support.
- **Appearance** in Settings: Light / Dark / Auto plus 11 colour themes. Themes colour buttons and highlights only; backgrounds stay plain white or black.
- **About Copyit** now has its own page in Settings, under Docs & Guide: version, support email, website, GitHub, privacy policy, Buy me a coffee.
- Send feedback opens an email to socialmania99@gmail.com.
- New permission: `sidePanel`. Minimum Chrome version is now 114.

## Features
Save clipboard, search and #tags, pins and stars, folders, preview and edit window, dashboard, click to copy, copy text from images and videos (OCR), copy from protected pages, picture in picture player, right-click copy image or video frame, 13 languages, light/dark themes and accent colours, backup and restore, blur sensitive clips.

## Install from source
1. Download or clone this repo.
2. Open `chrome://extensions`, switch on **Developer mode**.
3. **Load unpacked** and choose the `extension` folder.

See [INSTALL.md](INSTALL.md) and [FEATURES.md](FEATURES.md).

## Privacy
Everything stays in your browser. The text reader (Tesseract, WebAssembly) and its English data are bundled; nothing is downloaded and no remote code runs. See [THIRD_PARTY.md](THIRD_PARTY.md).

## License
MIT. See [LICENSE](LICENSE).
