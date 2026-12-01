# 设计规范

本文档为 **DEEPDEMOS 档案库** 当前生效的设计与交互规范（唯一设计真相）。资产制作流程与 Blender 参数见 `../../design-preview/README.md`，开发与交付约定见 [开发规范与交付流程](AGENTS.md)。

---

## 0. 核心设计语言

1. **纯正无底设计，尽可能简洁（第一原则）**：所有前端浮层、轻提示（`#toast`）、状态标签与模型票数列表均采用彻底的无底排版，直接落在暖纸留白区上方；必须做到**零底色、零渐变散雾底衬、零光晕描边、零边框阴影卡片，以及 `:hover` / `[data-active="true"]` 零背景色填充**。交互按钮与输入框底层通过 [src/components/ui/](../src/components/ui/index.ts) 接入 Ring UI 7（`@jetbrains/ring-ui-built`），并在组件模块样式中保持无底透明呈现，使主站技术栈统一的同时不破坏暖纸视觉；视觉反馈仅通过字重与色彩层级、聚光灯式 `opacity` 衰减及唯一共享的左侧 `2.5px` 炭黑（`#171410`）竖条传递（启用由圆点对称拉长、切换平滑弹性滑动、静置 `3.5s` 从两侧对称收起为小圆点留驻并可重新展开；面板折叠时先收点再随图标同 `cubic-bezier(0.22, 1, 0.36, 1)` 飞升停靠至激活图标正下方，展开时随图标回落再拉伸成长条，取消排序时缩点淡出隐藏）。
2. **排版与留白优先**：信息层级由字号、字距、位置与颜色关系承担，能去掉的线框、徽章和容器一律去掉；所有 2D 浮层样式收敛在 `src/components/archive-showcase/*.module.css` 与无 Preflight 的 Tailwind CSS 4 工具类（[src/styles/global.css](../src/styles/global.css)）内，不向宿主泄露全局 reset。
3. **统一动效语言（全站强制规范）**：**所有** 2D 界面浮层、触屏控件、详情阅读层、弹窗与 3D 透明触发文案，在**入场（`reveal`）、转场／切档／拉起（`switch` / `morph`）与离场／收起（`hide`）** 全生命周期中，必须统一使用 [mist-etch-dissolve.ts](../src/mist-etch-dissolve.ts)（含 [EtchMaskDefs.tsx](../src/components/archive-showcase/EtchMaskDefs.tsx)）与 [mist-dissolve-surface.ts](../src/mist-dissolve-surface.ts) 定义的 **8 层对角微粒蚀刻 SVG `<mask>` + 光雾散焦凝结／泛白 + 微距浮升** 动画语言（3D 玻璃贴纸下方开关使用同源微蚀雾化 GPU 着色器）。不得在新功能或改版中退回普通 CSS `opacity` 淡入淡出、硬切 `display: none` 或 `translateY` 抽屉滑入滑出（仅大气雾层 `.archive-atmosphere` 与 `.modal-backdrop` 允许在同步微蚀溶解时叠加纯透明度过渡）。

### 统一入场 / 转场 / 离场动画规范（唯一真相）

1. **标准参数（三档时长、缓动与位姿）**：
   - **入场 / 回归（Reveal，`mode: "state"`）**：标准时长 **`720 ms`**（`MIST_RETURN_DURATION_MS`；模型票数首次开场展开为 `1.2 s`）。采用 `easeMistReveal` + `easeOutCubic`，元素从下方微浮凝结就位（`dy`: 文字 `+12 px → 0`、图标 `+10 px → 0`、封面 `+12 px → 0`；`scale` 轻微回正；`blur`: `5.0–6.0 px → 0`；高光泛白 `bloomPeak`: `+15%～+18%`），含厂商图标时图标略领跑文字（`0.04–0.12`）。
   - **转场 / 切档 / 拉起（Switch / Morph，`mode: "switch"`）**：标准时长 **`520 ms`**（`MIST_SWITCH_DURATION_MS`；双层切档时旧层 `0–62%` 上浮散焦淡出、新层 `14–100%` 微粒凝结入位；`.terminal-modal` 弹窗入场 `520 ms` 配背景 `280 ms` 渐显、退场 `340 ms` 配背景同步 `340 ms` 渐隐）。采用轻量化 `switch` 档振幅（`dy`: `5.5–7.5 px`、`blurMax`: `4.2–6.0 px`、`bloomPeak`: `+10%～+13%`）。
   - **离场 / 收起（Hide）**：标准退场时长 **`820 ms`**（`MIST_HIDE_DURATION_MS`，用于总览切入 `detail` 时右上角标题/封面/票数面板/触屏底栏、`#toast` 与 3D「查看详情 →」同步退场）；辅助或轻量化触屏退出按节拍收短（`#mobile-detail-back` **`420 ms`**、`#mobile-detail-sheet` 收起/离开 **`380 ms`**、`.terminal-modal` 关闭 **`340 ms`**）。采用 `easeOutQuad`，元素向上微浮散焦消散（`dy`: `0 → -9/-11/-12 px`、`blur`: `0 → 5.5–7.5 px`）。

2. **全界面覆盖清单**：

| 界面元素 / 模块 | 驱动机制 | 入场（Reveal） | 转场 / 拉起（Switch / Morph） | 离场 / 收起（Hide） |
| --- | --- | --- | --- | --- |
| `#clean-archive-title`（[ArchiveTitleOverlay.tsx](../src/components/archive-showcase/ArchiveTitleOverlay.tsx)） | `mist-etch-dissolve.ts` | `720 ms`（图标领先文字） | `520 ms` 双层 `switch` | `820 ms`（文字领先图标） |
| `#clean-archive-cover`（[ArchiveCoverPreview.tsx](../src/components/archive-showcase/ArchiveCoverPreview.tsx)） | `mist-etch-dissolve.ts` | `720 ms`（`14×9` 外壳掩膜） | `520 ms` 双画布 `morph`（连扫 `85/220 ms` 合批） | `820 ms`（支持中途逆接续） |
| `#model-votes-panel`（[ModelVotesOverlay.tsx](../src/components/archive-showcase/ModelVotesOverlay.tsx)） | `mist-etch-dissolve.ts` | `1.2 s` 开场展开 / `720 ms` 回归 | 飞移折返 `cubic-bezier(0.22, 1, 0.36, 1)` | `820 ms` 6 块错峰上浮消散 |
| `#toast`（[ArchiveToast.tsx](../src/components/archive-showcase/ArchiveToast.tsx)） | `mist-etch-dissolve.ts` | `720 ms`（`10×4` 文字掩膜） | 重新触发先中止旧动画再 `720 ms` 显现 | `820 ms` 上浮微蚀退场 |
| `#mobile-dock` / `#mobile-detail-back`（[MobileControls.tsx](../src/components/archive-showcase/MobileControls.tsx)） | `MistDissolveSurface` | `720 ms`（`data-visibility="revealing"`） | 按模式与入场信号互锁切换 | `820 ms` / `420 ms`（`data-visibility="hiding"`） |
| `#mobile-detail-sheet` 竖屏阅读层（[MobileDetailSheet.tsx](../src/components/archive-showcase/MobileDetailSheet.tsx)） | `MistDissolveSurface` | `720 ms` 底栏/正文分段错峰（头 → 图标 → 标题 → 模型 → 节 → 脚） | `bar ↔ open` 与 `.archive-atmosphere::before`/`::after` `0.52 s` 雾效同步 | `380 ms`（`closing-open` / `closing-bar`） |
| `.terminal-modal` 检索弹窗（[SearchModal.tsx](../src/components/archive-showcase/SearchModal.tsx)） | `MistModalTransition` | `520 ms`（`switch` 档全子块错峰 + 背景 `280 ms` 渐显） | 保持全页结构稳定、筛选实时更新 | `340 ms`（`switch` 档反向蚀刻 + 背景同步 `340 ms` 渐隐） |
| 3D「查看详情 → / 收起详情 ↗」（[scene.ts](../src/scene.ts)） | 同源微蚀雾化 GPU 着色器 | `720 ms`（`detail >= 0.45` 触发） | `520 ms` 跨层微蚀互溶 | `820 ms` 随离场同步溶解 |
| 3D 模切相纸封面（`DetailCoverSticker`，[scene.ts](../src/scene.ts)） | 同源微蚀雾化 GPU 着色器 | `720 ms`（收起详情、内框 `28×16` 微粒凝结复原） | — | `820 ms`（展开详情、外框白边与接触投影原地不动，内框 `28×16` 微粒光雾蚀刻切换至暖棉纸详情正文） |

3. **工程与无障碍约束**：
   - **零内联样式残留**：所有 DOM 控制器在 `reveal` / `hide` 完成、`cancel()`、`finish()` 与 `dispose()` 时，必须调用 `clearMistEtchStyles()` 剥离 `mask-image`、`-webkit-mask-image`、`transform`、`filter` 与 `opacity`，不干扰 `.search-results`、`.mobile-sheet-scroll` 滚动或 `sticky` 顶栏；`.clean-archive-title` 在溶解结束后恢复 `overflow-x: clip`。
   - **退场防误触与焦点保护**：元素处于 `hiding`、`closing-open` 或 `closing-bar` 退场阶段时，必须同步施加 `pointer-events: none` 与 `inert = true`；隐藏容器或子按钮前，必须先显露目标焦点元素或将焦点安全迁回 `#three-scene`。
   - **减弱动效与后台降级**：当 `!motionActive("surfaceTransitions")`、`prefers-reduced-motion: reduce` 或 `document.hidden` 为真时，严禁启动 `requestAnimationFrame` 溶解循环，所有显隐、拉起与收起必须零延迟同步落定至最终状态并触发完成回调。

---

## 1. 网页端形态定位

项目以单一网页画布形态运行（原 Wallpaper Engine 桌面壁纸端、桌面工作台、旧 2D HUD、系统设置面板及 360° 查看器均已移除）：

| 维度 | 网页端 |
| --- | --- |
| 2D HUD 与侧边栏 | 旧 2D HUD（`.brand`、`.system-nav`、`#archive-ui`、`#detail-ui`、`.powered`、`.system-footer`、`#inspection-marks`、系统设置面板、360° 模型查看器及其滚轮数字/时钟与解密辅助模块）已彻底移除，仅保留 `#three-scene`、`.archive-atmosphere`、左上角模型票数面板 `#model-votes-panel`、右上角`.clean-archive-title` 与正下方的 `.clean-archive-cover` 封面预览窗（桌面鼠标仅展示预览，粗指针触屏轻触封面直达详情）、无障碍播报 `#clean-title-live`、键盘与读屏无障碍详情入口 `#detail-access`（竖屏触屏隐藏）、触屏原生底栏 `#mobile-dock` / 详情返回 `#mobile-detail-back` / 竖屏详情阅读层 `#mobile-detail-sheet`、`#modal-root`、`#toast`（[ArchiveToast.tsx](../src/components/archive-showcase/ArchiveToast.tsx) 与 [mist-etch-dissolve.ts](../src/mist-etch-dissolve.ts) 驱动的无底微蚀刻通知）与 `#loading`：<ul><li>**左上角 `#model-votes-panel`**：采用彻底的**无底设计**（零卡片/hover/active 背景底色、零描边/投影包裹），图标与字排直接悬浮于暖雾之上（桌面与横屏位于左上角，竖屏停靠左下角；手机横屏入场直接以收拢态显现避让选卡）。3D 入场约 `0.6 s` 时直接以**展开状态**（手机横屏除外）按 **`1×6` 单列竖排** 6 块条目（`.model-vote-flyer-inner` 图标略领跑 `0.06`、`.model-vote-info` 信息块与 `.model-votes-bar-meta` 标题各自挂载 `objectBoundingBox` `8` 层微粒对角蚀刻 `<mask>`）配合 `1.2 s` 错峰「微粒蚀刻 + 光雾散焦凝结（`blur` + 高光泛白）+ 微距浮升」从容显现（避免侵占右侧抬起卡匣并完整显示长模型名，模型名与左侧图标垂直居中对齐、模型名后紧凑跟排 `× 4.82(63)` 格式评分与括号票数）；每行支持聚光灯式焦点高亮（非悬停/非激活行 `opacity` 衰减至 `0.56`）、文字右移 `3 px` 与对应浮标图标微放大（`1.08×`），点击任意模型行可将三维阵列按该模型优先重排（精准模型名 → 同厂商作品 → 其他，列序与列内顺序同步前置）并**立刻收拢**票数面板，同时三维阵列执行约 `6.16 s` 可打断重排动画（底部长条暖光先从当前选中格沿轨道向左后方滑出画面外 `0.00–0.76 s` 并柔和淡出、抬起主卡顺势于 `0.12–0.62 s` 从容落回槽位 → 沿队列行序从左后第 1 份档案到右下最后 1 份优雅逐张压平至与入场初始平面齐平 `0.64–2.22 s`，单张 `0.38 s` 无回弹，于 `1.66 s` 静默清面并经 `0.14 s` 静定顿挫后在 `2.36 s` 静默换面 → 在纯平平面上按排奇偶反向纯横向滑过 1 列宽交错对穿换位 `1.20 s` → 收场直接套用总览入场动画：右向左单峰入场波 `introField` 自 `3.46 s` 扫过将阵列重新浪涌抬起，底部长条暖光按同款节奏于 `4.31–5.16 s` 滑回新第 1 份命中卡槽并解锁首位卡匣完整抬出，减弱动效时零延迟直接落定；由 [model-votes-indicator.ts](../src/model-votes-indicator.ts) 驱动唯一共享炭黑 `#171410` `2.5px` 竖条：启用从圆点对称拉伸、切换沿纵轴弹性滑动、静置 `3.5s` 自动从两侧收起为静置圆点并随指针交互重展、折叠先原地收点再随图标同 `cubic-bezier(0.22, 1, 0.36, 1)` 飞升停靠于折叠图标正下方、展开回落拉长、再次点击取消排序缩点淡出隐藏）；展开停留 `6.5 s`（悬停/聚焦/弹窗暂停，收拢折叠时重置）后，文字淡出、**同一批图标物理飞移回左上角横向并排收拢（每枚图标清晰可见）**；点击或悬停时图标再次飞移下沉展开；早于 `0.6 s` 打断入场直接收拢；选择条目切入 `detail` 时以 6 块微粒蚀刻+光雾上浮消散（`0.82 s`）退场，返回 `archive` 时按收拢 `6` 图标块（`0.72 s`）溶解回归，减少动态效果跳过溶解、飞移与竖条过渡动画。</li><li>**右上角 `.clean-archive-title` 与 `.clean-archive-cover`**：均在入场过场期间隐藏；待入场选档就绪或被打断后，`.clean-archive-title`、正下方的 `.clean-archive-cover` 与左上角 `#model-votes-panel` 三者共用同一组「`objectBoundingBox` `8` 层微粒蚀刻 + 光雾散焦凝结/泛白 + 微距浮升」动画语言：<ul><li>**首次显现与详情进退场**：开场完毕首次显现（`720 ms`）、进入 `detail` 退场（`820 ms`）及返回 `archive` 回归（`720 ms`）同步运行（标题图标领跑、文字尾随 `0.12`；封面 `.clean-cover-shell` 挂载 `14×9` 微粒 `<mask>`，支持 `hide -> reveal` 中途可逆接续）。</li><li>**总览内切档／悬停切换（`A → B`）**：标题（双层 `.clean-title-layer`）与封面（双画布层 `.clean-cover-frame--out` / `.clean-cover-frame--in`）在 `520 ms`（`MIST_SWITCH_DURATION_MS`）内以更轻盈的 `switch` 档振幅协同交错溶切（旧层 `0–62%` 上浮微粒散焦淡出，新层 `14–100%` 微粒光雾凝结入位；封面前后叠加实时 `<canvas>` 位图且支持 `85 ms` 消抖 / `220 ms` 最大等待的连扫合批与防闪烁保留旧层），数据集重载/布局刷新立即同步，减少动态效果跳过转场动画。</li></ul></li></ul> |
| 详情推进方式 | 恒定 `6.556°` 长焦球面双弹簧推进（共用总览暖色布光与硬件深度景深，不启用 SSAO），背景维持总览阵列表现 |
| 快捷键 | 方向键、滚轮、拖拽、`Enter`/双击打开详情、`Esc` 返回、`/` 检索；手柄 A/Start 打开详情、B/Select 返回、X 检索、方向键或左摇杆切换、LB/RB 切换焦点 |
| 触屏入口与竖屏阅读层 | 粗指针（`pointer: coarse`）采用纯无底原生交互与标题同款的 8 层微粒对角蚀刻 + 光雾散焦凝结动画（[mist-dissolve-surface.ts](../src/mist-dissolve-surface.ts)）：总览态 `#mobile-dock` 提供 `检索` 入口（竖屏停靠右下角与左下票数栏左右呼应、横屏停靠左下角；`44 px` 物理命中区，入场暂隐、就绪后同步溶解显现），且 `#clean-archive-cover` 在有封面时支持轻触直达详情；`detail` 态 `#mobile-detail-back` 在竖屏左上（`max(6px, calc(var(--top-edge) - 10px))`）/ 横屏左下溶解显现「← 返回」。竖屏触屏改由专属杂志风无底阅读层 `#mobile-detail-sheet` 呈现详情（并在竖屏触屏下隐藏桌面端原地相纸详情与 `#detail-access`）：`bar` 态位于安全区底部给出「展开详情 ↑ ｜ 打开原作品 ↗」；`open` 态自 `47%`（平板竖屏 `48%`、`max-width: 640px`）起以发丝线顶栏、厂商图标领跑标题与分段微粒蚀刻+光雾浮升显现/收拢正文及底栏，`.archive-atmosphere::before`/`::after` 在 `0.52 s` 内交叉淡换为 `0%..42%` 全透明上方窗，3D 卡匣同步平滑抬升至上半区（`frameCenterY: 0.44 → 0.25/0.245`、`frameHeight → 0.35/0.34`、`opacity: 1` 全彩清晰不被压暗），`.terminal-modal` 检索弹窗亦共用同款 `MistModalTransition` 错峰微粒蚀刻进出场，无提示词或无外链时对应控件 `[hidden]`，离开详情或减少动态效果同步归零复位。 |
| 手机与平板三档排版 | [viewport-layout.ts](../src/viewport-layout.ts) 将视口分为 `desktop`（`!coarse && w>=1200 && h>=640 && aspect>=1.15`）、`phone`（竖屏窄边 `<600` 或横屏 `h<540`）与 `tablet`（其余全部平板尺寸）三档；`phone` 与 `tablet` 均以原生 1:1 CSS 像素渲染（消除平板横屏缩放模糊）。竖屏总览 `previewY = 0.44`（手机 `overviewWidthSpan = 7.56`、平板 `8.4`）；手机竖屏 `< 400 px` 收拢票数栏仅留图标与计数避让右下 `#mobile-dock`；手机横屏票数面板默认收拢且详情放大 3D 构图（`frameHeight = 0.86`、`edgeSafe = 0.04`、`maxWidth = 0.92`）；检索弹窗在手机与平板上转为全幅暖纸页面（单行横向可滚分类条配 `2 px` 激活底线、`16 px` 输入框防 iOS 缩放、`56 px` 触控行，平板正文居中限制 `720 px`）。`#viewport` 补 `100vh` 回退以兼容旧版 iOS。 |

> **统一动效硬性口径**：全站所有 UI 入场、转场／切档／拉起与离场／收起动画参数、覆盖清单与无障碍降级约束以本文 [§0 统一入场 / 转场 / 离场动画规范](#统一入场--转场--离场动画规范唯一真相) 为唯一真相，不得退回普通淡入淡出或滑入滑出过渡。

---

## 2. 三维卡匣与几何规格

- **生产源工程**：同级工作区 `design-preview/label-variants/seal-study/seal-on-cassette-layout.blend`。
- **结构特征**：
  - 亚克力透明侧壁（`REF_Acrylic`）+ 薄荷两段框（`REF_FrameMint` / `REF_FrameMintIn`）+ 磨砂玻璃前面板（`REF_Glass`）+ 四角紧固件（`REF_Steel` / `REF_Slot`）+ 单片跨顶边折叠哑光纸封条（`REF_SealTape`）+ 仅保留左右两侧刻度（`REF_Ruler`，已移除底部刻度）。
  - 外包围盒尺寸：`5.004 × 3.7066 × 0.1033`（宽 × 高 × 深）。
- **语义角色映射**（`src/archive-surfaces.ts`）：渲染代码不硬编码建模材质名，而是通过 `surfaceRole()` 映射到 `glass`、`acrylic`、`shell`、`frame`、`card`、`seal`、`fastener`、`engrave` 等语义角色。
- **坐标归中**：Blender 导出模型的几何中心偏移在 X 轴负向（`-7.002..-1.998`），前端加载时统一经 `normalizeArchiveScene()` 在运行时把 X 归中、Y 落至 0。

---

## 3. 阵列排布与入场／换档动效

- **无限循环网格**（`src/archive-loop.ts`）：
  - 仓库默认没有逻辑档案；运行时列数与每列条数来自外部数据，本机合成回归夹具使用五列八行。渲染池为 `LOOP_COLUMNS = 9`、`LOOP_ROWS = 32`，保持前后左右循环。
  - **阵列间距**：列距 `COLUMN_SPACING = 5.1`，行距 `ROW_SPACING = 0.28`（`settlingWave` 行向按 `0.28 / 0.43` 缩放以维持约 `21.5°` 坡度）。
- **四阶段总览入场**（`src/scene.ts`，全程约 `3.20 s`）：
  1. `0–0.5 s`（`INTRO_FLAT_HOLD`）：阵列平整停顿，首选卡未抬起，底部长条光置于 `selectedCell.row - 22` 且隐藏。
  2. `0.5 s` 起：右向左单峰入场波（`INTRO_WAVE_START = 9.5`、`SPEED = 13.0`、`WIDTH = 2.2`、`AMPLITUDE = 1.05`）扫过并将阵列渐抬至总览起始阶梯（`1.85 s` 后兜底收敛）；首选卡保持齐平，不进入预选微抬。
  3. `1.35–2.20 s`（`INTRO_LIGHT_START` / `DURATION = 0.85`）：全宽琥珀长条光在 `0.16 s` 内淡入，按三次缓出从左后方滑至目标格。
  4. 到达触发点（约 `1.95 s`）：当目标格直透强度 `directFor(selectedCell) >= 0.35`（`INTRO_FULL_LIFT_THRESHOLD`）时直接从 `0` 解锁完全抬升（`OVERVIEW_LIFT = 0.4`），`3.20 s` 结束。入场期间随时允许进入详情或切档，由当前物理位置无缝接管。
- **切档与切列波浪**：
  - **同列前后切档**：保留卡片平移与抽起动画，冻结当前已有波浪且不触发新波浪。
  - **左右切列**：从视口右侧扫入平滑单峰波（`COLUMN_SWITCH_WAVE_START = 7.4`、`SPEED = 11.5`、`WIDTH = 2.1`、`AMPLITUDE = 0.85`），消除前景斜向密集起伏。
- **手势与惯性**：鼠标与触摸共用自由平面拖动（沿当前相机两条投影轨道还原屏幕位移），松手后保留持续惯性减速，接近静止时吸附到邻近档案位；滚轮与方向键按当前列记忆或相邻位置步进。

---

## 4. 布光、色彩与材质质感

- **唯一主题**：**亮色暖焦糖调**（背景与雾 `OVERVIEW_MIST = #f3eee8`、`WARM` 色板），全站固定同一套色彩，不提供配色切换入口。
- **亮色实景四灯系统**（`src/scene.ts`）：
  - 主聚光灯：`#ffead6`，恒定位于 `(-23, 21, 5)`、强度 `205`，启用软阴影（`PCFShadowMap`、`shadow.radius = 4`）。
  - 天空半球补光（`#fff3e8` / `#b88b68`）与右前掠射补光（`#ffead8`）。
  - 底部长条面光（`RectAreaLight`，`#ffba60`，`36 × 0.29`，`y = -3.35`，`zOffset = 0.12`，强度 `30`）与地面发光条共用连续滑行坐标。
- **长条底光透射联动**（`src/archive-slot-underlight.ts`）：
  - 以临界阻尼连续坐标 `(barRow, barLane)` 驱动 `directFor`（紧支集直透）、`reflectionFor`（同列 `-X` 竖脊约 12–13 格扩散）、`topRailFor` 与 `lateralFor`（邻列顶轨透光）。
  - 选中卡左下正面受光与封条压暗（`installOverviewSealFill`）协同工作，防止出现白牙状过曝高光。
- **统一磨砂质感**：已正式取消「进入详情由磨砂变透明」的解密揭示动画，**总览与详情统一保持磨砂卡匣质感**（选中卡 `glass` 统一 `clearcoat = 0.28`、`clearcoatRoughness = 0.18`）。

---

## 5. 详情推进镜头

详情推进采用恒定长焦球面双弹簧镜头（`src/scene.ts`）：
- **恒定长焦**：标准 `16:9` 横屏下保持总览 `fov ≈ 6.556°` 不变（其他视口比例锁定进入详情瞬间的当前 `fov`，通过求解推进距离使画面构图放大），同时将 `projectionScaleX / Y` 从总览 `0.97 / 1.02` 平滑还原为 `1.0 / 1.0` 消除透视畸变。
- **目标构图**：略偏右侧的 3/4 正面构图（`DETAIL_TARGET_AZIMUTH = 28°`、`DETAIL_TARGET_ELEVATION = 11°`、`DETAIL_FRAME_CENTER_X = 0.42`、`DETAIL_FRAME_CENTER_Y = 0.47`、`DETAIL_FRAME_HEIGHT = 0.72`）。
- **双通道球面弹簧**：
  - `detailCameraAimMove`（速率 `4.5`）：从点击首帧立即跟拍卡高 `aim.y` 与仰角 `elevation`，确保上升过程卡片顶部不被裁切；
  - `detailCameraMove`（速率 `4.3`）：经 `smoothstep` 引导方位角 `azimuth`、距离 `distance`、滚转及投影比例；
  - 拖拽旋转卡片不重算基线，消除相机抖动。

---

## 6. 正面卡面版式与同区底层详情卡

运行时在 `REF_Glass` 完整前面（局部 `x: -2.362..2.362, y: 0.139..3.565`）通过 RGBA 透明 `CanvasTexture`（详情特写为 `2048 × 1485` 全尺寸，稳定总览驻留 `0.5×` 即 `1024 × 743` 缓存板，悬停预览为 `1024 × 193`）按 Alpha 混合绘制左上抬头信息，右上便签、独立开关与中部展示相纸均作为玻璃外侧独立 3D 表面挂载，透明留白完整保留磨砂玻璃与底部琥珀透光；在详情态通过三维平面射线拾取支持便签、操作入口、展示相纸与统计数据（`note`、`copy-prompt`、`toggle-detail`、`cover`、`rating`、`downloads`、`comments`）的克制无底鼠标经过反馈（左上标题/模型名/厂商图标抬头区保持纯静态，不加经过状态与额外投影防泛光干扰）：

1. **左上抬头区**（`drawOverviewHeading`，预留右侧便签防撞间距 `48 px`）：
   - 第一行：中文作品标题（`title`，92 px 加粗单行自适应）；
   - 第二行：生成模型名（`en`，44 px）；
   - 第三行（如识别到厂商）：对应模型厂商 SVG 图标（`public/assets/model-providers/*.svg`）。
   - *注：悬停微抬卡面绘制抬头区三行（标题、模型名、厂商图标，`386 px` 高临时画布），不绘制下半区与统计数据；厂商图标晚于首帧加载时会失效重建该卡悬停缓存。*
2. **右上 3D 工业模切贴纸与查看详情入口**（`drawIndustrialDieCutSticker` + `DetailDieCutSticker`，[detail-card-surface.ts](../src/detail-card-surface.ts)、[scene.ts](../src/scene.ts)，已移除原刻录时间与 Code 39 条码）：
   - 贴附于玻璃外侧（`glassFrontZ + 0.010`、`STICKER_TILT_Z = -0.007`）的独立 3D 细分网格贴纸（`48 × 24`、`2.04 × 0.66`、`1120 × 364` 画布、透明抗锯齿轮廓 `destination-in` 保色遮罩）：亮白模切外缘、`#efe9dd` 哑光纸肌理、单条工业登记带（`26 px` 等宽 mono `#5a4e41` 的 `ARCHIVE LABEL · X-001` 与右端定位十字）、均衡漫射提亮与轻微清漆反光（`clearcoat = 0.08`）、独立 `#ece7dc` 哑光纸背、贴纸下方独立接触投影层（留边无接缝，相对贴纸组原点 `z = -0.0025`，即玻璃前表面约 `+0.0075`；不使用 `polygonOffset`，避免斜视时斜面偏移超过这点净距、整片被玻璃深度遮挡），以及四角平滑三次弯曲卷翘（仅右下角静置保留轻卷，总览 `0.10` / 详情常态 `0.24`，其余三角静置全平；指针停在贴纸上时，离指针最近的角掀起至 `0.78`，同一时刻只掀一个角，换角时先等旧角基本落回静置再起新角），内置约占 `36 px` 的**「描述」**标签（`#4a4038`）与 `58 px / 600`、`80 px` 行距、深墨色并用足整行宽度的两行描述预览（「描述」基线 `106`、正文两行基线 `168 / 248`），**虚线页脚行左下角并列一条无底分类标注**（`26 px` 弱墨微标「分类」`rgba(58, 48, 38, 0.86)` + `44 px / 700` 深琥珀褐 `#4e3416` 分类名，与右侧「复制提示词」同基线 `331`；分类名上限取「`8` 字宽」与「复制按钮左缘减 `40 px` 留白」两者的较小值，超宽以省略号收束；零底色、零边框、零徽章容器、零装饰竖条，字号刻意对齐页脚动作行以便在约 `0.3×` 的实机缩放后仍可读），长文超出两行时以省略号收束并在同纸底详情页保留完整描述与第一轮提示词；有原始提示词时，详情目标态绘制居底无底「复制提示词 / 已复制 ✓」按钮（`42 / 43 px`，字面、下划线与虚线下方命中区同步），待几何/镜头就绪（`canInspect`）后才可交互，总览态下 `DetailDieCutSticker` 不绘制复制动作且受光严格耦合 `slotUnderlights.directFor()`（未扫到时保持暖棕阴影态，随底部光条抵达卡槽同步点亮而非提前发亮），悬停微抬的其它卡匣亦在右上角同步显现对应的轻量 3D 模切贴纸（`HoverDieCutSticker`，`0.5×` LRU 缓存并同样按卡槽光条受光融合），确保总览选中卡与悬停卡光影一致；
   - 贴纸正下方为独立 3D 透明玻璃表面图层（`DetailToggleTrigger`、`drawStandaloneDetailToggle`，`1024 × 256` POT 线性透明遮罩纹理配全级 mipmap 与各向异性过滤，暖炭墨着色 `DETAIL_TOGGLE_INK_COLOR`，紧贴 `glassFrontZ + 0.0025` 并保持 `renderOrder = 1` 位于贴纸接触投影之后），仅在详情模式显示右对齐无底入口 **「查看详情 →」**（展开详情后切换为 **「收起详情 ↗」**），完整沿用与大厅标题同源的微蚀雾化 GPU 着色器：进详情页时待卡匣接近正面（`detail >= 0.45`）触发 `720 ms`（`easeMistReveal`）由下向上凝聚显形，返回大厅时立即触发 `820 ms`（`easeOutQuad`）微蚀雾化离场，开合切换文案时做 `520 ms` 跨层微蚀互溶（开启减弱动效时自动瞬态显隐，脱离显隐状态期间禁止误点）；抬头受光分界线仍对齐该入口下沿（且不超过 `py = 386` 展示照片上沿）。
3. **中部 3D 模切相纸展示照片与互动数据区**（`paintCoverStickerCanvas` + `DetailCoverSticker`，对应局部区域 `px: 48, py: 386, pw: 1952, ph: 1032`、`4.50 × 2.38`、`1952 × 1032` 详情高清画布 / `0.5×` 总览 LRU 缓存）：
   - 贴附于玻璃外侧与上方便签同高度层（`glassFrontZ + 0.010`，端正无倾斜、完全平整不翘角）的独立 3D 模切相纸片：四周保留 `COVER_PAD = 18 px` 暖象牙白模切纸边（`#fcfaf5`，扣除 `3 px` 抗锯齿裁切留边后可见净白边 `15 px`）、外缘发丝暗线与内高光倒角、`19 px` 抗锯齿圆角轮廓（`destination-in` 保色遮罩）、与便签同源的哑光纸齿微粒肌理与 `0.78` 粗糙度/`0.08` 清漆反光物理材质、独立 `#ece7dc` 哑光纸背、以及下方独立四周接触投影层（`z = -0.0025`、不使用 `polygonOffset`），受光严格耦合卡槽底部光条（`slotLight` / `detail`）与抬起透明度（`liftAlpha`），总览快速切档与模型重排清面阶段自动防串图隐藏；在桌面与横屏展开/收起详情时，纸卡外框白边、纸底与接触投影全程稳稳停在原地不动，仅内框区域通过 `28×16` 8 层对角微粒光雾蚀刻（离场 `820 ms` / 回场 `720 ms`）原地切换为档案详情纹理；中途反向沿用当前蚀刻进度，切换完成后启用对应画面的点击与滚动区域；
   - 内框（`8 px` 圆角）配置 `cover`（或控制台 `rhine.setCardPhoto()`）时按 `object-fit: cover` 居中裁切绘制并叠加极轻暖纸融墨与纸齿质感，未加载/无图时显示暖纸渐变、建筑网格与四角取景框；详情态通过 3D 相纸局部平面精确射线拾取，悬停仅在右下角克制提示「打开原作品 ↗」（纸片保持静止不动）。
   - **照片内统计数据**（`paintShowcaseStats`）：印于相纸内框安全边距内（距内框 `52 px`），左下显示 `stats.sample`（默认 `"样本不足 · n=1"`），右上显示下载量与评论数（**不包含浏览数**），详情态各项独立响应悬停下划线。
4. **同纸底暖棉纸详情页**（`drawDetailUnderlayCard`，`4.50 × 2.38`、`1952 × 1032` 高清画布）：
   - 与图像相纸共用同一张 3D 模切实体纸卡（`DetailCoverSticker`）及完全重合的暖象牙白外框（`COVER_PAD = 18 px`）与 `8 px` 暖棉纸内页（`#fbf8f1`），桌面/横屏展开详情时内框画面原地微粒融换为档案详情，镜头保持原有 3/4 构图不动、不再侧移居中；
   - 横幅暖棉纸排版不重复卡匣左上大标题与模型名，顶部顺排档案编号、**分类标注**（`20 px` 弱墨微标「分类」`rgba(58, 48, 38, 0.86)` + `27 px / 700` 深琥珀褐 `#4e3416` 分类名，与 3D 标签同款无底墨色语言；分类名超 `420 px` 以省略号收束）、日期、部门与作者（分隔符与条目按整组实测宽度落位，整组放不下即整组不画，绝不越界压到右侧链接）、「打开原作品 ↗」，主体依次呈现完整**描述**、**第一轮提示词**（有原文时支持复制，缺省时显示「暂无首轮提示词」）与 `findings` 档案记录/统计汇总，支持滚轮与触屏滚动；桌面端正文与元数据区域支持直接鼠标拖拽划选、双击选词、三击选段、`Shift` 点击扩选与 `Ctrl/Cmd+A` 全选，选中文字背面以**记号笔亮黄色**（`rgba(255, 218, 42, 0.84)`，同步全站 CSS `::selection` 高亮色）衬底并在页脚右侧显现无底「复制选中  Ctrl+C / 已复制 ✓」入口（同步响应系统 `Ctrl/Cmd+C` 复制），点右上「收起详情 ↗」或按 `Esc` 收回并触发内框图像微粒凝结回场；竖屏触屏端仍由 `#mobile-detail-sheet` 呈现，其顶栏元信息与无障碍详情区 `#detail-access-meta` 同样以「`编号 · 分类 <分类名> · 日期`」（无障碍区末尾再追加生成模型名）纯文本标注分类。

键盘进入详情后可按 `Tab` 聚焦「查看详情」，再用 `Enter` 或空格展开。聚焦时显示可滚动的原生详情区 `#detail-access`，读屏可读取全文并操作复制或原作品链接；竖屏触屏下隐藏 `#detail-access`，改由 `#mobile-detail-sheet` 承担相同的全文阅读、复制与原作品访问入口。

---

## 7. 音频规范

- **当前不提供任何音频**：交互音效与背景配乐均已移除，入口为单按钮「点击进入」，不再有音乐解锁、音乐开关或音量设置。
- **已废弃内容**：「观测室（Observatory）」三轨循环配乐及其渲染脚本、Wallpaper Engine 外部 128-bin 音频频谱律动一并移除；新配乐待重新制作后再接回（接回时需同步恢复 `public/audio/`、播放模块、入口解锁与 PWA 预缓存规则）。
- **历史记录**：早期上游的 17 类交互音效早已移除，不得恢复。
