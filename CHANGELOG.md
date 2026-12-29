# Changelog

## 0.10.0

- Check explicitly requested control IDs in single-page Agent tasks. Flag likely renames and warn about unverified dynamic controls.
- Report possible missing event handlers and control IDs in standalone HTML answers.
- Browser Tester checks whether an expected result changed after the final action. An unchanged result or a field echo alone leaves the scenario unconfirmed.
- Report which viewport lacks evidence. A working desktop search can no longer hide a static mobile result in the regression fixture.
- Test arithmetic keyboard input and read independent pre-action assertions concurrently.
- Avoid duplicate team excerpts when Token Saver already supplies the same text from the same file.
- Ignore common hexadecimal color references when interpreting control IDs.
- Give numeric tasks specific guidance on fractional inputs and zero handling.
- See [benchmark notes](BENCHMARK.md) for test coverage and limitations.

## 0.9.0

- Check JavaScript, JSON and inline HTML scripts before Agent or /edit writes a file. Code mode also checks supported fenced blocks.
- Preserve repair counts across new saved drafts and stop on repeated parser errors. Rerun the original tests after an approved repair.
- Report recognized zero-test runs as incomplete. Keep the first failure visible in long logs.
- Inspect the page after interactions at 390 and 1280 pixels. A newly clipped button label can now fail the check.
- Test an offline button with `novyxai --check-browser`. When Chromium browsers cannot start, Novyx can try a matching Playwright Firefox installation.

## 0.8.0

Added image references, targeted edits and checks for broken images. See the [command guide](cli/README.md).
