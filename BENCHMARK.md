# Novyx evaluation notes

## Preliminary function checks

Two JavaScript tasks, one answer per task, Gemini 3.5 Flash-Lite without tools. Novyx 0.9.0 used its generation function and Chat prompt. OpenCode 1.19.6 answers came from a previous run. Markdown fences were removed before functional scoring. These measurements include different system prompts and are not agent benchmarks.

| Sample | Slug checks | Invoice checks | Input tokens | Output tokens |
| --- | --- | --- | --- | --- |
| Novyx | 15/15 | 15/15 | 211 | 189 |
| OpenCode (archive) | 15/15 | 15/15 | 7349 | 255 |

These samples cannot establish relative speed, typical cost or end-to-end quality.

## Browser Tester regression

Run `node evidence.test.js` from cli. The simulated driver never updates application state. All six cases passed incorrectly on 0.9.0. The development build reports all six as incomplete. Run `node browser.test.js` for real browser fixtures including a search that only works at desktop width.

The new check requires at least one final assertion to transition from false to true. It excludes direct value echoes using the same selector. Equivalent selectors, unrelated asynchronous changes and incomplete assertions remain limitations. Legitimate idempotent actions can require a better scenario.

## Next comparison (pending)

Use clean copies of identical fixtures, the same provider and pinned model, native agent modes, equal permissions and no manual edits. Alternate tool order. Start with one paired run per task, then repeat twice. Cap each run at 15 model requests and 120 seconds of active execution. Record timeouts, provider errors, interventions, tokens and tool versions. Use independent tests at 390 and 1280 px. Count a task as solved only when all its checks pass. Record false success claims separately.

1. Build a calculator with keyboard input, decimals and clear. Verify 0.1 + 0.2, division by zero and recovery.
2. Build a persistent to-do list. Add two tasks, complete one, reload, filter and delete.
3. Build a shop with search and cart. Add two units, filter the catalog, verify total, remove both and verify empty state.
4. Build a dashboard from a fixed sales dataset. Switch months, verify row counts and totals, and test a month without sales.
5. Fix a broken dialog in an existing project. Verify open, Escape, focus restoration and unchanged unrelated files.
6. Build a notes API and UI with local persistence. Create a note, restart the server, reload, reject blank input and delete.

No application results have been recorded in this table yet. Keep generated projects isolated from personal files and credentials.

## Single-response pilot, 2026-12-28

Gemini 3.5 Flash-Lite via a shared relay, tools disabled, 8192 output token ceiling. An earlier truncated calibration at 2048 is excluded. This tests Chat output, not the native agent comparison above. The run stopped early. Missing outputs are unscored. Browser checks ran on Windows at 390 and 1280 px.

| Saved answer | Input / output tokens | Original checks at both widths | Additional 1 / 0.5 test |
| --- | --- | --- | --- |
| Novyx calculator | 126 / 1731 | Pass | Fail |
| OpenCode calculator | 3695 / 3030 | Pass | Pass |
| Novyx tasks | 112 / 1192 | Pass | N/A |

The extra case was added after inspecting the answers. Novyx generated a textual zero check that also matched fractional divisors. The updated prompt and tester changes came after this sample. Fresh outputs are required to measure the effect. No overall ranking or cost estimate follows from this pilot.

See cli/benchmark/tasks.js for prompts. From cli, run `node benchmark/score.js PATH_TO_ANSWERS` to score available static pages. Each UTF-8 JSON file (e.g. novyx-calc.json or oc-shop.json) must contain an answer string. Markdown HTML fences are stripped. Use a dedicated results directory. The browser runner never starts the generated notes server. That scenario requires separate isolated server testing.

## Novyx-only follow-up, 2026-12-28

Five fresh Gemini 3.5 Flash-Lite single responses were saved using the Novyx Chat system message and arithmetic guidance with a file-generation output allowance. This measures generated code, not interactive CLI latency. Run the browser scorer with the answers directory followed by --novyx to skip other tools.

| Task | 390 px | 1280 px | Additional inspection |
| --- | --- | --- | --- |
| Calculator | Pass | Pass | Includes fractional division. Extra sign and percent controls had no handlers. |
| Tasks | Pass | Pass | Reload, completion, active filter, deletion |
| Shop | Pass | Pass | Two pens, search, total, remove line |
| Sales | Fail | Fail | Requested #month was renamed #monthSelect. Row tests did not run. |
| Dialog | Pass | Pass | Open, Escape, focus, unchanged text |
| Notes | Not run | Not run | No response saved |

The run stopped before notes and a separate multi-file generation. No ranking follows from these results. Later code changes detected the missing ID and unhandled actions in the original answers. Offline replay used a scripted correction for the dashboard and extracted the shop's CSS and JS into separate files to exercise the multi-file pipeline. Neither replay is a fresh model result.
