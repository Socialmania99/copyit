# Security policy

## Supported versions
The latest release of the Chrome extension and of Copyit for Windows receives security fixes.

## Report a vulnerability
Please do **not** open a public issue for security problems. Email **socialmania99@gmail.com** with the subject "Copyit security", the version, steps to reproduce and the impact. You will get a reply within 7 days. Please allow reasonable time for a fix before publishing details.

## Design notes (Copyit for Windows)
- Pages run with context isolation and the Chromium sandbox on. A single allow-listed bridge (`window.copyitBridge`) is exposed; every channel is listed in `windows/src/preload.js`.
- Pages are served from a private `copyit://app/` scheme with a Content-Security-Policy. Only `http(s)` and `mailto` links leave the app, through the default browser.
- Website previews open in a separate window with no access to Copyit's bridge, no Node.js and all permission prompts denied.
- Clipboard and screen contents are processed in memory on the PC. Screen captures for text reading are never written to disk and never sent anywhere.
- Sensitive-content detection is a local pure function (`windows/app/sensitive.js`) with unit tests.
