# AGENTS.md — каталог расчётов

Этот каталог — рабочее пространство DSH для расчётов в Mathematica. Он скопирован из
`dsh-wolfram-nb\workspace`; плагин (`dsh-wolfram-nb`) и сборка отчётов (`dsh-pdfconv`)
независимы, здесь лежат только задачи, данные и отчёты.

Файл самодостаточен: все правила для Mathematica, графики и отчётов собраны здесь, поэтому
глобальный `~\.dsh\AGENTS.md` не нужен. Если в каталоге задачи есть свой `AGENTS.md` или
`CLAUDE.md`, он имеет приоритет над этими правилами.

## Язык документов

В `.dsh-wolfram/settings.json` записан `docLanguage` этого каталога (`zh`, `en` или `ru`).
Пишите `TASK.md`, `report.md`, подписи к рисункам и строки `NOTES.md` на этом языке.
Сменить его можно в **Настройки → Ноутбук Wolfram → Язык документов**; после смены
запустите Init Math, чтобы переписать неотредактированные шаблонные документы.

## Начало сессии

- Работайте в текущем каталоге или в каталоге, который назвал пользователь. `tasks\` не
  обязателен: задача может лежать где угодно. Когда задач много, `tasks\` — лишь удобный
  центр сбора.
- Если задачу назвали — прочитайте её `TASK.md` (если он есть) и продолжайте с него.
- Прочитайте `NOTES.md` — краткий журнал: что делали прошлые сессии.
- **Подтвердите готовность.** Если в каталоге есть `AGENTS.md` и `tools\`, вызовите
  `wolfram_ready` и в первом ответе коротко сообщите, что окружение готово: сколько
  компонентов найдено, есть ли репозиторий git и можно ли ставить задачу. Если чего-то
  нет — перечислите недостающее и предложите `/initmath`. То же самое сделайте в ходе
  сразу после того, как папку подготовила кнопка Init Math.
- Одна задача — один каталог; не смешивайте несколько задач в одном каталоге.

## Структура каталога

| Каталог | Назначение |
|---|---|
| `tasks\` | (необязательно) сборник задач: `tasks\<задача>\` — `TASK.md`, `code.wl`, `report.md`, `_data\`, `_work\`, `_plots\` |
| `tools\` | скрипты: `new-task.cmd`, `build-report.cmd`, `pdfcheck.cmd`, `check-report.cmd`, `extract-md.cmd`, `python.cmd`, шаблоны (см. `tools\README.md`) |
| `data\` | общие входные данные |
| `wolfram-plots\` | графики сессии (не коммитятся в git) |
| `wolfram-notebooks\` | `.nb`, только при `exportNotebook: true` |
| `.dsh-wolfram\` | служебные файлы: `settings.json`, `latest.json`, `tmp/` (временные файлы и `last-console.log`), `jobs/<id>.log`, `batch/`, сохранённое состояние |

## Инструменты

| Инструмент | Назначение |
|---|---|
| `wolfram_eval` | постоянное ядро: вычисления и несколько ячеек подряд; слишком длинный console обрезается, полный текст — в `.dsh-wolfram/tmp/last-console.log` или `fullConsole: true` |
| `wolfram_alpha` | Wolfram\|Alpha, пошаговые решения |
| `wolfram_job` | длительные расчёты в фоне (submit/status/result/cancel/log/list; по умолчанию 30 минут); `result` с `wait` ждёт завершения, `full: true` отдаёт весь console; полный лог всегда в `.dsh-wolfram/jobs/<id>.log`, читайте его через `action="log"` |
| `wolfram_batch` | параллельные независимые вычисления в отдельных ядрах (`maxParallel`); лог каждого элемента — в `.dsh-wolfram/batch/` |
| `wolfram_verify` | проверка результатов: identity/ode/integral/antiderivative, status |
| `wolfram_render` | запись графика в файл: PNG/SVG/PDF/JPG, MaTeX загружается автоматически |
| `wolfram_state` | состояние ядра: status/symbols/save/load/clear |
| `wolfram_notebook` | `.nb` в панели: open/reset/status |
| `pdfconv_convert` | `.md`/`.tex` → `pdf`+`docx`, `.docx` → `md`; существующие файлы не перезаписываются без `overwrite: true` |
| `pdfconv_check` | окружение PDFConv: Pandoc, MiKTeX, пакеты LaTeX, шрифты, пробная сборка |
| `wolfram_ready` | готов ли каталог: `AGENTS.md`/`tools`, компоненты, git |
| `wolfram_check` | статическая проверка перед запуском (CodeInspector): синтаксис и подозрительные места, без вычисления; в script-режиме скрывает шум `SuspiciousSessionSymbol`/`NonASCIICharacter`, `strict: true` показывает всё |
| `wolfram_help` | символы: справка, `ArgumentsPattern`, опции со значениями по умолчанию — имена угадывать не нужно |
| `wolfram_doc` | раздел «Details» локальной страницы справки — офлайн, без сети |
| `tools\python.cmd` | Python 3.14 по абсолютному пути: `-c "..."` или скрипт; не `py`/PATH |
| `tools\check-report.cmd` | проверить, что `report.pdf` + `report.docx` на месте, и запустить `pdfcheck.cmd` |

## Окружение

- Ядро: `C:\Program Files\Wolfram Research\Wolfram\15.0\math.exe`.
- MaTeX 1.7.10 настроен на MiKTeX (`C:\Program Files\MiKTeX`); `wolfram_render`
  загружает его автоматически, когда есть `MaTeX[...]`. Первый рендер занимает около
  60 секунд.
- Физические пакеты в `%APPDATA%\Wolfram\Applications`: FeynCalc (+FeynArts), xAct,
  Package-X, SciDraw; дистрибутивы — в `D:\Distr\LLM\HarnessLLM\WolframPackages`.
- PDFConv: `D:\Projects\PDFConv` (`src\convert.py`), окружение проверяет `pdfconv_check`.
- Python — **только 3.14 по абсолютному пути**: `C:\Tools\Scripts\Python314\python.exe`
  (numpy, pandas, scipy, statsmodels, matplotlib, pymupdf, mpmath, sympy) — через
  `ExternalEvaluate`, `tools\python.cmd` или прямой вызов. На этой машине пусковой
  `py` запускает 3.15 без научного стека, поэтому не стартуйте через `py`/`pyw`/`python`
  из PATH; тот же путь жёстко записан в `tools\*.cmd`.
- R 4.5.3: `C:\Tools\R\R-4.5.3` (в `PATH`), RLink через `Needs["RLink`"]`; `InstallR[]`.

## Правила работы

- `Needs[...]` — в отдельной ячейке от кода, иначе символы попадут в контекст `Global``.
- **Кодировка по умолчанию — UTF-8.** Все ядра (сессия, задача, batch, verify) стартуют с
  `$CharacterEncoding = "UTF-8"`, поэтому `Get["code.wl"]` читает UTF-8 без BOM, а кириллица
  в `Print` не ломается; подписи, которые создаёт `wolfram_job`, тоже остаются читаемыми.
  `Block[{$CharacterEncoding = "UTF-8"}, ...]` и пересохранение файлов с BOM больше не
  нужны. Если задаче нужна другая кодировка, задайте переменную окружения
  `DSH_WOLFRAM_CHARACTER_ENCODING` до запуска DSH.
- Долгие вычисления — `wolfram_job` (30 минут); независимые — `wolfram_batch`.
  Полный console задачи доступен через `wolfram_job action="log"` и
  `.dsh-wolfram/jobs/<id>.log`.
- После `Integrate`/`Solve`/`DSolve` проверяйте результат через `wolfram_verify`; не
  выдавайте численную проверку за доказательство.
- Перед паузой сохраняйте промежуточные определения через `wolfram_state save`.
- Графики сохраняйте в файлы (`wolfram_render`): итоговые — в `_plots\` задачи, черновики —
  в `_work\`; смотрите их через `read_image`, не выводите голый `Graphics` в панель.
- `Needs`/MaTeX — отдельной ячейкой; SciDraw в headless не применяет диапазоны — для
  публикационного качества используйте `Plot` + MaTeX.
- FeynCalc + FeynArts: `$FAPatch = False; $LoadFeynArts = True; Needs["FeynCalc`"]`.

## Тяжёлые хвосты и устойчивые распределения

- Не делайте KDE по сырым heavy-tail данным: ядро «размазывает» хвост, и график либо
  искажается, либо становится плоским. Загрузите `Get["tools\\heavy_tail.wl"]` и
  используйте `HeavyTailPlot[data]` (log-log survival с доверительными полосами),
  `HeavyTailSlope[data, 0.1]` и `HeavyTailLogDensity[data]`; для центральной части —
  гистограмма или точная плотность.
- Mathematica и scipy параметризуют устойчивые распределения по-разному (масштаб/сдвиг).
  Полная шпаргалка — в `tools\stable-params.md`; не смешивайте формулы и симуляции без
  калибровки, в отчёте указывайте параметризацию.
- `NIntegrate` по `PDF[StableDistribution[...]]` внутри `Plot` может считаться минутами.
  Сначала постройте таблицу/интерполяцию на сетке, потом рисуйте; для долгих прогонов
  используйте `wolfram_job` с полным логом.
- Если `pdfcheck` сообщает `possible table continuation`, начните таблицу с новой страницы
  (`\newpage`) или уменьшите её (`\small`); пустые приложения лучше удалить.

## Одна задача = один каталог

Одна задача — один каталог, где угодно. В корне задачи: `TASK.md`, `code.wl`
(исходник на Wolfram Language, воспроизводящий все числа и графики) и результаты
(`report.md`, `report.docx`, `report.pdf`); служебные каталоги — `_data\` (входные данные,
только чтение), `_work\` (временные файлы, можно удалять) и `_plots\` (итоговые графики).

Каркас создаётся одной командой: `tools\new-task.cmd <имя> [--title "понятный заголовок"]`
— она создаёт `TASK.md`, `report.md`, `code.wl`, `_plots\` и `_work\`. `--title` задаёт
заголовок в `TASK.md` и `report.md`; существующую задачу команда не трогает. Обёртка берёт
Node из runtime DSH; системный Node не нужен.

## Чек-лист математической задачи

Порядок работы (подробности — в разделах ниже и в `tools\README.md`):

1. `TASK.md` — постановка и допущения; `code.wl` — полное решение.
2. `wolfram_check path="code.wl"` — синтаксис и подозрительные места до запуска.
3. Запуск: `wolfram_eval` (быстрые шаги) или `wolfram_job` (долгие); полный лог — в
   `.dsh-wolfram/jobs/<id>.log`.
4. `wolfram_verify` — identity/ODE/integral для ключевых формул.
5. Независимая проверка на Python: `tools\python.cmd -c "…"` с `mpmath`/`sympy`/`scipy`
   (или Monte Carlo) — результат не должен просто совпадать сам с собой.
6. Графики — `Export` в `_plots\` задачи (или `wolfram_render`); подписи на том же языке,
   что и текст отчёта.
7. `report.md` — текст, формулы, графики (`![подпись](_plots/fig1.png){width=90%}`).
8. `tools\build-report.cmd <report.md>` → `report.pdf` + `report.docx`.
9. `tools\check-report.cmd <report.pdf>` — PDF+DOCX на месте, затем `pdfcheck` (страницы,
   кириллица, изображения).
10. Обновите `TASK.md`/`NOTES.md`, затем `git commit` (или `/mathsave "…"`).

## Отчёты: Markdown + LaTeX → DOCX + PDF

1. Текст — `report.md` в каталоге задачи. Формулы: строчные `$...$`, выключные `$$...$$`.
   Графики — пути относительно md: `_plots\file.png`. Базовый шаблон —
   `tools\report-template.md`.
2. Сборка: `pdfconv_convert { "files": ["<каталог>/report.md"] }` (плагин `dsh-pdfconv`)
   или `tools\build-report.cmd <путь>` (`--check` — окружение, `--no-overwrite` —
   не трогать существующие docx/pdf, код возврата 3). Прямой вызов:
   `C:\Tools\Scripts\Python314\python.exe D:\Projects\PDFConv\src\convert.py --formats docx,pdf <путь>`.
   Рядом появляются `report.docx` (формулы — редактируемые объекты Word) и `report.pdf`.
   Существующие результаты по умолчанию не перезаписываются — нужен `overwrite: true`.
3. Проверка: `tools\pdfcheck.cmd report.pdf --pages 1,3 --out _work` — страницы, объём
   текста, число кириллических символов, первые строки и рендер страниц в PNG
   (`pdfcheck.cmd` сам переключает консоль в UTF-8, чтобы кириллица не превращалась в
   мусор).

Обратно — из DOCX в Markdown с формулами: `pdfconv_convert` с `formats: ["md"]` или
`tools\extract-md.cmd [--force] <файл.docx>`. Перед извлечением переведите формулы
MathType в LaTeX конвертером Word «LaTeX (Cyrillic)».

## Версии задачи

- После **успешного** `tools\build-report.cmd` рядом с задачей появляется снимок
  `_versions\<YYYY_MM_DD-HH_MM_SS>\` (локальное время, сортировка лексикографическая):
  `TASK.md`, `report.md` (или `.tex`), все `*.wl`, `report.pdf`, `report.docx`, `_plots/`.
  `_work/`, `_data/` и сам `_versions/` не копируются.
- Канонические `report.md/.pdf/.docx` и `code.wl` остаются «текущей» версией и обновляются
  как обычно; старые версии не перезаписываются. Конфликт в одну секунду — суффикс `-2`, `-3`.
- Хранятся только последние **20** снимков (`--keep N` у `snapshot.cmd`/`build-report.cmd`,
  переменная окружения `DSH_SNAPSHOT_KEEP`), более ранние удаляются автоматически; прочие
  каталоги в `_versions/` не трогаются. Снимок с полностью совпадающими исходниками и
  `_plots/` не создаётся (`snapshot unchanged`; наличие `report.pdf`/`.docx` учитывается,
  но их байты — нет, PDFConv пересобирает их при каждом запуске); `--force` у
  `snapshot.cmd` создаёт его принудительно.
- `*.latex.log` — артефакт сборки, поэтому в `.gitignore`; `_versions/` в задачах тоже
  игнорируется (`tasks/**/_versions/`) как локальный архив. Если хотите коммитить версии,
  уберите эту строку из `.gitignore`.
- Снимок перед изменением кода/текста и перед следующей сборкой: `tools\snapshot.cmd <каталог-задачи>`.
- Отключить автоматический снимок одной сборки: `tools\build-report.cmd --no-snapshot <report.md>`.
- `pdfconv_convert` не делает версий; версии создают только `build-report` или `snapshot.cmd`.
- Node для снимков `_versions` берётся из установленного DSH (`DSH_RUNTIME` /
  `DSH_NODE_EXECUTABLE` / `DSH_INSTALL_DIR`), затем `DSH_NODE`/PATH; системный Node не нужен.

## Память между сессиями

- `NOTES.md` — журнал: одна строка на задачу/этап, без подробностей.
- `TASK.md` в каталоге задачи — постановка, ход работы, решения, что осталось.
- В конце сессии/этапа: итог — в `TASK.md`; одна строка — в `NOTES.md`.

## Git

- `/initmath` создаёт в каталоге локальный репозиторий и первый коммит; если установлен
  `git-lfs`, сразу включает LFS для `*.pdf`, `*.docx`, `*.png`, `*.jpg`, `*.xlsx`, `*.svg`,
  `*.zip`. Зафиксировать состояние — `/mathsave "что сделано"` (или обычный `git commit`),
  посмотреть — `git log --oneline`.
- Коммитьте `TASK.md`, `code.wl`, `report.md`, `report.docx/pdf`, `_plots\`, `tools\`, `NOTES.md`.
- Бинарные результаты (`*.pdf`, `*.docx`, `*.png`, `*.jpg`, `*.xlsx`) — в Git LFS
  (`.gitattributes`); при пуше в GitHub это около 1 ГБ хранилища и месячного трафика LFS.
- Не коммитьте: `_work\`, `wolfram-notebooks\`, `wolfram-plots\`, `.dsh-wolfram\` — они в
  `.gitignore`.

## Проверка окружения

```wl
Needs["MaTeX`"];
MaTeX["x^2"]                     (* Graphics *)
Plot[Sin[x], {x, 0, 2 Pi}]       (* график *)
```

Быстрая проверка плагина: `wolfram_eval` на `1+1` → `2`, затем `wolfram_notebook action="status"`.
