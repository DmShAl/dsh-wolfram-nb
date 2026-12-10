# AGENTS.md — 本机环境

面向此工作目录（`D:\Projects\LLM\Hardness\dsh-wolfram-nb`）中后续会话的说明。
2026-11-15 在 Windows、DSH 0.2.2-rc.2、Mathematica 15.0 上验证。

## DSH

- 配置：`desktop`，`DSH_HOME=C:\Users\shepe\.dsh`。
- CLI：`C:\Tools\DSH\resources\runtime\cli\bin\dsh.cmd`。
- 插件 `dsh-wolfram-nb` **1.16.19** 已安装到配置
  （依赖 + `dsh.profile.bundles` 中的记录）。
- 从仓库构建/安装：`build-tgz.bat` → tgz，`build-tgz.bat install` →
  `dsh plugin remove` + `add file:<tgz>`（先删除：否则 pnpm 会留下同版本号的
  旧构建文件）。详见 `INSTALL.md`。
- 测试：`npm test`（node --test，活内核，96 项，缺文档或缺 Python 包时跳过若干项，约 3–5 分钟）；对已安装构建的验收 ——
  `node scripts/smoke.mjs`（14 步，约 12 秒）。`npm.cmd` 可用
  （`C:\Program Files\nodejs`），Node v24.21.0。
- 内核以 UTF-8 启动（`bridge.wl`，可由 `DSH_WOLFRAM_CHARACTER_ENCODING` 覆盖）。
- 文档：[README.md](README.md) —— 中文（主文档），[README.ru.md](README.ru.md) —— 俄文，
  [README.en.md](README.en.md) —— 英文；安装 —— [INSTALL.md](INSTALL.md) /
  [INSTALL.ru.md](INSTALL.ru.md)，发布 —— [RELEASING.md](RELEASING.md) /
  [RELEASING.ru.md](RELEASING.ru.md)。插件界面语言取自 DSH 设置
  （`client.js` 中的 `en`/`ru`/`zh` 词典，元数据在 `locale/*.json`）；设置页另有自己的
  语言项（配置键 `uiLanguage`：`auto` 随 DSH，或固定 `zh`/`en`/`ru`，只作用于设置页）。
  文档语言是另一个配置项 `docLanguage`（`zh`/`en`/`ru`）：它决定 `/initmath` 复制哪种
  语言的 `workspace/` 文档，并把选择写入计算目录的 `.dsh-wolfram/settings.json`；
  `tools/new-task.mjs` 从那里读取。英文/俄文模板与中文并列存放（`AGENTS.en.md`、
  `AGENTS.ru.md` 等），`scaffold.js` 选中一种后按规范名复制。

## Mathematica

- 内核：`C:\Program Files\Wolfram Research\Wolfram\15.0\math.exe`。
- 文档：per-user，`%LOCALAPPDATA%\Programs\Common\Wolfram Research\Documentation.en-us\15.0`。
- 包通过复制到 `%APPDATA%\Wolfram\Applications` 安装（从目录/文件执行 `PacletInstall`
  会挂起——不要使用）。
- **MaTeX 1.7.10** 已安装，配置为使用 MiKTeX：
  `pdfLaTeX = C:/Program Files/MiKTeX/miktex/bin/x64/pdflatex.exe`，
  `Ghostscript = C:/Program Files/MiKTeX/miktex/bin/x64/mgs.exe`。
  MaTeX 首次渲染会编译模板约 60 秒，之后走缓存。
- LaTeX：MiKTeX 位于 `C:\Program Files\MiKTeX`（有 xelatex/pdflatex/pdftocairo/pdfinfo）；
  `pandoc` —— `C:\Tools\pandoc\pandoc.exe`。

## 物理包（已安装）

`C:\Users\shepe\AppData\Roaming\Wolfram\Applications`：

| 包 | 检查 |
|---|---|
| FeynCalc 10.2.1（+ `FeynCalc\FeynArts` 内的 FeynArts 3.12） | `TR[GA[mu].GA[nu]]` → `4 Pair`；`CreateTopologies[0,2->2]` → 4 |
| FeynArts 3.12（单独安装） | `Length[CreateTopologies[0, 2 -> 2]]` → 4 |
| xAct 1.3.0 | `DefManifold`/`DefMetric` → `MetricQ[g]` = True |
| Package-X 2.1.1（paclet `X`，fork mule-tools） | `LoopRefine[LoopIntegrate[1,k,{k,M}]]` → `M^2 + M^2(Eps^-1 + Log[Mu^2/M^2])` |
| SciDraw 0.0.8 + MathObject, CustomTicks, InheritOptions, NamedColors, BlockOptions, Profile, StyleOptions | `Figure[FigGraphics[...]]` → `Graphics` |

- 同时加载 FeynCalc 与 FeynArts：`$FAPatch = False; $LoadFeynArts = True; Needs["FeynCalc`"]`
  （检查 `FAPatch` 会挂起 >180 秒）。
- SciDraw 在 headless 模式下 `Export`/`Rasterize` 时不应用范围——出版级图形请用
  `Plot` + MaTeX。
- 包的原始发行版：`D:\Distr\LLM\HarnessLLM\WolframPackages`
  （291 MB：包 + `archives/` + `readme.txt`）。

## Python 与 R

- Python —— **只使用按绝对路径的 3.14**：`C:\Tools\Scripts\Python314\python.exe`。
  机器上还有第二个 3.15 安装，没有科学计算栈；启动器 `py` 现在指向它，因此本仓库
  不使用 PATH 中的 `py`/`pyw`/`python` 启动——只用完整路径。科学包：numpy 2.4.6、
  pandas 3.0.3、scipy 1.18.1、statsmodels 0.15.0、matplotlib 3.11.2、formulaic 1.2.2、
  mpmath 1.3.0、sympy 1.14.0。还安装了 pyarrow 24.0.0、pymupdf 1.28.2、pypdf 6.19.0、
  python-docx 1.2.0、pyzmq 27.3.0 等包；完整列表 ——
  `C:\Tools\Scripts\Python314\python.exe -m pip list`。
  桥：`ExternalEvaluate[{"Python", "C:/Tools/Scripts/Python314/python.exe"}, "..."]`。
- R 4.5.3 安装在 `C:\Tools\R\R-4.5.3`；用户确认 RLink 可用。
  必要时请检查当前活动的 Mathematica/RLink 使用的正是这个安装。

## 插件：特性

- `Needs[...]` 放在单独单元格；`wolfram_render` 中的 MaTeX 在解析表达式之前由单独
  单元格加载。
- `wolfram_state clear` 只清理不带 `$` 的 Global 名称。
- `wolfram_verify identity` 先尝试 `Simplify[lhs-rhs, assumptions]`。
- `wolfram_job` 把图形发布到面板；`wolfram_batch` —— 并行内核。
- `index.js` 导出 `Config`（`@deepseek-ai/schemastery`），字段全部 `.volatile()`，命名空间是
  patch 里的行 id `wolfram-notebook`；设置页注册在 `settings.section`（id `dsh-wolfram-nb`，
  导航图标走 `settings.section.icon`），插件页不再另设入口。
- **schema 包必须从 Host 的安装里取**：链接目录安装时仓库没有 `node_modules`，Node 按
  realpath 解析会失败，`loadSchemaPackage()` 因此按 `argv[1]`、可执行文件旁的
  `resources/app/dsh`、`DSH_INSTALL_DIR`/`DSH_RUNTIME`、cwd 逐级上溯查找。都找不到时
  `Config` 为 `undefined`，设置页显示「没有提供配置表单」，工具与 `npm test` 不受影响。
- 卡片与 chip 都走客户端的 `configForms`：拿不到该服务时卡片不出现，chip 保持显示。
- 报告示例：`workspace/tools/report-template.md`（LaTeX、公式、图形；成品报告在任务里）。

## 仓库结构

- `index.js`、`bridge.wl`、`client.js`、`kernel-discovery.js`、`scaffold.js`、`test/`、`scripts/` ——
  插件代码。
- `workspace/` —— 计算会话的起始目录：`AGENTS.md`（会话说明，自足：工具、Mathematica、
  图形、报告 —— 计算不需要全局 `~\.dsh\AGENTS.md`），
  `tools/`（`new-task.mjs`、`build-report.cmd`、`pdfcheck.cmd`、`check-report.cmd`、
  `extract-md.cmd`、`python.cmd`、`snapshot.cmd`、`version-snapshot.mjs`、模板；
  简表 —— `tools/README.md`），
  `NOTES.md`、`gitignore`（`.gitignore` 模板；npm 不允许文件名中带点，
  `scaffold.js` 在复制时重命名它）。它会被复制到新位置并在那里工作——不在仓库本身做计算，
  以免代码和结果混在一起。
- `scaffold.js` + `InitMath.cmd` + `/initmath` 命令 —— 用一条命令准备这样的目录；
  仓库内的目录会被 `scaffold.js` 拒绝。
- 仓库里没有 `examples/`：它只包含代码、测试和模板；现成的演示任务放在仓库旁的私有归档中。
- npm 包（`package.json` 中的 `files`）包含 `workspace/` 和 `scaffold.js`（安装副本中的
  `/initmath` 需要它们）；演示任务不进包。
- `D:\Projects\LLM\Hardness\dsh-wolfram-nb_Priv\notes\` —— 私有笔记（LEDGER、会话日志）。
  它们放在仓库旁，不往里移：公开 checkout 不应意外获得它们。
