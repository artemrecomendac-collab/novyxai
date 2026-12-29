<div align="center">

![Novyx. A coding agent for your terminal.](docs/media/novyx.svg)

[![npm](https://img.shields.io/npm/v/novyxai?label=npm&color=12634a)](https://www.npmjs.com/package/novyxai)
[![Node.js 22.18+](https://img.shields.io/badge/Node.js-22.18%2B-243633)](https://nodejs.org/)
[![MIT](https://img.shields.io/badge/license-MIT-12634a)](LICENSE)

[Interactive demo](https://novyxai.pulseone.top/#demo) · [Quick start](#quick-start) · [Roadmap](ROADMAP.md) · [Build from source](#build-from-source) · [Command guide](cli/README.md) · [Русский](cli/README.md#руководство-на-русском)

</div>

Give Novyx a task in plain language. Review the plan, inspect the diff and decide what runs on your machine. Use an installed Ollama model or connect a cloud provider.

## What changed in 0.10.0

A search box can accept text while the product list stays frozen. Novyx now checks whether the expected result changed after the last action. If search works on desktop but the mobile result was already on screen, Novyx marks the scenario incomplete and reports the affected width.

- Test keyboard input with digits, decimal points and arithmetic operators.
- Spot likely control ID mismatches and missing button handlers in standalone HTML answers.
- Keep shared code excerpts out of duplicate agent messages with Token Saver.

[See the browser tests and their limits](BENCHMARK.md) · [Release notes](CHANGELOG.md)

Try `novyxai --check-browser` to verify a local button click without sending a prompt. [Read the changelog](CHANGELOG.md).

## Quick start

For the **published npm version**, open a terminal in an empty project folder and run:

```sh
npx novyxai
```

For a global install, run `npm install -g novyxai` and then `novyxai`. On Windows, use `npx.cmd` or `npm.cmd` if PowerShell blocks scripts.

- **Local** · Start Ollama and use `/pick` to select an installed model.
- **Cloud** · Use `/connect` with Gemini, OpenRouter, OpenAI, Anthropic, Groq or DeepSeek. Model features and charges vary by provider.
- **Language** · English is the default. Switch with `/lang ru` or `/lang en`.

## Watch a repair

A notebook costs $7 and a pencil costs $3. The first draft returns $7 for both. Novyx sends the failed assertion to the developer step, applies a correction and runs the same test again.

![Cart total fails at 7 instead of 10. One repair passes the unchanged test.](docs/media/repair.gif)

[Try the five-minute field test](docs/launch/pilot.md) · [Watch the 0.10.0 HTML check](docs/launch/novyx-010.mp4)

[Watch the 20-second walkthrough](docs/launch/novyx.mp4) · [Read the example](examples/cart/demo.mjs)

This offline replay uses scripted model replies and approvals. Novyx runs the edits and Node tests in a temporary folder. To reproduce it from the repository root after installing dependencies, run `node examples/cart/demo.mjs`.

## Try a task with your model

### Build a tiny store

After selecting a model, enter these commands one at a time. Start with the default permissions and inspect the proposed changes.

```text
/budget 8
/agent Build a small stationery store in index.html. Add a $3 pen and a $7 book, a search box, a cart with removal buttons and a running total.
/dashboard
/preview index.html
```

**Check the result.** Search for “pen”, clear the search, add both products, then remove the pen. The total should go from $10 to $7. Run `/stop` to close the preview. Use `/undo` to revert the last group of file edits.

### Work from an image

Place a PNG, JPEG or WebP file of up to 2 MiB in your project and select a model that accepts images. Replace the example filenames with your own.

```text
/image screenshot.png | Which controls might be hard to use on mobile?
/design reference.webp | Use this layout for the store and keep its existing behavior.
/edit index.html | Show an empty-cart message when the last item is removed.
```

The planner receives the design reference and passes a written brief to the other agents. For existing text files, Novyx checks that each proposed replacement matches exactly once and rejects overlapping edits.

## What happens during a task?

| Command | What you can check |
| --- | --- |
| `/live on` | Watch an in-memory draft appear. Scripts and external assets stay off. |
| `/dashboard` | Inspect each agent’s role, timing and status. |
| `/check index.html` | Repeat matching scenarios at 390 and 1280 pixels. Without scenarios, only layout and runtime checks run. |
| `/visual on` | Request a model review of two screenshots after separate approval. |
| `/repair 2` | Limit automatic repair to two attempts. Novyx reuses the original checks. |
| `/budget 8` | Limit each command to eight model requests, including retries. |
| `/cost` | Inspect session token counts and available cost estimates. |

A completed generation does not guarantee a working application. If a browser cannot start or a requested flow is missing, Novyx reports incomplete verification. Test important interactions yourself.

## Permissions and privacy

Each session starts in `/access ask`. Use `/access project` for automatic web edits, syntax checks and isolated browser tests. Use `/access full` only in trusted projects. Generated programs and commands can access the network and change files anywhere your account can. Undo cannot reverse command side effects.

Cloud requests can include prompts, project paths, source code and diagnostics. Approved images can contain sensitive metadata. Keep credentials and private data out of your prompts and files. See the [session permissions guide](cli/README.md#session-permissions).

## Build from source

Run the 0.10.0 source with Node.js 22.18 or newer.

```sh
git clone https://github.com/artemrecomendac-collab/novyxai.git
cd novyxai/cli
npm ci --ignore-scripts
mkdir playground
cd playground
node ../cli.ts
```

## Contributing

From the `cli` directory, install dependencies with `npm ci --ignore-scripts`. Run `npm run verify` to build, test, pack and install in a temporary directory. Run `npm run test:browser` separately for the strict browser suite. It needs a compatible Chrome, Edge, Playwright Chromium or Playwright Firefox installation.

Start with the [CLI](cli/cli.ts), [task planner](cli/agent.js), [browser tester](cli/browser.js) or [quality checks](cli/quality.js). Include a regression test with fixes.

[Report an issue](https://github.com/artemrecomendac-collab/novyxai/issues/new) · [Private feedback](mailto:support@novyxai.pulseone.top) · [MIT license](LICENSE)
