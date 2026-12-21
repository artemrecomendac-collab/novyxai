# Novyx

[![npm](https://img.shields.io/npm/v/novyxai?label=npm&color=12634a)](https://www.npmjs.com/package/novyxai) ![Node.js 22.18+](https://img.shields.io/badge/Node.js-22.18%2B-243633) ![Alpha](https://img.shields.io/badge/stage-alpha-f2b754)

**A coding assistant for your terminal.** Ask questions about a file, review a patch, or build a small project with an agent. Choose a local Ollama model or connect your own cloud provider.

[Quick start](#quick-start) · [Command guide](#command-guide) · [Report a bug](https://github.com/artemrecomendac-collab/novyxai/issues/new)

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

## Your first task

Paste this into Novyx after choosing a model.

```text
/agent Build a timer in index.html, style.css and app.js. Include start, pause and reset buttons. Use plain JavaScript.
```

Review the proposed paths and changes before approving a write. Once the files exist, open the result.

```text
/preview index.html
```

Try pausing and resuming the timer. Use `/stop` to close the preview server. To explore the implementation, enter `/ask app.js | What happens when I click pause?`.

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

## Before you share code

Cloud providers receive prompts and approved context. Charges depend on your provider and plan. Keep secrets out of prompts, code excerpts and saved drafts. Review generated commands before running them. Use version control for lasting backups.

## Feedback

This repository hosts the website, documentation and issue tracker. The CLI is distributed through [npm](https://www.npmjs.com/package/novyxai).

When [reporting a bug](https://github.com/artemrecomendac-collab/novyxai/issues/new), include your OS, Node.js version, Novyx version, provider and the smallest example that reproduces it. Remove keys, private paths and personal data.
