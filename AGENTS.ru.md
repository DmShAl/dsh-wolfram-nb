# AGENTS.md — окружение этой машины

Инструкция для будущих сессий в этом рабочем каталоге (`D:\Projects\LLM\Hardness\dsh-wolfram-nb`).
Проверено 15.11.2026 на Windows, DSH 0.2.2-rc.2, Mathematica 15.0.

## DSH

- Профиль: `desktop`, `DSH_HOME=C:\Users\shepe\.dsh`.
- CLI: `C:\Tools\DSH\resources\runtime\cli\bin\dsh.cmd`.
- Плагин `dsh-wolfram-nb` **1.16.19** установлен в профиль
  (зависимость + запись в `dsh.profile.bundles`).
- Сборка/установка из репозитория: `build-tgz.bat` → tgz, `build-tgz.bat install` →
  `dsh plugin remove` + `add file:<tgz>` (сначала удаление: pnpm иначе оставляет файлы
  прежней сборки с тем же номером версии). Подробности в `INSTALL.ru.md`.
- Тесты: `npm test` (node --test, живое ядро, 96 тестов, часть пропускается без документации или Python-пакетов, ~3–5 мин); приёмка установленной
  сборки — `node scripts/smoke.mjs` (14 шагов, ~12 с). `npm.cmd` доступен
  (`C:\Program Files\nodejs`), Node v24.21.0.
- Ядра стартуют в UTF-8 (`bridge.wl`, переопределяется `DSH_WOLFRAM_CHARACTER_ENCODING`).
- Документация: [README.md](README.md) — китайский (основной), [README.ru.md](README.ru.md) —
  русский, [README.en.md](README.en.md) — английский; установка — [INSTALL.md](INSTALL.md) /
  [INSTALL.ru.md](INSTALL.ru.md), выпуск версий — [RELEASING.md](RELEASING.md) /
  [RELEASING.ru.md](RELEASING.ru.md). Язык интерфейса плагина берётся из настроек DSH
  (словари `en`/`ru`/`zh` в `client.js`, метаданные в `locale/*.json`); у страницы
  настроек есть собственный пункт языка (ключ `uiLanguage`: `auto` — как в DSH, либо
  фиксированный `zh`/`en`/`ru`, только для этой страницы). Язык документов — отдельный
  ключ `docLanguage` (`zh`/`en`/`ru`): он определяет, какие документы из `workspace/`
  копирует `/initmath`, и записывается в `.dsh-wolfram/settings.json` каталога расчётов;
  `tools/new-task.mjs` читает его оттуда. Английские и русские шаблоны лежат рядом с
  китайскими (`AGENTS.en.md`, `AGENTS.ru.md` и т. д.), `scaffold.js` копирует выбранный
  под каноническим именем.

## Mathematica

- Ядро: `C:\Program Files\Wolfram Research\Wolfram\15.0\math.exe`.
- Документация: per-user, `%LOCALAPPDATA%\Programs\Common\Wolfram Research\Documentation.en-us\15.0`.
- Пакеты ставятся копированием в `%APPDATA%\Wolfram\Applications` (`PacletInstall`
  из каталога/файла виснет — не использовать).
- **MaTeX 1.7.10** установлен, настроен на MiKTeX:
  `pdfLaTeX = C:/Program Files/MiKTeX/miktex/bin/x64/pdflatex.exe`,
  `Ghostscript = C:/Program Files/MiKTeX/miktex/bin/x64/mgs.exe`.
  Первый рендер MaTeX компилирует шаблон ~60 с, дальше кэш.
- LaTeX: MiKTeX в `C:\Program Files\MiKTeX` (xelatex/pdflatex/pdftocairo/pdfinfo есть);
  `pandoc` — `C:\Tools\pandoc\pandoc.exe`.

## Пакеты для физики (установлены)

`C:\Users\shepe\AppData\Roaming\Wolfram\Applications`:

| Пакет | Проверка |
|---|---|
| FeynCalc 10.2.1 (+ FeynArts 3.12 внутри `FeynCalc\FeynArts`) | `TR[GA[mu].GA[nu]]` → `4 Pair`; `CreateTopologies[0,2->2]` → 4 |
| FeynArts 3.12 (отдельно) | `Length[CreateTopologies[0, 2 -> 2]]` → 4 |
| xAct 1.3.0 | `DefManifold`/`DefMetric` → `MetricQ[g]` = True |
| Package-X 2.1.1 (paclet `X`, fork mule-tools) | `LoopRefine[LoopIntegrate[1,k,{k,M}]]` → `M^2 + M^2(Eps^-1 + Log[Mu^2/M^2])` |
| SciDraw 0.0.8 + MathObject, CustomTicks, InheritOptions, NamedColors, BlockOptions, Profile, StyleOptions | `Figure[FigGraphics[...]]` → `Graphics` |

- Загрузка FeynCalc вместе с FeynArts: `$FAPatch = False; $LoadFeynArts = True; Needs["FeynCalc`"]`
  (проверка `FAPatch` виснет >180 с).
- SciDraw в headless-режиме не применяет диапазоны при `Export`/`Rasterize` — для
  публикационных рисунков использовать `Plot` + MaTeX.
- Исходный дистрибутив пакетов: `D:\Distr\LLM\HarnessLLM\WolframPackages`
  (291 МБ: пакеты + `archives/` + `readme.txt`).

## Python и R

- Python — **только 3.14 по абсолютному пути**: `C:\Tools\Scripts\Python314\python.exe`.
  На машине есть и вторая установка 3.15 без научного стека; лаунчер `py` теперь указывает
  на неё, поэтому запуск через `py`/`pyw`/`python` из PATH в этом репозитории не используется —
  только полный путь. Научные пакеты: numpy 2.4.6, pandas 3.0.3, scipy 1.18.1,
  statsmodels 0.15.0, matplotlib 3.11.2, formulaic 1.2.2, mpmath 1.3.0, sympy 1.14.0.
  Также установлены pyarrow 24.0.0, pymupdf 1.28.2, pypdf 6.19.0, python-docx 1.2.0,
  pyzmq 27.3.0 и другие пакеты; полный список —
  `C:\Tools\Scripts\Python314\python.exe -m pip list`.
  Мост: `ExternalEvaluate[{"Python", "C:/Tools/Scripts/Python314/python.exe"}, "..."]`.
- R 4.5.3 установлен в `C:\Tools\R\R-4.5.3`; пользователь подтвердил, что RLink работает.
  При необходимости проверь, что активная Mathematica/RLink использует именно эту установку.

## Плагин: особенности

- `Needs[...]` — в отдельной ячейке; MaTeX в `wolfram_render` грузится отдельной
  ячейкой до парсинга выражения.
- `wolfram_state clear` чистит только Global-имена без `$`.
- `wolfram_verify identity` сначала пробует `Simplify[lhs-rhs, assumptions]`.
- `wolfram_job` публикует графику в панель; `wolfram_batch` — параллельные ядра.
- `index.js` экспортирует `Config` (`@deepseek-ai/schemastery`), все поля объявлены
  `.volatile()`, пространство имён — id строки из patch `wolfram-notebook`; страница настроек
  регистрируется в `settings.section` (id `dsh-wolfram-nb`, значок — `settings.section.icon`),
  отдельного входа на странице плагина больше нет.
- **Пакет схемы берётся из установки Host**: при установке связанным каталогом в репозитории нет
  `node_modules`, и разрешение по realpath не работает, поэтому `loadSchemaPackage()` ищет его
  вверх от `argv[1]`, `resources/app/dsh` рядом с исполняемым файлом, `DSH_INSTALL_DIR` /
  `DSH_RUNTIME` и cwd. Если ничего не найдено, `Config` равен `undefined`, страница сообщает об
  отсутствии формы, а инструменты и `npm test` работают как обычно.
- И карточка, и chip читают клиентский `configForms`: без этой службы карточки нет,
  chip остаётся видимым.
- Пример отчёта: `workspace/tools/report-template.md` (LaTeX, формулы, рисунки; готовый отчёт — в задаче).

## Структура репозитория

- `index.js`, `bridge.wl`, `client.js`, `kernel-discovery.js`, `scaffold.js`, `test/`, `scripts/` —
  код плагина.
- `workspace/` — стартовый каталог для расчётных сессий: `AGENTS.md` (инструкции сессии,
  самодостаточные: инструменты, Mathematica, рисунки, отчёты — глобальный `~\.dsh\AGENTS.md`
  для расчётов не нужен),
  `tools/` (`new-task.mjs`, `build-report.cmd`, `pdfcheck.cmd`, `check-report.cmd`,
  `extract-md.cmd`, `python.cmd`, `snapshot.cmd`, `version-snapshot.mjs`, шаблоны;
  краткая таблица — `tools/README.md`),
  `NOTES.md`, `gitignore` (шаблон `.gitignore`; npm не пропускает файл с точкой в имени,
  `scaffold.js` переименовывает его при копировании). Его копируют в новое место и работают
  там — расчёты в самом репозитории не ведём, чтобы не смешивать код и результаты.
- `scaffold.js` + `InitMath.cmd` + команда `/initmath` — подготовка такой папки одной командой;
  папку внутри репозитория `scaffold.js` отклоняет.
- `examples/` в репозитории нет: он содержит только код, тесты и шаблон; готовые
  демонстрационные задачи вынесены в приватный архив рядом с репозиторием.
- В npm-пакет (`files` в `package.json`) входят `workspace/` и `scaffold.js` (нужны `/initmath`
  в установленной копии); демонстрационные задачи в пакет не входят.
- `D:\Projects\LLM\Hardness\dsh-wolfram-nb_Priv\notes\` — приватные заметки (LEDGER, журналы
  сессий). Живут рядом с репозиторием и внутрь не переносятся: публичный checkout не должен
  получить их случайно.
