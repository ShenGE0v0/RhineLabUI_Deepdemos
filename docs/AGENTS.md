# 开发规范与交付流程

本文档规定 **DEEPDEMOS 档案库**（仓库 `RhineLabUI`）的代码边界、编码红线、验证命令与交付工作流，与同目录其他文档的分工如下：

- [开发规范与交付流程](AGENTS.md)（本文）：技术限制、编码红线、命令速查与审核交付规则。
- [网页交接](HANDOFF.md)：当前 Git 基线、资产 SHA-256、调试控制台接口与剩余待办。
- [设计规范](DESIGN.md)：当前生效的网页形态、三维阵列、卡匣外观、布光、动效（唯一真相）、卡面与音频规范。
- [总体审计与整改设计](AUDIT.md)：分领域审计结论、分级问题清单与迭代整改状态。
- [变更与复验记录](CHANGELOG.md)：按时间顺序记录的里程碑合入与实机复验日志。
- 本地工作区 `../../design-preview/README.md` 记录 Blender 生产源、GLB 导出链与建模注意事项。

---

## 技术边界与范围约束

1. **对齐主站（`deepdemos/ds-demos-showcase`）的前端技术栈**：
   - 包管理与运行时：**Node.js `>=24.0.0` + pnpm `>=10.0.0`**。
   - 视图层与基础 UI：**React 18（`18.3.1`）+ TypeScript 6 + Vite 8 + Vitest 5**，2D 浮层通过受控组件 `<ArchiveShowcase />`（[src/index.ts](../src/index.ts)）托管，基础交互控件统一经 [src/components/ui/](../src/components/ui/index.ts) 接入 **JetBrains Ring UI 7（`@jetbrains/ring-ui-built`）**，并用 `pnpm check:ui`（[check-ui-contract.mjs](../scripts/check-ui-contract.mjs)）强制守卫组件边界（`src/components/ui/**` 之外禁止直接导入 Ring UI 或裸写 `<button>/<input>/<textarea>/<select>`）。
   - 样式隔离：**Tailwind CSS 4（`@tailwindcss/vite`，按 `@layer theme, utilities;` 引入，禁用 Preflight）+ CSS Modules**，保持无底暖纸审美与与主站互不污染的样式边界。
   - 3D 内核与动效：继续保留 Three.js 核心场景（`src/scene.ts`、`src/scene-*.ts`、`src/archive-*.ts`）与 8 层 SVG `<mask>` 微粒光雾蚀刻系统（[mist-etch-dissolve.ts](../src/mist-etch-dissolve.ts)、[EtchMaskDefs.tsx](../src/components/archive-showcase/EtchMaskDefs.tsx)）。
2. **维护范围**：仅维护本项目的网页组件及配套 Vite 本地预览构建；独立 PWA、Cloudflare Pages / Vercel 打包管线，以及早期 Wallpaper Engine 桌面壁纸与 DSH Desktop 衍生主题均已移除。
3. **资产与媒体边界**：
   - 严禁在生产源码或构建包中嵌入原参考视频。
   - 严禁通过普通网页接口伪造本地桌面文件系统集成。
   - 三维模型资产统一由 Blender 5.2（经 Blender MCP 或生产脚本）维护，保留同级 `design-preview/` 中的源文件与导出脚本，并与 `public/assets/` 保持字节/SHA-256 一致。
4. **已废止机制提醒**：早期上游的 2D 逐帧开机片头、Novecento 授权字体、进入详情磨砂变透明解密、17 类交互音效，以及 Wallpaper Engine 桌面壁纸端、桌面工作台、外部音频频谱律动与 3D 卸载开关均已从产品逻辑移除，编写新功能或更新文档时不得恢复对这些机制的依赖。

---

## 交付工作流

所有非只读改动严格执行五步流程，**用户是最后一道终审**：

1. **实现改动**：在明确方案与修改范围后编写代码或修改资产。
2. **本地自测**：运行类型检查、内容校验、全量构建及与改动范围匹配的检查脚本（见下文命令速查）。涉及 Blender 资产导出时，需核对源文件导出物与 `public/assets/*.glb` 的 SHA-256。
3. **独立只读子代理审核**：由独立于实现者的只读子代理审查实际改动文件、调用方与受影响脚本/文档，按三级标准输出清单：
   - **阻断**：功能失效、回归或构建失败，必须修复；
   - **应修**：逻辑瑕疵、边界遗漏或维护隐患，建议修复；
   - **可忽略**：风格或命名建议，记录即可。
4. **修正与复验**：逐一处理审核意见并复跑相关验证；不采纳的条目必须写明具体理由。
5. **呈报四项交付报告**：向用户输出完整交付报告，包含：① 改动文件与具体内容；② 已跑验证命令与实测结果；③ 子代理审核意见与处置；④ 需用户拍板事项。

> **提交禁令**：**未经用户终审明确通过，严禁执行 `git commit`、`git push` 或 `git merge`**（除非用户在当轮对话中明确说明免审）。

---

## 编码与验证红线

### 数据与安全
- **无数据仓库约束**：`content/archives.json` 必须为空结构，禁止提交作品记录、提示词、作者、统计榜单、TXT 或作品封面。业务与测试资料只允许在 Git 忽略的 `.local-test-data/` 或外部接口；生产构建不得收录。仅显式 `pnpm build:demo` 允许把本地快照嵌入 Git 忽略的 `dist/` 供本机演示预览，产物不得提交或发布。本地测试可保留原槽位，但线上数据支持任意非空列与条数。修改数据接入后运行 `pnpm test:data`，详见 [数据说明](../content/README.md)。
- **防御性存储与解析**：读写 `localStorage` 必须使用项目现有的容错封装（禁止裸调 `getItem`/`setItem` 或裸 `JSON.parse` 崩溃）；存储配额超限或隐私模式写入失败时应降级为内存态并提示用户。
- **着色器与贴图兼容**：
  - Windows Chrome ANGLE（D3D11）下，GLSL 中对变量做分数次幂 `pow(x, y)` 时必须先做 `x > 0.0001`（或 `max(x, 0.0001)`）防护，避免 NaN 黑块。
  - glTF UV 原点在左上角，`GLTFLoader` 加载的贴图默认为 `flipY = false`；贴到 glTF 网格 UV 的手动 `THREE.CanvasTexture` 需保持 `flipY = false`，`PlaneGeometry` 详情表面贴图统一复用 [scene-detail-meshes.ts](../src/scene-detail-meshes.ts) 的 `createDetailSurfaceTexture()`（`flipY = false` 配 `repeat.y = -1` / `offset.y = 1`），`scene.ts` 现有卡面/徽章画布贴图保持默认 `flipY = true`。
  - 使用 `normalizeArchiveScene()` 在运行时对 Blender 导出的卡匣几何做 X 轴归中与 Y 轴落零，不依赖修改 GLB 坐标原点。

### 调试与截图规范
- **截图目录**：调试截图、对比截图与回归检查截图统一保存在与仓库同级的 `../RhineLabUI-screenshots/`（按任务建子目录），测试结束后仅保留必要的对照图。自动化脚本通过 `scripts/test-screenshot-path.mjs` 解析保存路径。
- **抓图脚本注意点**：运行 `node scripts/dev-shot.mjs <url> [out.png] [js] [ms]` 时，注意第 4 个脚本参数（`process.argv[5]`）若传 `0` 会回落为默认等待 `9000 ms`；需要抓动画中途帧时应传入 `1` 并在 JS 表达式内自行用 `setTimeout` 控制精确时刻。

### 常用验证命令速查

全部命令在 `RhineLabUI/` 根目录运行，完整脚本列表见 [package.json](../package.json)：

| 用途 | 命令 |
| --- | --- |
| 启动本地开发服务 | `pnpm dev`（或指定端口 `pnpm dev -- --port 5173`） |
| TypeScript 静态类型检查 | `pnpm typecheck` |
| ESLint 静态检查 | `pnpm lint` |
| UI 组件边界契约检查 | `pnpm check:ui` |
| Vitest 组件单测 | `pnpm test` |
| 校验无数据仓库空结构 | `pnpm export:archives` |
| 校验无数据约束、数据结构与本地测试机制 | `pnpm check:content` |
| 运行全部纯 Node 单元与逻辑检查（21 项） | `pnpm test:unit` |
| 运行数据导出与数据层全量校验（5 项） | `pnpm test:data` |
| 运行浏览器端回归套件（需 Playwright） | `pnpm test:browser`（本地缺依赖时跳过；CI 或 `-- --require-browser` 下失败） |
| 生产构建与字体/资产裁剪 | `pnpm build` |
| 本地演示构建（仅本机预览，产物不得发布） | `pnpm build:demo`，随后 `pnpm preview:demo`（默认读取 `.local-test-data/deepdemos/`，仅写入被忽略的 `dist/`） |
| 校验卡匣 GLB 结构 | `node scripts/check-shell.mjs` |
| 校验冷启动、入场四阶段与减少动态效果 | `node scripts/check-startup-motion.mjs`（校验静态首屏绘制、脚本失败恢复、节点复用、四阶段入场与零编译；默认访问 `5190`，可用 `REVIEW_URL` / `PLAYWRIGHT_MODULE` / `REVIEW_CHANNEL` 覆盖） |
| 校验循环阵列与可见性 | `node scripts/check-loop.mjs`、`node scripts/check-archive-visibility.mjs` |
| 校验视口适配 | `pnpm check:viewport` |
| 校验触屏导航、详情阅读层与票数面板 | `node scripts/check-touch-layout.mjs`（校验 `#mobile-dock` / `#mobile-detail-back` / `#mobile-detail-sheet`、封面轻触进详情与防陈旧封面误触、弹窗反向微粒溶解、指针切换焦点恢复、详情构图与票数面板；默认访问 `5190`，可用 `REVIEW_URL` / `PLAYWRIGHT_MODULE` 覆盖） |
| 校验详情旋转后悬停恢复 | `node scripts/check-detail-hover.mjs`（默认访问 `5190/?scene=detail`，可用 `REVIEW_URL` 覆盖） |
| 校验相纸详情原地融换、双向中途反接与减少动态效果 | `node scripts/check-detail-cover.mjs`（需 `pnpm dev -- --port 5191`；默认访问开发服 `5191/?scene=detail`，可用 `REVIEW_URL` / `PLAYWRIGHT_MODULE` / `REVIEW_CHANNEL` 覆盖） |
| 校验模型重排、动态覆盖与中断连续性 | `node scripts/check-rearrange.mjs`（需 `pnpm dev -- --port 5191`；默认访问开发服务 `5191`，通过源码模块检查真实实例矩阵；支持 `REVIEW_URL` / `PLAYWRIGHT_MODULE` / `REVIEW_CHANNEL`） |
