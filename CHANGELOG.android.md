# Android changelog

## 1.99.21 · Android test 3

- Start new rooted and manual SSH connections with the editable password `alpine`.
- Show the SSH password in plain text and keep custom passwords when switching authentication methods.
- Keep saved passwords and Developer Mode authentication unchanged.
- Use natural TV names with spaces, numbers, punctuation, non-English characters and emoji.
- Install over earlier Android test builds to keep saved devices.

## 1.99.21 · Android test 2

- Use natural TV names with spaces, numbers, punctuation, non-English characters and emoji.
- Trim accidental spaces at the beginning and end, and check for blank and duplicate names.
- Escape special characters in renewal script filenames without changing the saved TV name.
- Install over the previous Android test build to keep saved devices.

## 1.99.21 · Android test 1

- Edit and rename saved TVs, test a connection separately, and keep the saved Developer Mode key for offline edits.
- Reject duplicate names and show validation, SSH key import and save errors.
- Refresh the selected TV and reset cached connections after edits, network changes and resume.
- Request local network access on Android 17 and later.
- Use Android Back to close dialogs, cancel an edit, navigate folders and return to Apps.
- Tap to open a folder or save a file. Long-press or use the checkboxes to select multiple files.
- Stop retrying downloads and deletions as soon as the operation succeeds.
- Refresh installed app indicators when switching TVs and keep the install button accessible on narrow screens.
- Keep file actions and the Save button visible above the navigation bar on small screens.
- Save screenshots through the Android picker and report Homebrew Channel installation errors.
- Use Ctrl, Esc, Tab and arrow keys above the Android keyboard in the terminal.
- Stop and export ls-monitor captures as JSON Lines.
- Keep credentials, terminal clipboard contents and backend payloads out of Android console logs.
- Install the ARM64 test APK alongside the original app on Android 9 or later. This test series uses a public test key. Only install updates from trusted sources.
