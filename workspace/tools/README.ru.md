# Инструменты каталога расчётов

Запуск из корня каталога: `tools\<имя> ...`. Скрипты `.cmd` рассчитаны на консоль Windows
cp866 (только ASCII); Python всегда вызывается по абсолютному пути
`C:\Tools\Scripts\Python314\python.exe`.

| Инструмент | Назначение |
|---|---|
| `tools\new-task.cmd <имя> [--title "…"] [--language zh|en|ru]` | Создать `tasks/<имя>/`: `TASK.md`, `report.md`, `code.wl`, `_plots/`, `_work/`. `--title` задаёт заголовок в `TASK.md` и `report.md` (по умолчанию — имя); `--language` переопределяет язык документов из `.dsh-wolfram/settings.json`. Существующую задачу не трогает. Node берётся из runtime DSH. |
| `tools\build-report.cmd <report.md\|report.tex>` | Собрать `report.docx` + `report.pdf` рядом с исходником через PDFConv; после успешной сборки снять версию в `_versions\<YYYY_MM_DD-HH_MM_SS>\`. `--check` — только окружение, `--no-overwrite` — не заменять готовые результаты (код 3), `--no-snapshot` — без снимка, `--keep N` — сколько версий хранить. |
| `tools\pdfcheck.cmd <report.pdf>` | Проверить PDF: страницы, текстовый слой и кириллицу, изображения и вёрстку (почти пустые страницы, низкое заполнение, картинки за полями, возможный разрыв таблицы); `--pages 1`, `--out _work` — рендер страниц в PNG; `--strict-layout` — код 3 при предупреждениях вёрстки. |
| `tools\check-report.cmd <report.pdf>` | Проверить, что рядом есть `report.docx`, затем вызвать `pdfcheck.cmd` (по умолчанию `--pages 1`) и передать его код возврата. |
| `tools\extract-md.cmd <file.docx>` | Обратное преобразование: DOCX → Markdown + LaTeX. Существующие `.md` не перезаписываются без `--force`. |
| `tools\snapshot.cmd <task-dir> [--keep N] [--force]` | Вручную снять текущую версию задачи в `_versions\<timestamp>\` (то же, что делает `build-report`): `TASK.md`, `report.md/.tex`, `*.wl`, `report.pdf/.docx`, `_plots/`. Снимок с полностью совпадающими исходниками и `_plots` пропускается (наличие PDF/DOCX учитывается, их байты — нет), `--force` создаёт его принудительно, `--keep N` оставляет последние N (по умолчанию 20). |
| `tools\python.cmd ...` | Запустить Python 3.14 по абсолютному пути: `tools\python.cmd -c "import sympy; print(sympy.__version__)"` или `tools\python.cmd script.py`. |
| `tools\heavy_tail.wl` | Диагностика тяжёлых хвостов без KDE: `Get["tools\\heavy_tail.wl"]`, затем `HeavyTailPlot[data]` (log-log survival с биномиальными доверительными полосами), `HeavyTailSlope[data, 0.1]`, `HeavyTailLogDensity[data]`. |
| `tools\stable-params.md` | Шпаргалка по устойчивым распределениям: Mathematica type1 ↔ scipy S1, масштаб «лапласовского» положительно устойчивого распределения, формулы моментов и `f_Y(0)`; «сначала таблица, потом Plot». |

`build-report`, `pdfcheck`, `check-report` и `python` используют один интерпретатор
(Python 3.14; абсолютный `DSH_PYTHON` может его переопределить). Не используйте пусковой
`py`/`pyw` и `python` из PATH: на этой машине `py` запускает 3.15 без научного стека.

Node для снимков `_versions` ищется в таком порядке: `DSH_NODE` (абсолютный путь), Node из
установленного DSH (`DSH_RUNTIME`, `DSH_NODE_EXECUTABLE`, `DSH_INSTALL_DIR`), `node` в
PATH и, наконец, стандартные каталоги `Program Files`/`LocalAppData`. Если Node не найден,
`build-report` всё равно соберёт PDF/DOCX, но предупредит и не сделает снимок;
`snapshot.cmd` завершится с ошибкой и попросит задать `DSH_NODE`.
