# Novyx 0.10.0 field test

[Watch the 24-second demo](novyx-010.mp4) · [Try Novyx](https://novyxai.pulseone.top/) · [Report a result](https://novyxai.pulseone.top/#support)

The clip replays actual CLI output with a scripted model reply. The final edit is a suggestion. A static HTML warning alone cannot establish that a filter works.

## A five-minute task

1. In an empty directory with Node 22.18 or later, run `npx novyxai@0.10.0`. On Windows use `npx.cmd` if PowerShell blocks scripts.
2. Choose a local model with `/pick` or your own provider with `/connect`. Cloud requests can cost money. Use only the sample data below.
3. Paste this in Novyx.

    /agent Build a single index.html sales dashboard. Use a #month select with Jan and Feb. Show January sales of 120 and February sales of 85. Default to Jan. Update the total on selection. Use no external resources.

4. Review the proposed code before saving or running it. Open `/preview index.html`. Select Feb, then Jan. Check that 120 becomes 85 and returns to 120. Repeat in a narrow window. Run `/stop` when finished.
5. Compare what you saw with what Novyx claimed. Please report even a failed install. If you return on another day, try adding March with 95 sales and check all three months.

## Feedback

Use the [feedback form](https://novyxai.pulseone.top/#support) and choose Agent. Review the public GitHub draft before submitting. For a second session, comment on your original issue. Omit secrets, usernames, full logs and private code.

> First or return visit, OS, Node version, Novyx version, local or cloud model, expected total, observed total, what Novyx reported, and any manual fix.
