**简体中文** · [English](README.en.md) · [Русский](README.ru.md)

# Wolfram Language 与 DeepSeek Harness（`dsh-wolfram-nb`）

本插件把本机的 Mathematica 变成智能体自己的工具：它调用你已获许可的 `math.exe` 内核，并把结果——公式、图形、错误——显示在对话右侧的实时笔记本面板中。

- 当前版本：**1.16.19**，bridge `1.3.5`。变更历史 — [CHANGELOG.md](CHANGELOG.md)，
  从本地构建安装 — [INSTALL.md](INSTALL.md)，发布版本 — [RELEASING.md](RELEASING.md)。

**环境要求：** Windows（通过注册表发现内核——仅限 Windows；在 macOS/Linux 上需手动指定路径）、已安装的 Mathematica 或 Wolfram Engine、DSH；Node/pnpm/dsh 取自 DSH 运行时，不要求系统 `node`/`npm`。
构建报告需要按绝对路径 `C:\Tools\Scripts\Python314\python.exe` 使用 Python **3.14**
（脚本中没有 `py` 启动器，也没有 PATH 回退：在本机上它启动的是没有科学计算栈的 3.15）。插件不随附、也不重新分发 Wolfram 组件。

## 安装

```bat
build-tgz.bat            :: 组装 tgz
build-tgz.bat install    :: 组装并安装到 desktop 配置
```

脚本通过 DSH 运行时的 pnpm 打包，先从配置中移除旧版本（`dsh plugin remove`），再安装新版本。安装前必须先删除：否则版本号未变时 pnpm 会留下上次构建的文件。安装后需**完全重启** DSH。

检查：

```
wolfram_notebook action="status"   →  "Plugin 1.16.19, bridge: 1.3.5 (Mathematica 15.x)"
node scripts/smoke.mjs             →  14/14 steps passed
```

其他方式：克隆仓库，用 `plugin_manager install_bundle target=<路径>` 作为捆绑包（bundle）安装；在 `.dsh` 配置中，该插件的条目与其他构建相同（`dsh.profile.bundles`）。npm 上的 `nashihang777-dsh-wolfram-nb` 包是最初的上游项目，不是本构建。

## 功能

| 工具 | 作用 |
|---|---|
| `wolfram_eval` | 在常驻内核中执行 Wolfram Language 代码（单个或多个单元格）：代数、分析、方程、矩阵、单位、数据、文件导入/导出。过长的控制台输出截断到 1500 字符，完整文本保留在 `.dsh-wolfram/tmp/last-console.log`；`fullConsole: true` 返回全文。接受 `code`、`cells` 或指向 `.wl` 文件的 `path`：`path` 以 `Get[<文件>]` 在常驻内核中执行，无需手工转义 |
| `wolfram_notebook` | `open` — 显示已有的 `.nb`；`reset` — 重启内核；`status` — 内核路径、插件与 bridge 版本、计数器 |
| `wolfram_job` | `submit` — 在独立内核中执行耗时计算（默认 30 分钟）；`status`/`result`/`cancel`/`log`/`list`；`status` 显示最近的 `Print`，`result` 支持 `wait`（秒，最多 300）和 `full: true`（整个 console），`action="log"` 读取完整日志。每个完成的任务总会把日志写入 `.dsh-wolfram/jobs/<id>.log`，路径显示在 summary 中。`submit` 接受 `code`、`cells` 或 `path`（`.wl`，经 `Get`）；`status` 默认是简短摘要（状态、时间、最后 4 行进度、日志路径；行截断到 160 字符），`verbose: true` 显示详细列表 |
| `wolfram_verify` | 在一次性内核中做独立检查（会话定义不会影响结果）：`identity` — `FullSimplify[lhs-rhs, assumptions]`，再做数值抽样；`ode` — 解的残差 + 边界条件；`integral` — 与闭式结果比对；`antiderivative` — 对声明的原函数求导。状态：`verified_symbolic` / `numerically_consistent` / `falsified` / `inconclusive` |
| `wolfram_alpha` | 向 Wolfram\|Alpha 提问；`steps`（默认 `true`）——服务提供时返回分步解答；`maxChars`（默认 4000）限制长度，并在回答被截断时说明。需要联网 |
| `wolfram_state` | `status` — Global 符号、内存、`$Assumptions`、已加载包；`symbols` — 已定义的名称；`save` — `DumpSave` 到 `.dsh-wolfram/state-<时间>.mx`；`load` — 恢复最近一次保存或 `path` 指定的文件；`clear` — 清理 Global |
| `wolfram_render` | 把 `Plot`/`Graphics` 导出为 PNG/SVG/PDF/JPG，带 `ImageResolution`；创建目录，表达式中含 MaTeX 时自动加载 |
| `wolfram_batch` | 独立片段在各自内核中并行执行（`maxParallel`，最多 12），逐项报告 OK/FAILED |
| `wolfram_ready` | 目录是否已为任务准备好：`AGENTS.md`/`tools`、文档语言（`.dsh-wolfram/settings.json`）、环境（具体缺什么）、git 仓库。`deep: true` 另外检查 Python 包（numpy、scipy、mpmath、sympy、pymupdf、python-docx）和已安装的 Mathematica 包（MaTeX、FeynCalc、FeynArts、xAct）；可选包会被列出，但不会让 `ok` 变成 false |
| `wolfram_check` | 运行前用 CodeInspector 做静态检查：语法错误和可疑之处，带行号；接受 `code` 或文件 `path`。脚本模式默认隐藏 `SuspiciousSessionSymbol` 和 `NonASCIICharacter` 噪声（独立脚本中的 Print/Set/Clear 和西里尔字母属正常），按标签显示计数以及隐藏了多少；`strict: true` 返回全部。不执行代码 |
| `wolfram_help` | 在运行中的内核里查找符号：usage、`ArgumentsPattern`、属性、带默认值的选项。详细块只给精确匹配，其余各一行；`options: false` 去掉选项列表 |
| `wolfram_doc` | 符号本地帮助页的 “Details” 小节——离线，且严格对应此版本；页面按符号缓存，会搜索所有 `ReferencePages` 小节 |
| `/wolfram-open` | 在面板中显示 `.nb`，不产生模型消息 |
| `/initmath` | 准备计算目录（见下文） |
| `/mathsave`、`/mathcheck` | 提交会话目录 / 只检查环境 |
| 「Init Math」按钮 | 输入框左侧的 chip：为会话目录运行 `/initmath`，并在弹层中显示报告（复制的文件 + 环境）；可在设置卡片里关闭 |
| 笔记本面板 | 对话框右侧的标题、文本、输入单元格、MathML 公式、PNG 图形和消息 |
| 常驻内核 | 每个会话一个 `math.exe`；定义和变量在多次调用之间保留 |
| 导出 `.nb`（可选） | `exportNotebook: true` 把计算保存为真正的 `.nb` 到 `wolfram-notebooks/`；默认不写盘 |

面板界面已本地化：`client.js` 中的 `en`、`ru` 和 `zh` 词典，插件元数据位于
`locale/en.json`、`locale/ru.json`、`locale/zh.json`。语言取自 DSH 设置
（“设置 → 通用 → 语言”），而不是仓库。

## 实现方式

```
插件 Host（index.js）
  ├─ 每个会话一个 `math.exe -noprompt` 进程
  ├─ bridge.wl：基于文件的 JSON 协议（请求文件和响应文件；stdout 只有标记）
  ├─ 把结果写入 .dsh-wolfram/latest.json（publishedAt、MathML、base64 PNG）
  ├─ wolfram_job：每个任务一个独立内核，长计算不阻塞会话内核
  └─ 注册 wolfram_* 工具
插件 Client（client.js）
  ├─ 注册右侧面板标签类型 `wolfram-notebook`（+ 一条 guide 记录）
  ├─ 轮询 latest.json，publishedAt 更新时刷新
  └─ 出现新文档时自动打开面板
```

为什么用 CLI 桥而不是 MCP 服务器：MCP 需要单独的包和进程，且工具集固定。直接控制内核可以掌控
Mathematica 版本、输出格式（MathML/PNG/TeX）、会话状态和面板文档，而不引入额外依赖。

## 使用

从智能体一侧只需调用工具：

```
wolfram_eval  title="巴塞尔问题"
cells=[
  {"type":"title","text":"巴塞尔问题"},
  {"type":"input","code":"Sum[1/n^2, {n, 1, Infinity}]"},
  {"type":"input","code":"Plot[Sin[x]/x, {x, -10, 10}]"}
]
```

面板会自动打开。若要保存 `.nb` 以便继续在 Mathematica 中工作，加上 `"exportNotebook": true`——
文件会出现在 `wolfram-notebooks/`。

显示已有笔记本：`wolfram_notebook action="open" path="wolfram-notebooks/xxx.nb"`；在面板里也可以——
点「打开…」按钮并从列表中选择文件。`/wolfram-open <路径>` 是命令形式。

### 计算目录：`/initmath`

计算最好放在插件仓库之外，否则结果会与代码混在一起。目录有三种准备方式：

- 从会话：`/initmath "D:\Projects\my-math"`（不带参数则用会话目录）；
- 从仓库：`InitMath.cmd "D:\Projects\my-math"`（双击会询问目录；带参数时脚本执行完不停顿）；
- 直接调用：`node scaffold.js "D:\Projects\my-math"`。

会复制 `workspace\` —— `AGENTS.md`（会话规则）、`NOTES.md`、`README.md`、`.gitignore` 和
`tools\`（报告构建、PDF 检查、任务骨架），并创建 `tasks\` 和 `data\`。已有文件在没有 `--force`
时保留。插件仓库内的目录会被拒绝——包括插件从 `node_modules` 中的安装副本启动时。

Git 仓库以 `main` 分支上的首次提交创建；如果装有 `git-lfs`，立即为 `*.pdf`、`*.docx`、`*.png`、
`*.jpg`、`*.jpeg`、`*.xlsx`、`*.svg`、`*.zip` 启用 LFS。

`workspace\AGENTS.md` 是自足的：Mathematica、图形和报告的规则都在里面，因此计算不需要全局的
`~/.dsh/AGENTS.md` —— 在新机器上只需 `dsh-wolfram-nb` 和 `dsh-pdfconv` 两个插件，然后 `/initmath`。

接下来：`tools\new-task.cmd <名称> --title "人类可读的标题"` —— 创建 `TASK.md`、
`report.md`、`code.wl`、`_plots\`、`_work\`；用 `wolfram_*` 工具计算；通过 `tools\python.cmd`
（Python 3.14：numpy/scipy/sympy/mpmath）做独立验证；报告用 `tools\build-report.cmd`，
检查用 `tools\check-report.cmd report.pdf`（PDF+DOCX 和 `pdfcheck`）。
成功构建会在 `_versions\<timestamp>\` 留下版本快照（用 `--no-snapshot` 关闭，手动快照为
`tools\snapshot.cmd`）。保留最近 20 个（`--keep N`），完全相同的快照不会创建
（`snapshot unchanged`；PDF/DOCX 不比较字节，只看是否存在），`--force` 强制创建。
会话产物（`wolfram-plots\`、`wolfram-notebooks\`、`.dsh-wolfram\`）写入会话目录，而不是仓库。

## 验证与保存结果

```
wolfram_verify  action="identity"  lhs="Sin[x]^2 + Cos[x]^2"  rhs="1"  variables=["x"]
wolfram_verify  action="ode"  ode="y'[x] == y[x]"  solution="Exp[x]"  conditions=["y[0] == 1"]
wolfram_verify  action="integral"  integral="Integrate[Exp[-a x^2], {x, 0, Infinity}]"  result="Sqrt[Pi]/(2 Sqrt[a])"  assumptions="a > 0"
wolfram_verify  action="antiderivative"  integrand="Sin[x]"  result="-Cos[x]"
wolfram_state   action="save"              :: 保存到 .dsh-wolfram/state-<时间>.mx
wolfram_state   action="load"              :: 最近一次保存；或 path=".dsh-wolfram/my.mx"
wolfram_render  expr="Plot[Sin[x], {x, 0, 2 Pi}]"  format="svg"
```

如果 `Integrate`/`Solve`/`DSolve` 原样返回表达式，回答会提示下一步该做什么
（`Reduce`、`NIntegrate`、`NDSolve` 等）。独立并行运行——`wolfram_batch`（每个元素一个内核）。

## 配置

覆盖配置中 `cordis.patch.yml` 里 `config` 的相应行：

```yaml
- id: wolfram-notebook
  name: 'dsh-wolfram-nb'
  config:
    kernel: 'C:\Program Files\Wolfram Research\Wolfram\15.0\math.exe'
    timeoutMs: 180000
    idleMs: 1800000
    # kernelArgs: ['-pacletreadonly']
    # maxRunningJobs: 4
    # docLanguage: zh            # zh | en | ru
```

| 字段 | 默认值 | 含义 |
|---|---|---|
| `kernel` | 自动发现 | `math.exe` 的路径、内核目录，或带版本子目录的产品目录 |
| `timeoutMs` | 180000 | 请求超时；超时后内核被终止 |
| `idleMs` | 1800000 | 空闲内核在被释放前存活多久 |
| `kernelArgs` | `[]` | 传给 `math.exe` 的附加参数，例如 `['-pacletreadonly']` 用于关闭自动更新检查 |
| `maxRunningJobs` | `4` | 同时运行多少个任务；其余在 FIFO 队列中等待 |
| `docLanguage` | `zh` | 计算目录里文档（AGENTS.md、NOTES.md、TASK.md、report.md）的语言：`zh` / `en` / `ru` |

`wolfram_eval` 可按调用接受 `timeoutMs` 覆盖设置；超时错误会带上内核输出的最后几行。

### 设置面板

同一组字段也能在界面里改：**设置 → Wolfram 笔记本**。卡片写入 profile 的覆盖层并即时生效，
不需要重启 DSH：

| 卡片字段 | 生效方式 |
|---|---|
| 「本页语言」 | 只切换这张卡片与设置导航标题的语言（跟随 DSH / 中文 / 英文 / 俄文）；随其他字段一起保存 |
| 内核路径、内核参数 | 立即丢弃现有内核，下一次调用用新值启动 |
| 单次求值超时、空闲停机、并行任务数 | 下一次调用、下一个任务即采用新值 |
| 「显示 Init Math 按钮」 | 立刻隐藏或恢复输入框里的按钮；`/initmath` 命令不受影响 |
| 「文档语言」 | 新计算目录的默认文档语言：中文 / 英文 / 俄文；每个目录把自己的选择保存在 `.dsh-wolfram/settings.json` 中。对已有目录再运行一次 Init Math，未被编辑过的模板文档会换成新语言 |

被卡片改过的字段带「已覆盖」标记，旁边的「重置」删掉这条覆盖、回落到 `cordis.patch.yml`
或默认值。卡片只投影声明为 `.volatile()` 的字段。

文档语言也写入计算目录的 `.dsh-wolfram/settings.json`（键 `docLanguage`）；`tools\new-task`
从那里读取，因此目录自己的选择会一直保留。切换语言后重新运行 Init Math：仍与发布模板
一致的文档会换成新语言，用户改过的文档保持原样并在报告里列出。

表单由 Host 的设置服务提供，`Config` 的 schema 包取自 Host 自己的安装：以**链接目录**方式
安装（把仓库软链进 profile）时，Host 若解析不到自带的 schema 包，页面会显示「没有提供配置
表单」并说明原因，工具不受影响；用 `build-tgz.bat install` 安装 tgz 不会出现这种情况。

### 内核查找顺序

`kernel-discovery.js` 按顺序尝试，停在第一个可用的 REPL：

1. `config.kernel`（exe、内核目录或产品目录；若指定则必须有效）；
2. 环境变量 `WOLFRAM_KERNEL` / `MATHEMATICA_KERNEL`；
3. 注册表 `HKLM/HKCU\SOFTWARE\Wolfram Research\Installations\*` 中的 Wolfram 记录
   （`ExecutablePath` / `InstallationDirectory` / `ProductVersion`，然后是旁边的 `math.exe`，
   新版本在前）；
4. 标准目录 `%ProgramFiles%`、`%ProgramW6432%`、`%ProgramFiles(x86)%`：
   `Wolfram Research\{Wolfram, Mathematica, Wolfram Engine, Wolfram Player}\<版本>`；
5. `PATH` 中的 `math.exe`（通常是 Wolfram Engine）。

因此装在 `D:\Apps\Wolfram\15.1`、多个版本并存以及 Wolfram Engine 都能工作。
只有未写入注册表的便携副本才需要显式路径：

```yaml
config:
  kernel: 'D:\Apps\Wolfram\15.1'
```

> 内核宿主必须是交互式的 `math.exe` / `MathKernel.exe`（从 stdin 读取表达式）。
> `WolframNB.exe`、`wolfram.exe` 和 `WolframKernel.exe` 只用于查找目录，永远不会被启动。
> 注册表查找仅限 Windows；在 macOS/Linux 上请设置 `config.kernel` 或 `WOLFRAM_KERNEL`。

`wolfram_notebook action="status"` 显示实际内核路径、发现方式、插件与 bridge 版本——这些足够诊断。

## 数据位置

- `.dsh-wolfram/latest.json` —— 面板绘制所用的文档（按工作目录和会话）；
- `.dsh-wolfram/tmp/` —— 内核请求/响应的临时文件（每次调用后删除）以及
  `last-console.log` —— 最近一次长 `wolfram_eval` 的完整控制台输出；
- `.dsh-wolfram/jobs/<id>.log` —— 每个 `wolfram_job` 任务的完整日志；
- `.dsh-wolfram/batch/<run>/item-<n>.log` —— `wolfram_batch` 各元素的控制台输出；
- `.dsh-wolfram/state-*.mx` —— 状态保存文件；
- `wolfram-notebooks/*.nb` —— 导出的笔记本（仅在 `exportNotebook: true` 时）；
- `wolfram-plots/` —— `wolfram_render` 的默认图形目录。

## 编码

所有内核（会话、任务、batch、verify）都用 `bridge.wl` 启动，它设置
`$CharacterEncoding = "UTF-8"` 和 `$Output` 的编码。因此 `Get` 能读取不带 BOM 的 UTF-8 `.wl`，
带西里尔字母的 `Print` 到达结果时不会乱码，任务里图上的标签也保持可读。如有需要，可用环境变量
`DSH_WOLFRAM_CHARACTER_ENCODING` 覆盖编码（例如对没有显式编码的旧文件用 `WindowsCyrillic`）；
默认值始终是 UTF-8。

## 已知限制

- 前端的交互式构造（`Manipulate`、`Dynamic`、笔记本界面本身）在 Web 面板上是静态的：
  会画成公式或文本。
- 部分表达式（例如 `Quantity`）没有 MathML 导出；面板显示 `InputForm`，尽管内核仍然返回正确的 TeX。
- 图形需要前端来栅格化：第一张图要 1–3 秒。
- 在同一目录中工作的会话共享 `latest.json`（但每个会话有自己的内核）。
- 页面加载后，第一次自动打开右侧面板需要用户做一次操作（或点「+」→ Wolfram notebook）；
  之后面板会自动打开。
- 早期版本导出的 `.nb` 无法恢复：`Module` 内的 `MakeBoxes` 写入了 `value$…`。
  当前版本使用 `ToBoxes`，是正确的；旧笔记本需要重新计算。
- `wolfram_doc` 帮助表格中的装饰性图形和复选框会得到空字符串，带上下限的运算符写成数学 ASCII 形式
  （`Sum _i=1^i_maxf`）。
- 在 `strict: true` 下，CodeInspector 关于 `NonASCIICharacter` 的消息会把字符本身打印成乱码
  （`"Ñˆ"` 而不是 `"ш"`）——这是 CodeInspector 的内部特性；消息中的字符代码
  （`(\:0448)`）是正确的。默认情况下这些提示是隐藏的。

## 开发

`bridge.wl` 协议：

```
stdin:  WolframBridge`EvalFile["<请求 JSON 的路径>"];
stdout: @@WB_READY@@<版本>
        @@WB_BEGIN@@<id>
        <计算过程中的 Print/消息行>
        @@WB_DOC@@<id>@@<响应文件路径或 base64>
```

请求 JSON 以纯 ASCII 写入（非 ASCII 转义为 `\uXXXX`），响应是 base64 编码的 JSON，这消除了
Windows 控制台编码的差异。修改 `bridge.wl` 后调用 `wolfram_notebook action="reset"` 或重启内核；
修改 `client.js` 后重新加载插件（在本仓库中——切换它的状态）。

检查：

- `npm test` —— 96 个测试，针对活内核，约 3–5 分钟；
- `node test/language.test.mjs` —— 无需内核：检查文档语言的规范化、目录记录和切换时的重写；
- `node scripts/smoke.mjs` —— 启动插件并调用每个工具（约 10 秒）；安装后的验收，
  `--with-alpha` 增加一次对 Wolfram|Alpha 的请求（需要网络）；
- `build-tgz.bat` 检查 `package.json` 是不带 BOM 的纯 UTF-8（PowerShell 的 `Set-Content
  -Encoding utf8` 会加 BOM，`dsh plugin add` 会拒绝这样的包）；
- `DSH_WOLFRAM_ALLOW_BRIDGE_MISMATCH=1` 允许内核持有不同版本的 `bridge.wl`
  （`wolfram_notebook action="status"` 会显示差异）；
- 5–20 秒内没有回应 `@@WB_BEGIN@@` 的内核被视为挂起并被重启——这同时覆盖
  `ClearAll["*"]` 抹掉 `WolframBridge`` 定义，以及库调用内部卡死的情况。

## 许可证与商标

- 许可证 [MIT](LICENSE)。版本与修复历史 — [CHANGELOG.md](CHANGELOG.md)。
- 插件与 Wolfram Research 无关，也未获其认可；**Mathematica** 和 **Wolfram Language** 是
  它的商标，此处仅作描述性使用。
- 发行包不包含 Wolfram 组件、软件包、文档和品牌材料；运行时插件操作的是你自己获得许可的
  Mathematica。将其用作多用户计算服务可能违反 Wolfram 的许可证——由部署方自行决定。
