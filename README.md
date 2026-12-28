# Apply Pilot

A Chrome extension (Manifest V3) for tracking job applications. Data stays in `chrome.storage.local`.

## Install
1. Open `chrome://extensions` and turn on Developer mode.
2. Click **Load unpacked** and select this folder.

## Structure
- `storage.js`: all persistence (swap for a backend later)
- `form.js`: form fields shared by popup and edit dialog
- `utils.js`: constants, dates, stats, toast
- `popup.*`, `dashboard.*`: the two screens

Uninstalling the extension deletes its saved data.
