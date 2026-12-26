# Changelog

## 1.2.3 - December 2026 (Chrome extension, Windows and Android, all on the same version)
- Added (Android): Select text on pictures, video frames and screenshots; Visual / Plain text / Split preview; zoom; gradient angle slider; screenshot result sheet that stays until Save or Discard; stricter security (origin-checked bridge, private-network guard, checked share intents); optional Send feedback form.
- Fixed (Android): the recording control bar showed as a black box in recordings on phones that paint protected windows black. Copyit now draws nothing during recording or streaming; a "Ready?" countdown card is removed before the first frame; stop with the notification, the new Record screen Quick Settings tile, or by shaking the phone (Settings can turn this off).
- Added (Android): camera window shapes (rounded portrait, rounded square, circle, squircle, wide pill, hexagon) for recording and streaming; Copy text from screen card in Capture Studio (area or whole screen).
- Changed (Android): tapping the floating button opens the full popup; a Minimal switch (in the popup, the icon strip and Settings) shows only the shortcut icons; dragging the button to the cross at the bottom closes floating Copyit.
- Fixed (Android): the gradient theme swatches were invisible in Settings > Appearance; they now show (11 gradient themes) with the gradient angle slider under them, and the slider changes the gradient.
- Changed (website): latest screenshots of the Chrome extension, the Windows app and the Android app, and a new Screenshots section on the home page.
- Changed: version number is now 1.2.3 everywhere (extension, Windows app, Android app, website, installers, store listings).
- Added (Android): new look and feel. Header card with big Save and Add buttons, bento stat tiles, activity chart, sticky-free search and filters, redesigned clip cards, bottom-sheet dialogs, floating glass dock, top toasts, new switches, and matching Capture Studio, Settings and floating-window pages.
- Added (Android): spring animations. Count-up stats, staggered card entrance, stretchy dock indicator that follows your finger, drag-down to close sheets, tap ripples, and a calm background glow. Respects the "reduce motion" setting.
- Changed (Android): Floating Copyit is a round bubble only; swipe it to the screen edge to tuck it away and tap the arrow to bring it back; it hides while you screenshot, record or stream and when Studio opens; tap it for Clips, Screenshot, Record, Live and Studio shortcuts.
- Fixed (Android): pages no longer scroll sideways, so the bottom bar and the plus button stay fixed; the Preview sheet (title, buttons, footer) fits every phone width from 320 px up; cards, chart labels and the filter pill fit small screens; the floating-window list rows no longer overflow.
- Changed (all): Settings shows only Appearance now: Light, Dark or Auto, plus a row of 12 theme colours. The custom colour gradient builder (sliders, hex, angle) is removed; an older custom colour is reset to the default theme.
- Added (Chrome extension): Screenshot page (button in the dashboard, popup and side panel, and right-click > Take a screenshot). Types: selected area, visible part, full page (scroll and stitch), and any screen, window or tab. Timer (3, 5, 10 s), PNG or JPG, crop, blur and hide tools, copy, download, save to Copyit, and Share: a private-code (encrypted) or public share page as one .html file. Everything stays on your device.
- Added (all): Privacy mode. One eye button (or Alt+B) blurs every clip at once, click again to show them. Tap Reveal on one clip to peek. Works in the dashboard, popup and side panel.
- Added (Android): everything new in the extension is in the app too: Appearance with 12 theme colours (gradients work in light and dark), the Privacy eye in the header (blurs every clip, one tap), and the clean Settings. Capture Studio screenshots get Private share: one .html page with the picture, locked with a code or public, sent from the share sheet. Header fits four tool buttons on small phones.
- Fixed (all): theme colours (Ruby, Sunset, Mint and the rest) now change buttons, chips, switches and highlights in light and dark mode; before, a flat blue override hid them.
- Fixed (all): the language menu no longer hides behind the search bar and filters; on narrow side panels (down to 270 px) the header, search, filters, bottom bar and plus button wrap instead of being cut off; the language menu stays inside the screen on phones.
- Fixed (Android): build errors on screen-capture start and R8 shrinking; release bundle signing through GitHub Actions secrets.

## Android 1.2.1 - December 2026 (first release of Copyit for Android)
- Added: Copyit for Android (`android/`), a native app that shows the same dashboard, preview, settings, themes and 13 languages as the extension and the Windows app. Android 8.0 or later; phones, tablets and Chromebooks. Google Play: coming soon; a test APK is on the Releases page.
- Added: saving on Android: Save clipboard button, Quick Settings tile, Share to Copyit (text and images), "Save to Copyit" in the text-selection menu, optional save-on-open. (Android does not allow background clipboard reading.)
- Added: sensitive-content detection with blur and Reveal, an eye icon on every saved clip, and an on/off switch for every privacy feature. Privacy screen, hide from screen capture, cover on focus loss, auto-clear of copied secrets, auto-delete of sensitive clips, delete-all-data.
- Added: Capture Studio. Screenshots (full screen, one app window on Android 14+, or a dragged region; wait timer; PNG or JPG) and screen recording (full screen, window or region; system audio on Android 10+, microphone narration or both; optional front-camera picture-in-picture; pause and resume). Saved to Pictures/Copyit and Movies/Copyit.
- Added: live streaming to any RTMP or RTMPS server (YouTube, Twitch, Facebook or your own), with optional microphone and camera window. Region is not available for live streaming.
- Added: Floating Copyit: a round button over other apps with shortcuts for clips, screenshot, record, live stream and Studio. Swipe it left or right to tuck it into the screen edge and tap the arrow to bring it back. It hides by itself while you capture and when Studio opens.
- Added: Copy text from pictures (on-device reader) for saved images.
- Added: white in the custom colour swatches (extension, Windows and Android).
- Changed: desktop-only items (global shortcuts, tray, start with Windows) are replaced by phone tools: tile, share menu, floating button and launcher shortcuts.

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
