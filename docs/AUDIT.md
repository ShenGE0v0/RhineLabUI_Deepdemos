# 总体审计与整改设计

> 状态：已完成 I1 / I2（核心解耦与 8 模块拆分） / I3（PWA 分层、CF 差集校验与文档归一）（已终审） · 复审日期：2026-11-30 · 起点基线：`main@6031517`

本文记录六领域总体审计结论、已完成的技术栈债整改与剩余低优先级项。所有整改均遵循 [开发规范与交付流程](AGENTS.md) 五步流程。

> `1621c4c` 之后的 `017ba54`（平面模切相纸封面）与 `59c1d89`（同区原地相纸详情）属功能提交，未纳入本轮审计覆盖范围；对应设计口径见 [DESIGN.md](DESIGN.md) §0/§6。

---

## 0. 2026-11-30 总体整改进展（累计覆盖 `b1b7dc0` → `6031517` → 本轮）

| 编号 / 类别 | 状态 | 实际处置 |
| --- | --- | --- |
| P0-1 帧循环异常兜底 | **已修复（`6031517`）** | [main.ts](../src/main.ts) `frame()` 包裹 `try/catch/finally`，`requestAnimationFrame` 固定在 `finally` 续订，同类错误去重上报并在正常帧恢复后清零。 |
| P0-2 WebGL 上下文丢失恢复 | **已修复（`6031517`）** | [scene.ts](../src/scene.ts) 补齐 `webglcontextlost`（`preventDefault()`、暂停渲染、无底暖纸恢复提示与刷新按钮）及 `webglcontextrestored` 自动清理与状态失效；`getStats()` 暴露 `contextLost`。 |
| P0-3 测试入口收口 | **已修复（`6031517`+本轮）** | 新增 [run-tests.mjs](../scripts/run-tests.mjs)、[check-url.mjs](../scripts/check-url.mjs) 与 [check-store.mjs](../scripts/check-store.mjs)，在 [package.json](../package.json) 接入 `test:unit`（19 项纯 Node 检查）、`test:data`（5 项）与 `test:browser`（ESM 探测 Playwright，按预览服/开发服隔离路由，[check-pwa.mjs](../scripts/check-pwa.mjs) 改空闲端口）。 |
| P1-1 静置 7.5 s 后帧率反弹 | **已修复（`6031517`）** | [render-state.ts](../src/render-state.ts) 暴露 `isDirty`，[scene.ts](../src/scene.ts) 暴露 `isSettled`（`contextLost || (consecutiveReusedFrames >= 2 && !renderState.isDirty)`），[main.ts](../src/main.ts) `frameInterval()` 在 `isIdle || isSettled` 时均降频至 `≤15 fps`。 |
| P1-2 重排 swap 帧缓存推迟 | **已修复（本轮）** | [scene.ts](../src/scene.ts) 将模型重排 `swap` 拆为三帧阶段（`swapStage 1 → 2 → 3`）：交换首帧只切状态与应用元数据覆盖，次帧释放旧缓存纹理，第三帧重绘并绑定 `1024×743` 卡面与贴纸，`finishRearrange()` 兜底中断一致性。 |
| P1-3 `scene.ts` 模块拆分 | **大幅收敛（本轮）** | 从基线 7,929 行（`HEAD 6031517`）拆出 8 个零循环依赖领域模块（[scene-fields.ts](../src/scene-fields.ts)、[scene-underlight-shaders.ts](../src/scene-underlight-shaders.ts)、[scene-detail-meshes.ts](../src/scene-detail-meshes.ts)、[scene-detail-camera.ts](../src/scene-detail-camera.ts)、[scene-card-painting.ts](../src/scene-card-painting.ts)、[scene-materials.ts](../src/scene-materials.ts)、[scene-pointer.ts](../src/scene-pointer.ts)、[scene-render.ts](../src/scene-render.ts)），主文件缩减至 5,655 行（约 29%；`59c1d89` 后随相纸详情交互增至约 6,080 行）并保留全部 `check-rearrange.mjs` 实例契约；若需进一步把 `update()` 拆至 `≤2,000` 行可作为后续单独 PR。 |
| P1-4 `data.ts` 工厂与场景注入 | **已修复（本轮）** | [data.ts](../src/data.ts) 新增 `createArchiveStore()` 工厂与 `ArchiveDataSource` 只读接口（默认导出委托至 `defaultArchiveStore` 保持兼容）；[archive-loop.ts](../src/archive-loop.ts) 与 `ArchiveScene` 全面改为注入 `ArchiveDataSource` 读取；新增 [check-store.mjs](../scripts/check-store.mjs) 隔离单测。 |
| P1-5 URL/协议白名单收敛 | **已修复（`6031517`）** | 新建 [url.ts](../src/url.ts) 收敛全仓 URL/协议白名单并修复 `scene.ts` 放行任意 `data:` 与非法 URL 误增 `cardPhotoSeq` 缺口，附 [check-url.mjs](../scripts/check-url.mjs) 单测。 |
| P1-6 票数面板收拢焦点 | **已修复（`b1b7dc0`）** | [model-votes-panel.ts](../src/model-votes-panel.ts) 收拢统一回焦面板栏 `bar`，不可聚焦时退回场景。 |
| P1-7 减少动态效果实时联动 | **已修复（`6031517`）** | [main.ts](../src/main.ts) 记录 `motionCustom`（历史自动保存迁移为跟随系统，保留显式 `reduced`/`custom`），实时响应系统 `prefers-reduced-motion` `change`。 |
| P1-8 无障碍可见性与触控目标 | **已修复（`6031517`）** | 补齐 `.three-scene:focus-visible`、`.search-field:focus-within`、画布动态 `aria-label`、`#result-count` `aria-live="polite"` 与触屏 `44px` 命中区（手机横屏票数行保留 `34px` 避让底栏）。 |
| P1-9 Cloudflare 全量减黑名单 | **已修复（本轮）** | [package-cloudflare.mjs](../scripts/package-cloudflare.mjs) 改为遍历 `dist/` 全量减显式黑名单并执行 `dist − packaged === blacklist` 差集校验，输出 `releaseFiles` 供 [check-cloudflare-deployment.mjs](../scripts/check-cloudflare-deployment.mjs) 校验。 |
| P1-10 PWA 缓存分层 | **已修复（本轮）** | [build-pwa.mjs](../scripts/build-pwa.mjs) 与 [pwa-worker.js](../scripts/pwa-worker.js) 预缓存收敛为核心文件（≤ 120 个），MiSans `.woff2` 与 `/assets/covers/*` 转为运行时按需缓存；[check-pwa-redirect.mjs](../scripts/check-pwa-redirect.mjs) 新增分层断网单测。 |
| P1-11 Vendor 拆包与不可变缓存 | **部分修复（`6031517`）** | [vite.config.ts](../vite.config.ts) 拆分 `three` vendor chunk；双端部署与 SW 为带哈希 JS/CSS 补齐 `immutable` 缓存头与校验，修复 `CF_PAGES=1` 二次构建残留与 `vercel.json` 失效正则；为保持薄入口首屏暂未向 `index.html` 注入主包 `modulepreload`。 |
| §5.4 文档归属与日志拆分 | **已修复（本轮）** | [DESIGN.md](DESIGN.md) 确立为动效参数唯一真相；[HANDOFF.md](HANDOFF.md) 瘦身为单屏操作手册并拆出 [CHANGELOG.md](CHANGELOG.md)；[DATA-INTEGRATION.md](DATA-INTEGRATION.md) 补齐 `?scene=`/`?source=pwa` 深链与重排说明；同步更新 [PWA.md](PWA.md) 与 [CLOUDFLARE-DEPLOYMENT.md](CLOUDFLARE-DEPLOYMENT.md)。 |
| P2 死代码、重复实现与配置卫生 | **已清理（`6031517`）** | 删除 `src/code39.ts`、`scripts/analyze-reference-audio.mjs` 及 4 处死导出；合并 `CARD_BOUNDS` 与 `clamp01`；[tsconfig.json](../tsconfig.json) 开启 `noUnusedLocals`/`noUnusedParameters`；发行包剔除字体构建输入。 |

### 剩余低优先级改进项（可按需单列）

1. **`src/scene.ts` `update()` 进一步拆分**：若后续需将 `scene.ts` 进一步压至 `≤2,000` 行，可将 `update()` 内波浪/弹簧/实例更新拆为独立模拟模块并配完整 Playwright 回归。
2. **P2 其余细项**：`tsconfig` 更严选项（`noUncheckedIndexedAccess` 等）、39 处着色器 `#include` 替换断言封装、`verification/` 输出目录与跟踪文件隔离，以及安全/存储配额/许可一致性专项审计（见 §6）。

---

## 1. 原始审计结论摘要（`main@8aef5c3`）

| 领域 | 估分 | 一句话判断 |
| --- | --- | --- |
| 架构与代码健康度 | 57 | 依赖图干净、严格模式已开，但 `scene.ts` 单文件 7,926 行、占源码 40%，且直读全局数据单例 |
| 3D 渲染与性能 | 74 | 停帧复用、实例化、缓存生命周期扎实；缺异常兜底与上下文丢失恢复，静置后帧率反而回升 |
| 交互与无障碍 | 71 | 焦点/inert 骨架认真；可见焦点指示、live 区、触屏命中区仍有缺口 |
| 构建与部署 | 70 | 三步构建可复现、哈希链路一致；PWA 预缓存 30.19 MiB、两端打包语义分叉 |
| 文档一致性 | 75 | 数字吻合度罕见地高；基线、待提交状态与动效归属三处失真 |
| 测试与回归 | 55 | 17 个纯 Node 脚本全部通过；27 个 check 脚本只有 2 个有 npm 入口，8 个依赖未安装的 Playwright |
| **合计** | **67** | 产品完成度高，欠债集中在结构收敛与可验证性 |

三句话：

1. **功能不是短板**：渲染、数据接口、文档细节的完成度都在水准之上，绝大多数常量与文档数字能对上。
2. **三个可观测缺陷**：静置 7.5 s 后帧率从 15 fps 反弹到 60 fps、帧循环无异常兜底、WebGL 上下文丢失后无恢复也无提示。
3. **三个结构性风险**：场景与全局数据单例耦合、Cloudflare 白名单与 Vercel 整包两条发布语义、测试体系「能跑的不被登记、登记的跑不起来」。

---

## 2. 范围与方法

- 六领域并行只读审计：架构、渲染、交互与无障碍、构建与部署、文档、测试覆盖；作者对 11 条关键结论做了独立复核（§8.1）。
- 证据规则：每条结论附文件与行号；无法运行验证的标注「未证实」。
- **本轮未覆盖**（见 §6）：安全（CSP / XSS / SW 缓存投毒）、数据一致性与存储配额、字体与封面许可。
- 工作区有未提交改动（重排动画、票数面板焦点、可见性 padding）。涉及这些代码的条目标注「未提交」；若后续不合并，按 `main@8aef5c3` 复核。

---

## 3. 分领域结论

### 3.1 架构与代码健康度（57）

依赖图干净：44 个模块、72 条本地 import，无循环、分层正确，`main.ts` 是唯一组装点；`tsc` 严格模式已开，全库仅 1 个 `any`、0 个 `@ts-ignore`。

问题是体量与耦合：`scene.ts` 7,926 行、`ArchiveScene` 单类约 218 个字段 / 97 个方法；`update()` 1,655 行、构造器 146 行、`load()` 394 行、`bindPointer` 410 行。类内约 30 处直接读 `data.ts` 的模块级 `records`，后果是「一个进程只能有一份数据、一个场景实例」，也无法在测试里构造小数据集。

重复实现已产生语义漂移：URL/协议白名单至少 6 处（[data.ts:118](../src/data.ts#L118)、[data.ts:130](../src/data.ts#L130)、[main.ts:416](../src/main.ts#L416)、[main.ts:966](../src/main.ts#L966)、[data-source.ts:44](../src/data-source.ts#L44)、[scene.ts:4655](../src/scene.ts#L4655)），其中 `scene.ts` 放行任意 `data:`，另两处只放行 `data:image/`；`clamp01` / `smoothstep` 各两份；卡片包围盒在 [archive-visibility.ts:103](../src/archive-visibility.ts#L103) 与 [archive-draw-coverage.ts:30](../src/archive-draw-coverage.ts#L30) 逐字重复。

### 3.2 3D 渲染与性能（74）

底子扎实：`RenderState` 的逐帧状态比对让静止画面跳过全部 GPU 绘制；实例网格共享同一份矩阵与灯光缓冲；着色器加载期 `compileAsync` 预热；四类画布缓存都有容量上限与 dispose 配对。

缺口在「停帧的另一半」：绘制停了，CPU 仍以 60 Hz 跑完整 `update()`；`isIdle` 只在呼吸窗口（2.5–7.5 s）内为真，静置更久后帧率回到满速。[frame()](../src/main.ts#L1321-L1360) 没有 `try/catch` 且 `requestAnimationFrame` 在函数末尾，一次 `update()` 抛错就永久停在最后一帧；[scene.ts:2024](../src/scene.ts#L2024-L2033) 只监听 `webglcontextrestored`，没有 `webglcontextlost` + `preventDefault()`，按规范可能永不恢复。

### 3.3 交互与无障碍（71）

焦点/inert 的骨架做得认真：弹窗用 `modalSiblings` 记录并还原每个兄弟节点，移动端三件套统一走 `setMobileSurfaceInert`，竖屏阅读层开合、旋转、指针类型切换都有成对的焦点迁回。

缺口集中在可见性与静默退化：`#three-scene` 聚焦无可见指示、canvas `aria-label` 进入详情态后仍播报总览操作；检索结果数无 live 区；输入框焦点环被 `outline: none` 抹掉；触屏注释声称 44 px，实际票数行 40 px、手机横屏 34 px；减少动态效果只在首次访问读一次系统设置。

### 3.4 构建与部署（70）

`tsc && vite build && build-pwa` 三步可复现，GLB 内容哈希在 vite 配置、`index.html` preload 与运行时 `assetUrl` 三处一致，SW 版本哈希复算与 `pwa-build.json` 完全吻合。

三处要处理：PWA 安装即预缓存 30.19 MiB（字体 23.33 MiB），把 `fonts.css` 753 条 `unicode-range` 的按需加载抵消；[package-cloudflare.mjs:11](../scripts/package-cloudflare.mjs#L11) 只按白名单打包而 Vercel 整包复制，新增同源文件会在 CF 包中静默消失；主包 1.29 MB 单 chunk、HTML 无 `modulepreload`、带哈希资源无 `immutable` 头。

### 3.5 文档一致性（75）

常量、时长、尺寸、哈希与产物绝大多数能对上。问题不在写得少，而在同一事实存了多份：HANDOFF 同时承担基线、接口速查、动效规范与验证日志，悬停徽章尺寸在 [L62](../docs/HANDOFF.md#L62) 与 [L70](../docs/HANDOFF.md#L70) 已互相矛盾（1024×193 与 1024×96 并存）；基线仍写 `6292990`，落后 5 个提交；[L93](../docs/HANDOFF.md#L93) 与 [L95](../docs/HANDOFF.md#L95) 仍标「待提交」，实际已合入。

### 3.6 测试与回归（55）

17 个纯 Node 检查脚本在本机 Node v26.7.0 下全部通过（`check-content` 27/27、`check-model-votes` 5/5、`check-pwa-redirect` 1/1 等），逻辑层覆盖扎实。

问题是「登记」与「可跑」两张皮：27 个 check 脚本里只有 2 个有 npm 入口、9 个在文档命令表；8 个 check 脚本硬依赖未安装的 Playwright；3 个检查脚本依赖被 `.gitignore` 的 `release/`；`verification/` 有 44 个被跟踪文件，而 6 个脚本会往这里写产物。

---

## 4. 问题清单

### 4.1 P0（先修：影响可用性或让验证不可执行）

| 编号 | 位置 | 问题 | 处理 |
| --- | --- | --- | --- |
| P0-1 | [main.ts:1321](../src/main.ts#L1321-L1360) | `frame()` 无 `try/catch`，rAF 在末尾；一次 `update()` 抛错即永久停帧（全文 9 处 `catch` 均在其他路径） | 函数体包 `try`，rAF 放 `finally`；同类错误只上报一次 |
| P0-2 | [scene.ts:2024](../src/scene.ts#L2024-L2033) | 只监听 `webglcontextrestored`，无 `webglcontextlost` + `preventDefault()` | 补 lost 监听、置标志、挂起 rAF；restored 清标志并 invalidate；给 canvas 覆盖「上下文丢失，请刷新」提示 |
| P0-3 | [package.json:11](../package.json#L11-L12) | 27 个 check 脚本仅 2 个有 npm 入口；8 个依赖未安装的 Playwright；3 个依赖被忽略的 `release/` | 新增 `test:unit` / `test:browser` / `test:data`；本地可 skip，CI 与 `--require-browser` 必须 fail |

### 4.2 P1（结构性，按依赖顺序执行）

| 顺序 | 编号 | 位置 | 问题 | 处理方向 |
| --- | --- | --- | --- | --- |
| 1 | P1-1 | [main.ts:1317](../src/main.ts#L1317-L1318) | 静置 7.5 s 后 `isIdle` 变假，帧率 15→60 fps 空转 | 场景暴露「已停帧」信号（连续复用帧数 / 最近无绘制）供帧率调节器使用 |
| 2 | P1-2 | [scene.ts:6099](../src/scene.ts#L6099-L6106)（未提交） | 重排 swap 那一帧同步清空 4 类缓存并重画 1024×743 全幅卡面 | swap 帧只切状态，缓存清空与重画推迟 1–2 帧；**必须在 P1-3 拆分之前完成** |
| 3 | P1-3 | [scene.ts:1](../src/scene.ts) | 7,926 行单类，占源码 40% | 按内聚拆：card-painting / detail-camera / pointer-input / render-pipeline / archive-rearrange；`archive-loop.ts` 是样板 |
| 4 | P1-4 | [scene.ts:47](../src/scene.ts#L47) | 渲染层直读 `data.ts` 全局单例 | 构造时注入只读数据访问器；`data.ts` 改 `createArchiveStore()` 工厂 |
| 5 | P1-5 | 6 处白名单（见 §3.1） | URL/协议白名单语义已分叉，`scene.ts:4655` 放行任意 `data:` | 新建 `src/url.ts`，先定义 `data:image/*` / `blob:` 边界再收敛，附单测 |
| 6 | P1-6 | [model-votes-panel.ts:592](../src/model-votes-panel.ts#L592-L599)（未提交） | 面板收拢时 `blur()` 把焦点丢到 body，点击模型行即触发，随后 Enter 误进详情 | 收拢一律把焦点交给面板栏 `bar`；仅其不可聚焦时才回退 `#three-scene` |
| 7 | P1-7 | [main.ts:299](../src/main.ts#L299-L306) | 减少动态效果只在首次访问读一次系统设置 | 记录「是否显式自定义」；未自定义时每次启动以系统值为准，并监听 `matchMedia` change |
| 8 | P1-8 | [style.css:223](../src/style.css#L223) / [:432](../src/style.css#L432)、[main.ts:1155](../src/main.ts#L1155)、[responsive.css:139](../src/responsive.css#L139) | 无障碍可见性：输入框无焦点环、3D 主交互面无指示且 aria-label 不随模式更新、检索结果无 live 区、触屏 40/34 px 低于 44 px | 四项一起修，纳为 WCAG 2.4.7 / 2.5.8 专项 |
| 9 | P1-9 | [package-cloudflare.mjs:11](../scripts/package-cloudflare.mjs#L11) | CF 白名单 vs Vercel 整包复制 | 改为「dist 全量减黑名单」并做差集校验；**必须先于 P1-10** |
| 10 | P1-10 | [build-pwa.mjs:9](../scripts/build-pwa.mjs#L9-L15) | 预缓存 30.19 MiB、890 文件，字体按需分片被抵消 | 预缓存与发布清单拆成两个产物；字体/封面转运行时缓存 |
| 11 | P1-11 | [vite.config.ts:22](../vite.config.ts#L22-L25) | 单 chunk 1.29 MB、无 vendor 拆包、无 `modulepreload`、带哈希 js/css 无 `immutable` | `manualChunks` 拆 three/addons；注入主包 preload；immutable 只给 `-[hash].(js|css)` 与带哈希 GLB |

### 4.3 P2（清理与打磨）

| 类别 | 条目 |
| --- | --- |
| 死代码 | `code39.ts` 零引用；`decryption.ts` 仅被脚本引用；`brandHeading`、`getDefaultDemoDataset`、`presetLabels`、`gamepad.ts` 两个未用导出、`scene.dispose()`（89 行无调用方）；`RenderQuality.aoSamples/aoResolution` 是已删 SSAO 的遗留字段 |
| 重复实现 | `clamp01`/`smoothstep` 各两份；卡片包围盒两份；记录详情渲染在 `main.ts` 三处各写一遍 |
| 魔数 | 坐标原点 `lane-2` / `row-15.5` 散落 20 余处 |
| 类型 | `tsconfig` 未开 `noUncheckedIndexedAccess` / `exactOptionalPropertyTypes` / `noUnused*` / `noImplicitOverride`；`main.ts` 导入期 5 处 `querySelector(...)!` |
| 着色器 | 39 处 `#include` 字符串替换失败时静默；封装 `replaceChunk` 并断言 |
| 测试脆弱点 | `check-model-votes` 写死 17/3、`check-motion-preferences` 写死 13 键、`check-shell` 写死 GLB 尺寸 1e-3、`check-appearance` 断言 GLSL 子串、`check-motion` 复写实现公式 |
| 测试卫生 | `check-content` 共享全局数据集与 `window`/`fetch` 替身；`check-loop` 收尾改全局不复位；6 个脚本往已跟踪的 `verification/` 写产物 |
| 部署 | `vercel.json` 与 `package-vercel.mjs` 两套路径并存且仍匹配已删除的 assembly 模型；CF_PAGES 复用 `site` 目录第二次构建失败；字体版本目录 `4.3.1` 在 4 处硬编码 |
| 包体 | 字体构建输入（`upstream.css.txt`、`source.json`）被发布并预缓存；`public/icons/app-icon.svg` 无人引用 |
| 文档 | DESIGN 链接指向仓库外 `../../design-preview/README.md`；AGENTS 截图路径少一层 `../`；HANDOFF 验证日志占全文 50%；`?scene=` / `?source=pwa` 深链无说明；数据集替换新增重排动画未写进 DATA-INTEGRATION；`docs/CHANGELOG.md` 尚未建立 |

---

## 5. 整改设计

### 迭代 I1：稳定性与可验证性（预计 1–2 天）

**目标**：让「坏了能看见、测试跑得起来」。

- 交付物：
  1. `frame()` 异常兜底 + WebGL 上下文丢失/恢复 + 覆盖提示（P0-1、P0-2）；
  2. `test:unit` / `test:browser` / `test:data` 三条 npm 入口（P0-3）：
     - `test:unit` = 17 个纯 Node 脚本：`check-content`、`check-viewport`、`check-model-votes`、`check-appearance`、`check-archive`、`check-archive-drag`、`check-archive-visibility`、`check-decryption`、`check-shell`、`check-internal-optics`、`check-loop`、`check-quality`、`check-render-updates`、`check-motion`、`check-motion-preferences`、`check-pr15-port`、`check-pwa-redirect`；
     - `test:data` = `export-records` + `check-content` + `check-model-votes`；
     - `test:browser` = 8 个 Playwright check 脚本，缺依赖时本地 skip（打印安装指引）、`--require-browser` 或 CI 下 fail；
  3. 静置帧率修复（P1-1）、重排 swap 帧缓存推迟（P1-2）；
  4. 焦点与无障碍：票数面板收拢焦点（P1-6）、减少动态效果联动（P1-7）、可见性四项（P1-8）；
  5. HANDOFF 三处失真修正 + 动效规范归属定案（见 §5.4）。
- 验收：`npm run test:unit` 全绿且可判定；`npm run build` 通过；手动注入 `throw` 后画面继续刷新；`grep` 确认 `1024×96` 无残留；Tab 遍历能看到焦点环、检索结果有播报；点击模型行后焦点停在面板栏而非 body；把系统切到「减少动态效果」后无需刷新即生效。
- 风险：`test:unit` 白名单需逐条确认不依赖浏览器；建议先跑一遍记录耗时。

### 迭代 II：结构收敛（预计 3–5 天，分多个 PR）

**目标**：把「改一处要通读 8,000 行」变成「改一个文件」。

- 顺序：P1-3 → P1-4 → P1-5 → P1-9 → P1-11（P1-2 已在 I1 完成；P1-9 必须在 P1-10 之前，P1-10 在 I3）。
- 交付物：
  1. `scene.ts` 拆为 6 个模块（P1-3）：card-painting / detail-camera / pointer-input / render-pipeline / archive-rearrange + 主类残留；每步保持 `tsc` 与全部 check 脚本绿；
  2. 数据层 `createArchiveStore()` + 场景注入（P1-4）；
  3. `src/url.ts` 收敛 6 处白名单并补单测（P1-5）；
  4. 发布链：dist 全量减黑名单 + 差集校验（P1-9）；`modulepreload`、vendor 拆包、immutable 收窄（P1-11）。
- 验收：
  - 拆分后最大文件 ≤2,000 行，`check-appearance` / `check-loop` / `check-shell` / `check-archive-visibility` 全绿；
  - 主包体积（JS + CSS + GLB）变化在 ±5% 内；
  - 打包目录 ⊂ `dist`，且 `dist − 打包目录` 恰等于白名单黑名单（当前只有未哈希 GLB）；比对对象是 `package-cloudflare` 产出的清单，不是 `pwa-build.json.files`（P1-10 后两者已分叉）；
  - 构建后 `index.html` 含主包 `modulepreload`，`/assets/*-[hash].(js|css)` 命中 `immutable`。
- 风险：`scene.ts` 拆分是高风险重构，先搬纯函数与常量再拆类；每个 PR 单独评审（AGENTS 五步）。

### 迭代 III：体验与文档（预计 2–3 天）

**目标**：补齐体验缺口，把文档从「日志堆」变回「手册」。

- 交付物：
  1. PWA 缓存分层（P1-10）：预缓存只放 shell + JS/CSS + GLB + TXT，字体/封面运行时缓存；
  2. HANDOFF 拆为「手册 + `docs/CHANGELOG.md`」，动效数值只在 DESIGN 保留一处；
  3. 补 `?scene=` / `?source=pwa` 深链说明与 DATA-INTEGRATION 的重排行为说明；
  4. 清理 P2 中的死代码、重复实现与文档死链。
- 验收：
  - 首次安装预缓存文件数 ≤120、首屏离线可用、字体与封面二次访问命中缓存；
  - HANDOFF 顶部一屏能回答「基线、资产哈希、接口速查、待办」；
  - 文档内相对链接全部可解析（含新增 CHANGELOG）。
- 风险：PWA 缓存分层改变离线行为，需用 `check-pwa` 或手工断网复验；文档拆分涉及交叉链接，改完跑一次链接检查。

### 5.4 动效规范归属（需拍板）

AGENTS 称动效规范归 DESIGN，DESIGN 又把参数表授权给 HANDOFF，本次改动已因此只修了一处。**建议按 AGENTS 现有表述执行：DESIGN 是唯一真相，HANDOFF 只留链接与降级约束**。定案后删除重复段落。

---

## 6. 不在本轮范围

| 维度 | 状态 | 说明 |
| --- | --- | --- |
| 安全（CSP / XSS / SW 缓存投毒 / 依赖审计） | 未覆盖 | 建议下一轮专项，owner：维护者；本轮只把 URL 白名单收敛（P1-5）作为入口 |
| 数据一致性与存储配额 | 未覆盖 | `archives.json` 5×8 约束、`setData` 校验、`localStorage` 配额降级已有实现，但未做故障注入 |
| 字体与封面许可 | 未覆盖 | MiSans 许可 PDF、封面版权、PR15 署名均在仓库，缺少一致性核对清单 |
| 视觉改版 / 配乐回接 / Blender 资产 | 不做 | 无需求 |
| Safari / Firefox / 真实读屏 | 待环境 | 沿用 HANDOFF 待办 |

---

## 7. 验收与回归

| 层级 | 命令 | 何时跑 |
| --- | --- | --- |
| 类型 | `npx tsc --noEmit`、`--noUnusedLocals --noUnusedParameters` | 每次改动 |
| 单元 | `npm run test:unit`（I1 后） | 每次改动 |
| 数据 | `npm run test:data`（I1 后） | 数据/接口改动 |
| 渲染 | `check-shell`、`check-appearance`、`check-loop`、`check-archive-visibility` | 场景/材质/阵列改动 |
| 交互 | `npm run check:viewport`、`check-touch-layout`（需 Playwright） | 布局/触屏改动 |
| 构建 | `npm run build`、`npm run build:cloudflare` | 发版前 |
| 浏览器 | `check-startup-motion`、`check-pwa`、`check-detail-hover`（需 Playwright/Chrome） | 发版前，允许人工触发 |

---

## 8. 附录

### 8.1 抽样复核（作者独立 grep，2026-11-30）

| 结论 | 复核结果 |
| --- | --- |
| HANDOFF 仍写 `6292990` 基线 | 命中 L5、L9；`6292990..HEAD` 共 5 个提交（4 个非 merge） |
| HANDOFF 仍有「待提交」 | 命中 L93、L95 |
| HANDOFF 悬停尺寸残留 `1024×96` | 命中 L70 |
| 无 `webglcontextlost` 监听 | 0 处命中，结论成立 |
| `frame()` 内无 `catch` | 全文 9 处 `catch`（L271/282/704/1418/1432/1544/1589/1601/1617）均在 `frame()`（L1321–1360）之外 |
| `prefers-reduced-motion` 只读一次 | `main.ts` 1 处（L304）；另有 `startup.css` L134 的静态规则 |
| 输入框/场景焦点 `outline: none` | 命中 `style.css` L223、L432 |
| 票数行 40 px | 命中 `responsive.css` L139 |
| `matchCount` 写死 17 / 偏好键 13 | 命中 `check-model-votes` L117、`check-motion-preferences` L20 |
| 8 个 check 脚本依赖 Playwright；npm 仅 2 个检查入口 | 8 / 2（另有 `compare-font-packages.mjs` 引用 Playwright，非 check 脚本） |
| `release/` 被忽略；`verification/` 44 个跟踪文件、6 个脚本写入 | 均成立 |

### 8.2 未证实项

1. `vercel.json` 的 `path-to-regexp` 是否接受 `(?:cassette|assembly)` 非捕获组——未部署实测，若被拒绝会中断部署。
2. 上下文丢失后 `webglcontextrestored` 是否真的永不触发——依规范推定，未在目标浏览器实测。
3. `package-vercel.mjs` 的 Build Output API 路径是否仍被平台接受——未部署验证。

### 8.3 原始审计清单

六领域子代理结论（含逐条证据与 checked 清单）已归入本文 §3–§4；重复与已采纳项不再单列。
