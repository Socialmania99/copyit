# Changelog

## 1.2.3 - December 2026 (Chrome, Windows, Android)
- Added: gradient angle slider (0° to 180°) in Settings, Appearance. Changes the colour gradient on buttons and highlights live; Reset puts it back. Backgrounds stay plain white or black.
- Added: **Select text** on pictures, videos and screenshots. In the preview window, the dashboard preview and the Screenshot editor, press Select text, drag the cursor over any words in the picture or the paused video frame, and they are copied at once (Ctrl+A selects everything, double-click a word, triple-click a line). Reading uses the OCR engine bundled in the extension, on your device; nothing is uploaded.
- Added: **Split** view in text, code, HTML and rich-text previews: the raw source on the left, the rendered result on the right (HTML and rich text are drawn live in a locked, script-free frame; Markdown, CSV, JSON and code show their formatted view).
- Added: text, code and rich-text previews have a Visual / Plain text switch (code and JSON are colour-highlighted, CSV is a table, Markdown and rich text are rendered). Every preview (text, code, rich text, images, video, SVG, PDF, web) has zoom - and + buttons; click the percentage to reset, or hold Ctrl and scroll.
- Fixed: a picture that fails to load in the preview now shows a message (the old inline handler was blocked by the extension security policy).
- Changed: Screenshot now opens in one small popup window that stays open until you Save to Copyit or Discard (no click-outside close). Asking for a second screenshot focuses the open window. The right-click preview window, Docs and Feedback links, Settings and the dashboard also reuse the one that is already open.
- Changed: Chrome Web Store name is now "Copyit: Free Private Clipboard History".
- Added: Screenshot tool (selected area, visible part, full page, any screen or app; timer, PNG/JPG, crop, blur, hide, copy, download, save to Copyit).
- Added: Share page. One self-contained file with optional private code (AES-GCM). No upload.
- Added: Privacy mode (blur all clips). Eye button or Alt+B.
- Added: optional feedback form opens after the extension is uninstalled (no data sent).
- Changed: redesigned interface with smooth motion, 12 colour themes, plain white or black backgrounds. Custom colour builder removed.
- Fixed: language menu overlap, narrow side panel layout, settings drawer shadow.
- Website: Windows and Android apps (GitHub Releases pre-releases) added to the home page, docs and privacy policy.
- Fixed (security and data safety): a clip saved from the right-click menu could be lost if a dashboard was open and changed something at the same time; a freshly saved picture could lose its image while a dashboard was open; Copyit now accepts messages only from its own pages and scripts; fetching media for a page is limited to public addresses and a 25 MB streamed cap; the page-preview rule is removed when the preview closes.
- Added: storage schema marker (`copyitSchema`) for future updates. Settings now warn that "Copy from protected pages" changes how a page handles copy and right-click.
- Windows: movable camera bubble while recording or streaming a screen (drag with the mouse, scroll to resize, double-click for shape).
- Windows: webcam picture-in-picture fixed and extended (seven frame shapes, size, border, shadow, mirror, drag placement, live preview).
- Windows: new professional layout and animations; Settings colour options reduced to Appearance and ten theme colours.
- Windows: fixed the language menu overlap and cut-off panel header; Store screenshots rebuilt as real Windows windows.
- Windows: Capture Studio button on the dashboard; saved pictures blurred with an on/off switch; Copy text from image in Preview; formatted previews with a Source switch.
- Android: version number aligned to 1.2.3, no feature changes.

## Windows 1.2.1 - December 2026 (first release of Copyit for Windows)
- Added: Copyit for Windows, a desktop app built from the same UI as the extension (`windows/`). Windows 10 1809 or later, x64 and ARM64; Microsoft Store package, installer and portable exe.
- Added: Copy text from screen (`Ctrl+Shift+O`): drag a box over any text, read on the PC, copied and optionally saved.
- Added: Capture Studio. Screenshots (full screen, window, region; wait timer; PNG or JPG; copied to the clipboard and saved to the clip list) and screen recording (full screen, window or dragged region; system audio, microphone narration or both; webcam picture-in-picture in any corner; pause and resume; MP4 or WebM). Live streaming to RTMP, RTMPS or SRT services through the free ffmpeg program. Global shortcuts `Ctrl+Alt+S` and `Ctrl+Alt+R`.
- Added: floating compact window (`Ctrl+Shift+F`): always on top, draggable, see-through levels, shrinks to a bar, search, copy, pin, eye icon, and quick buttons for save, screen text, screenshot, record, studio and privacy screen.
- Added: eye icon on every blurred clip to reveal and hide it again (setting "Eye icon: click to reveal or hide a clip"); with the icon off, clips reveal when you point at them.
- Added: tray quick panel has a close button (back to the tray), a keep-open pin, a button for the floating window, and can be dragged anywhere by its header.
- Added: white in the custom colour swatches.
- Fixed: the drag box for Copy text from screen could freeze on slower graphics (it used a very large shadow); it now dims with a cut-out layer.
- Added: sensitive-content detection with blur and Reveal. Categories: secrets, financial, identity (Aadhaar, PAN, SSN), recovery phrases, one-time codes, contact details. Custom words, picture scan (OCR, off by default).
- Added: optional automatic clipboard saving (off by default) that skips password-manager copies and can skip sensitive copies.
- Added: privacy screen, hide from screenshots and screen sharing, cover on focus loss, auto-clear clipboard after copying a secret, auto-delete sensitive clips, delete-all-data button.
- Added: tray icon, quick panel (`Ctrl+Shift+Y`), side panel docked to the screen edge, start with Windows (optional), first-run welcome with all privacy choices.
- Changed: browser-only page tools (Click to copy, Copy from protected pages) are replaced by the desktop tools above.

## 1.2.1 - December 2026
- Added: side panel (button, toolbar right-click menu, optional toolbar-icon mode). New permission `sidePanel`; minimum Chrome 114.
- Improved: text from images and video frames now uses a multi-pass reader on the original picture (colour, outlined, dark-on-light and light-on-dark text, columns, buttons).
- Added: Copy from protected pages switch (off by default).
- Added: custom colour gradient builder for buttons and highlights, backgrounds stay plain light or dark (replaces the colour wheel): 2 colours, Linear or Diagonal style, spectrum, saturation, brightness, hex, swap, angle.
- Changed: About Copyit moved from General to its own page in Settings, below Docs & Guide.
- Added: Send feedback opens an email to socialmania99@gmail.com; store link and support email in Settings.

## 1.2.0
- Click to copy, copy text from images and videos, Settings page, colour picker, 13 languages.

## Windows app: Pro design refresh
- New design layer (`app/pro.css`, `app/pro.js`): neutral surfaces, two-pane dashboard (stats rail and clips), frosted sticky bars, concentric radii.
- Spring-physics motion: staggered entrances, rolling stat numbers, magnetic buttons, cursor spotlight on cards, press ripple, animated dialogs and toasts. Respects reduced-motion.
- All features unchanged; custom colours and themes still apply. New test: `npm run e2e:pro`.
