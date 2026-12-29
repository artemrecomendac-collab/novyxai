# Novyx 0.10.0

Novyx is a terminal coding assistant for local and cloud models. Use `npx novyxai` for the published release or `node cli.ts` in this source folder to run from source with Node.js 22.18+.

### Browser evidence in 0.10.0

Each interaction scenario needs at least one final assertion that was false before its last action. A search field echoing the entered value, a static success message or an already empty list cannot confirm behavior on its own. Check the filtered rows or changed total. An unchanged outcome is marked incomplete, even for a correct no-op. Both viewport sizes must pass. These checks do not establish causality.

For example, ask Novyx to filter a catalog of pens and notebooks. A useful check searches for a pen and confirms that the notebook disappears. Use `novyxai --check-browser` for the local browser setup check.

Browser scenarios support arithmetic keys. Novyx also flags likely missing button handlers and renamed controls in standalone HTML. These are static hints. Dynamic interfaces still need interaction tests. Token Saver omits repeated excerpts when the same file content is already included.

### Changes in 0.9.0

- Agent and /edit parse JavaScript, JSON and JavaScript embedded in HTML before writing. Parsing never runs the generated code. Code mode checks tagged JS, JSON and HTML fences before display. Plain chat still streams. Untagged blocks and plain code use language detection, which may miss ambiguous snippets. Other languages are outside this check.
- Agent can retry a broken draft within /repair and the task budget. New drafts retain the number of syntax repairs across /continue. Older drafts have no saved count. It stops on a repeated parser error. Failed project tests retain the first failure in long logs. Rechecks use the same test plan and permissions. Recognized zero-test summaries are reported as incomplete.
- Browser checks inspect the final screen after each scenario at both widths, including newly visible buttons and images. Enable browser checks to run them. Passing syntax alone says nothing about behavior.

### Changes in 0.8.0

- Ask about a local file with `/image screenshot.png | Which controls are hard to read?`. This one-off request does not enter the chat history or edit files.
- Give the planner a visual reference with `/design reference.webp | Build a responsive landing page`. The Architect receives the image and describes the design in the plan. The other agents see the brief. Resuming reuses the plan without resending the image.
- Choose a model with image input on Gemini, Ollama, OpenAI, OpenRouter or Anthropic. Use a project-relative PNG, JPEG or WebP up to 2 MiB. Cloud uploads ask separately even in full mode. Original files may contain location metadata. Remove sensitive content before sharing.
- `/edit` and Agent request exact replacements for existing nonblank text. Every edit must match the same original snapshot, exactly once, without overlapping another edit. Novyx rejects the entire patch on a mismatch. The provider still receives the current target file. New files use full generation.
- Project analysis follows more relative imports and supplies role-specific excerpts. Sensitive-looking files are filtered from related context. Review the paths and content before sending data to a cloud model.
- Visual checks report broken local images. Severe stretching, awkward product grids and small controls are advisory findings.

### Changes in 0.7.1

- Agent can repair just the files implicated by a static diagnostic, a stack trace or a browser check. Ambiguous failures can still require several edits. Repairs leave test files and package manifests alone.
- Browser startup now tries Playwright's matching Chromium binaries and local browsers. If all fail, the terminal lists individual reasons. The CLI skips the cloud request for interaction scenarios when the browser cannot launch.
- Tester keeps valid scenarios if a sibling is invalid and reports partial coverage. A failed or skipped check cannot establish that a page works.

## Session permissions

Open `/access` or type a mode below. Each new session starts in `ask`.

- `/access ask` restores the standard confirmations immediately.
- `/access project` requires typing `PROJECT`. Automatically apply HTML, CSS and JavaScript edits, run syntax checks and isolated browser checks. Native project tests and program launches still need approval.
- `/access full` requires typing `FULL`. Only use this in trusted projects. Generated programs, native tests and your `/run` commands can change files anywhere your account can and use the network. No privilege elevation. Direct Agent file edits stay inside the project.

Both opt-in modes group cloud consent per Agent task. Screenshots require separate permission. Dependency installation remains manual. Use `/dashboard` for details and `/undo` for the last edit group. Undo cannot revert command side effects. Live Preview is a script-free draft. Use `/preview index.html` to run the saved site.

## Follow a task in the terminal

Run these commands in Novyx inside an empty working directory.

```text
/memory prefer Use semantic HTML and readable labels
/live on
/parallel 2
/budget 12
/debug on
/repair 2
/agent Build a static shop with search and a working cart. Use index.html, style.css and app.js.
/dashboard
/memory map
/stop
```

- **Live Preview** opens a loopback-only draft in your browser. It refreshes after each HTML or CSS file is ready, before approving writes. It reconstructs a subset of markup and combines the CSS in memory. Images, external assets, navigation and draft scripts are disabled. Use `/preview index.html` to run the accepted page. The draft closes on the next Agent task, `/stop`, `/live off` or exit.
- **Agent Dashboard** shows start and finish events in the terminal. Run `/dashboard` for the last task's roles, file names, timings and status. A finished generation is separate from a successful test.
- **Visual Intelligence** checks initial visible controls at 390 and 1280 pixels during approved browser checks. Clipped labels can fail a check. Small touch targets and center overlaps are hints. Optional screenshot analysis uses `/visual on`.
- **Auto Debug** with `/debug on` adds a Tester diagnosis before each repair and uses the existing task budget. Cloud log sharing, file writes and test execution still need approval. The same test scenarios run again. Repeated failures stop the loop even if their timings differ.
- **Project Memory** stores a local map of up to 40 recently edited or referenced files per working directory, derived from files used by Agent. It is a partial snapshot and can go stale after manual changes. `/memory prefer TEXT` appends a preference to the plain-text project notes. Replacing notes also replaces preferences. Agent includes notes and surviving file paths in model context. Keep secrets out. Use `/memory forget-map` or `/memory clear` to delete the map alone or all project memory.

## Review a generated website

- `/reviewer MODEL_ID` turns on code review using another model at the current provider. `/reviewer off` switches back to the task model. `/review off` disables code review. Changing provider clears the model override.
- `/visual on` offers a separate review of two JPEG screenshots of the initial viewport (1280 and 390 pixels wide). It uses the reviewer model and requires image support. Page data may be sensitive. Novyx asks before sending the task, criteria and screenshots. Images stay in memory during the check. `/visual off` is the default. Request limits, estimated cost limits and the task timer still apply. The cost check accounts for the full encoded image size and can reject a request conservatively.
- `/browser on` enables the Agent browser check prompt. Remote resources remain blocked. The runner checks ancestor opacity, hit targets, expanded panels and scenario assertions. It cannot certify remote services or every visual state.
- Static checks look for mismatches between the approved HTML, CSS and JavaScript. Dynamic selectors can produce warnings. Source review, screenshots and browser checks provide separate evidence.
- Tester associates scenarios with numbered acceptance criteria through names such as `[1] Open the cart`. This mapping is model-generated. Inspect the listed steps for omitted or superficial assertions. Unmapped criteria, skipped browser checks or unresolved warnings yield incomplete verification. A passed scenario only confirms the listed steps.

Run `npm run test:browser` from the source directory for a strict offline fixture with working and broken carts. No model or credentials are required.

Run `novyxai --check-browser` to verify a real click on an offline test page without loading project files or calling a model. From source use `node cli.ts --check-browser`. If Chrome and Edge fail with Crashpad IPC errors, try a regular Windows terminal. An optional fallback is available from the source directory with `npm.cmd run setup:firefox` (downloads Playwright Firefox). Then run `npm.cmd run test:browser` to verify both viewport sizes. A system Firefox installation alone is insufficient.

## Check a user flow

Run `/budget 12`, then `/agent Build a static shop with search, add to cart, removal and a running total. Use index.html, styles.css and app.js.`

1. Check the Architect's acceptance criteria and selected paths. Each role receives its own task context and short excerpts from related files. Dependencies come from the approved file set. Computed imports may be missed.
2. Inspect the diff before writing. With browser checks enabled, Tester can use one additional model request to turn the task and code excerpts into up to four interaction scenarios. Cloud requests for this step require approval. Decline to check layout only.
3. In ask mode, approve the local browser check before Tester generates scenarios. Each scenario starts in a fresh context at 1280 and 390 pixels. The runner supports clicks, typing, keyboard actions and selections, with checks for text, visibility, field values and element counts. External services are blocked. Passing a scenario only confirms its assertions.
4. If a check fails, Novyx uses the same scenarios for repairs. A repeated failure, unchanged proposal, exhausted budget or configured attempt limit stops repair. Your session permissions control confirmation prompts.

Use `/check index.html` to repeat the latest matching scenarios in this session. Without a matching suite, only layout and runtime errors are checked. Use `npm run test:browser` in the source directory for a strict browser test that fails if the browser cannot start.

With `/route MODEL_ID`, Novyx compares the selected model with one alternative from the same provider. It considers complexity and estimated token costs when rates are known. All roles share the chosen model and task budget. Use `/route off` to disable switching.

Run npm install --ignore-scripts and npm test in the source folder. Start with node cli.ts from the source folder or playground.cmd on Windows. Use --plain for a scrolling terminal.

- /roles shows settings. Architect plans, Designer handles markup and styles, Developer writes code, Tester writes tests and coordinates checks. /review on adds an independent Reviewer request before saving. The roles use the selected task model.
- /repair 2 allows two extra rounds with the same clock and budget. Review logs before sending them to a provider. Disk writes and command execution still need consent. Identical failures stop the loop. /continue is a new command and begins a new budget.
- /check index.html checks a static site at two widths with Edge, Chrome or Chromium. /browser off disables the automatic offer. Local assets only. Remote APIs and external fonts are not tested. This is a smoke check, not proof of correctness.
- OpenRouter rates refresh from the model catalog on first use and after 15 minutes. /rate auto resets manual overrides. For other paid providers use /rate IN OUT. Token rates exclude additional billable services.
- /mcp start ["C:/Program Files/nodejs/node.exe","C:/tools/server.mjs"] starts a trusted local stdio server with your user permissions. /mcp list displays tool schemas. /mcp call echo {"text":"hello"} calls an advertised tool after confirmation. /mcp stop closes it. Tool results stay local. Never paste secrets in commands.

## Earlier features

Choose a model with `/pick` (Ollama) or `/connect` (cloud). Try these commands one at a time in a test project.

```text
/budget 6
/parallel 2
/memory add Keep this project dependency-free
/agent Create independent pages about.html and contact.html with inline styles.
```

- Review the batches and diffs before writing. Only independent files in a valid planner batch run concurrently. The default is one worker, the maximum is four. Use `/continue` for an available draft.
- `/compare OTHER_MODEL | Explain closures` sends just the question to two models on the same provider. It shows both replies, time and available usage without changing files.
- `/budget 6` allows six generation attempts per command, including retries. A new command, including `/continue`, starts a new budget. Use `/budget off` to disable.
- `/rate 0.20 0.50` sets example prices in USD per million input and output tokens for the selected model. Set your own rates for each cloud model before using `/budget 6 0.05`. Unknown prices block requests under a USD budget. Estimates reserve prompt bytes plus output capacity. Failed requests retain reservations. Actual charges can differ.
- `/route OTHER_MODEL` allows short Agent tasks to use a second model. When both prices are known Novyx compares equal input and output volumes. Budget, routing, worker count and prices are session settings.
- `/checkpoints on` opts into local plain-text snapshots of future edits, including any secrets in those files. `/checkpoints off` deletes saved snapshots after confirmation. Use Git for lasting backups.

## Руководство на русском

Системное имя пакета и команды — `novyxai`. Организация npm — `@novyxai`. В интерфейсе продукт называется Novyx.

Установка и запуск публичной версии из npm:

```sh
npm install -g novyxai
novyxai
```

Запуск без глобальной установки — `npx novyxai`. Справка — `novyxai --help`. Пока релиз не опубликован, для проверки именно этой версии запускай локальный файл. В Windows PowerShell можно использовать npm.cmd и npx.cmd.

Строка над >>> показывает текущую модель и токены сеанса. Меню первого запуска доступно повторно через /setup. Novyx запоминает модель, язык и выбор Token Saver. Если для выбранной облачной модели по-прежнему доступен ключ, она восстановится и новые запросы могут быть платными. Если ключ был только в памяти, подключись заново через /connect. Новая задача Agent может ждать модель суммарно две минуты, включая план и генерацию всех файлов. Время чтения и подтверждения изменений не учитывается.

## Быстрые команды

- /lang en и /lang ru переключают интерфейс. Сообщения внешних инструментов и ответы модели могут быть на другом языке.
- Введи / для списка команд, затем начало команды и Tab для дополнения. Tab без команды меняет режим. Стрелки вверх и вниз возвращают предыдущие запросы текущего сеанса.
- /continue продолжает прерванную подготовку после получения плана. Готовые файлы из черновика используются повторно. Перед выходом для переноса черновика между запусками согласись на сохранение при остановке задачи. Это открытый текст с задачей, кодом, исходниками и диагностикой. Есть один черновик на папку проекта. Если оригиналы изменились, понадобится новый план.
- /install проверяет package.json и requirements.txt в корне проекта. Для новых манифестов Agent сам предлагает установку. Проверь названия и версии пакетов перед подтверждением. npm запускается с --ignore-scripts, pip принимает только готовые бинарные пакеты и использует текущую среду Python.
- /preview index.html открывает статическую страницу через 127.0.0.1. /stop или выход из Novyx останавливает сервер. На странице доступны только локальные скрипты и стили, разрешены HTTPS-изображения. Для React с Vite или серверного кода нужен отдельный запуск проекта.
- /saver показывает количество исключённых символов. /saver off отключает отбор, /saver on включает. Для чата экономия рассчитывается относительно последних восьми сообщений, для связанных файлов — относительно прежних фрагментов по 1400 символов. Это не отчёт о фактических списаниях.

## Agent

Обновление лимитов. Допускается до 48 000 байт на файл. При генерации файлов в Agent Gemini получает лимит до 8192 токенов. При HTTP 503 до начала потока Novyx делает до двух повторов в рамках оставшегося времени. После перезапуска в той же папке введи /continue и проверь список файлов перед подтверждением. Готовые черновики используются повторно.

В Chat попробуй «Создай и запусти калькулятор на Python с окном tkinter в файле calculator.py». Для готового файла используй /launch calculator.py. Поддерживаются Python и самостоятельные скрипты Node.js (.js, .mjs, .cjs).

После записи Novyx проверит синтаксис точки входа и покажет команду. Стрелками выбери No (оставить файл), Yes (запустить) или Show command (команда и рабочая папка). Enter подтверждает выбор. Программа получит права текущего пользователя. Проверь код перед запуском. При ошибке можно запросить исправление. Перед отправкой лога в облачную модель проверь, нет ли в нём секретов.

Первый запуск в отдельной папке — двойной щелчок по playground.cmd. Он создаст подпапку playground и запустит в ней Novyx. Для своего проекта запускай novyxai из рабочей папки проекта. Убедись, что путь в заголовке верный.

Пример: /agent Создай index.html, style.css и app.js для счётчика нажатий. Проверь синтаксис JavaScript.

Можно переключиться на Agent через Tab и написать задачу обычным текстом. Сначала проверь список файлов, затем план и строки изменений. Ответ yes подтверждает текущий шаг, Enter отменяет его. До 20 файлов за группу, каждый не более 16 000 байт. Подпапки создаются во время записи. Сканирование ограничено 150 именами и шестью уровнями папок. Полный исходник целевого файла дополняется фрагментами зависимостей. За каждый запрос к облачной модели возможна оплата. При проверке плана убедись, что в исходниках нет личных данных и ключей. Фильтры путей не заменяют ручную проверку.

Запуск предложенного теста требует отдельного согласия. Поддерживаются node --check, node --test, npm test и python -m unittest discover. Это выполнение кода с твоими правами, без песочницы. При неудаче можно разрешить одну попытку исправления. Проверь лог перед его отправкой. Отказ не отменяет уже записанные файлы.

- /checkpoints показывает до десяти групп правок. /checkpoints on сохраняет будущие снимки на диск открытым текстом. /checkpoints off удаляет сохранённые снимки после подтверждения. /undo отменяет последнюю группу, если файлы не изменены вручную. Действия внешних программ не отменяются.
- /memory текст заменяет заметки проекта, /memory add текст добавляет одну. До десяти заметок по 500 символов. /memory показывает их, /memory clear удаляет все. Заметки хранятся открытым текстом и передаются модели в задачах Agent. Не указывай секреты.
- /route ID назначает другую модель того же провайдера для коротких задач по простым правилам. /route off отключает выбор. Проверь стоимость сам. Выбор сбрасывается при смене модели.

Для запуска всех локальных тестов из папки Novyx-CLI выполни `npm.cmd test`. Тесты не требуют ключей API или доступа к моделям. Проверки обработки потоковых ответов и файлов можно отдельно запустить через `node response.test.js`.

## Подключение облачных моделей

В Novyx введи /connect. Выбери провайдера стрелками и нажми Enter. Можно сразу ввести /connect gemini или /connect anthropic. Поддерживаются также groq, openrouter, openai, deepseek. Не указывай ключ в команде, сообщении, снимке экрана или исходниках.

Дождись приглашения скрытого ввода. Вставь только однострочный ключ и нажми Enter. Для отмены оставь строку пустой. Программа проверит доступ к каталогу моделей. Это не проверяет баланс или доступ к конкретному чату. Список отфильтрован приблизительно.

Для сохранения между запусками введи yes по запросу. На Windows сохраняется зашифрованный DPAPI файл в ~/.novyxai/keys. Если уже есть ~/.novyx-preview, программа продолжает использовать эту папку для ключей, истории и заметок. Программы с правами твоей учётной записи могут получить доступ к данным. Если шифрование недоступно или выбран Enter, новый ключ останется только в текущем процессе. При этом старый сохранённый ключ останется на диске. Приоритет — текущий сеанс, сохранённый ключ, переменная окружения.

Выбери модель стрелками, номером или по части имени. Подтверди переход на облачную модель через yes. Она может тарифицироваться. При смене модели диалог сбрасывается. После перезапуска Novyx открывает локальную модель. Чтобы вернуться в облако, снова введи /connect и выбери уже заданный ключ.

/models показывает статус. /disconnect удаляет локальную копию после подтверждения. Если ключ задан в родительской оболочке, он снова появится при запуске. Отозвать ключ можно только у провайдера. Тесты каталога без сети — node api.test.js.

Интерфейс работает в той же консоли. Tab в строке сообщения меняет режим Chat, Plan, Code или Debug. Выбор влияет на инструкцию модели. Для изменения файлов по-прежнему требуется /edit. Команда /pick открывает список моделей Ollama. Используй стрелки вверх и вниз и Enter или введи номер. 0 и Enter отменяют выбор.

Если консоль плохо отображает ввод, запусти .\novyxai.cmd --plain. Для проверки логики меню выполни node ui.test.js.

В PowerShell после запуска рядом с названием модели появится знак >. Введи /help и нажми Enter. Для вставки из буфера попробуй Ctrl+V или правую кнопку мыши.

Распакуй архив целиком. На Windows дважды нажми novyxai.cmd. Для запуска из папки проекта открой там PowerShell и введи
`& "C:\путь\к\Novyx-CLI\novyxai.cmd"`.
Рабочая папка печатается сверху. Проверяй её перед записью.

Требуется Node.js 22.18+ с поддержкой запуска TypeScript (проверено на 26.13.1). Дополнительные пакеты не нужны. Для локального режима запусти Ollama с установленной текстовой моделью. Приоритет у qwen3.5:4b. Первый ответ после запуска может занять время.

## Попробуй

1. Напиши «Как работает цикл for в Python? Дай один пример».
2. Введи `/edit hello.py | Напиши программу, которая спрашивает имя и здоровается`. Проверь весь предложенный текст. Для записи введи yes, для отказа нажми Enter.
3. `/read hello.py` показывает содержимое. `/ask hello.py | Объясни каждую строку` передаёт файл модели отдельно от чата.
4. После проверки кода можно выполнить `/run python hello.py`. В Windows используется cmd.exe. Команда работает с твоими правами, без изоляции. Не выполняй непонятные команды.
5. `/undo` отменяет только последнюю запись до выхода, если файл не менялся вручную. Для нового файла это означает удаление.
6. `/help` — справка. `/exit` — выход.

## Данные и ограничения

По умолчанию запросы идут в Ollama на 127.0.0.1:11434. Используй локальную модель для приватного кода. Обычные сообщения не запускают команды. Для работы с файлом явно укажи путь внутри рабочей папки, без кавычек, даже если есть пробелы. /edit предлагает полную замену файла. Только UTF-8 до 16 000 байт, без скрытых путей и ссылок. Фильтры не гарантируют обнаружение секретов.

История хранится в памяти, в запрос включаются последние восемь сообщений. /save после подтверждения сохраняет обычный чат без шифрования в папке настроек, отдельно для каждой папки и модели. /resume заменяет историю сохранённой. /new очищает только память.

Дополнительно реализованы экспериментальные подключения /model groq ID, /model openrouter ID, /model openai ID, /model deepseek ID. Замени ID идентификатором поддерживаемой чат-модели. Нужна соответствующая переменная окружения GROQ_API_KEY, OPENROUTER_API_KEY, OPENAI_API_KEY или DEEPSEEK_API_KEY. Не вставляй ключи в чат или код. Облачный провайдер получает сообщения и выбранные файлы, возможны расходы. При смене модели чат очищается. /models показывает локальные модели и список провайдеров. Для возврата используй /model ollama qwen3.5:4b.

Команда /cost суммирует данные о токенах. /budget 6 задаёт максимум шесть запросов генерации на команду с учётом повторов. /continue начинает новый отсчёт. /budget 6 0.05 добавляет оценочный лимит в долларах, для облачных моделей сначала укажи свои цены через /rate ВХОД ВЫХОД в USD за миллион токенов. Счёт провайдера может отличаться. /budget off отключает лимит.

Команда /parallel 2 включает двух исполнителей для независимых файлов. Допустимо от 1 до 4, по умолчанию 1. /compare ID | вопрос показывает два ответа моделей одного провайдера без записи файлов. Каждый запрос может быть платным.
