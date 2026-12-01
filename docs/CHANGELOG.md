# 变更与复验记录

本文按时间倒序记录 **DEEPDEMOS 档案库**（`RhineLabUI`）的里程碑交付与实机复验日志。现行基线、资产校验与调试速查见 [网页交接](HANDOFF.md)；设计与动效唯一真相见 [设计规范](DESIGN.md)。

---

## 2026-12-02

- **对齐 `ds-demos-showcase` 前端技术栈（React 18 + Ring UI 7 + Tailwind CSS 4 + pnpm）**：
  - 将工具链迁移至 `pnpm >=10.0.0` / `Node >=24.0.0` / `Vite 8` / `Vitest 5` / `TypeScript 6` / `ESLint 10`，并移除独立 PWA、Cloudflare Pages 与 Vercel 打包部署管线。
  - 引入 `@jetbrains/ring-ui-built@7.0.131` 与禁用 Preflight 的 Tailwind CSS 4（`@layer theme, utilities;`），设立 [src/components/ui/](../src/components/ui/index.ts) 边界并通过 [check-ui-contract.mjs](../scripts/check-ui-contract.mjs) 校验全库 UI 契约。
  - 将 2D 浮层与交互整体重构为纯受控 React 18 组件 `<ArchiveShowcase />`（[src/index.ts](../src/index.ts)）与 CSS Modules，完整保留暖纸无底审美、8 层微粒光雾蚀刻（[EtchMaskDefs.tsx](../src/components/archive-showcase/EtchMaskDefs.tsx)）与 Three.js 核心场景，并通过 [src/preview/PreviewApp.tsx](../src/preview/PreviewApp.tsx) 保留 `?scene=`/`?data=`、`window.__DEEPDEMOS_DATA__` 与 `window.rhine` 兼容。
  - 更新 Vitest 组件单测（[ui.test.tsx](../src/components/ui/__tests__/ui.test.tsx)、[ArchiveShowcase.test.tsx](../src/components/archive-showcase/__tests__/ArchiveShowcase.test.tsx)）与构建裁剪脚本，维持无业务数据仓库契约。

## 2026-12-01

- **同区原地相纸详情取代右侧抽出卡（`59c1d89`）**：桌面与横屏展开详情不再从档案盒右侧抽出独立详情卡，镜头也不再侧移重构图。暖棉纸正文与相纸照片共用同一张 3D 模切纸卡 `DetailCoverSticker`，仅内框以 `28×16` 8 层对角微粒光雾蚀刻原地融换（离场 `820 ms` / 回场 `720 ms`，中途反向沿用当前进度），外框白边、哑光纸背与接触投影全程原位不动；[scene-detail-camera.ts](../src/scene-detail-camera.ts) 的 `solveFixedDetailCameraPose()` 去除 `drawer` 侧移分支（`drawer` 仅保留给竖屏阅读层的 `frameCenterY` / `frameHeight` 抬升）；`rhine.stats()` 新增 `coverDissolve` 运行态。新增 [check-detail-cover.mjs](../scripts/check-detail-cover.mjs)，校验 3D 相纸命中、开合双向中途反接与减少动态效果瞬态落定，浏览器脚本增至 6 项并接入 `test:browser`。

- **展示封面改为平面 3D 模切哑光相纸（`017ba54`）**：中部展示图从贴玻璃的平面画布升级为独立 3D 模切纸片（`4.50 × 2.38`、`1952 × 1032` 高清画布 / 总览 `0.5×` LRU），具备 `COVER_PAD = 18` 暖象牙白模切边、`19 px` 外缘圆角、`8 px` 内框、纸齿肌理与清漆反光、独立纸背与四周接触投影（不使用 `polygonOffset`）；受光耦合卡槽底部光条与抬起透明度，总览快速切档与模型重排清面阶段防串图隐藏；统计数据改印于内框安全边距内并支持详情态悬停下划线。

- **Agent 交接手册扩展（`6fe7665`）**：[HANDOFF.md](HANDOFF.md) 补齐 60 秒自举路径、文档单一真相源路由、运行时架构图、任务→源码→验证脚本路由表、不可破坏不变量与避坑清单、`window.rhine` 接口速查与验证命令矩阵，并由根 [AGENTS.md](../AGENTS.md) 交叉引用。

## 2026-11-30

- **架构收口、PWA/Cloudflare 缓存分层与文档归属定案（I2/I3，基于 `6031517`）**：落实 [AUDIT.md](AUDIT.md) 剩余高优结构债——
  - **P1-2 重排分帧刷缓存**：[scene.ts](../src/scene.ts) 将模型重排 `swap` 帧拆为三阶段（`swapStage 1 → 2 → 3`）：交换首帧只切状态与应用元数据覆盖，次帧释放旧缓存纹理，第三帧重绘并绑定 `1024×743` 卡面与贴纸，`finishRearrange()` 保证中途打断仍完整落定。
  - **P1-3 场景核心模块化**：从基线 7,929 行 [scene.ts](../src/scene.ts) 拆出 8 个独立领域模块（[scene-fields.ts](../src/scene-fields.ts)、[scene-underlight-shaders.ts](../src/scene-underlight-shaders.ts)、[scene-detail-meshes.ts](../src/scene-detail-meshes.ts)、[scene-detail-camera.ts](../src/scene-detail-camera.ts)、[scene-card-painting.ts](../src/scene-card-painting.ts)、[scene-pointer.ts](../src/scene-pointer.ts)、[scene-materials.ts](../src/scene-materials.ts)、[scene-render.ts](../src/scene-render.ts)），主文件缩减至 5,655 行（约 29%），大幅降低单文件认知负载。
  - **P1-4 数据容器工厂化**：[data.ts](../src/data.ts) 暴露 `createArchiveStore()` 工厂与 `ArchiveDataSource` 只读接口（保留默认实例与向后兼容导出）；[archive-loop.ts](../src/archive-loop.ts) 与 `ArchiveScene` 全面改为通过注入 `ArchiveDataSource` 读取数据，不再直接耦合全局单例；新增 [check-store.mjs](../scripts/check-store.mjs) 隔离单测并纳入 `test:unit` / `test:data`。
  - **P1-9 Cloudflare 全量减黑名单打包**：`scripts/package-cloudflare.mjs` 改为遍历 `dist/` 全量减去显式黑名单（未哈希 GLB 与字体构建元文件）并执行 `dist − packaged === blacklist` 差集校验，`release/cloudflare/latest.json` 输出 `releaseFiles` 供 `scripts/check-cloudflare-deployment.mjs` 校验全量发行文件。
  - **P1-10 PWA 缓存分层**：`scripts/build-pwa.mjs` 与 `scripts/pwa-worker.js` 将预缓存收敛为核心外壳、JS/CSS、版本化 GLB、厂商 SVG、图标、40 份 TXT 与许可声明（≤ 120 个文件），将 753 个 MiSans `.woff2` 字体分片与 `/assets/covers/*` 封面转为运行时按需缓存；`scripts/check-pwa-redirect.mjs` 新增分层缓存断网单测。
  - **§5.4 文档归一**：[DESIGN.md](DESIGN.md) 确立为动效规范唯一真相；从 [HANDOFF.md](HANDOFF.md) 拆出本文档；[DATA-INTEGRATION.md](DATA-INTEGRATION.md) 补齐 `?scene=`/`?data=` 深链、重排行为与 `createArchiveStore()` 说明；同步更新历史 `PWA.md`、`CLOUDFLARE-DEPLOYMENT.md`、[AGENTS.md](AGENTS.md)、[AUDIT.md](AUDIT.md) 与 [README.md](../README.md)。

- **总体审计复核与技术栈债清理 I1（已合入 `6031517`）**：落实 [AUDIT.md](AUDIT.md) I1 主体稳定性与低风险技术栈债清理——补齐 `src/main.ts` `frame()` `try/catch/finally` 防永久停帧与 `isSettled` 停帧降频（经 [render-state.ts](../src/render-state.ts) `isDirty` 实时唤醒并在 `contextLost` 降频）、`motionCustom` 区分（含旧缓存自动迁移）与 `prefers-reduced-motion` 实时监听、`#result-count` `aria-live="polite"`；补齐 [scene.ts](../src/scene.ts) `webglcontextlost`（`preventDefault()`、暂停渲染与无底恢复提示）/`webglcontextrestored` 与画布动态 `aria-label`；新建 [url.ts](../src/url.ts) 收敛全部 URL/协议白名单并增补 [check-url.mjs](../scripts/check-url.mjs)；补齐 `.three-scene:focus-visible`、`.search-field:focus-within` 与触屏 `.model-vote-row`/恢复按钮 `44px` 命中区；新增 [run-tests.mjs](../scripts/run-tests.mjs) 统一暴露 `test:unit` / `test:data` / `test:browser`；删除零引用 `src/code39.ts`、`scripts/analyze-reference-audio.mjs` 及死导出，合并 `CARD_BOUNDS` 与 `clamp01`，在 [tsconfig.json](../tsconfig.json) 开启 `noUnusedLocals`/`noUnusedParameters`；[vite.config.ts](../vite.config.ts) 拆分 `three` vendor chunk，修复 `CF_PAGES=1` 二次构建残留与 `vercel.json` 失效 `assembly` 规则。经两轮独立只读复核达成零阻断、零应修。

- **模型排序重排与新增代码审计（已合入 `b1b7dc0`）**：交付约 `6.16 s` 的可打断排序重排、排序后立刻收拢票数面板、横移一列宽的可见性扩展，以及悬停卡面模型名／厂商图标补齐。修复交换／中断清缓存丢弃覆盖值、连续排序中断丢失高度混合快照、鼠标选模型后收拢丢焦点与重复收拢取消回归显现回调等问题。新增 [check-rearrange.mjs](../scripts/check-rearrange.mjs) 验证焦点、覆盖值优先级、三次连续重排实例矩阵连续性、完整动画、导航中断、数据集替换与减少动态效果；[check-archive-visibility.mjs](../scripts/check-archive-visibility.mjs) 补充左右横移 `5.1` 的可见点穷举覆盖。

## 2026-11-29

- **移除收藏界面并预留数据层接口（已合入 `8aef5c3`）**：移除收藏入口、弹窗分支与 `rhine-saved` 读写，`#mobile-dock` 只保留「检索」；数据层保留 `bookmarkScope`、`getArchiveBookmarkScope()`、`hasStableArchiveId()` 与 `previousStableId` 预留接口。同步清理 `gamepad.ts` 的 `Home` 收藏热键并更新恢复页文案。
- **技术债清理（已合入 `0f838c1`）**：移除无消费者 `archive-assembly.glb`、`scripts/check-assembly.mjs`、6 份失效参考页与 `@kitlangton/rolling-number` 依赖，统一迁移至 [archive-cassette.glb](../public/assets/archive-cassette.glb)。
- **冷启动优化与原生移动/平板三档 UI 重构（已合入 `6292990`）**：由 [index.html](../index.html) 和 `src/startup.css` 直接绘制启动页，`src/startup-shell.ts` 异步加载主包（首屏绘制 `1348 ms → 296 ms`），重写 [viewport-layout.ts](../src/viewport-layout.ts) 为原生 1:1 CSS 像素 `desktop / phone / tablet` 三档，新增 [mist-dissolve-surface.ts](../src/mist-dissolve-surface.ts) 统一驱动 `#mobile-dock`、`#mobile-detail-back`、`#mobile-detail-sheet` 与 `.terminal-modal`。
- **详情旋转手势结束后悬停自动恢复（已合入 `ebb4551`）**：记录最后鼠标位置并在旋转落定后补算一次悬停，新增无依赖 CDP 回归脚本 [check-detail-hover.mjs](../scripts/check-detail-hover.mjs)。

## 2026-11-28

- **DeepDemos 启动品牌化、纯无底 `#toast`、紧凑票数排版、按模型重排与共享炭黑指示器（已合入 `402dabe`）**：新增 `src/mist-dissolve-toast.ts` 与 [model-votes-indicator.ts](../src/model-votes-indicator.ts)，实现 `×4.82(63)` 紧凑排版、可逆重排与唯一共享左侧炭黑竖条。
- **左上角「模型票数」面板与全流程微粒光雾溶解（已合入 `cd0f035`）**：新增 [mist-etch-dissolve.ts](../src/mist-etch-dissolve.ts)、[model-votes-data.ts](../src/model-votes-data.ts)、`src/model-votes-panel.ts` 与 [check-model-votes.mjs](../scripts/check-model-votes.mjs)，统一覆盖 `#model-votes-panel`、`.clean-archive-title` 与 `#clean-archive-cover`。

## 2026-11-27 及更早

- **单一网页架构收口与移除旧 2D HUD（已合入 `178e92c`）**：删除旧 2D HUD、系统设置面板、360° 模型查看器与 `SharedDepthAO`（SSAO），保留纯净单画布与硬件深度景深。
- **GPU 降载、停帧 0% 绘制复用与 8 卡连扫合批（已合入 `8ba26d1` / `42dd724`）**：RTX 3060 D3D11 实测详情旋转单帧 GPU `15.26 ms → 8.28 ms`，静置/失焦达成 `renderedDelta: 0`（0 次 WebGL 绘制）；右上角封面预览改 HiDPI `<canvas>` 双画布连扫合批。
- **外部数据接口与 40 份同源封面托管（已合入 `b75ac81`）**：建立动态数据归一化、`window.rhine` 接口与 40 份静态封面同源托管。
- **资产基线核验（`0ca0f80` / `dfe10fa`）**：核对 `archive-cassette.glb` SHA-256 及外壳/入场基准。
