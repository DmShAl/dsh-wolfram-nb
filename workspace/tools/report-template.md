---
header-includes:
  - \usepackage{float}
  - \floatplacement{figure}{H}
---

# 报告标题

简要引言：解决了什么、给谁看、用了哪些原始数据。

## 问题陈述

条件、符号、原始数据和假设。

## 求解

行内关键公式：$E = mc^2$。

独立公式：

$$
\int_0^{\infty} x^2 e^{-x}\,dx = 2
$$

| 量 | 值 |
|----------|----------|
| $\pi$    | 3.14159  |
| $e$      | 2.71828  |

## 结果

数字、图和结论。

<!-- 图：普通 markdown 图片，路径用 _plots/名称.png（或 ../wolfram-plots/名称.png
     表示来自 wolfram-plots 的图）。宽度用 {width=...} 属性设置。

     ![简短图注](_plots/fig1.png){width=65%}

     alt 文本只写图注：LaTeX/PDFConv 会自己给图编号（「图 N: …」）。
     不要让 alt 以「图 N」开头——编号会重复。宽度保持 60–70%：
     100% 时图常常放不下，还会留下半空的页面。 -->

## 检查

<!-- 可选章节：用什么验证了结果，而不只是给出数字。不需要检查就删掉本节。 -->

| 检查 | 结果 |
|---|---|
| 符号计算（`wolfram_verify identity/ode/integral`） | — |
| 数值 / Monte Carlo | — |
| 用 Python 独立验证（`mpmath`/`sympy`/`scipy`） | — |
| PDF 检查（`tools\check-report.cmd`） | — |

## 结论

得到了什么、局限在哪、下一步做什么。
