# TurboTax T5008 Bulk Deleter

Local Edge/Chrome extension for deleting all but the last T5008 slip on the TurboTax Online secure interview page.

## Files
- `manifest.json`
- `background.js`
- `popup.html`
- `popup.js`
- `content.js`

## Install in Edge
1. Download and unzip this package.
2. Open `edge://extensions`.
3. Turn on **Developer mode**.
4. Click **Load unpacked**.
5. Select the unzipped folder.

## Usage
1. Open the TurboTax T5008 summary page on the secure interview flow.
2. Click the extension icon.
3. Click **Refresh Detection** if needed.
4. Run **Dry Run** first.
5. Type `DELETE` to enable the destructive action.
6. Uncheck **Start in dry-run mode**.
7. Click **Delete All But Last Slip**.

## Safety
- Runs entirely locally in the browser.
- No external server calls.
- Requires explicit typed confirmation.
- Includes dry-run mode.
- Aborts after repeated failures and logs manual recovery steps.

## Troubleshooting
If the popup says it cannot communicate with the page:
1. Reload the extension in `edge://extensions`.
2. Refresh the TurboTax tab once.
3. Reopen the popup.
4. If needed, use **Refresh Detection**.

If the page uses an iframe for the T5008 list, this version may still need an `all_frames` update.