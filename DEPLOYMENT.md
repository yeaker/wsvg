# WSVG 安装部署说明

> 版本 0.1 · 北京中科软通科技有限责任公司

本文档介绍 WSVG 的两种使用方式：

1. **终端用户**：直接安装预编译的安装包（`.exe` / `.dmg` / `.AppImage`）即可
2. **开发者**：从源码克隆、安装依赖、本地运行或自行打包

---

## 1. 系统要求

| 平台 | 最低版本 | 推荐版本 |
|---|---|---|
| Windows | 10 (1809) 64-bit | 11 |
| macOS | 13 (Ventura) | 14+ |
| Linux | Ubuntu 22.04 / 同等 glibc 2.31+ | — |

**硬件建议：** 4 GB 内存以上，500 MB 可用磁盘空间。

---

## 2. 终端用户安装

### 2.1 Windows

1. 下载 `WSVG-Setup-0.1.exe`
2. 双击运行安装程序
3. 安装向导：
   - 同意许可协议
   - 选择安装目录（默认 `C:\Program Files\WSVG`）
   - 勾选"创建桌面快捷方式" / "创建开始菜单项"
4. 完成后从开始菜单或桌面图标启动

**首次启动**会自动关联 `.wsvg` 文件类型，之后双击 `.wsvg` 文件即可用 WSVG 打开。

**卸载**：通过 Windows 设置 → 应用 → WSVG → 卸载。

### 2.2 macOS

1. 下载 `WSVG-0.1.dmg`（或 `WSVG-0.1.zip`）
2. 双击挂载 DMG
3. 把 `WSVG.app` 拖入 `应用程序` 文件夹
4. 首次启动若提示"无法打开，因为来自身份不明的开发者"，请：
   - 系统偏好设置 → 安全与隐私 → 通用 → 点击"仍要打开"
   - 或在终端运行 `xattr -cr /Applications/WSVG.app` 解除隔离

### 2.3 Linux

下载 `WSVG-0.1.AppImage`，授权可执行并运行：

```bash
chmod +x WSVG-0.1.AppImage
./WSVG-0.1.AppImage
```

建议把 AppImage 放到 `~/.local/bin/` 并通过 AppImageLauncher 集成到桌面菜单。

---

## 3. 开发者：从源码运行

### 3.1 准备环境

| 依赖 | 版本 | 安装方式 |
|---|---|---|
| Node.js | ≥ 20，推荐 22 LTS | https://nodejs.org/ |
| pnpm | ≥ 9 | `npm install -g pnpm` |
| Git | 任意现代版本 | 系统包管理器 |

**Windows 额外**：建议安装 `windows-build-tools` 或 Visual Studio Build Tools（编译 native 依赖用）。

### 3.2 获取源码

```bash
git clone <仓库地址>
cd svg
```

### 3.3 安装依赖

```bash
pnpm install
```

首次安装会下载 Electron 33（~120 MB）、Vite、Vue、Element Plus 等。

### 3.4 开发模式运行

```bash
pnpm dev
```

此命令会：

1. 启动 electron-vite 的 dev server（HMR 模式）
2. 编译 main / preload / renderer 三个进程
3. 启动 Electron 主窗口

> ⚠️ 在 VSCode / Trae 集成终端中运行时，父进程会注入 `ELECTRON_RUN_AS_NODE=1`
> 等变量，会强制子 Electron 降级为 Node 模式。`scripts/dev.mjs` 已自动清除这些变量，
> 请始终通过 `pnpm dev` 启动，不要直接调用 `electron-vite dev`。

**热更新**：修改 renderer 代码会自动刷新；修改 main / preload 代码需要重启 WSVG（`Ctrl+C` 后再 `pnpm dev`）。

### 3.5 类型检查与测试

```bash
pnpm typecheck         # 三个工程的 TypeScript 检查
pnpm typecheck:node    # 仅 main + shared
pnpm typecheck:web     # 仅 renderer
pnpm test              # 运行单元测试（vitest）
pnpm test:watch        # 测试 watch 模式
pnpm lint              # ESLint 检查
pnpm format            # Prettier 格式化
```

### 3.6 项目结构

```
viso/
├─ packages/
│  ├─ shared/    # 共享类型、IPC 通道常量、Zod schema
│  ├─ main/      # Electron 主进程 + preload + IPC handlers
│  └─ renderer/  # Vue 3 应用（画布核心、UI 面板、状态）
├─ resources/stencils/   # 内置 stencil 资源
├─ build/                # 打包资源（icon、entitlements）
│  ├─ logo.png
│  ├─ logo.ico           # 由 pnpm icons 自动生成
│  └─ entitlements.mac.plist
├─ scripts/
│  ├─ dev.mjs            # 启动包装（清除 Electron 干扰变量）
│  └─ build-icons.mjs    # 把 logo.png 转成多尺寸 logo.ico
├─ tests/unit/           # vitest 用例
├─ electron.vite.config.ts
├─ electron-builder.yml  # 打包配置
└─ pnpm-workspace.yaml
```

---

## 4. 打包发布

### 4.1 准备图标

如果替换了 `build/logo.png`，需要重新生成 Windows 的多尺寸 `.ico`：

```bash
pnpm icons
```

该命令调 `scripts/build-icons.mjs`，把 PNG 转成包含 16/24/32/48/64/128/256 全套尺寸的 `build/logo.ico`，确保 Windows 任务栏、开始菜单、安装器图标都清晰。

### 4.2 平台特定打包

```bash
pnpm build:win      # Windows NSIS 安装包
pnpm build:mac      # macOS DMG + ZIP
pnpm build:linux    # Linux AppImage
```

每条命令实际包含两步：

1. `electron-vite build` — 编译 main / preload / renderer 到 `out/`
2. `electron-builder --[win|mac|linux]` — 把 `out/` + Electron 二进制打包成最终安装包

构建产物输出到 `release/` 目录：

```
release/
├─ WSVG-Setup-0.1.exe                  # Windows NSIS
├─ WSVG-0.1.dmg                        # macOS
├─ WSVG-0.1-mac.zip                    # macOS（应用商店外分发用）
└─ WSVG-0.1.AppImage                   # Linux
```

### 4.3 NSIS 配置

[electron-builder.yml](electron-builder.yml) 的 `nsis` 段：

```yaml
nsis:
  oneClick: false                       # 显示安装向导（不是一键安装）
  allowToChangeInstallationDirectory: true
  createDesktopShortcut: true
  createStartMenuShortcut: true
```

如需修改：编辑该文件后重新运行 `pnpm build:win`。

### 4.4 文件关联

[electron-builder.yml](electron-builder.yml) 中已配置：

```yaml
fileAssociations:
  - ext: wsvg
    name: WSVG Document
    role: Editor
```

安装后双击 `.wsvg` 文件会自动用 WSVG 打开。

### 4.5 代码签名（生产环境必做）

**Windows**：申请 EV / OV 代码签名证书后，配置环境变量：

```bash
set CSC_LINK=path/to/cert.pfx
set CSC_KEY_PASSWORD=your_password
pnpm build:win
```

**macOS**：申请 Apple Developer ID 后：

```bash
export CSC_LINK=path/to/DeveloperID.p12
export CSC_KEY_PASSWORD=your_password
export APPLE_ID=you@example.com
export APPLE_APP_SPECIFIC_PASSWORD=xxxx-xxxx-xxxx-xxxx
pnpm build:mac
```

electron-builder 会自动调用 `notarytool` 进行公证。

---

## 5. 部署到企业内网

### 5.1 离线安装

打包出的安装包是**全离线**的，不需要联网。直接把 `.exe` / `.dmg` 复制到目标机器执行即可。

### 5.2 静默安装（批量部署）

Windows NSIS 支持静默安装：

```bat
WSVG-Setup-0.1.exe /S /D=C:\Apps\WSVG
```

- `/S` — 无人值守静默模式
- `/D=...` — 指定安装目录（必须放最后）

可结合 SCCM / Intune / 域 GPO 推送。

### 5.3 自定义配置（可选）

如果需要为企业部署定制：

- **默认模板** — 把企业图标 / 流程模板放到 `resources/stencils/`，重新打包
- **应用名 / 包名** — 修改 [package.json](package.json) 的 `description` + [packages/shared/src/constants.ts](packages/shared/src/constants.ts) 的 `APP_NAME` + [electron-builder.yml](electron-builder.yml) 的 `productName / appId`
- **logo 替换** — 把 `build/logo.png` 换成新图，运行 `pnpm icons` 重新生成 ico

---

## 6. 升级

### 6.1 终端用户

下载新版本安装包覆盖安装即可。用户文档默认保存在系统文档目录，不会被升级清除。

### 6.2 自动更新（可选）

项目已集成 `electron-updater`。生产部署如需启用：

1. 配置 [electron-builder.yml](electron-builder.yml) 的 `publish` 段，指向企业内部更新服务器或 GitHub Releases
2. 在主进程加入自动检查更新的代码

详见 [electron-updater 官方文档](https://www.electron.build/auto-update)。

---

## 7. 故障排查

| 现象 | 可能原因 | 解决方法 |
|---|---|---|
| `pnpm dev` 启动后窗口不显示 | Electron 被父进程拦截 | 关闭集成终端，用独立终端运行 |
| 打包时报 `Cannot find module electron` | Electron 未通过 onlyBuiltDependencies 安装 | 删除 `node_modules` 后 `pnpm install --no-frozen-lockfile` |
| Windows 任务栏图标模糊 | logo.ico 缺多尺寸表示 | `pnpm icons` 重新生成 |
| macOS 启动提示"已损坏" | 未代码签名 | `xattr -cr /Applications/WSVG.app` |
| 打开旧 `.viso` 文件失败 | 0.1 已改为 `.wsvg` | 在 0.1 版用"导入 SVG"打开 |

---

## 8. 联系方式

- **开发者**：北京中科软通科技有限责任公司
- **版本**：0.1

更多使用细节见同目录下的 `USER_MANUAL.md`（使用手册）。
