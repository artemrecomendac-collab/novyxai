<div align="center">

# Novyx

**A terminal coding assistant for Ollama and cloud models**

[![npm](https://img.shields.io/npm/v/novyxai?label=npm&color=12634a)](https://www.npmjs.com/package/novyxai) ![Node.js 22.18+](https://img.shields.io/badge/Node.js-22.18%2B-243633) ![Alpha](https://img.shields.io/badge/stage-alpha-f2b754)

[![MIT](https://img.shields.io/badge/license-MIT-12634a)](LICENSE) [![Install check](https://github.com/artemrecomendac-collab/novyxai/actions/workflows/install.yml/badge.svg)](https://github.com/artemrecomendac-collab/novyxai/actions/workflows/install.yml)

[Interactive demo](https://novyxai.pulseone.top/#demo) · [Quick start](#quick-start) · [Commands](#command-guide) · [Roadmap](#roadmap) · [Contributing](#contributing)

</div>

## From a prompt to a working timer

Ask Novyx to build a timer. Review the file list and the diff before writing anything. Preview the result, then ask a question about the code.

```text
/agent Build a timer in index.html, style.css and app.js with Start, Pause and Reset buttons.
/preview index.html
/ask app.js | Can two timers run if I click Start twice?
```

Run one command at a time after [choosing a model](#choose-a-model). Approve the files in the first step before opening the preview. Use `/stop` to close the preview server.

<details>
<summary>Try a simulated edit in your browser without an API key</summary>


Open the [demo](https://novyxai.pulseone.top/#demo), paste each command separately and watch the glow change. This runs entirely in the page, with no API key or installation.

```text
/read style.css
/edit style.css #ab96ff
/undo
```

The demo simulates a CSS edit. For a real project, use the CLI below.

</details>

## Quick start

Install [Node.js](https://nodejs.org/) 22.18 or newer. Open a terminal in an empty folder and run

```sh
npx novyxai
```

Prefer a global install?

```sh
npm install -g novyxai
novyxai
```

On Windows, if PowerShell blocks npm scripts, run `npx.cmd novyxai`. For a simpler layout use `npx.cmd novyxai --plain`.

### Choose a model

- **Local** — Start [Ollama](https://ollama.com/) with a text model installed. Enter `/pick` and select it with the arrow keys.
- **Cloud** — Enter `/connect`, choose a provider and paste your API key into the hidden prompt. Novyx supports OpenRouter, Gemini, Anthropic, Groq, OpenAI and DeepSeek.

Enter `/lang en` for English or `/lang ru` for Russian. Reopen setup with `/setup`.

## How Agent works

1. **Plan.** Review up to 4 input files and 20 output paths. Novyx creates missing project directories as needed.
2. **Review.** Inspect each proposed change before approving the batch. Use `/continue` to resume a draft.
3. **Check.** If a check or launch fails, Agent can use the error log for one more attempt with your permission.

## Command guide

| Goal | Command |
| --- | --- |
| Switch between Chat, Plan, Code, Debug and Agent | `Tab` on an empty prompt |
| Read a file locally | `/read app.js` |
| Propose one change | `/edit app.js \| Make reset stop the timer` |
| Resume an unfinished task | `/continue` |
| Inspect checkpoints or undo the last write in this session | `/checkpoints` · `/undo` |
| Set a project note | `/memory Use vanilla JavaScript` |
| Reduce context and inspect token usage | `/saver on` · `/cost` |
| Check and launch a Python script | `/launch calculator.py` |
| Remove a stored provider key | `/disconnect` |
| View all commands or exit | `/help` · `/exit` |

## What ships in 0.2.1

| Feature | How it works |
| --- | --- |
| Smart Routing | `/route MODEL_ID` selects an alternate model from the same provider for short Agent tasks using length and keyword rules. Use `/route off` to reset. |
| Token Saver | `/saver on` trims chat history, related files and logs. The savings counter measures characters. |
| Project Memory | `/memory Use vanilla JavaScript` saves one local note per working directory, up to 500 characters. |
| Auto Repair | After a failed check or launch, review the diagnostics and decide whether to retry. |
| Checkpoints | Keep up to 10 batches in memory. `/undo` rolls back the latest batch and checks for intervening edits. |
| Usage tracking | `/cost` reports session usage. It does not enforce a spending limit. |

## Roadmap

These features are planned. [Tell us which one you would use](https://github.com/artemrecomendac-collab/novyxai/issues/new) and describe a task you would try.

- [ ] **Budget Control** — set a per-task limit and pause before a request would exceed it.
- [ ] **Model Comparison** — compare two proposals for the same task before applying one.
- [ ] **Multi-Agent** — run independent subtasks in parallel and resolve conflicting edits before writing.

## Before you share code

Cloud providers receive prompts and approved context. Charges depend on your provider and plan. Keep secrets out of prompts, code excerpts and saved drafts. Review generated commands before running them. Use version control for lasting backups.

## Help test the alpha

Try the timer above in an empty directory. Did the preview open? Did the timer stop when you clicked Pause? Tell us which step was confusing or failed.

[Send private feedback](mailto:support@novyxai.pulseone.top) · [Open a public issue](https://github.com/artemrecomendac-collab/novyxai/issues/new)

When [reporting a bug](https://github.com/artemrecomendac-collab/novyxai/issues/new), include your OS, Node.js version, Novyx version, provider and the smallest example that reproduces it. Remove keys, private paths and personal data.

## Contributing

Start in [cli/](cli/). The [agent](cli/agent.js) manages plans and checkpoints. The [context saver](cli/experience.js) selects excerpts. The [CLI](cli/cli.ts) handles commands and approvals.

```sh
git clone https://github.com/artemrecomendac-collab/novyxai.git
cd novyxai/cli
npm test
node locale.test.js
```

For a bug fix, include a small regression test and describe how to reproduce the problem. For interface changes, include an example of the terminal output in English and Russian.

## License

The files in this repository are available under the [MIT License](LICENSE).
