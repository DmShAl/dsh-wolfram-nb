# AGENTS.md — calculation folder

This folder is a DSH workspace for calculations in Mathematica. It is copied from
`dsh-wolfram-nb\workspace`; the plugin (`dsh-wolfram-nb`) and the report build (`dsh-pdfconv`)
are independent, and only tasks, data and reports live here.

This file is self-contained: every rule for Mathematica, figures and reports is collected
here, so no global `~\.dsh\AGENTS.md` is needed. If a task directory carries its own
`AGENTS.md` or `CLAUDE.md`, that file takes precedence over these rules.

## Document language

`.dsh-wolfram/settings.json` records this folder's `docLanguage` (`zh`, `en` or `ru`).
Write `TASK.md`, `report.md`, figure captions and `NOTES.md` entries in that language.
Change it in **Settings → Wolfram notebook → Document language**; rerun Init Math to
relocalize the template documents you have not edited.

## Start of a session

- Work in the current directory or in the directory the user names. `tasks\` is not
  required: a task may live anywhere. When there are many tasks, `tasks\` is only a
  convenient hub.
- If a task is named, read its `TASK.md` (when present) and continue from it.
- Read `NOTES.md`, the short log of what earlier sessions did.
- **Confirm readiness.** When the folder has `AGENTS.md` and `tools\`, call
  `wolfram_ready` and, in the first reply, state briefly that the environment is ready:
  how many components were found, whether a git repository exists, and that work can
  start. If something is missing, name what is missing and suggest `/initmath`. Do the
  same in the turn right after the Init Math button has prepared the folder.
- One task per directory; do not mix several tasks in one directory.

## Directory layout

| Directory | Purpose |
|---|---|
| `tasks\` | (optional) task hub: `tasks\<task>\` — `TASK.md`, `code.wl`, `report.md`, `_data\`, `_work\`, `_plots\` |
| `tools\` | scripts: `new-task.cmd`, `build-report.cmd`, `pdfcheck.cmd`, `check-report.cmd`, `extract-md.cmd`, `python.cmd`, templates (see `tools\README.md`) |
| `data\` | shared input data |
| `wolfram-plots\` | session figures (not committed to git) |
| `wolfram-notebooks\` | `.nb` files, only with `exportNotebook: true` |
| `.dsh-wolfram\` | support files: `settings.json`, `latest.json`, `tmp/` (scratch files and `last-console.log`), `jobs/<id>.log`, `batch/`, saved state |

## Tools

| Tool | Purpose |
|---|---|
| `wolfram_eval` | persistent kernel: calculations and several cells in a row; an overlong console is truncated, the full text is in `.dsh-wolfram/tmp/last-console.log` or `fullConsole: true` |
| `wolfram_alpha` | Wolfram\|Alpha, step-by-step answers |
| `wolfram_job` | long background calculations (submit/status/result/cancel/log/list; 30 minutes by default); `result` with `wait` blocks until the job finishes, `full: true` returns the whole console; the complete log is always in `.dsh-wolfram/jobs/<id>.log`, read it with `action="log"` |
| `wolfram_batch` | run independent calculations in parallel kernels (`maxParallel`); each element's log is in `.dsh-wolfram/batch/` |
| `wolfram_verify` | check results: identity/ode/integral/antiderivative, status |
| `wolfram_render` | write a figure to a file: PNG/SVG/PDF/JPG, MaTeX loaded automatically |
| `wolfram_state` | kernel state: status/symbols/save/load/clear |
| `wolfram_notebook` | `.nb` files in the panel: open/reset/status |
| `pdfconv_convert` | `.md`/`.tex` → `pdf`+`docx`, `.docx` → `md`; existing files are not overwritten without `overwrite: true` |
| `pdfconv_check` | PDFConv environment: Pandoc, MiKTeX, LaTeX packages, fonts, a trial build |
| `wolfram_ready` | whether the folder is ready: `AGENTS.md`/`tools`, components, git |
| `wolfram_check` | static check before running code (CodeInspector): syntax and suspicious constructs, without evaluating; in script mode it hides `SuspiciousSessionSymbol`/`NonASCIICharacter` noise, `strict: true` shows everything |
| `wolfram_help` | symbols: help text, `ArgumentsPattern`, options with defaults — no need to guess names |
| `wolfram_doc` | the “Details” section of the local help page — offline, no network |
| `tools\python.cmd` | Python 3.14 by absolute path: `-c "..."` or a script; never `py`/PATH |
| `tools\check-report.cmd` | check that `report.pdf` + `report.docx` are in place, then run `pdfcheck.cmd` |

## Environment

- Kernel: `C:\Program Files\Wolfram Research\Wolfram\15.0\math.exe`.
- MaTeX 1.7.10 is configured for MiKTeX (`C:\Program Files\MiKTeX`); `wolfram_render`
  loads it automatically when `MaTeX[...]` is present. The first render takes about
  60 seconds.
- Physics packages live in `%APPDATA%\Wolfram\Applications`: FeynCalc (+FeynArts), xAct,
  Package-X, SciDraw; distributions are in `D:\Distr\LLM\HarnessLLM\WolframPackages`.
- PDFConv: `D:\Projects\PDFConv` (`src\convert.py`); `pdfconv_check` checks the environment.
- Python — **use 3.14 at its absolute path only**: `C:\Tools\Scripts\Python314\python.exe`
  (numpy, pandas, scipy, statsmodels, matplotlib, pymupdf, mpmath, sympy) — through
  `ExternalEvaluate`, `tools\python.cmd` or a direct call. On this machine the `py`
  launcher runs 3.15 without the scientific stack, so do not start via `py`/`pyw`/`python`
  on PATH; the same path is hard-coded in the `tools\*.cmd` files.
- R 4.5.3: `C:\Tools\R\R-4.5.3` (on `PATH`), RLink via `Needs["RLink`"]`; `InstallR[]`.

## Working rules

- Put `Needs[...]` in a separate cell from the code, otherwise the symbols land in the
  `Global`` context.
- **UTF-8 is the default encoding.** Every kernel (session, task, batch, verify) starts
  with `$CharacterEncoding = "UTF-8"`, so `Get["code.wl"]` reads UTF-8 without a BOM and
  Cyrillic in `Print` stays readable; captions produced by `wolfram_job` stay readable too.
  `Block[{$CharacterEncoding = "UTF-8"}, ...]` and re-saving files with a BOM are no
  longer needed. If a task needs another encoding, set the environment variable
  `DSH_WOLFRAM_CHARACTER_ENCODING` before starting DSH.
- Long calculations — `wolfram_job` (30 minutes); independent calculations — `wolfram_batch`.
  A task's full console is available through `wolfram_job action="log"` and
  `.dsh-wolfram/jobs/<id>.log`.
- After `Integrate`/`Solve`/`DSolve`, verify the result with `wolfram_verify`; never pass
  a numerical check off as a proof.
- Before pausing, save intermediate definitions with `wolfram_state save`.
- Save figures to files (`wolfram_render`): final figures go to the task's `_plots\`,
  drafts to `_work\`; inspect them with `read_image`, do not dump a bare `Graphics` into
  the panel.
- `Needs`/MaTeX — use a separate cell; SciDraw does not apply ranges headless — for
  publication-quality figures use `Plot` + MaTeX.
- FeynCalc + FeynArts: `$FAPatch = False; $LoadFeynArts = True; Needs["FeynCalc`"]`.

## Heavy tails and stable distributions

- Do not run a KDE on raw heavy-tail data: the kernel smears the tail, so the figure is
  either distorted or flat. Load `Get["tools\\heavy_tail.wl"]` and use
  `HeavyTailPlot[data]` (log-log survival with confidence bands), `HeavyTailSlope[data, 0.1]`
  and `HeavyTailLogDensity[data]`; use a histogram or the exact density for the central part.
- Mathematica and scipy parameterize stable distributions differently (scale/location).
  The full cheat sheet is in `tools\stable-params.md`; do not mix formulas and simulations
  without calibration, and state the parameterization in the report.
- `NIntegrate` over `PDF[StableDistribution[...]]` inside `Plot` can take minutes. Build a
  table/interpolation on a grid first, then plot; use `wolfram_job` with the full log for
  long runs.
- If `pdfcheck` reports `possible table continuation`, start the table on a new page
  (`\newpage`) or shrink it (`\small`); delete empty appendices.

## One task = one directory

One task per directory, anywhere. The task root holds `TASK.md`, `code.wl` (the
reproducible Wolfram Language source for every number and figure) and the results
(`report.md`, `report.docx`, `report.pdf`); the support directories are `_data\` (input
data, read-only), `_work\` (scratch files, deletable) and `_plots\` (final figures).

The scaffold is one command: `tools\new-task.cmd <name> [--title "human readable title"]`
— it creates `TASK.md`, `report.md`, `code.wl`, `_plots\` and `_work\`. `--title` sets the
heading in `TASK.md` and `report.md`; the command never touches an existing task. The
wrapper takes Node from the DSH runtime; system Node is not required.

## Maths task checklist

Working order (details in the sections below and in `tools\README.md`):

1. `TASK.md` — problem statement and assumptions; `code.wl` — the complete solution.
2. `wolfram_check path="code.wl"` — syntax and suspicious constructs before running.
3. Run: `wolfram_eval` (quick steps) or `wolfram_job` (long runs); the full log is in
   `.dsh-wolfram/jobs/<id>.log`.
4. `wolfram_verify` — identity/ODE/integral for key formulas.
5. Independent check in Python: `tools\python.cmd -c "…"` with `mpmath`/`sympy`/`scipy`
   (or Monte Carlo) — the result must not just agree with itself.
6. Figures — `Export` to the task's `_plots\` (or `wolfram_render`); captions use the
   same language as the report body.
7. `report.md` — text, formulas, figures (`![caption](_plots/fig1.png){width=90%}`).
8. `tools\build-report.cmd <report.md>` → `report.pdf` + `report.docx`.
9. `tools\check-report.cmd <report.pdf>` — PDF+DOCX in place, then `pdfcheck` (pages,
   Cyrillic, images).
10. Update `TASK.md`/`NOTES.md`, then `git commit` (or `/mathsave "…"`).

## Reports: Markdown + LaTeX → DOCX + PDF

1. Body — `report.md` in the task directory. Formulas: inline `$...$`, display `$$...$$`.
   Figures — paths relative to the md file: `_plots\file.png`. Base template —
   `tools\report-template.md`.
2. Build: `pdfconv_convert { "files": ["<directory>/report.md"] }` (plugin `dsh-pdfconv`)
   or `tools\build-report.cmd <path>` (`--check` — environment, `--no-overwrite` —
   keep existing docx/pdf, exit code 3). Direct call:
   `C:\Tools\Scripts\Python314\python.exe D:\Projects\PDFConv\src\convert.py --formats docx,pdf <path>`.
   `report.docx` (formulas as editable Word objects) and `report.pdf` appear next to it.
   Existing results are not overwritten by default — pass `overwrite: true`.
3. Check: `tools\pdfcheck.cmd report.pdf --pages 1,3 --out _work` — pages, amount of text,
   Cyrillic character count, the first lines, and rendered PNG pages (`pdfcheck.cmd`
   switches the console to UTF-8 itself so Cyrillic does not turn into garbage).

Reverse — DOCX to Markdown with formulas: `pdfconv_convert` with `formats: ["md"]` or
`tools\extract-md.cmd [--force] <file.docx>`. Before extracting, convert MathType
formulas to LaTeX with Word's “LaTeX (Cyrillic)” converter.

## Task versions

- After a **successful** `tools\build-report.cmd`, a snapshot appears next to the task:
  `_versions\<YYYY_MM_DD-HH_MM_SS>\` (local time, sorted lexicographically):
  `TASK.md`, `report.md` (or `.tex`), every `*.wl`, `report.pdf`, `report.docx`, `_plots/`.
  `_work/`, `_data/` and `_versions/` itself are not copied.
- The canonical `report.md/.pdf/.docx` and `code.wl` remain the “current” version and keep
  being updated; older versions are never overwritten. A collision within one second gets
  a `-2`, `-3` suffix.
- Keep only the newest **20** snapshots (`--keep N` on `snapshot.cmd`/`build-report.cmd`,
  environment variable `DSH_SNAPSHOT_KEEP`); older ones are deleted automatically. Other
  directories in `_versions/` are left alone. A snapshot whose source files and `_plots/`
  are identical is not created (`snapshot unchanged`; the presence of `report.pdf`/`.docx`
  counts, but not their bytes, because PDFConv rebuilds them on every run); `--force` on
  `snapshot.cmd` creates it anyway.
- `*.latex.log` is a build artifact, hence in `.gitignore`; `_versions/` in tasks is also
  ignored (`tasks/**/_versions/`) as a local archive. To commit versions, remove that line
  from `.gitignore`.
- Snapshot before changing code or text and before the next build: `tools\snapshot.cmd <task-dir>`.
- Turn off the automatic snapshot of one build: `tools\build-report.cmd --no-snapshot <report.md>`.
- `pdfconv_convert` does no versioning; versions come only from `build-report` or `snapshot.cmd`.
- The Node used for `_versions` snapshots comes from the installed DSH (`DSH_RUNTIME` /
  `DSH_NODE_EXECUTABLE` / `DSH_INSTALL_DIR`), then `DSH_NODE`/PATH; system Node is not
  required.

## Memory between sessions

- `NOTES.md` — a log: one line per task/phase, no details.
- `TASK.md` in the task directory — problem statement, working process, decisions, what is left.
- At the end of a session/phase: write the summary into `TASK.md`; one line into `NOTES.md`.

## Git

- `/initmath` creates a local repository in the folder and makes the first commit; when
  `git-lfs` is installed it enables LFS for `*.pdf`, `*.docx`, `*.png`, `*.jpg`, `*.xlsx`,
  `*.svg`, `*.zip` immediately. Record the current state with `/mathsave "what was done"`
  (or a plain `git commit`); inspect it with `git log --oneline`.
- Commit `TASK.md`, `code.wl`, `report.md`, `report.docx/pdf`, `_plots\`, `tools\`, `NOTES.md`.
- Binary results (`*.pdf`, `*.docx`, `*.png`, `*.jpg`, `*.xlsx`) go to Git LFS
  (`.gitattributes`); pushing to GitHub gives about 1 GB of LFS storage and monthly traffic.
- Do not commit: `_work\`, `wolfram-notebooks\`, `wolfram-plots\`, `.dsh-wolfram\` — they
  are in `.gitignore`.

## Environment check

```wl
Needs["MaTeX`"];
MaTeX["x^2"]                     (* Graphics *)
Plot[Sin[x], {x, 0, 2 Pi}]       (* figure *)
```

A quick plugin test: `wolfram_eval` on `1+1` → `2`, then `wolfram_notebook action="status"`.
