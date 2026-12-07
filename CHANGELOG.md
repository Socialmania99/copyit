# Changelog
## 1.2.1
- **Copy from protected pages** (new, off by default). Some websites block copying: text cannot be selected, right-click is disabled, Ctrl+C does nothing, or an invisible layer sits on top of the text. Switch it on in Tools (popup) or Settings > Page tools. Copyit then lets you select text, use right-click and Ctrl+C again, and Click to copy also works through see-through layers. Reload the page after turning it on. It never reads or sends page text anywhere. Text boxes and editors are left alone. Respect each site's terms and copyright.
- **Now on the Chrome Web Store:** https://chromewebstore.google.com/detail/copyit/phokgcdobnnnphlgjdolipokigmmlgfh
- **Send feedback** in the popup help menu now opens an email to socialmania99@gmail.com (it used to open a GitHub issue). Support email is the same address.
- Website, README and install guide point to the Web Store. Privacy policy date updated.

## 1.2.0
- **Minimal popup.** Clips are a compact list with every action on the row (QR, star, pin, preview, edit, more, delete, copy). Preview opens in the dashboard. The tip text is now an info icon. Type chips scroll with the mouse wheel and have an expand/fold arrow. Page tools moved to a **Tools** toggle menu at the bottom left. Bottom right: a help menu (copy support email, buy the author a coffee, feedback form, Docs & Guide) and a settings icon. The theme switcher moved into Settings, which also has Contact us. The website icon was removed.
- Fixed: the floating Add button no longer covers the Tools menu.
- Website: hero demo now shows the new popup (Tools menu with three toggles, help menu, settings, info tip, expandable type chips, row actions) and the feature list has the new 1.2 features.
- New **Docs & Guide** page (docs/docs.html) at https://socialmania99.com/copyit/docs.html.
- **Click to copy** (new, off by default). Hover any text and click once to copy it. Choose Paragraph, Sentence or Selection. Optional: also save each copy to your Copyit list. Links, buttons and text fields are left alone. Hold Alt to click normally. Switch it on in the popup or in Settings.
- **Copy text from images and videos** (new, off by default). Hover a picture or a paused video and press Copy text. A bundled offline reader finds the text, including numbers and symbols such as € © ™, and copies it. Right-click an image or video and pick "Copy text from this image or video" (works with the switch off).
- **Preview and edit window** (new). The Preview button on every clip opens a window in the dashboard: text, links, code and rich text clips (with Edit), and pictures, videos, vectors and media or web links (shown in the window, with Open in new tab, Download and Copy). Read the clip, press Edit to change it, then Discard to throw the changes away or Save changes to keep them. In the toolbar popup, Preview opens the dashboard and shows the window there.
- **Right-click on pictures and videos.** On any website: Copy image directly (straight to the clipboard), Copy video frame as image, and Preview in Copyit. "Save image address to Copyit" stays as it was. Inside Copyit, right-click a saved picture or video to get Preview, Copy image and the other copy options.
- **Copy image directly and Copy video frame now also save the picture as a clip in your Copyit list** (image clip, same picture is not saved twice). The message says "saved to Copyit".
- **Settings is now its own full page** (opens from the popup and dashboard, no more dialog). Sidebar categories: General, Page tools, Privacy & security, Storage & clean-up, Import & export, Danger zone. Back to Dashboard button, desktop layout, responsive on small windows. The Extensions page "Options" link opens it too.
- **Custom colour picker** in Settings > General > Custom colour: colour wheel, brightness slider, 10 quick swatches and a hex box. The colour changes buttons, highlights and accents in the popup, dashboard, settings and preview pages at once (live, also in other open Copyit tabs). Reset brings back the default blue. The old Multicolor and Black & White theme buttons were removed; Appearance now only has Light, Dark and Auto, with the colour picker right below it.
- **One-tap light/dark button** in the popup header (next to Open dashboard) and in the dashboard (next to the heart). Sun while dark, moon while light, plain black or white. Settings page: removed the top-right Back to Dashboard button (the sidebar one stays).
- **Import & export icon in the popup footer** (same 30px size as Chat and Settings): Import backup or files, Export backup (JSON), CSV, text (.txt) or Markdown.
- **Pop-out for YouTube and other embedded videos** in the Preview window (floating Copyit window, Back to Copyit button). The video restarts in the pop-out. Works only inside Copyit.
- **Language** (new): the globe button beside Open dashboard (popup and dashboard), or Settings > General > Language. English, Español, Français, Deutsch, Português, Italiano, Русский, العربية (right-to-left), हिन्दी, 日本語, 한국어, 简体中文, 繁體中文. Menus, buttons, messages and settings change at once on every Copyit page. Works offline from a built-in word list. Page content you saved is never translated. Website pages stay in English.
- Audio links (mp3, wav, m4a, ogg, flac, opus) get an "Audio link" label and a player in the preview.
- Preview window buttons: Minimize is now a dash, Maximize a square, and the restore icons show two overlapping squares, so the three states are easy to tell apart.
- **Copy image directly now works on any website.** If a site blocks reading the picture (other server, no permission), Copyit copies exactly what is on screen instead, and says "from the screen". Same for Copy video frame on protected videos. Clearer message when Chrome blocks the clipboard.
- Edit mode in the preview window has **Find** (Ctrl+F): type a word, see every match highlighted with a count, step with Enter or the arrows, and turn on match case.
- Web links in the preview window now run the page's scripts, so more sites show. Pages that need a sign-in or refuse to be framed (for example Google Docs) still need Open in new tab.
- **Preview window: drag the corner to resize** (up to full desktop size) and a **mobile / desktop** switch button next to the close button. Mobile is a vertical window, desktop is a wide landscape window. Your choice is remembered.
- **Website links now open in the preview window.** Copyit lifts the "do not show in a frame" block for its own preview frame only. Chrome asks once to allow website access (only when you press Allow website previews). New permission `declarativeNetRequestWithHostAccess`, which shows no extra install warning.
- **Pop-out player (picture in picture) for saved video and audio.** In the preview window, a pop-out button floats the video or audio in a small player with play/pause, seek, mute, **Minimize**, **Maximize** and Back to Copyit. It works only for media saved in Copyit, so Copyit adds nothing to the videos on websites you visit. Direct audio links (mp3, wav, m4a and more) can now be previewed too. Needs Chrome 116 or newer for the full window.
- **Preview window can be moved** by holding the right mouse button (or dragging the title) and has **Minimize** and **Maximize** buttons next to the rotate button. Minimized, it becomes a small bar in the corner and the page behind stays usable; media keeps playing.
- The expand button and Settings now open one dashboard tab only. If it is already open, Copyit switches to it.
- Chrome asks once for permission to work on websites, only when you switch a page tool on. Turning both off gives the permission back.
- Removed the unused `downloads` permission (exports use a normal browser download).
- New permissions: `activeTab`, `scripting`, `offscreen`, optional access to all sites. No change to the install warning.
- Text reader files are inside the extension (Tesseract, Apache-2.0). Adds about 7 MB. Nothing is downloaded and no image leaves your computer.
- Known limit: emoji and many decorative symbols are not recognised by the reader.
## 1.0.0
- Save, search, tag and folder clips (text, links, code, images, videos).
- Preview button with small viewer window.
- Scan to open: offline QR for short text or links, up to 5 KB, numbered pages for longer text. No server.
- Donate dialog with fixed links.
- Settings: import and export (JSON, CSV, TXT, Markdown).
- Two themes: flat Multicolor, Black & White gradient. Light, Dark, Auto. No animations.
