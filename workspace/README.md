# 计算工作区（workspace）

带 `dsh-wolfram-nb` 和 `dsh-pdfconv` 插件的 DSH 计算会话的起始目录。把它复制到
新位置，在那里开工——计算不必放在插件仓库里面：

```
robocopy D:\Projects\LLM\Hardness\dsh-wolfram-nb\workspace D:\Projects\MyTask /E
```

本目录的 `AGENTS.md` 由会话自动读取，`tools\` 是构建与校验脚本，`tasks\` 是任务
存放处（可选：一个任务一个目录，位置不限）。

## 目录内容

| 路径 | 用途 |
|---|---|
| `AGENTS.md` | 会话说明：计算、报告、记忆的规则 |
| `NOTES.md` | 会话之间的日志（每个任务/阶段一行） |
| `tools\new-task.cmd` | 任务脚手架：`TASK.md`、`code.wl`、`_plots/`、`_work/` |
| `tools\build-report.cmd` | Markdown/LaTeX → DOCX + PDF（`--check`、`--no-overwrite`、`--no-snapshot`）；构建成功后把版本快照到 `_versions/` |
| `tools\snapshot.cmd` | 手动把任务版本快照到 `_versions/<timestamp>/` |
| `tools\check-report.cmd` | PDF+DOCX 就位 → `pdfcheck`（页面渲染到 `_work/`） |
| `tools\python.cmd` | 按绝对路径调用 Python 3.14（numpy/scipy/sympy/mpmath） |
| `tools\pdfcheck.cmd` | 检查成品 PDF：页面、文本层、西里尔字母、渲染 |
| `tools\extract-md.cmd` | DOCX → 带 LaTeX 公式的 Markdown |
| `tools\task-template.md`、`report-template.md` | 模板 |
| `tasks\` | 任务：`tasks/<名称>/`，含 `TASK.md`、`code.wl`、`report.md/docx/pdf` |
| `data\` | 通用输入数据 |
| `wolfram-plots\`、`wolfram-notebooks\` | 会话产物（不进 git） |

现成任务示例在插件仓库里：`..\examples\`（漏斗、洛伦兹、ODE）。

目录的文档语言记录在 `.dsh-wolfram/settings.json`；详见 `AGENTS.md` 和插件设置页。

## 快速开始

```powershell
tools\new-task.cmd my-task --title "演示任务"   # 脚手架：TASK.md、report.md、code.wl
# ... 用 wolfram_* 工具计算 ...
# 报告 -> tools\build-report.cmd（成功后版本进 _versions/，可用 --no-snapshot 关闭）
# 检查 -> tools\check-report.cmd report.pdf
```
