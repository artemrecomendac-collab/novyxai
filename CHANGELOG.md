# Changelog

## 0.9.0

- Check JavaScript, JSON and inline HTML scripts before Agent or /edit writes a file. Code mode also checks supported fenced blocks.
- Preserve repair counts across new saved drafts and stop on repeated parser errors. Rerun the original tests after an approved repair.
- Report recognized zero-test runs as incomplete. Keep the first failure visible in long logs.
- Inspect the page after interactions at 390 and 1280 pixels. A newly clipped button label can now fail the check.
- Test an offline button with `novyxai --check-browser`. When Chromium browsers cannot start, Novyx can try a matching Playwright Firefox installation.

## 0.8.0

Added image references, targeted edits and checks for broken images. See the [command guide](cli/README.md).
