# 发布版本

本分支的流程：构建从本地 tarball 安装到 DSH 配置，并推送到 `DmShAl/dsh-wolfram-nb`。
这里不以 nashihang777 的名义发布到 npm：npm 上的包是上游项目，不是本构建。

## 1. 准备

1. 提高 `package.json` 中的 `version`（例如 `1.15.0` → `1.15.1`）。
2. 在 [CHANGELOG.md](CHANGELOG.md) 中添加条目：新增了什么、修复了什么、多少个测试。
3. 若工具发生变化，更新 [README.md](README.md)、[README.ru.md](README.ru.md) 和
   [README.en.md](README.en.md)。
4. 若插件元数据变化，检查 `locale/en.json`、`locale/ru.json`、`locale/zh.json`。

## 2. 检查

```bat
npm.cmd test                 :: 88 项测试，针对活内核，约 3–5 分钟
build-tgz.bat install        :: 组装并安装到 desktop 配置
node scripts/smoke.mjs       :: 11 步，约 10 秒
```

`build-tgz.bat install` 自己会检查 `package.json` 是不带 BOM 的纯 UTF-8（否则
`dsh plugin add` 会拒绝该包），组装 tgz，移除前一个版本（`dsh plugin remove`）并安装新版本。
删除是必须的：否则版本号未变时 pnpm 会留下上次构建的文件。

安装后**完全重启 DSH**，并确认加载的是新构建：

```
wolfram_notebook action="status"   →  Plugin <新版本>, bridge 1.3.5 …
```

## 3. 提交与标签

```bat
git add -A
git commit -m "feat: <做了什么> (<版本>)"
git tag -a v<版本> -m "<版本>: <简短摘要>"
git push origin main
git push origin v<版本>
```

标签是必须的：从它可以看出究竟是哪个构建进了配置。本分支没有 `.github/workflows`，
所以标签不会发布任何东西——它只固定仓库状态。

## 4. 发布后检查

- `git log --oneline -1` 和 `git ls-remote --tags origin v<版本>` 显示提交和标签。
- 在计算目录中运行 `wolfram_ready`：环境 6/6，git 干净。
- 私有日志：写入仓库旁的 `dsh-wolfram-nb_Priv/notes/LEDGER.md`。

## 常见陷阱

- **`.cmd` 文件里的 LF**：`InitMath.cmd` 和 `build-tgz.bat` 必须是 CRLF，否则 cmd 解析会出错
  （`'isting' is not recognized`）。从 PowerShell 写文件时，使用
  `[System.Text.UTF8Encoding]::new($false)` 和 `\r\n` 换行。
- **`package.json` 中的 BOM**：PowerShell 5.1 的 `Set-Content -Encoding utf8` 会加 BOM，安装
  会失败。请用 `node -e` 或 `-Encoding utf8NoBOM` 写入。
- **配置中的旧文件**：`add` 之前不执行 `dsh plugin remove` 时，配置可能继续显示版本号相同的
  上一次构建的代码。
- **仓库元数据**：`package.json` 中的 `repository`/`homepage`/`bugs` 必须指向
  `DmShAl/dsh-wolfram-nb`；上游 npm 包只在 README 文字中提及。
