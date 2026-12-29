# Novyx roadmap

The next milestone is a first task someone can reproduce and verify. These are proposals, with no fixed release dates.

## In 0.10.0

- Browser checks distinguish a changed result from an unchanged screen or simple input echo.
- Standalone HTML checks flag likely missing event handlers and renamed controls.

- Local Ollama and cloud connections, task budgets and reviewable edits.
- Syntax checks on supported drafts and bounded repair attempts.
- Browser checks for local sites at two widths. [See coverage limits](cli/README.md).

## Next up

| Problem | How we will know it is fixed |
| --- | --- |
| A first run can get stuck on browser setup | A clean Windows, macOS or Linux install can run a click test or show a specific recovery step. |
| A plausible page can contain a broken action | A repeatable fixture catches a broken cart, stale search results and a form that silently drops input. |
| It is hard to tell what passed | The end of a task lists each requested behavior, the checks performed and what remains unverified. |

## Before 1.0

Publish a benchmark with the same prompts, models, request limits and fresh directories for each tool. Include failed runs, human interventions and costs where known. Decide what to build next using first-run feedback.

[Report a reproducible problem](https://github.com/artemrecomendac-collab/novyxai/issues/new) or email support@novyxai.pulseone.top. Include the OS, Node version, model name, expected result and actual result. Remove keys, personal paths and private code.
