# WSVG

一款 **wsvg 风格的 SVG 可视化编辑器**，基于 **Electron + Vue 3 + TypeScript + 原生 SVG** 构建。

> 画布与编辑器核心完全自研：选择、拖拽、缩放、旋转、连线、对齐分布、吸附、撤销/重做、剪贴板都直接在 SVG DOM 上实现，文档天然就是一份 SVG。

---

## 技术栈

| 层 | 选型 |
|---|---|
| 壳 | Electron 33 + electron-vite + electron-builder |
| 渲染 | Vue 3.5 + TypeScript 5.7 + Pinia + Element Plus |
| 画布 | 原生 SVG DOM + panzoom（无第三方图引擎） |
| SVG 导入 | svgson + DOMPurify + transformation-matrix + css-tree |
| 持久化 | `.wsvg`（带 viso 元信息的 SVG 文件）+ Zod 校验 |
| 导出 | SVG / PNG（Canvas）/ PDF（pdf-lib） |
| 扩展 | Stencil Pack（内置 + 用户） |

## 目录结构

```
viso/
├─ packages/
│  ├─ shared/     # 跨进程类型、Zod schema、IPC 通道常量
│  ├─ main/       # Electron main + preload + IPC + 原生菜单
│  └─ renderer/   # Vue 3 应用
│     └─ src/
│        ├─ app-shell/    # 顶栏、工具栏、工作区、状态栏
│        ├─ svg-core/     # 自研画布核心（canvas / selection / tools / commands）
│        ├─ ui-panels/    # 形状库、属性、图层、页面、右键菜单
│        ├─ stores/       # Pinia（document / tool / selection / stencil / app）
│        ├─ persistence/  # 文件读写 / 自动保存
│        ├─ import/       # 外部 SVG 导入与清洗
│        ├─ domain/       # 文档/页/图层工厂
│        └─ plugin-system/
├─ resources/stencils/    # 内置 Stencil Pack
├─ build/                 # 打包资源（图标、entitlements）
├─ tests/unit/            # vitest 用例
├─ electron.vite.config.ts
├─ electron-builder.yml
└─ pnpm-workspace.yaml
```

## 环境要求

- Node.js ≥ 20（推荐 22）
- pnpm ≥ 9
- Windows 10+ / macOS 13+ / 主流 Linux

## 快速开始

```bash
# 安装依赖
pnpm install

# 开发模式（启动 Electron + Vite HMR）
pnpm dev

# 类型检查
pnpm typecheck

# 单元测试
pnpm test

# 打包
pnpm build:win      # Windows NSIS
pnpm build:mac      # macOS dmg + zip
pnpm build:linux    # Linux AppImage / deb
```

> **在 Trae / VSCode 集成终端中运行时**：父进程会注入 `ELECTRON_RUN_AS_NODE=1` 等变量，
> 会强制子进程 Electron 降级到 Node 模式。`scripts/dev.mjs` 会自动清除这些变量，
> 请始终通过 `pnpm dev` 而不是直接 `electron-vite dev` 启动。

## 主要功能

- **画布交互**：单击 / Shift+点选 / 左键圈选（支持 Shift 连续叠加）/ 全包 vs 半包两种圈选模式
- **变换**：8 个缩放控点 + 旋转控点（Shift 按 15° 步进），实时光标反馈
- **连线**：四向端口悬停，直线 / 折线 / 曲线三种路由，支持多段顶点（"+" 中点插入），端点可与节点粘连或自由放置
- **对齐与分布**：左/右/上/下/水平居中/垂直居中，水平/垂直等距
- **形状库**：基础图形 / 流程图 / 线条 / 箭头四类内置 stencil，拖入或双击插入
- **导入 / 导出**：导入任意 `.svg`；导出为 `.svg` / `.png` / `.pdf`
- **文件格式**：原生 `.wsvg`（仍是有效 SVG，可用任意 SVG 浏览器打开）
- **未保存提醒**：编辑后关闭窗口、菜单退出、Alt+F4 都会弹出确认对话框
- **历史**：覆盖所有画布操作的 undo/redo（Ctrl+Z / Ctrl+Y）

## 架构要点

- **安全基线**：`contextIsolation: true` + `sandbox: true`；preload 通过白名单 `window.viso` 暴露 API，绝不透出 `ipcRenderer`；严格 CSP。
- **画布是 DOM，不是抽象树**：所有形状、连线、组都是真实的 `<svg>` 子元素，通过 `data-viso-*` 属性携带语义。文档即 SVG，保存就是序列化。
- **历史 = MutationObserver + innerHTML 快照**：`withHistory(label, fn)` 包裹一段 DOM 变更，事务提交时对比前后快照入栈，并通过订阅机制驱动文档脏标记。
- **选择模型**：Pinia 用 `shallowRef + Set<SVGGraphicsElement>` 直接持有 DOM 节点引用，绕开 Vue 的深度代理。
- **命令系统**：UI / 菜单 / 快捷键 / 右键菜单统一走中央 `CommandRegistry`。
- **多页**：`<g data-viso-page>` + `<g data-viso-layer>` 的层级结构在 SVG 内部表达。

## 关键文件索引

- 画布构建：`packages/renderer/src/svg-core/canvas/createCanvas.ts`
- 选择 / 圈选：`packages/renderer/src/svg-core/selection/install.ts`
- 拖动：`packages/renderer/src/svg-core/tools/dragger.ts`
- 缩放与旋转：`packages/renderer/src/svg-core/tools/transform.ts`
- 端口与连线：`packages/renderer/src/svg-core/tools/port.ts` + `routing.ts`
- 连线编辑：`packages/renderer/src/svg-core/tools/edgeEditor.ts`
- 历史：`packages/renderer/src/svg-core/commands/history.ts`
- 工具栏 / 文件操作：`packages/renderer/src/app-shell/ToolBar.vue` + `fileActions.ts`
- 属性面板：`packages/renderer/src/ui-panels/PropertyPanel/PropertyPanel.vue`
- 形状库：`packages/renderer/src/svg-core/shapes/registry.ts`
- 主进程窗口与关闭确认：`packages/main/src/index.ts`

## 许可证

Apache2.0
