---
header-includes:
  - \usepackage{float}
  - \floatplacement{figure}{H}
---

# Report title

Short introduction: what was solved, for whom, and which source data was used.

## Problem statement

Conditions, notation, source data and assumptions.

## Solution

Key formulas inline: $E = mc^2$.

A display formula:

$$
\int_0^{\infty} x^2 e^{-x}\,dx = 2
$$

| Quantity | Value |
|----------|----------|
| $\pi$    | 3.14159  |
| $e$      | 2.71828  |

## Results

Numbers, figures and conclusions.

<!-- Figure: a normal markdown image, path _plots/name.png (or ../wolfram-plots/name.png
     for a figure from wolfram-plots). Set the width with the {width=...} attribute.

     ![short caption](_plots/fig1.png){width=65%}

     The alt text is only the caption: LaTeX/PDFConv numbers figures itself (“Figure N: …”).
     Do not start the alt text with “Figure N” — the number would be duplicated. Keep the
     width at 60–70%: at 100% figures often do not fit and leave half-empty pages. -->

## Checks

<!-- Optional section: what verified the results, not just the numbers. Delete the section
     when no checks are needed. -->

| Check | Result |
|---|---|
| Symbolic computation (`wolfram_verify identity/ode/integral`) | — |
| Numerical / Monte Carlo | — |
| Independent check in Python (`mpmath`/`sympy`/`scipy`) | — |
| PDF check (`tools\check-report.cmd`) | — |

## Conclusion

What was obtained, where the limits are, what to do next.
