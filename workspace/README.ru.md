# Рабочий каталог расчётов

Стартовый каталог сессии расчётов DSH с плагинами `dsh-wolfram-nb` и `dsh-pdfconv`.
Скопируйте его в новое место и начинайте работу там — расчётам не место внутри
репозитория плагина:

```
robocopy D:\Projects\LLM\Hardness\dsh-wolfram-nb\workspace D:\Projects\MyTask /E
```

`AGENTS.md` в этом каталоге сессия читает автоматически, `tools\` — скрипты сборки и
проверки, `tasks\` — место для задач (необязательно: одна задача — один каталог, где угодно).

## Содержимое

| Путь | Назначение |
|---|---|
| `AGENTS.md` | инструкции сессии: расчёты, отчёты, память |
| `NOTES.md` | журнал между сессиями (одна строка на задачу/этап) |
| `tools\new-task.cmd` | каркас задачи: `TASK.md`, `code.wl`, `_plots/`, `_work/` |
| `tools\build-report.cmd` | Markdown/LaTeX → DOCX + PDF (`--check`, `--no-overwrite`, `--no-snapshot`); после успешной сборки версия снимается в `_versions/` |
| `tools\snapshot.cmd` | вручную снять снимок версии задачи в `_versions/<timestamp>/` |
| `tools\check-report.cmd` | PDF+DOCX на месте → `pdfcheck` (страницы рендерятся в `_work/`) |
| `tools\python.cmd` | Python 3.14 по абсолютному пути (numpy/scipy/sympy/mpmath) |
| `tools\pdfcheck.cmd` | проверка готового PDF: страницы, текстовый слой, кириллица, рендер |
| `tools\extract-md.cmd` | DOCX → Markdown с формулами LaTeX |
| `tools\task-template.md`, `report-template.md` | шаблоны |
| `tasks\` | задачи: `tasks/<имя>/` с `TASK.md`, `code.wl`, `report.md/docx/pdf` |
| `data\` | общие входные данные |
| `wolfram-plots\`, `wolfram-notebooks\` | артефакты сессии (не коммитятся в git) |

Готовые примеры задач есть в репозитории плагина в `..\examples\` (воронка, Лоренц, ODE).

## Быстрый старт

```powershell
tools\new-task.cmd my-task --title "Демонстрационная задача"   # каркас: TASK.md, report.md, code.wl
# ... считайте инструментами wolfram_* ...
# отчёт -> tools\build-report.cmd (успешная сборка снимает версию в _versions/, отключается --no-snapshot)
# проверка -> tools\check-report.cmd report.pdf
```

Язык документов каталога записан в `.dsh-wolfram/settings.json`; см. `AGENTS.md` и
страницу настроек плагина.
