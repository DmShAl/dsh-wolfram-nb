# 从本地构建安装插件

`build-tgz.bat` 组装软件包（用 DSH 运行时的 `pnpm pack`；`npm pack` 作为回退），带 `install`
参数时通过 `dsh plugin ... remove` + `add file:<tgz>` 把它安装到 DSH 配置中。

## 环境要求

- Windows；
- 来自已安装 DSH 的 Node/pnpm/dsh（或 `PATH` 中的 `node`/`npm.cmd` 作为回退）；
- 带 `dsh.cmd` 的 DSH（Desktop 或 Portable）；
- 带 `math.exe` 的 Mathematica 或 Wolfram Engine（tgz 中没有 Wolfram 组件）。

## 快速开始

```bat
build-tgz.bat            :: 只组装 tgz
build-tgz.bat install    :: 组装并安装到 desktop 配置
```

安装后**完全重启 DSH**：`wolfram_*` 工具有时不重启也会出现，但客户端部分（面板、
「Init Math」按钮、词典）只在启动时加载。

检查：

```
wolfram_notebook action="status"   →  Plugin 1.16.19, bridge: 1.3.5 (Mathematica 15.x)
node scripts/smoke.mjs             →  11/11 steps passed
```

## 脚本做了什么

1. 从 `package.json` 读取 `name`/`version`。
2. 检查 `package.json` 是不带 BOM 的纯 UTF-8（`scripts/check-package.js`）；带 BOM 时
   `dsh plugin add` 会拒绝该包。
3. 删除旧的 `*.tgz` 并运行 pnpm pack（或作为回退的 npm pack）
   （`dsh-wolfram-nb-<version>.tgz`）。
4. 带 `install` 参数时调用：

   ```bat
   dsh plugin --profile desktop remove dsh-wolfram-nb
   dsh plugin --profile desktop add "file:<tgz 的绝对路径>"
   ```

   安装前必须先删除：否则版本号未变时 pnpm 会留下上次构建的文件。DSH（pnpm）把 `file:`
   依赖加入 `%DSH_HOME%\profiles\<profile>\package.json`，并在 `dsh.profile.bundles` 中注册
   该捆绑包。

## 参数与环境变量

| 项目 | 默认值 |
|---|---|
| `DSH_CLI` | `C:\Tools\DSH\resources\runtime\cli\bin\dsh.cmd` |
| `DSH_PROFILE` | `desktop` |
| `DSH_HOME` | 未设置——CLI 使用 `%USERPROFILE%\.dsh` |

第二个参数无需编辑文件即可覆盖 CLI：

```bat
build-tgz.bat install "D:\Portable\DeepSeekHarness\runtime\cli\bin\dsh.cmd"
```

带自有数据的 Portable Harness：

```bat
set "DSH_HOME=D:\Portable\DeepSeekHarness\data"
set "DSH_PROFILE=desktop"
build-tgz.bat install "D:\Portable\DeepSeekHarness\runtime\cli\bin\dsh.cmd"
```

## 安装后检查

- `wolfram_notebook action="status"` —— 内核路径、插件与 bridge 版本、计数器；
- 用 `1+1` 调用 `wolfram_eval` —— 应返回 `2`；
- 在计算目录中运行 `wolfram_ready` —— 环境 6/6；
- 在配置中：`dsh plugin --profile desktop list` 或 GUI 中的 **Plugins**；
- 磁盘上的版本：`node -p "require(process.env.USERPROFILE + '/.dsh/profiles/desktop/node_modules/dsh-wolfram-nb/package.json').version"`。

## 更新

提高 `package.json` 中的 `version`，然后再次运行 `build-tgz.bat install` —— 脚本会自动移除
旧版本并安装新版本。

## 卸载

```bat
dsh plugin --profile desktop remove dsh-wolfram-nb
```

pnpm 会把该包从依赖中移除；`dsh.profile.bundles` 中的 `dsh-wolfram-nb` 记录如有需要，可通过
GUI 的 **Plugins** 删除（或手动编辑配置的 `package.json`——只能在包删除之后）。

## 不用脚本的手动方式

```bat
npm pack
dsh plugin --profile desktop add "file:%CD%\dsh-wolfram-nb-1.16.19.tgz"
```

或在 GUI 中：**Plugins → Add plugin** → 本仓库目录。npm 上的
`nashihang777-dsh-wolfram-nb` 包是上游项目，不是本构建。
