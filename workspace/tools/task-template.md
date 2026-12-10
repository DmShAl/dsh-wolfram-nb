# <任务名称>

## 问题陈述

已知什么、要求求出或证明什么、有哪些限制。

## 文件

- `code.wl` — Wolfram Language 源文件：产生报告中全部数字与图形的内容，
  以便结果可以复现（`Get["...\\code.wl"]`）。
- `_data/` — 输入数据（只读）。
- `_work/` — 临时文件：笔记本、草稿脚本、中间图片（可删除）。
- `_plots/` — 最终图形，`report.md` 引用它们。
- `report.md` — 最终报告；docx/pdf 在它旁边生成。
- `_versions/` — 任务版本快照（由 `build-report`/`snapshot.cmd` 创建）；规范文件名
  始终保持为「当前」版本。

## 工作过程

- 关键步骤、用过的命令和软件包。

## 决策与假设

- 选了什么、为什么；哪些地方用 `wolfram_verify` 验证过。

## 检查

- [ ] `wolfram_check path="code.wl"` — 无 Fatal/错误
- [ ] `wolfram_verify` — 关键公式/identity/ODE 已验证
- [ ] 用 Python（mpmath/sympy/scipy）或 MC 独立验证
- [ ] `tools\pdfcheck.cmd report.pdf` — 页面、西里尔字母、图像
- [ ] `tools\check-report.cmd report.pdf` — PDF+DOCX 就位

## 结果

- 数字、公式、指向 `report.md` 的链接。

## 产物

- `report.md` — 最终报告（正文与公式）。
- `report.pdf`、`report.docx` — 与 `report.md` 一同构建的结果。
- `_plots/` — 报告引用的图形。

## 待办

- 尚未完成的内容、未决问题、下一步。
