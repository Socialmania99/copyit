# Copyit for Android: hands-on test script (1.2.3)

Run on a phone (Android 8+), and once on Android 13+ and on a tablet or Chromebook.

## Select text
1. Save a picture with words in it. Open it (Preview). Tap **Select text**. Wait for the reader.
2. Touch and hold a word for about 1/3 s: phone buzzes, word is highlighted. Drag: selection follows in reading order. Lift: text is copied, toast "Copied" (no second toast on Android 13+).
3. Drag the two end handles. Double-tap a word. Triple-tap a line. Tap **Select all**, **Copy**.
4. Scroll the picture with one finger before the long press: it scrolls, nothing is selected. Pinch: zoom, selection stays on the words.
5. Back once: selection clears. Back again: leaves Select text. Back again: closes the preview.
6. Copy a password-like text: clipboard shows it hidden (Android 13+ preview) and clears after your Auto-clear time.
7. Blurred picture (privacy screen on): Select text says "Reveal the picture first."
8. Open a video, pause, tap **Select text**: the paused frame is read. Play: mode closes.
9. Lightbox, Capture Studio result, and Copy text from screen (picture opens with Select text on).
10. Low-RAM or 12 MP+ picture: still reads, no crash.

## Preview formats
Text, code, HTML, rich text, JSON, CSV, Markdown: Visual / Plain text / Split. Phone: split stacks, drag the bar, reopen: bar position remembered. Rotate to landscape or open on a tablet: side by side. Edit: the switch hides.
## Zoom
- 100% + on preview, lightbox, viewer, Capture Studio. Pinch, double-tap reset. App itself never zooms.
## Gradient angle
Settings > Appearance: drag 0 to 180 (buzz at 0, 90, 180), Reset 135. Buttons, tabs, switches follow; pages stay plain white / black. Light, Dark, Auto: status bar and navigation bar follow.
## Screenshot sheet
Take a screenshot. Rotate the phone twice: sheet stays. Swipe the app away and reopen: sheet is back. Back: "Discard this screenshot?" Keep / Discard. Save to Copyit: sheet closes after about 1 s. With "Add screenshots to my list" on, the sheet stays open until Save or Discard.
## Security
- Share an SVG or a 3 MB text to Copyit: refused. Open Settings > About > Send feedback: one Custom Tab, reused.
- App cannot open http:// pages, and cannot fetch an address like http://192.168.1.1/ or https://localhost/.

## Recording and streaming (clean video)
1. Studio > Record > Start recording. Allow capture. A "Ready?" card appears: Cancel, or Start (3, 2, 1). Play the video: the card, the floating button and any bar are never in it, and there is no black box.
2. While recording look at the whole screen: only your app and (if on) the camera window are visible. Stop three ways, one per run: pull down the notification > Stop; add the **Record screen** Quick Settings tile (tile says "Stop recording" while recording); shake the phone three times.
3. Settings > Capture studio > turn off "Shake the phone to stop": shaking no longer stops.
4. Repeat with Live stream (use a test RTMP server): same behaviour, camera window shows in the stream.
5. Walk, run, ride in a car with recording on: no accidental stop.
6. Without "Display over other apps": recording starts at once (no card).
## Camera window shapes
Studio > Record > Webcam > Shape: try all six at Small, Medium, Large and every corner. Picture is never squeezed (cropped to fill), mirror works, drag it anywhere, the shape shows in the video.
## Copy text from screen
Studio > Screenshot > Copy text from screen: Select an area (drag a box), then pick the words and copy. Read whole screen: 3-second wait, then the same. Works on a screen with big and small text, and a blank screen ("no text found").
## Floating Copyit popup
1. Tap the button: full popup opens (search, clips, shortcut row). Flip **Minimal** in its header: popup closes, icon strip opens. Flip **Min** in the strip: strip closes, full popup opens. Settings > Floating Copyit > Minimal mode matches.
2. Drag the button: a cross appears at the bottom centre. Drag onto it (cross grows), release: popup, icons and button close. Drag and release elsewhere: button snaps to the edge, cross disappears.
3. Rotate, small phone (320 dp), tablet: icon strip and popup stay on screen.
