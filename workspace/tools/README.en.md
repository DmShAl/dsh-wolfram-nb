# Tools for the calculation folder

Run from the folder root: `tools\<name> ...`. The `.cmd` scripts target a Windows cp866
console (ASCII text only); Python always uses the absolute path
`C:\Tools\Scripts\Python314\python.exe`.

| Tool | Purpose |
|---|---|
| `tools\new-task.cmd <name> [--title "…"] [--language zh|en|ru]` | Create `tasks/<name>/`: `TASK.md`, `report.md`, `code.wl`, `_plots/`, `_work/`. `--title` sets the heading in `TASK.md` and `report.md` (the name by default); `--language` overrides the document language in `.dsh-wolfram/settings.json`. Never touches an existing task. Node comes from the DSH runtime. |
| `tools\build-report.cmd <report.md\|report.tex>` | Build `report.docx` + `report.pdf` next to the source through PDFConv; after a successful build, snapshot the version into `_versions\<YYYY_MM_DD-HH_MM_SS>\`. `--check` — environment only, `--no-overwrite` — keep existing results (exit code 3), `--no-snapshot` — no snapshot, `--keep N` — how many versions to keep. |
| `tools\pdfcheck.cmd <report.pdf>` | Check the PDF: pages, text layer and Cyrillic, images, and layout (nearly blank pages, low fill, images past the margin, possible table continuation); `--pages 1`, `--out _work` — render pages to PNG; `--strict-layout` — exit code 3 on layout warnings. |
| `tools\check-report.cmd <report.pdf>` | Check that `report.docx` is next to the PDF, then run `pdfcheck.cmd` (default `--pages 1`) and pass its exit code through. |
| `tools\extract-md.cmd <file.docx>` | Reverse conversion: DOCX → Markdown + LaTeX. Existing `.md` files are not overwritten without `--force`. |
| `tools\snapshot.cmd <task-dir> [--keep N] [--force]` | Snapshot the task's current version into `_versions\<timestamp>\` by hand (the same as `build-report`): `TASK.md`, `report.md/.tex`, `*.wl`, `report.pdf/.docx`, `_plots/`. A snapshot with identical sources and `_plots` is skipped (whether a PDF/DOCX exists counts, their bytes do not), `--force` creates it anyway, `--keep N` keeps the newest N (default 20). |
| `tools\python.cmd ...` | Start Python 3.14 by absolute path: `tools\python.cmd -c "import sympy; print(sympy.__version__)"` or `tools\python.cmd script.py`. |
| `tools\heavy_tail.wl` | Diagnose heavy tails without a KDE: `Get["tools\\heavy_tail.wl"]`, then `HeavyTailPlot[data]` (log-log survival with binomial confidence bands), `HeavyTailSlope[data, 0.1]`, `HeavyTailLogDensity[data]`. |
| `tools\stable-params.md` | Stable-distribution cheat sheet: Mathematica type1 ↔ scipy S1, the scale of the “Laplace” positive stable distribution, moment formulas and `f_Y(0)`; “build a table before Plot”. |

`build-report`, `pdfcheck`, `check-report` and `python` use the same interpreter
(Python 3.14; an absolute `DSH_PYTHON` can override it). Do not use the `py`/`pyw` launcher
or `python` from PATH: on this machine the `py` launcher runs 3.15 without the scientific
stack.

The Node used for `_versions` snapshots is looked up in this order: `DSH_NODE` (absolute),
the Node shipped with the installed DSH (`DSH_RUNTIME`, `DSH_NODE_EXECUTABLE`,
`DSH_INSTALL_DIR`), `node` on PATH, and finally the standard `Program Files`/`LocalAppData`
directories. When Node is missing, `build-report` still builds PDF/DOCX but warns and skips
the snapshot; `snapshot.cmd` exits with an error and asks for `DSH_NODE`.
