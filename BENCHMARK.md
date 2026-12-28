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
