# Chrome Web Store: Copyit 1.2.3 (copy and paste)

## Step by step
0. This is an UPDATE of the live Copyit. Nothing is removed: every earlier feature stays. The package version 1.2.3 must be higher than the version now live; if the live version is already 1.2.3, tell me and I will raise it.
1. Open https://chrome.google.com/webstore/devconsole and click **Copyit**.
2. Left menu **Package** > **Upload new package** > choose `copyit-extension-1.2.3-for-Chrome-Store.zip` (manifest.json is at the zip root). Wait for "Uploaded".
3. Left menu **Store listing**. Paste the Name (read-only field: it comes from the manifest, shown below), Summary, Description. Replace the 5 screenshots (1280x800), the small promo tile (440x280) and the marquee (1400x560) with the files in the images zip, in the number order of their names. Keep the 128x128 icon. Save draft.
4. Left menu **Privacy**. Paste the Single purpose, permission justifications and remote code answer. Tick data usage: none collected. Privacy policy URL below. Save draft.
5. Left menu **Distribution**: Public, All regions, Free.
6. Click **Submit for review**. Leave "Skip review" unchecked. Keep "Publish automatically" ticked.

## Name (from manifest, 38 characters)
Copyit: Free Private Clipboard History

## Summary (max 132 characters, 123 used)
Free private clipboard history. Save text, links, code and images, search, screenshot and blur secrets. All on your device.

## Category
Productivity

## Language
English

## Description (paste all)
Copyit is a free, private clipboard history for Chrome. Save the things you copy, find them again in a second, and keep everything on your own device. No account. No analytics. No server.

SAVES ONLY WHEN YOU ASK
Copyit never watches your clipboard in the background. Save a clip with the Save clipboard button, press Ctrl+V inside Copyit, drop a file, or use the right-click menu.

WHAT YOU CAN DO
• Save text, links, code, rich text, images and videos
• Click any clip to copy it again
• Search, #tags, folders, pins, stars and type filters
• Preview and edit clips, with code highlighting
• Dashboard with stats and a 7-day activity chart
• Copy text from images and videos (text reader runs on your device)
• Backup, restore, import and export (JSON, CSV)
• Side panel: keep Copyit open beside your page (Ctrl+Shift+Y opens Copyit)
• 13 languages

NEW IN 1.2.3
• Select text: drag the cursor over the words in a picture, a paused video frame or a screenshot and they are copied at once. The text is read on your device
• Preview in Visual, Plain text or Split view (source on one side, the rendered result on the other) for text, code, HTML and rich text
• Zoom - and + buttons on every preview
• Screenshot tool: selected area, visible part, full page, or any screen or app. Timer, PNG or JPG, crop, blur and hide parts, copy, download or save to Copyit
• Share page: turn a screenshot into one self-contained file, with an optional private code. Nothing is uploaded
• Privacy mode: blur every clip with one click or Alt+B
• Redesigned interface with smooth motion
• 12 colour themes with Light, Dark or Auto. Backgrounds stay plain white or black

PRIVATE BY DESIGN
• Passwords, API keys, card numbers, bank numbers, recovery phrases and one-time codes are blurred automatically. Press Reveal to see one
• Everything is stored in your browser on your computer
• Optional page tools are off by default and ask for permission only when you turn them on
• The text reader is built in: no code is downloaded from the internet

ALSO ON WINDOWS AND ANDROID
Copyit is available as a Windows app and an Android app (pre-releases for testing) from GitHub Releases: https://github.com/Socialmania99/Copyit/releases

HELP AND FEEDBACK
Website and guide: https://socialmania99.com/copyit/
Support: socialmania99@gmail.com
If you uninstall Copyit, Chrome opens a short optional feedback form. Nothing is sent from your device.

## What's new (version notes, paste in "Release notes" if asked)
1.2.3: Select text: drag over words in any picture, video frame or screenshot to copy them (read on your device). Previews have Visual, Plain text and Split views and zoom - / + buttons. New Screenshot tool (area, visible part, full page, any screen or app), Share page with optional private code, Privacy mode (Alt+B), redesigned interface with smooth motion, 12 colour themes with a gradient angle slider (0 to 180 degrees). Screenshot opens in one popup window that stays until you save or discard. Name is now "Copyit: Free Private Clipboard History". If you uninstall, an optional feedback form opens.

## Single purpose
Copyit keeps a private history of text, links, code and images that the user chooses to save, so they can search and copy them again.

## Permission justifications
- **storage**: saves your clips and settings in the browser.
- **unlimitedStorage**: lets large clips, images and backups be stored locally without hitting the default quota.
- **contextMenus**: adds right-click actions to save selected text, links, images and page addresses, take a screenshot, and copy images or video frames.
- **clipboardRead**: reads the clipboard only when you press Save clipboard or paste.
- **clipboardWrite**: copies a saved clip back to your clipboard when you click it.
- **activeTab**: works on the tab you are on, only after you click Copyit or a menu item (screenshots, page tools).
- **scripting**: runs small helpers on the current page only for features you turn on (page tools, screenshot overlay).
- **offscreen**: runs the built-in text reader (OCR) and clipboard actions in a hidden page, because the background worker has no screen.
- **sidePanel**: shows Copyit in Chrome's side panel.
- **declarativeNetRequestWithHostAccess**: used only for the optional live page preview, to let a page be shown inside the Copyit preview window. Not used for blocking or tracking.
- **Optional host access (<all_urls>)**: asked only when you turn on page tools or use Screenshot page modes. You can decline; the rest of Copyit still works.

## Remote code
No. All code, including the OCR engine, is bundled in the package.

## Data usage (Privacy tab)
Do not tick any data type: Copyit collects none. Tick all three certifications (no sale, no unrelated use, no creditworthiness use).
Privacy policy URL: https://socialmania99.com/copyit/privacy.html

## Uninstall feedback (disclosure)
The extension sets Chrome's uninstall page to a Google Form (https://forms.gle/5xosbUjjQCbYKNNR9). Chrome opens it after uninstall. The extension sends and attaches no data. This is covered in the privacy policy, section 5e.

## Test instructions (paste in "Test instructions" if asked; no login needed)
No account needed. 1) Click the Copyit icon. 2) Click Save clipboard (allow clipboard access if asked), or press Ctrl+V in the popup to save text. 3) Click a saved clip to copy it. 4) Click the eye icon to try Privacy mode (Alt+B). 5) Open the dashboard (expand icon), click Screenshot, choose Visible part, then Save to Copyit. 6) Open Settings (gear) to switch Light, Dark and the theme colours. Optional features ask for permission when first used.

## Images (in the images zip)
Screenshots 1280x800: 1-hero, 2-shot, 3-priv, 4-theme, 5-panel. Small tile 440x280. Marquee 1400x560.
