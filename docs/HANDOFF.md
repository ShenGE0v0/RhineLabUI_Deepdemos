# RhineLabUI 网页交接

## 当前基线与文档分工

- **当前提交基线**：以 `git log -1` 为准（主线里程碑：`50d3032` 去壁纸端 → `8c4c189` 共享深度 → `b75ac81` 动态数据与封面 → `8ba26d1` GPU 降载与停帧复用 → `178e92c` 单一网页收口 → `cd0f035`/`402dabe` 模型票数与微粒光雾溶解 → `04f7c50` 3D 详情卡与无配乐 → `ebb4551`/`6292990` 触屏三档 UI 与冷启动 → `0f838c1`/`8aef5c3` 清理与去收藏 UI → `b1b7dc0` 排序重排动画 → `6031517` 总体审计 I1 与技术债清理）。
- **文档导航**：
  - 代码边界、红线、命令速查与五步交付：[开发规范与交付流程](AGENTS.md)
  - 视觉、布光、交互与**全站动效参数唯一真相**：[设计规范](DESIGN.md)
  - 外部/动态数据、`?scene=`/`?data=` 深链与 `modelVotes` 接口：[外部数据接入指南](DATA-INTEGRATION.md)
  - 总体审计结论与整改追踪：[总体审计与整改设计](AUDIT.md)
  - 历次里程碑与实机复验日志：[变更与复验记录](CHANGELOG.md)
  - Blender 生产源：同级本地美术工作区 `../../design-preview/README.md`（未检出时以仓库内 `public/assets/archive-cassette.glb` 及其 SHA-256 为准）

---

## 资产校验与本地预览

| 历史美术导出路径（仓库外） | 网页资产 | 一致 SHA-256 |
| --- | --- | --- |
| `web-export/archive-cassette-latest.glb` | [archive-cassette.glb](../public/assets/archive-cassette.glb) | `3709431D763F8BE1B7975DBA1614B690C6AF41D2D121F2C4E6CE326D2973C830` |

- **本地开发**：在仓库根目录运行 `npm run dev -- --port 5173`，访问 `http://127.0.0.1:5173/`（普通冷启动）、`http://127.0.0.1:5173/?scene=archive`（直达总览）或 `http://127.0.0.1:5173/?scene=detail`（直达详情）。
- **截图保存**：统一位于仓库同级 `../RhineLabUI-screenshots/`（由 [test-screenshot-path.mjs](../scripts/test-screenshot-path.mjs) 解析）；手动抓图：`node scripts/dev-shot.mjs "http://127.0.0.1:5173/?scene=archive" archive.png`。

---

## 设计与动效硬性红线（摘要）

1. **纯正无底设计**：所有前端浮层、`#toast`、状态标签与 `#model-votes-panel` 必须零底色、零渐变散雾底衬、零卡片边框阴影、零 `:hover` / `[data-active="true"]` 底色填充。
2. **统一微粒蚀刻动效**：全站入场/转场/离场参数、全界面覆盖表与无障碍降级约束以 [设计规范 · 统一入场 / 转场 / 离场动画规范](DESIGN.md#统一入场--转场--离场动画规范唯一真相) 为唯一真相；严禁退回普通 `opacity` 淡入淡出或 `translateY` 抽屉滑入，所有控制器收口必须清理内联样式（`clearMistEtchStyles()`），退场阶段必须施加 `pointer-events: none` 与 `inert = true`，`prefers-reduced-motion: reduce` 或 `document.hidden` 下零延迟同步落定。

---

## 调试控制台接口（`window.rhine`）

| 分类 | 接口 |
| --- | --- |
| 视图与镜头 | `rhine.archive()`、`rhine.detail()`、`rhine.setDetailCardOpen(open)`、`rhine.select(index)`、`rhine.replayIntro()`、`rhine.slotLightGain(gain)` |
| 卡面覆盖 | `rhine.setCardPhoto(src \| null, index?)`、`rhine.setCardStats(stats \| null, index?)` |
| 动态数据 | `rhine.setData(payload)`、`rhine.loadData(url, options?)`、`rhine.updateRecord(idOrIndex, patch)`、`rhine.setCoverResolver(fn \| null)`、`rhine.getData()`（派发 `rhine:data-change`） |
| 模型票数与排序 | `rhine.setModelVotes(list \| null)`、`rhine.getModelVotes()`、`rhine.setModelVotesOpen(open)`、`rhine.sortByModel(idOrName \| null)`（派发 `rhine:model-votes-change`） |
| 运行诊断 | `rhine.stats()`（返回 `fps`、`mode`、`ready`、`contextLost`、`drawCalls`、`renderedFrames`、`reusedFrames`、`detailCardOpen`、`detailHover`、`stickerCenter`、`rearrange`、`modelVotes` 等） |

---

## 核心子系统速查

| 子系统 | 关键模块与说明 |
| --- | --- |
| 场景核心与模块拆分 | [scene.ts](../src/scene.ts) 编排主状态机，领域逻辑拆分为 [scene-fields.ts](../src/scene-fields.ts)（常量/波浪/重排数学）、[scene-underlight-shaders.ts](../src/scene-underlight-shaders.ts)（底光 GLSL）、[scene-detail-meshes.ts](../src/scene-detail-meshes.ts)（贴纸/抽出卡/微蚀开关）、[scene-detail-camera.ts](../src/scene-detail-camera.ts)（恒定长焦详情镜头）、[scene-card-painting.ts](../src/scene-card-painting.ts)（卡面与铭牌绘制）、[scene-materials.ts](../src/scene-materials.ts)（卡匣材质配置）、[scene-pointer.ts](../src/scene-pointer.ts)（指针/滚轮/拖拽）与 [scene-render.ts](../src/scene-render.ts)（状态复用与阴影节流）。 |
| 数据层与 URL 安全 | [data.ts](../src/data.ts) 提供 `createArchiveStore()` 工厂与 `ArchiveDataSource` 只读注入接口（`ArchiveScene` 已解耦全局单例）；[data-source.ts](../src/data-source.ts) 处理启动注入与拉取超时；[url.ts](../src/url.ts) 统一全仓 HTTP(S)/封面/数据 URL 协议白名单。 |
| 渲染韧性与停帧降频 | [main.ts](../src/main.ts) `frame()` `try/catch/finally` 保活循环，配合 [render-state.ts](../src/render-state.ts) `isDirty` 与 `scene.isSettled` 在静置复用及 `webglcontextlost` 期间降频至 `≤15 fps`；WebGL 丢失提供无底暖纸恢复提示。 |
| 提示词与详情视图 | 3D 抽出卡、`#detail-access` 与竖屏 `#mobile-detail-sheet` 共用开合状态与复制反馈；有非空 `prompt` 时显示「复制提示词」，内置 40 份演示档案缺省 `prompt`，统一显示「暂无首轮提示词」并隐藏复制按钮。 |
| 触屏与无障碍 | [viewport-layout.ts](../src/viewport-layout.ts) 三档原生 CSS 像素（`desktop / phone / tablet`）；`prefers-reduced-motion` 未自定义时实时跟随系统变更；补齐 `#three-scene`/`:focus-visible`、`.search-field:focus-within`、画布动态 `aria-label`、`#result-count` `aria-live="polite"` 与 `44px` 触控目标（手机横屏票数行保留 `34px` 避让底栏）。 |
| 构建、PWA 与部署 | [vite.config.ts](../vite.config.ts) 拆分 `three` vendor chunk；[build-pwa.mjs](../scripts/build-pwa.mjs) + [pwa-worker.js](../scripts/pwa-worker.js) 分层缓存（核心 ≤ 120 文件预缓存，MiSans `.woff2` 与 `/assets/covers/*` 运行时按需缓存）；[package-cloudflare.mjs](../scripts/package-cloudflare.mjs) 采用 `dist/` 全量减显式黑名单并做差集校验。 |
| 音频与配乐 | 当前不提供交互音效与背景配乐，入口为单按钮「点击进入」；新配乐待重制后再接回。 |

---

## 剩余待办与验证顺序

1. **跨浏览器内核与真实环境回归**：在具备 Playwright 的环境中补跑 `npm run test:browser`（预览服 `5190` + 开发服 `5191`）；在 Safari（WebKit）与 Firefox（Gecko）实测 SVG `<mask>` 微粒溶解；用 NVDA / VoiceOver 实机验证 `#clean-title-live` 与 `#result-count` 播报节奏。
2. **正式业务数据接入**：按 [外部数据接入指南](DATA-INTEGRATION.md) 接入线上接口或宿主预注入数据，替换内置 40 份演示快照并补齐首轮 `prompt`。
