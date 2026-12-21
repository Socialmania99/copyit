# Changelog

## 1.2.3 - December 2026 (Chrome, Windows, Android)
- Windows: movable camera bubble while recording or streaming a screen (drag with the mouse, scroll to resize, double-click for shape).
- Windows: webcam picture-in-picture fixed and extended (seven frame shapes, size, border, shadow, mirror, drag placement, live preview).
- Windows: new professional layout and animations; Settings colour options reduced to Appearance and ten theme colours.
- Windows: fixed the language menu overlap and cut-off panel header; Store screenshots rebuilt as real Windows windows.
- Windows: Capture Studio button on the dashboard; saved pictures blurred with an on/off switch; Copy text from image in Preview; formatted previews with a Source switch.
- Chrome extension and Android: version number aligned to 1.2.3, no feature changes.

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
