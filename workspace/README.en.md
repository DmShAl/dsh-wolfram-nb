# Calculation workspace

The starting directory for a DSH calculation session with the `dsh-wolfram-nb` and
`dsh-pdfconv` plugins. Copy it to a new location and start work there — calculations do not
belong inside the plugin repository:

```
robocopy D:\Projects\LLM\Hardness\dsh-wolfram-nb\workspace D:\Projects\MyTask /E
```

The `AGENTS.md` in this directory is read by the session automatically, `tools\` holds the
build and check scripts, and `tasks\` is where tasks live (optional: one task per directory,
anywhere).

## Contents

| Path | Purpose |
|---|---|
| `AGENTS.md` | session instructions: calculations, reports, memory |
| `NOTES.md` | log between sessions (one line per task/phase) |
| `tools\new-task.cmd` | task scaffold: `TASK.md`, `code.wl`, `_plots/`, `_work/` |
| `tools\build-report.cmd` | Markdown/LaTeX → DOCX + PDF (`--check`, `--no-overwrite`, `--no-snapshot`); a successful build snapshots the version into `_versions/` |
| `tools\snapshot.cmd` | snapshot the task version into `_versions/<timestamp>/` by hand |
| `tools\check-report.cmd` | PDF+DOCX in place → `pdfcheck` (pages rendered into `_work/`) |
| `tools\python.cmd` | Python 3.14 by absolute path (numpy/scipy/sympy/mpmath) |
| `tools\pdfcheck.cmd` | check the finished PDF: pages, text layer, Cyrillic, rendering |
| `tools\extract-md.cmd` | DOCX → Markdown with LaTeX formulas |
| `tools\task-template.md`, `report-template.md` | templates |
| `tasks\` | tasks: `tasks/<name>/` with `TASK.md`, `code.wl`, `report.md/docx/pdf` |
| `data\` | shared input data |
| `wolfram-plots\`, `wolfram-notebooks\` | session artifacts (not committed to git) |

Ready-made example tasks live in the plugin repository under `..\examples\` (funnel,
Lorentz, ODE).

## Quick start

```powershell
tools\new-task.cmd my-task --title "Demo task"   # scaffold: TASK.md, report.md, code.wl
# ... compute with the wolfram_* tools ...
# report -> tools\build-report.cmd (a successful build snapshots into _versions/, disable with --no-snapshot)
# check  -> tools\check-report.cmd report.pdf
```

The document language of the folder is recorded in `.dsh-wolfram/settings.json`; see
`AGENTS.md` and the plugin's settings page.
