# AGENTS.md — 计算目录

本目录是通过 DSH 在 Mathematica 中做计算的工作区。它从
`dsh-wolfram-nb\workspace` 复制而来；插件（`dsh-wolfram-nb`）和报告构建（`dsh-pdfconv`）
各自独立，这里只有任务、数据和报告。

本文件是自足的：Mathematica、图形和报告的全部规则都汇总在这里，所以不需要全局
`~\.dsh\AGENTS.md`。若任务目录里另有 `AGENTS.md` 或 `CLAUDE.md`，它的优先级
高于这些规则。

## 文档语言

这个目录的 `docLanguage`（`zh`、`en` 或 `ru`）记录在 `.dsh-wolfram/settings.json` 里。
`TASK.md`、`report.md`、图注和 `NOTES.md` 的记录都用这个语言写。
在 **设置 → Wolfram 笔记本 → 文档语言** 里切换；切换后对目录再运行一次 Init Math，
未被编辑过的模板文档会换成新语言。

## 会话开始

- 在当前目录或用户指定的目录工作。`tasks\` 不是必需的：任务可以放在任意目录。任务多时，
  `tasks\` 只是一个方便的集散地。
- 若点名了任务——读它目录里的 `TASK.md`（如果有）并继续。
- 读 `NOTES.md`——简短日志：过去的会话做了什么。
- **确认就绪。** 若目录里有 `AGENTS.md` 和 `tools\`，调用
  `wolfram_ready`，并在第一条回复里简述环境已就绪：找到多少个组件、是否有 git 仓库、
  可以布置任务了。若有缺失——列出缺的是什么，并建议 `/initmath`。目录刚由 InitMath
  按钮准备好之后的下一个回合，也做同样的确认。
- 一个任务一个目录；不要把多个任务混在同一目录里。

## 目录结构

| 目录 | 用途 |
|---|---|
| `tasks\` | （可选）任务集散地：`tasks\<任务>\` — `TASK.md`、`code.wl`、`report.md`、`_data\`、`_work\`、`_plots\` |
| `tools\` | 脚本：`new-task.cmd`、`build-report.cmd`、`pdfcheck.cmd`、`check-report.cmd`、`extract-md.cmd`、`python.cmd`、模板（见 `tools\README.md`） |
| `data\` | 通用输入数据 |
| `wolfram-plots\` | 会话图形（不进 git 提交） |
| `wolfram-notebooks\` | `.nb`，仅在 `exportNotebook: true` 时 |
| `.dsh-wolfram\` | 辅助文件：`settings.json`、`latest.json`、`tmp/`（临时文件与 `last-console.log`）、`jobs/<id>.log`、`batch/`、状态保存 |

## 工具

| 工具 | 用途 |
|---|---|
| `wolfram_eval` | 常驻内核：计算、连续多个单元格；过长的 console 会被截断，全文见 `.dsh-wolfram/tmp/last-console.log` 或 `fullConsole: true` |
| `wolfram_alpha` | Wolfram\|Alpha，分步解答 |
| `wolfram_job` | 后台长时计算（submit/status/result/cancel/log/list；默认 30 分钟）；`result` 带 `wait` 会等待完成，`full: true` 给出全部 console；任务完整日志始终在 `.dsh-wolfram/jobs/<id>.log`，用 `action="log"` 读取 |
| `wolfram_batch` | 在独立内核中并行无关的运算（`maxParallel`）；每个元素的日志在 `.dsh-wolfram/batch/` |
| `wolfram_verify` | 验证结果：identity/ode/integral/antiderivative、状态 |
| `wolfram_render` | 把图写入文件：PNG/SVG/PDF/JPG，MaTeX 自动加载 |
| `wolfram_state` | 内核状态：status/symbols/save/load/clear |
| `wolfram_notebook` | 面板中的 `.nb`：open/reset/status |
| `pdfconv_convert` | `.md`/`.tex` → `pdf`+`docx`，`.docx` → `md`；不加 `overwrite: true` 不覆盖已存在的文件 |
| `pdfconv_check` | PDFConv 环境：Pandoc、MiKTeX、LaTeX 宏包、字体、试构建 |
| `wolfram_ready` | 目录是否就绪：`AGENTS.md`/`tools`、组件、git |
| `wolfram_check` | 运行前静态检查代码（CodeInspector）：语法和可疑之处，不执行代码；脚本模式下隐藏 `SuspiciousSessionSymbol`/`NonASCIICharacter` 噪声，`strict: true` 显示全部 |
| `wolfram_help` | 符号：帮助文本、`ArgumentsPattern`、带默认值的选项——不必猜名字 |
| `wolfram_doc` | 本地帮助页的「Details」一节——离线，无需网络 |
| `tools\python.cmd` | 按绝对路径的 Python 3.14：`-c "..."` 或脚本；不走 `py`/PATH |
| `tools\check-report.cmd` | `report.pdf` + `report.docx` 就位，然后跑 `pdfcheck.cmd` |

## 环境

- 内核：`C:\Program Files\Wolfram Research\Wolfram\15.0\math.exe`。
- MaTeX 1.7.10 配置为 MiKTeX（`C:\Program Files\MiKTeX`）；存在 `MaTeX[...]` 时
  `wolfram_render` 会自动加载它。首次渲染约 60 秒。
- 物理包在 `%APPDATA%\Wolfram\Applications`：FeynCalc（+FeynArts）、xAct、
  Package-X、SciDraw；发行包在 `D:\Distr\LLM\HarnessLLM\WolframPackages`。
- PDFConv：`D:\Projects\PDFConv`（`src\convert.py`），环境由 `pdfconv_check` 检查。
- Python——**只用绝对路径下的 3.14**：`C:\Tools\Scripts\Python314\python.exe`
  （numpy、pandas、scipy、statsmodels、matplotlib、pymupdf、mpmath、sympy）——通过
  `ExternalEvaluate`、`tools\python.cmd` 或直接调用。本机的 `py` 启动器跑的是
  没有科学栈的 3.15，所以不要用 PATH 里的 `py`/`pyw`/`python` 启动；
  同样的路径也写死在 `tools\*.cmd` 里。
- R 4.5.3：`C:\Tools\R\R-4.5.3`（在 `PATH` 中），RLink 通过 `Needs["RLink`"]`；`InstallR[]`。

## 工作规则

- `Needs[...]` 放在与代码分开的单独单元格里，否则符号会落到 `Global`` 上下文。
- **编码默认就是 UTF-8。** 所有内核（会话、任务、batch、verify）都以
  `$CharacterEncoding = "UTF-8"` 启动，因此 `Get["code.wl"]` 能读取不带 BOM 的 UTF-8，
  `Print` 里的西里尔字母不会乱码，`wolfram_job` 生成的图注也保持可读。
  `Block[{$CharacterEncoding = "UTF-8"}, ...]` 和带 BOM 重存文件都不再需要。
  若任务需要其他编码，在启动 DSH 之前用环境变量
  `DSH_WOLFRAM_CHARACTER_ENCODING` 指定。
- 长时计算——`wolfram_job`（30 分钟），无关的运算用 `wolfram_batch`。
  任务的完整 console 可通过 `wolfram_job action="log"` 和 `.dsh-wolfram/jobs/<id>.log` 查看。
- `Integrate`/`Solve`/`DSolve` 之后用 `wolfram_verify` 验证结果；不要把数值
  检查冒充成证明。
- 暂停前用 `wolfram_state save` 保存中间定义。
- 图形保存为文件（`wolfram_render`）：最终图放任务的 `_plots\`，草稿放
  `_work\`；用 `read_image` 查看，不要把裸 `Graphics` 输出到面板。
- `Needs`/MaTeX——用单独的单元格；SciDraw 在 headless 下不应用范围——
  出版级图形用 `Plot` + MaTeX。
- FeynCalc + FeynArts：`$FAPatch = False; $LoadFeynArts = True; Needs["FeynCalc`"]`。

## 重尾与稳定分布

- 不要对原始 heavy-tail 数据做 KDE：尾部会把核「抹开」，图要么失真，
  要么变得扁平。加载 `Get["tools\\heavy_tail.wl"]` 并使用
  `HeavyTailPlot[data]`（带置信带的 log-log survival）、`HeavyTailSlope[data, 0.1]`
  和 `HeavyTailLogDensity[data]`；中心部分用直方图或精确密度。
- Mathematica 和 scipy 的稳定分布参数化不同（尺度/位置）。完整速查表在
  `tools\stable-params.md`；不要在没有校准的情况下混用公式和模拟，报告里要写明参数化。
- 在 `Plot` 里对 `PDF[StableDistribution[...]]` 做 `NIntegrate` 可能要算好几分钟。
  先用网格建表/插值，再绘图；长时运算用带完整日志的 `wolfram_job`。
- 若 `pdfcheck` 报告 `possible table continuation`，让表格从新页面开始
  （`\newpage`）或把它缩小（`\small`）；空的附录最好删掉。

## 一个任务 = 一个目录

一个任务一个目录，位置不限。任务根目录里：`TASK.md`、`code.wl`
（用 Wolfram Language 写的、可复现全部数字与图形的源码）和结果
（`report.md`、`report.docx`、`report.pdf`）；辅助目录——`_data\`（输入数据，只
读）、`_work\`（临时文件，可删）、`_plots\`（最终图形）。

脚手架用一条命令创建：`tools\new-task.cmd <名称> [--title "人类可读的标题"]`
——生成 `TASK.md`、`report.md`、`code.wl`、`_plots\`、`_work\`。`--title` 设置
`TASK.md` 和 `report.md` 的标题；命令不会动已存在的任务。包装脚本从 DSH 运行时取
Node；系统 Node 不是必需的。

## 数学任务清单

工作顺序（细节见下面各节和 `tools\README.md`）：

1. `TASK.md`——问题陈述与假设；`code.wl`——完整求解过程。
2. `wolfram_check path="code.wl"`——运行前的语法检查和可疑之处。
3. 运行：`wolfram_eval`（快速步骤）或 `wolfram_job`（长时）；完整日志在
   `.dsh-wolfram/jobs/<id>.log`。
4. `wolfram_verify`——对关键公式做 identity/ODE/integral。
5. 用 Python 独立验证：`tools\python.cmd -c "…"` 配 `mpmath`/`sympy`/`scipy`
   （或 Monte Carlo）——结果不应「自己和自己对得上」。
6. 图形——`Export` 到任务的 `_plots\`（或 `wolfram_render`），图注语言与报告正文一致。
7. `report.md`——正文、公式、图形（`![图注](_plots/fig1.png){width=90%}`）。
8. `tools\build-report.cmd <report.md>` → `report.pdf` + `report.docx`。
9. `tools\check-report.cmd <report.pdf>`——PDF+DOCX 就位，然后 `pdfcheck`（页面、
   西里尔字母、图像）。
10. 更新 `TASK.md`/`NOTES.md`，然后 `git commit`（或 `/mathsave "…"`）。

## 报告：Markdown + LaTeX → DOCX + PDF

1. 正文——任务目录里的 `report.md`。公式：行内 `$...$`，独立成行 `$$...$$`。
   图——相对 md 的路径：`_plots/文件.png`。基础模板——`tools\report-template.md`。
2. 构建：`pdfconv_convert { "files": ["<目录>/report.md"] }`（插件 `dsh-pdfconv`）
   或 `tools\build-report.cmd <路径>`（`--check`——环境，`--no-overwrite`——
   不动已有的 docx/pdf，返回码 3）。直接调用：
   `C:\Tools\Scripts\Python314\python.exe D:\Projects\PDFConv\src\convert.py --formats docx,pdf <路径>`。
   旁边会出现 `report.docx`（公式是 Word 可编辑对象）和 `report.pdf`。
   已有结果默认不覆盖——需要 `overwrite: true`。
3. 检查：`tools\pdfcheck.cmd report.pdf --pages 1,3 --out _work`——页面、文本量、
   西里尔字符数、开头几行，以及把页面渲染成 PNG
   （`pdfcheck.cmd` 自己把控制台切到 UTF-8，免得西里尔字母变成乱码）。

反向——从 DOCX 到带公式的 Markdown：`pdfconv_convert` 配 `formats: ["md"]`
或 `tools\extract-md.cmd [--force] <文件.docx>`。提取之前先用 Word 的
「LaTeX (Cyrillic)」转换器把 MathType 公式转成 LaTeX。

## 任务版本

- **成功**执行 `tools\build-report.cmd` 后，任务旁会生成快照
  `_versions\<YYYY_MM_DD-HH_MM_SS>\`（本地时间，按字典序排序）：
  `TASK.md`、`report.md`（或 `.tex`）、所有 `*.wl`、`report.pdf`、`report.docx`、`_plots/`。
  `_work/`、`_data/` 和 `_versions/` 本身都不复制。
- 规范的 `report.md/.pdf/.docx`、`code.wl` 仍是「当前」版本，照常更新；
  旧版本不会被覆盖。同一秒内的冲突——加后缀 `-2`、`-3`。
- 只保留最近 **20** 个快照（`snapshot.cmd`/`build-report.cmd` 的 `--keep N`，环境变量
  `DSH_SNAPSHOT_KEEP`），更早的自动删除；`_versions/` 里的其他目录不动。源文件
  和 `_plots/` 完全相同的快照不会创建（`snapshot unchanged`；是否已有
  `report.pdf`/`.docx` 计入判断，但其字节不计，PDFConv 每次运行都会重新构建它们），
  `snapshot.cmd` 的 `--force` 可强制创建。
- `*.latex.log` 是构建产物，所以在 `.gitignore` 里；模板中的 `_versions/`
  也被忽略（`tasks/**/_versions/`），当作本地存档。若想提交版本，
  把这一行从 `.gitignore` 里删掉。
- 改代码/文字前、下次构建前做快照：`tools\snapshot.cmd <task-dir>`。
- 关闭单次构建的自动快照：`tools\build-report.cmd --no-snapshot <report.md>`。
- `pdfconv_convert` 不做版本；版本只能通过 `build-report` 或 `snapshot.cmd`。
- `_versions` 快照用的 Node 取自已安装的 DSH（`DSH_RUNTIME` /
  `DSH_NODE_EXECUTABLE` / `DSH_INSTALL_DIR`），然后是 `DSH_NODE`/PATH；系统
  Node 不是必需的。

## 会话之间的记忆

- `NOTES.md`——日志：每个任务/阶段一行，不写细节。
- 任务目录里的 `TASK.md`——问题陈述、工作过程、决策、还剩什么。
- 会话/阶段结束时：总结写进 `TASK.md`；一行写进 `NOTES.md`。

## Git

- `/initmath` 在目录里建本地仓库并做首次提交；若装了 `git-lfs`，立即对
  `*.pdf`、`*.docx`、`*.png`、`*.jpg`、`*.xlsx`、`*.svg`、`*.zip` 启用 LFS。
  记录当前状态——`/mathsave "做了什么"`（或普通的 `git commit`），
  查看——`git log --oneline`。
- 提交 `TASK.md`、`code.wl`、`report.md`、`report.docx/pdf`、`_plots\`、`tools\`、`NOTES.md`。
- 二进制结果（`*.pdf`、`*.docx`、`*.png`、`*.jpg`、`*.xlsx`）放 Git LFS
  （`.gitattributes`）；push 到 GitHub 时 LFS 配额约 1 GB 存储和每月流量。
- 不要提交：`_work\`、`wolfram-notebooks\`、`wolfram-plots\`、`.dsh-wolfram\`——
  它们在 `.gitignore` 里。

## 环境检查

```wl
Needs["MaTeX`"];
MaTeX["x^2"]                     (* Graphics *)
Plot[Sin[x], {x, 0, 2 Pi}]       (* 图形 *)
```

插件的快速测试：`wolfram_eval` 执行 `1+1` → `2`，然后 `wolfram_notebook action="status"`。
