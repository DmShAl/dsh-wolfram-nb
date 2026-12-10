# <Task name>

## Problem statement

What is known, what must be found or proved, and which constraints apply.

## Files

- `code.wl` — Wolfram Language source: everything that produced the numbers and figures
  in the report, so the results can be reproduced (`Get["...\\code.wl"]`).
- `_data/` — input data (read-only).
- `_work/` — temporary files: notebooks, draft scripts, intermediate images (deletable).
- `_plots/` — final figures referenced by `report.md`.
- `report.md` — the final report; docx/pdf are built next to it.
- `_versions/` — task version snapshots (created by `build-report`/`snapshot.cmd`); the
  canonical file names always hold the “current” version.

## Working process

- Key steps, commands used, packages.

## Decisions and assumptions

- What was chosen and why; what was verified with `wolfram_verify`.

## Checks

- [ ] `wolfram_check path="code.wl"` — no Fatal/errors
- [ ] `wolfram_verify` — key formulas/identities/ODEs verified
- [ ] independently verified with Python (mpmath/sympy/scipy) or Monte Carlo
- [ ] `tools\pdfcheck.cmd report.pdf` — pages, Cyrillic, images
- [ ] `tools\check-report.cmd report.pdf` — PDF+DOCX in place

## Results

- Numbers, formulas, links to `report.md`.

## Artifacts

- `report.md` — the final report (text and formulas).
- `report.pdf`, `report.docx` — built from `report.md`.
- `_plots/` — figures referenced by the report.

## TODO

- What is not finished, open questions, next steps.
