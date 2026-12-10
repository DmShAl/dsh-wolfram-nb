# 计算目录的工具

从目录根运行：`tools\<名称> ...`。`.cmd` 脚本面向 Windows 的 cp866 控制台
（文本只用 ASCII），Python 一律使用绝对路径
`C:\Tools\Scripts\Python314\python.exe`。

| 工具 | 作用 |
|---|---|
| `tools\new-task.cmd <名称> [--title "…"] [--language zh|en|ru]` | 创建 `tasks/<名称>/`：`TASK.md`、`report.md`、`code.wl`、`_plots/`、`_work/`。`--title` 设置 `TASK.md` 和 `report.md` 的标题（默认用名称）；`--language` 覆盖 `.dsh-wolfram/settings.json` 里的文档语言。不改动已存在的任务。Node 取自 DSH 运行时。 |
| `tools\build-report.cmd <report.md\|report.tex>` | 通过 PDFConv 在源文件旁生成 `report.docx` + `report.pdf`，构建成功后把版本快照到 `_versions\<YYYY_MM_DD-HH_MM_SS>\`。`--check` — 只检查环境，`--no-overwrite` — 不替换已有结果（返回码 3），`--no-snapshot` — 不做快照，`--keep N` — 保留多少个版本。 |
| `tools\pdfcheck.cmd <report.pdf>` | 检查 PDF：页面、文本层与西里尔字母、图像，以及版面（近乎空白的页、填充率低、图片超出页边、可能的表格断裂）；`--pages 1`、`--out _work` — 把页面渲染成 PNG；`--strict-layout` — 出现版面警告时返回码 3。 |
| `tools\check-report.cmd <report.pdf>` | 检查旁边是否有 `report.docx`，然后调用 `pdfcheck.cmd`（默认 `--pages 1`）并透传其返回码。 |
| `tools\extract-md.cmd <file.docx>` | 反向转换：DOCX → Markdown + LaTeX。不加 `--force` 时不覆盖已有的 `.md`。 |
| `tools\snapshot.cmd <task-dir> [--keep N] [--force]` | 手动把任务当前版本快照到 `_versions\<timestamp>\`（与 `build-report` 所做相同）：`TASK.md`、`report.md/.tex`、`*.wl`、`report.pdf/.docx`、`_plots/`。源文件/`_plots` 完全相同的快照会被跳过（是否已有 PDF/DOCX 计入判断，但不比对其字节），`--force` 强制创建，`--keep N` 保留最近 N 个（默认 20）。 |
| `tools\python.cmd ...` | 按绝对路径启动 Python 3.14：`tools\python.cmd -c "import sympy; print(sympy.__version__)"` 或 `tools\python.cmd script.py`。 |
| `tools\heavy_tail.wl` | 不靠 KDE 诊断重尾：`Get["tools\\heavy_tail.wl"]`，然后 `HeavyTailPlot[data]`（带二项置信带的 log-log survival）、`HeavyTailSlope[data, 0.1]`、`HeavyTailLogDensity[data]`。 |
| `tools\stable-params.md` | stable 参数化速查：Mathematica type1 ↔ scipy S1、「拉普拉斯式」正稳定分布的尺度、矩公式与 `f_Y(0)`；「先建表再 Plot」的做法。 |

`build-report`、`pdfcheck`、`check-report` 和 `python` 用同一个解释器
（Python 3.14；`DSH_PYTHON` 为绝对路径时可覆盖它）。不使用 `py`/`pyw` 启动器和
PATH 里的 `python`：这台机器上 `py` 启动器跑的是没有科学计算栈的 3.15。

`_versions` 快照用的 Node 按以下顺序查找：`DSH_NODE`（绝对路径）、已安装 DSH
自带的 Node（`DSH_RUNTIME`、`DSH_NODE_EXECUTABLE`、`DSH_INSTALL_DIR`）、
PATH 中的 `node`，最后是 `Program Files`/`LocalAppData` 下的标准目录。
若找不到 Node，`build-report` 仍会构建 PDF/DOCX，但会给出警告并且不做
快照；`snapshot.cmd` 以错误退出，并提示设置 `DSH_NODE`。
