# RhineLabUI 网页交接（Agent 快速接手手册）

> 本文档面向接手本仓库的 AI Agent 与协作者，提供**项目元数据、60 秒自举路径、源码路由、不可破坏不变量、调试接口与验证矩阵**。设计细则、开发红线与历史日志分别归属各自唯一真相源文档（见 §2），不在此重复展开。

| 字段 | 当前值 |
| --- | --- |
| 项目 / 仓库 | **DEEPDEMOS 档案库**（`RhineLabUI` / `rhine-lab-analysis-os`） |
| 维护范围 | 仅网页端（含 PWA 与 Cloudflare Pages / Vercel 静态部署）；桌面壁纸端与音频系统已移除 |
| 技术栈 | TypeScript + Three.js + Vite + 原生 DOM/SVG/Canvas（**禁止引入前端 UI 框架，禁止启用前端/动效 Skill**） |
| 运行环境 | Node.js `>= 20.19`（20.x）或 `>= 22.12`（运行 `test:unit` / `test:data` 需含 `--experimental-strip-types` 的 Node `>= 22.12`）；浏览器需支持 WebGL 2 |
| 代码基线 | 以 `git log -1` 为准（当前 `59c1d89`；里程碑链：`6031517` 审计 I1 → `1621c4c` 审计 I2/I3 结构解耦与缓存分层 → `017ba54` 平面模切相纸封面 → `59c1d89` 同区原地相纸详情） |
| 核心 3D 资产 | [archive-cassette.glb](../public/assets/archive-cassette.glb) · SHA-256：`3709431D763F8BE1B7975DBA1614B690C6AF41D2D121F2C4E6CE326D2973C830` |

---

## 1. Agent 接手 60 秒自举路径

1. **按顺序建立上下文**：
   - 先读 [开发规范与交付流程](AGENTS.md)（锁定技术边界、编码红线、五步交付流程与**提交禁令**）。
   - 再读本文（确定模块位置、运行时不变量与验证命令）。
   - 仅按当前任务需要，打开 §2 中对应的唯一真相源文档，避免全量通读浪费上下文。
2. **先跑基线自检**（纯 Node，无需浏览器）：
   ```sh
   npx tsc --noEmit && npm run test:unit && npm run test:data
   ```
3. **严守交付闭环**：所有非只读修改必须遵循 **实现 → 本地自测 → 独立只读子代理审核 → 修正复验 → 四项交付报告**；**未经用户终审明确同意，禁止执行 `git commit`、`git push` 或 `git merge`**。

---

## 2. 文档单一真相源路由

改动或查规范时只认下表中的权威文档，不得在不同文档间复制粘贴同一套参数：

| 主题 | 权威文档 | 何时查阅 |
| --- | --- | --- |
| 代码边界、红线、命令速查、五步交付 | [AGENTS.md](AGENTS.md) | 每次接手必读 |
| 视觉、布光、卡匣规格与**全站动效唯一真相** | [DESIGN.md](DESIGN.md) | 修改 UI、样式、动效、3D 镜头或布光前 |
| 外部数据接入、`?scene=`/`?data=`、`window.rhine`、`modelVotes`、`createArchiveStore()` | [DATA-INTEGRATION.md](DATA-INTEGRATION.md) | 修改数据层、外部注入、票数榜单或深链前 |
| 内置 `archives.json` 字段格式、TXT 导出与本地测试数据隔离 | [content/README.md](../content/README.md) | 修改空数据契约或外部接入前 |
| PWA 安装、分层缓存与更新恢复页 | [PWA.md](PWA.md) | 修改 `build-pwa.mjs`、`pwa-worker.js` 或 `update.html` 前 |
| Cloudflare Pages 黑名单打包、缓存头与 308 兼容 | [CLOUDFLARE-DEPLOYMENT.md](CLOUDFLARE-DEPLOYMENT.md) | 修改构建产线、打包脚本或 `_headers` 前 |
| 六领域总体审计结论、整改状态与剩余低优债 | [AUDIT.md](AUDIT.md) | 规划重构、排查技术债前 |
| 按时间倒序的里程碑合入与实机复验日志 | [CHANGELOG.md](CHANGELOG.md) | 追溯历史演进与过往回归记录时 |
| 上游 PR #15 渲染优化署名 | [PR15-ATTRIBUTION.md](PR15-ATTRIBUTION.md) | 涉及帧复用/渲染统计归属时 |
| Blender 5.2 生产源与 GLB 导出链 | 仓外同级目录 `../../design-preview/README.md` | 仅本地美术工作区存在时；否则以仓库 GLB 及 SHA-256 为准 |

---

## 3. 运行时架构与数据流一览

```text
[冷启动薄入口]
  index.html + src/startup.css (首屏绘制) ──▶ src/startup-shell.ts (?scene 隐藏按钮 & 故障可恢复)
                                         │ dynamic import
                                         ▼
[应用编排层]                     src/app-entry.ts（空态/数据门控）→ src/main.ts (frame() try/catch/finally + isSettled 降频 + window.rhine)
                                   ├── 数据层: content/archives.json（空）─▶ src/data.ts (createArchiveStore / ArchiveDataSource)
                                   │          + src/data-source.ts (启动注入/5s 超时) + src/url.ts (URL 白名单)
                                   │          + src/model-votes-data.ts (榜单归一化)
                                   ├── 2D 无底浮层 (统一微粒蚀刻溶解):
                                   │          src/mist-etch-dissolve.ts / src/mist-dissolve-surface.ts
                                   │          ├─ block-dissolve-title.ts (右上角标题)
                                   │          ├─ clean-cover-preview.ts  (右上角 HiDPI 双画布封面)
                                   │          ├─ mist-dissolve-toast.ts  (无底 #toast)
                                   │          ├─ model-votes-panel.ts + model-votes-indicator.ts (模型票数 & 共享炭黑竖条)
                                   │          └─ viewport-layout.ts      (desktop / phone / tablet 原生 CSS 像素)
                                   └── 3D 场景层: src/scene.ts (ArchiveScene 状态机，注入 ArchiveDataSource)
                                              ├─ scene-fields.ts            (常量/波浪/重排数学)
                                              ├─ scene-underlight-shaders.ts (底槽补光与表面 GLSL 补丁)
                                              ├─ scene-detail-meshes.ts     (3D 贴纸/相纸详情/微蚀开关)
                                              ├─ scene-detail-camera.ts     (详情恒定长焦取景)
                                              ├─ scene-card-painting.ts     (纯文本 Canvas 卡面/悬停卡/标签；贴纸由 detail-card-surface.ts 绘制)
                                              ├─ scene-materials.ts         (卡匣材质配置与阴影源选择)
                                              ├─ scene-pointer.ts           (指针/拖拽/惯性/滚轮，getter 读态)
                                              ├─ scene-render.ts            (帧复用判定与阴影节流)
                                              └─ render-state.ts + archive-*.ts (循环阵列/可见性/光照/拖拽物理)

[构建与发布管线]
  export-records.mjs ─▶ tsc ─▶ vite build (three vendor chunk) ─▶ build-pwa.mjs (55 核心预缓存 + 按需字体分片)
                                                                       └─▶ package-cloudflare.mjs (dist 全量 − 7 黑名单 + _headers/404.html = 814 文件)
```

---

## 4. 任务 → 源码 → 验证脚本路由表

> 纯 Node 校验脚本优先通过 `npm run test:unit` / `npm run test:data` 统一运行；如需单跑 `scripts/check-*.mjs`，请按 [run-tests.mjs](../scripts/run-tests.mjs) 附加 `--experimental-strip-types`（基于 `node:test` 的脚本另加 `--test`）。

| 改动目标 | 主要源码文件 | 建议立即运行的校验 |
| --- | --- | --- |
| 冷启动首屏与加载恢复 | [index.html](../index.html)、[startup.css](../src/startup.css)、[startup-shell.ts](../src/startup-shell.ts)、[app-entry.ts](../src/app-entry.ts)、[startup.ts](../src/startup.ts) | `npm run build` + `check-startup-motion.mjs`（预览服 `5190`） |
| 3D 总览阵列、入场与模型重排 | [scene.ts](../src/scene.ts)、[scene-fields.ts](../src/scene-fields.ts)、[archive-loop.ts](../src/archive-loop.ts)、[archive-visibility.ts](../src/archive-visibility.ts) | `npm run test:unit` + `check-rearrange.mjs`（开发服 `5191`） |
| 卡匣材质、底槽补光与 GLSL 着色器 | [scene-materials.ts](../src/scene-materials.ts)、[scene-underlight-shaders.ts](../src/scene-underlight-shaders.ts)、[archive-slot-underlight.ts](../src/archive-slot-underlight.ts)、[archive-lighting.ts](../src/archive-lighting.ts)、[archive-overview-look.ts](../src/archive-overview-look.ts)、[archive-surfaces.ts](../src/archive-surfaces.ts) | `npx tsc --noEmit` + `check-appearance.mjs` + `check-shell.mjs` |
| 详情镜头、3D 贴纸与原地相纸详情 | [scene-detail-camera.ts](../src/scene-detail-camera.ts)、[scene-detail-meshes.ts](../src/scene-detail-meshes.ts)、[scene-card-painting.ts](../src/scene-card-painting.ts)、[detail-card-surface.ts](../src/detail-card-surface.ts)、[detail-card-selection.ts](../src/detail-card-selection.ts) | `npm run test:unit` + `check-detail-hover.mjs`（`5190/?scene=detail`）+ `check-detail-cover.mjs`（开发服 `5191/?scene=detail`） |
| 指针拖拽、惯性滑行与滚轮交互 | [scene-pointer.ts](../src/scene-pointer.ts)、[archive-drag.ts](../src/archive-drag.ts) | `check-archive-drag.mjs` + `check-detail-hover.mjs` |
| 渲染循环、停帧复用、WebGL 丢失与画质 | [main.ts](../src/main.ts)、[scene-render.ts](../src/scene-render.ts)、[render-state.ts](../src/render-state.ts)、[render-quality.ts](../src/render-quality.ts)、[quality-renderer.ts](../src/quality-renderer.ts) | `check-render-updates.mjs` + `check-quality.mjs` + `check-pr15-port.mjs` |
| 2D 浮层、弹窗、模型票数与微粒溶解 | [mist-etch-dissolve.ts](../src/mist-etch-dissolve.ts)、[mist-dissolve-surface.ts](../src/mist-dissolve-surface.ts)、[block-dissolve-title.ts](../src/block-dissolve-title.ts)、[clean-cover-preview.ts](../src/clean-cover-preview.ts)、[mist-dissolve-toast.ts](../src/mist-dissolve-toast.ts)、[model-votes-panel.ts](../src/model-votes-panel.ts)、[model-votes-indicator.ts](../src/model-votes-indicator.ts) | `check-model-votes.mjs` + `check-touch-layout.mjs`（预览服 `5190`） |
| 档案数据、外部注入、URL 白名单与隔离 Store | [archives.json](../content/archives.json)、[data.ts](../src/data.ts)、[data-source.ts](../src/data-source.ts)、[url.ts](../src/url.ts)、[model-votes-data.ts](../src/model-votes-data.ts) | `npm run test:data`（含 `export:archives`、`check-url`、`check-store`、`check-content`、`check-model-votes`） |
| 触屏三档布局、无障碍与减少动态效果 | [viewport-layout.ts](../src/viewport-layout.ts)、[responsive.css](../src/responsive.css)、[style.css](../src/style.css)、[motion-preferences.ts](../src/motion-preferences.ts) | `check-viewport.mjs` + `check-motion-preferences.mjs` + `check-touch-layout.mjs` |
| PWA 分层缓存与 Cloudflare Pages 打包 | [vite.config.ts](../vite.config.ts)、[build-pwa.mjs](../scripts/build-pwa.mjs)、[pwa-worker.js](../scripts/pwa-worker.js)、[package-cloudflare.mjs](../scripts/package-cloudflare.mjs)、[check-cloudflare-deployment.mjs](../scripts/check-cloudflare-deployment.mjs) | `node --test scripts/check-pwa-redirect.mjs` + `npm run build:cloudflare` + 双次 `CF_PAGES=1` 打包 + `check-pwa.mjs` |

---

## 5. 不可破坏的不变量与高频避坑清单

以下为仓库中最容易被新接手 Agent 误破的隐式契约，修改前务必对照：

### 视觉与动效红线
- **纯正无底设计**（细则以 [DESIGN.md](DESIGN.md) §0 为唯一真相）：所有前端浮层、`#toast`、状态标签与 `#model-votes-panel` 必须零底色、零渐变散雾底衬、零边框阴影卡片、零 `:hover` / `[data-active="true"]` 背景色填充。
- **全站统一微粒光雾溶解**：禁止在任何新老浮层退回普通 CSS `opacity` 淡入淡出、硬切 `display: none` 或 `translateY` 抽屉滑入；控制器收口必须清理内联样式（`clearMistEtchStyles()`），退场阶段必须施加 `pointer-events: none` 与 `inert = true`；`prefers-reduced-motion: reduce` 或 `document.hidden` 下必须零延迟同步落定。

### 3D 场景与 GPU 兼容契约
- **GLSL `pow()` 防护**：Windows Chrome ANGLE（D3D11）下所有非常量底数的分数次幂 `pow(x, y)` 必须先做 `x > 0.0001`（或 `max(x, 0.0001)`）防护，防止 NaN 黑块（详见 [AGENTS.md](AGENTS.md)）。
- **CanvasTexture 朝向**：贴到 glTF 网格 UV 的手动 `CanvasTexture` 需对齐左上角 UV 原点（`flipY = false`）；`PlaneGeometry` 详情表面贴图统一复用 [scene-detail-meshes.ts](../src/scene-detail-meshes.ts) 的 `createDetailSurfaceTexture()`（`flipY = false` 配合 `repeat.y = -1` / `offset.y = 1`）；[scene.ts](../src/scene.ts) 现有卡面/徽章画布贴图保持默认 `flipY = true`，切勿盲目改动。
- **指针绑定不得快照可变字段**：`ArchiveScene` 运行期会重赋值 `columnCamera`、`rail`、`coordinateOrigin` 与 `motion`；[scene-pointer.ts](../src/scene-pointer.ts) 必须始终通过 `ScenePointerHost` 的 getter（`getColumnCamera()` 等）实时读取，严禁在构造期按值捕获引用。
- **重排三帧缓存刷清**：模型重排 `swap` 分为 `swapStage 1 → 2 → 3`（首帧切态与应用覆盖、次帧释放旧缓存且 `overviewBadgeUniform.value` 保持 `hoverBadgeFallback` 防闪回、第三帧重绘绑定并清零 `overviewBadgeDirty`），任何提前打断必须走 `finishRearrange()` 兜底。
- **相纸详情原地融换**：桌面与横屏的详情只能复用同一张 `DetailCoverSticker` 纸卡，在**内框**区域内原地融换「相纸照片 ↔ 暖棉纸正文」（蚀刻网格与时长以 [DESIGN.md](DESIGN.md) §6 为唯一真相）；纸卡外框白边、纸背与接触投影不得位移，[scene-detail-camera.ts](../src/scene-detail-camera.ts) 的 `solveFixedDetailCameraPose()` 不得再因 `drawer` 侧移重构图（`drawer` 仅对竖屏阅读层的 `frameCenterY` / `frameHeight` 生效），中途反向必须沿用当前蚀刻进度。
- **数据源依赖注入**：[scene.ts](../src/scene.ts) 与全部 `src/scene-*.ts` 必须经由注入的 `this.data`（`ArchiveDataSource`）读取数据，禁止新增对 `data.ts` 模块级单例的直接导入读取。
- **停帧降频链路**：[main.ts](../src/main.ts) `frame()` 必须保留 `try/catch/finally` 续订 rAF；静置复用或 `webglcontextlost` 期间由 `scene.isSettled`（依赖 `renderState.isDirty`）将轮询降至 `≤ 15 fps`。

### 自动化测试与部署隐式契约（高发踩坑点）
- **`check-rearrange.mjs` 实例属性契约**：该脚本通过劫持 `ArchiveScene.prototype.getStats` 获取实例，调用 `update()` / `setMotion()` / `finishRearrange()`，并直接读写 `rearrange`（含 `.elapsed`）、`rearrangeRelease`（含 `.prevField`）、`drawnCells`、`instances`、`cardPhotoSrc`、`cardPhotos`、`cardStatsOverrides`、`motion`、`clock`，重命名或挪走前必须同步适配该脚本。
- **`check-detail-cover.mjs` 实例属性契约**：该脚本同样劫持 `ArchiveScene.prototype.getStats` 取实例，只读 `detailPulloutLayout.openSourceRect`、`detailCoverGroup`、`detailCoverDissolveProgress.value`、`camera`、`renderer`、`clock`（并调用 `update()`），并断言 `rhine.stats().coverDissolve` 的 `{ state, visibility }` 开合、双向中途反接与减少动态效果瞬态落定；重命名这些成员前必须同步适配该脚本。
- **浏览器脚本端口隔离**（见 [run-tests.mjs](../scripts/run-tests.mjs)）：
  - `check-startup-motion.mjs`、`check-touch-layout.mjs`、`check-detail-hover.mjs` 默认指向 **Vite preview 服务（`127.0.0.1:5190`）**；
  - `check-detail-cover.mjs`、`check-rearrange.mjs` 通过源码模块探测真实实例，必须指向 **Vite dev 服务（`127.0.0.1:5191`）**；
  - `check-pwa.mjs` 自动在空闲端口托管 `dist/`，无需手起服务。
- **PWA 单缓存命名空间断言**：[check-pwa.mjs](../scripts/check-pwa.mjs) 仍断言 `rhine-lab:` 前缀缓存总数 `=== 1`；当前生产外壳为 55 项核心预缓存与 753 个按需字体分片，业务档案、TXT 和封面不进入发布目录，本地开发封面不属于生产离线资源。
- **手机横屏票数行高度**：[check-touch-layout.mjs](../scripts/check-touch-layout.mjs) 校验 `667×375` 手机横屏下 6 行 `.model-vote-row` 不得与 `#mobile-dock` 重叠，因此常规触屏为 `44px` 命中区，手机横屏保持 `34px`。
- **数据与产品边界**：仓库为空数据版本，`content/archives.json` 保持三项空数组，默认模型票数为空；作品资料、提示词、作者、榜单、TXT 与封面只能来自本地忽略目录或外部数据。`src/app-entry.ts` 在非空数据就绪后才导入 `main.ts`，空页面仍可通过 `rhine.setData/loadData` 接入。运行中的场景不接受空数组替换。详见 [数据说明](../content/README.md)。
- **截图脚本与构建目录**：调试截图统一写入同级 `../RhineLabUI-screenshots/`；执行 `node scripts/dev-shot.mjs <url> [out.png] [js] [ms]` 时，第 4 参数传 `0` 会回落为 `9000 ms`，抓中途帧须传 `1` 并在 JS 内自行 `setTimeout`（详见 [AGENTS.md](AGENTS.md)）。`dist/` 与 `release/cloudflare/` 为构建产物，不提交入库；`CF_PAGES=1` 输出固定至 `release/cloudflare/site` 并每次先清空旧文件。

---

## 6. 调试接口与 URL 参数速查

### 本地服务与 URL 查询参数
- **本地开发**：`npm run dev -- --port 5173`（仅监听 `127.0.0.1`）
- **手动抓图**：`node scripts/dev-shot.mjs "http://127.0.0.1:5173/?scene=archive" archive.png`

| URL 参数 | 行为 |
| --- | --- |
| `/`（无参数） | 完整冷启动流程：有数据时进入按钮就绪后需点击「点击进入」或按 Enter；无外部数据时停留空状态「暂无档案」 |
| `/?scene=archive` | 跳过启动交互直达总览阵列（播放入场） |
| `/?scene=detail` | 跳过启动交互与总览预热直达详情视图 |
| `/?data=<json-url>` | 启动时拉取同源相对路径或允许 CORS 的 HTTP(S) JSON（上限 5 s，失败或未接入时显示空状态） |
| `/?source=pwa` | PWA `manifest.webmanifest` 的 `start_url` 标识，导航由 SW 命中预缓存首页 |

### 运行时控制台接口（`window.rhine`）

| 分类 | 方法 / 签名 | 备注 |
| --- | --- | --- |
| 视图与镜头 | `rhine.archive()`、`rhine.detail()`、`rhine.setDetailCardOpen(open)`、`rhine.select(index)`、`rhine.replayIntro()`、`rhine.slotLightGain(gain)` | 确定性状态切换，用于复现与审查 |
| 卡面覆盖 | `rhine.setCardPhoto(src \| null, index?)`、`rhine.setCardStats(stats \| null, index?)` | `src` 经 `sanitizeCoverUrl` 白名单校验，同步更新右上角封面预览 |
| 动态数据 | `rhine.setData(payload)`、`rhine.loadData(url, options?)`、`rhine.updateRecord(idOrIndex, patch)`、`rhine.setCoverResolver(fn \| null)`、`rhine.getData()` | 变更后向 `window` 派发 `rhine:data-change` |
| 模型票数与排序 | `rhine.setModelVotes(list \| null)`、`rhine.getModelVotes()`、`rhine.setModelVotesOpen(open)`、`rhine.sortByModel(idOrName \| null)` | 榜单变更派发 `rhine:model-votes-change`；`sortByModel` 触发 `kind: "reorder"` 并派发 `rhine:data-change` |
| 运行诊断 | `rhine.stats()` | 返回 `fps`、`mode`、`ready`、`startup`、`contextLost`、`drawCalls`、`renderedFrames`、`reusedFrames`、`detailCardOpen`、`detailDrawer`、`detailHover`、`detailToggle`、`coverDissolve`、`stickerCenter`、`rearrange`、`motion`、`selected`、`modelVotes` 等 |

---

## 7. 验证命令矩阵（提交审核前必跑）

| 改动级别 | 必跑命令 | 预期基线指标 |
| --- | --- | --- |
| 任意 TS/JS 改动 | `npx tsc --noEmit && npm run test:unit` | `tsc` 0 错误；`test:unit` **20/20 通过** |
| 涉及档案数据 / URL / Store / 榜单 | `npm run test:data` | **5/5 通过**（含空内容校验、URL 白名单、Store 隔离与榜单归一化） |
| 涉及构建、PWA 或部署 | `npm run build:cloudflare`（已内含 `npm run build`）+ 连续两次 `CF_PAGES=1` 执行 `node scripts/package-cloudflare.mjs` | 离线预缓存 **55 文件 / ~3.1 MiB**（≤ 120 文件）；Cloudflare 发行包 **814 文件**（`dist` 减 7 黑名单 + `_headers`/`404.html`）；双次 `CF_PAGES=1` 无残留报错 |
| 涉及视觉、交互、动效或重排（需 Playwright） | 先执行 `npm run build`，再分别启动 `npm run preview -- --port 5190` 与 `npm run dev -- --port 5191`，最后运行 `npm run test:browser -- --require-browser` | 6 项浏览器脚本全过（无 Playwright 环境下本地 `npm run test:browser` 自动跳过；CI 下强制失败） |

---

## 8. 剩余待办与已知边界

本地抓取测试数据仅在 Git 忽略的 `.local-test-data/deepdemos/`，标注 `local-test-only` / `doNotCommit`。开发服可自动加载四十份测试副本，浏览器标题标明「本地测试数据」；完整目录用 `?data=/__local-test-data/catalogue.json`。同步脚本不写已跟踪档案，生产构建没有默认档案、TXT、封面或榜单；详见 [本地测试说明](../content/README.md#deepdemos-临时测试快照)。

| 优先级 | 事项 | 当前状态与验收条件 |
| --- | --- | --- |
| P1（待实机环境） | 跨浏览器内核与无障碍实机回归 | 在安装 Playwright 的环境跑通 `npm run test:browser -- --require-browser`；在 Safari（WebKit）与 Firefox（Gecko）实测 SVG `<mask>` 微粒溶解；用 NVDA / VoiceOver 验证 `#clean-title-live` 与 `#result-count` 播报节奏。 |
| P1（业务接入） | 正式线上数据与首轮提示词接入 | 按 [DATA-INTEGRATION.md](DATA-INTEGRATION.md) 接入线上接口或宿主预注入数据，在空版本上接入非空作品与可选公开 `prompt`。 |
| P2（可选优化） | 剩余低优技术债（见 [AUDIT.md](AUDIT.md) §0 与 §6） | 可按需单列 PR：进一步拆分 `scene.ts`（将 `update()` 内波浪/弹簧/实例更新独立成模块），把主文件压至 `≤ 2,000` 行；评估 `tsconfig` 更严选项、着色器 `#include` 替换断言封装与安全/配额专项审计。 |
