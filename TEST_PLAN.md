# Test Plan

## Goal
Verify the extension safely deletes all but the last T5008 slip on a non-production TurboTax return.

## Recommended validation
1. Create a dummy TurboTax return.
2. Add at least 3 fake T5008 slips.
3. Open the T5008 summary list page.
4. Open the extension and confirm the detected row count matches the visible rows.
5. Run **Dry Run** and confirm the log shows it will preserve the final row.
6. Uncheck dry-run mode.
7. Type `DELETE`.
8. Run the live deletion.
9. Confirm the process stops with exactly 1 T5008 slip remaining.
10. Repeat with a slower network or after manual page refresh to confirm waits/retries are stable.

## Failure handling checks
- Confirm the extension aborts after repeated failures.
- Confirm logs show which row was being processed.
- Confirm manual recovery steps appear in the log.