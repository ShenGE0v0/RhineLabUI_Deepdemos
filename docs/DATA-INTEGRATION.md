# 外部数据接入指南

仓库默认是无数据版本，`content/archives.json` 为空结构，不包含作品封面、TXT 或默认模型榜单。空页面保留数据接入接口，取得非空数据后才加载三维应用；本机测试资料仅由开发服从 Git 忽略目录提供。

---

## 1. 五种数据输入方式

### 方式一：受控 React 组件 Props（主站推荐）
主包入口 [src/index.ts](../src/index.ts) 导出 `<ArchiveShowcase />`（`ArchiveShowcaseProps`），可直接嵌入主站 React 路由或容器并由外部传入受控或半受控状态：
- **数据与资源**：`records`、`columns`、`categories`、`modelVotes`、`coverResolver`、`resolveAssetUrl`（支持为三维模型、图标字体等静态资产指定主站根路径或自定义映射）
- **受控状态与回调**：`mode` / `defaultMode` / `onModeChange`、`selectedId` / `defaultSelectedIndex` / `onSelectRecord`、`detailOpen` / `onDetailOpenChange`、`activeModelSortId` / `onModelSortChange`
- **运行配置与钩子**：`skipStartupGate`、`reducedMotion`、`quality`、`superPerformance`、`onReady`、`onError`、`onCopyPrompt`、`exposeWindowDebugApi`（预览壳打开，主站按需开启）

以下方式二至方式四主要服务于独立预览壳 [src/preview/PreviewApp.tsx](../src/preview/PreviewApp.tsx)：

### 方式二：页面启动前全局预注入（`window.__DEEPDEMOS_DATA__`）
在预览页入口脚本加载前挂载全局变量（亦兼容别名 `window.__RHINE_DATA__`）。支持数组、数据集对象、`Promise`、无参工厂函数或 `{ load(signal?) }` 适配器。启动最多等待 5 秒，超时或失败时显示空状态。适配器可使用传入的 `AbortSignal` 取消工作。

```html
<script>
  window.__DEEPDEMOS_DATA__ = {
    columns: ["空间场景", "物理模拟", "游戏原型"],
    records: [
      {
        id: "DEMO-001",
        title: "示例作品",
        en: "CLAUDE-SONNET-5.5",
        category: "空间场景",
        date: "2026-11-26",
        cover: "https://example.com/cover.webp",
        stats: { sample: "4.9 / 5 · n=18", downloads: 42, comments: 3 }
      }
    ]
  };
</script>
```

### 方式三：URL 参数启动拉取（`?data=<json-url>`）
访问 `/?data=/api/demos.json` 可在预览页启动时加载 JSON。支持同源相对路径或启用 CORS 的 HTTP(S) 接口，等待上限也是 5 秒；如果无法取得外部数据，页面会载入空状态。

### 方式四：运行时控制台／宿主 JS 接口（`window.rhine`）
预览应用就绪（或组件开启 `exposeWindowDebugApi`）后，可通过 `window.rhine` 动态替换全量数据、拉取远端接口、增量刷新单条记录或配置封面地址改写器：

| 方法 | 说明 |
| --- | --- |
| `rhine.setData(input)` | 用 `ArchiveRecordInput[]` 或 `{ records, columns?, categories?, coverResolver?, bookmarkScope?, modelVotes? }` 全量替换数据集，并重绘三维阵列（可选同步更新榜单）。 |
| `rhine.loadData(url, options?)` | 拉取 JSON 并替换数据集。选项包括 `headers`、`credentials`、`timeoutMs`、`transform(raw)`、`coverResolver` 和预留的 `bookmarkScope`。新请求或直接替换会取消上一条请求，被取消的请求以 `AbortError` 结束。 |
| `rhine.updateRecord(idOrIndex, patch)` | 按档案 `id` 或数组下标增量更新单条记录（如实时更新 `title`、`stats`、`cover`）；若 `category` 变更则自动重建列索引，否则仅精准刷新对应卡面纹理与标题。 |
| `rhine.setCoverResolver(fn \| null)` | 注册全局封面路径改写钩子 `(cover, record, index) => string \| null`，用于统一拼接 CDN 域名、签名或同源代理路径。 |
| `rhine.getData()` | 返回当前生效数据集的只读快照 `{ version, records, columns, categories }`。 |

数据更新后，页面向 `window` 派发 `rhine:data-change`，`event.detail` 为最新快照。

收藏界面已移除（`#mobile-dock` 只保留「检索」，不再有收藏弹窗、热键与 `rhine-saved` 本地存储）。数据层仍**预留**收藏接口：`normalizeArchiveDataset()` / `setArchiveDataset()` 继续接收 `bookmarkScope`，`getArchiveBookmarkScope()` 返回 `"builtin"`、`"external:<scope>"` 或 `null`，`hasStableArchiveId()` 标识明确声明且唯一的 `id`，`ArchiveDataChangeEvent` 的 `update` 分支保留 `previousStableId`。当前这些值只被读取和保留，不写入任何本地存储；将来接回收藏时可直接复用，无需改动数据集格式。

### 方式五：模块化数据源工具（`src/data.ts` + `src/data-source.ts`）
预览壳与工具代码也可直接调用底层纯数据源方法（`<ArchiveShowcase />` 内部持有隔离 Store，不共享模块全局单例）：
- `setArchiveDataset(input)` / `updateArchiveRecord(idOrIndex, patch)` / `subscribeArchiveData(listener)`
- `createFetchAdapter(url, { transform, coverResolver, bookmarkScope })` / `createStaticAdapter(dataset)`（`bookmarkScope` 为预留字段）

```ts
await window.rhine.loadData("/api/works", {
  transform(raw) {
    if (!raw || typeof raw !== "object" || !("items" in raw) || !Array.isArray(raw.items)) {
      throw new Error("作品响应缺少 items 数组");
    }
    const items = raw.items.filter((item) =>
      item && typeof item === "object" &&
      ["slug", "name", "model", "group", "thumb"].every((key) => typeof item[key] === "string"),
    );
    return { records: items.map((item) => ({
      id: item.slug,
      title: item.name,
      en: item.model,
      category: item.group,
      cover: item.thumb,
    })) };
  },
  coverResolver: (cover) => `/api/cover-proxy?url=${encodeURIComponent(cover)}`,
});
```

---

## 2. 输入字段规范（`ArchiveRecordInput`）

仅 `title` 为核心展示字段（缺省兜底 `"未命名作品"`），其余字段均可选并由 `normalizeArchiveDataset()` 自动清洗补齐：

| 字段 | 必填 | 默认值 / 清洗规则 |
| --- | --- | --- |
| `title` | 建议 | 作品标题（纯文本渲染，禁止 HTML/Markdown） |
| `id` | 否 | 缺省自动生成 `D-001`、`D-002`…（自动去重） |
| `en` | 否 | 生成模型名，默认 `"未标注"`（用于匹配 `public/assets/model-providers/*.svg` 图标） |
| `category` | 否 | 所属分类 / 所在列，缺省归入首列或 `"默认分类"` |
| `department` | 否 | 来源/平台，默认 `"未标注"` |
| `date` | 否 | 刻录/收录日期（显示在 3D 相纸详情元数据行、`#mobile-sheet-meta`、`#detail-access-meta` 与 TXT 导出），默认 `"0000-00-00"` |
| `lead` | 否 | 作者名，默认 `"anonymous"` |
| `clearance` | 否 | 类型标签，默认 `"WEB"` |
| `abstract` | 否 | 简介，默认 `"暂无作品简介。"` |
| `prompt` | 否 | 原始第一轮提示词。可传 `null` 清除。缺省时详情卡显示「暂无首轮提示词」，并隐藏复制动作。 |
| `findings` | 否 | 补充记录数组，缺省自动补一条模型说明 |
| `source` | 否 | 原页链接，仅允许 `http:` / `https:`，非法协议自动置空 |
| `cover` | 否 | 封面路径（`public/` 下同源相对路径如 `assets/covers/...`、源站根路径如 `/api/cover-proxy?url=...`、`data:image/*`、`blob:` 或支持 CORS 的 `http(s):` URL） |
| `stats` | 否 | `{ sample?: string, downloads?: number, comments?: number }` |

---

## 3. 左上角模型票数面板接口（`modelVotes`）

左上角 `#model-votes-panel` 默认没有榜单数据，支持通过以下接口随时替换为真实业务数据（最多展示前 6 项）：

- **启动预注入**：支持独立的 `window.__DEEPDEMOS_MODEL_VOTES__`（别名 `window.__RHINE_MODEL_VOTES__`，支持数组、`{ items: [...] }`、`Promise`、工厂函数或 `{ load(signal?) }` 适配器），也可在 `window.__DEEPDEMOS_DATA__.modelVotes` / `rhine.setData({ records, modelVotes })` / `rhine.loadData(...)` 中一并传入。
- **运行时接口**：
  - `rhine.setModelVotes(listOrNull)`：传入 `ModelVoteInput[]` 或 `{ items: ModelVoteInput[] }` 实时更新榜单；传 `null` 清空榜单。
  - `rhine.getModelVotes()`：获取当前规范化榜单只读副本。
  - `rhine.setModelVotesOpen(open)`：手动展开（`true`）或折叠（`false`）面板。
  - `rhine.sortByModel(idOrNameOrNull)`：按指定模型 `id` 或名称将三维阵列重排为该模型作品优先（同点击榜单行效果），再次传入同 ID 或传 `null` 恢复默认排序。
  - 变更事件：每次更新向 `window` 派发 `rhine:model-votes-change`（`event.detail` 为最新数组）。

| `ModelVoteInput` 字段 | 必填 | 默认值 / 说明 |
| --- | --- | --- |
| `name` | 是 | 模型名称，如 `"DS-FV-0831"` |
| `votes` | 是 | 票数（非负有限数字，取整后紧跟评分显示为 `× 4.82(63)`，无评分时回退为 `63 票`） |
| `provider` | 否 | 厂商图标 key（`deepseek`、`anthropic` 等）；不传时根据 `name` 自动匹配，显式传 `null` 强制显示首字母徽标 |
| `providerLabel` | 否 | 厂商名称，缺省根据 `provider` 映射，未匹配时回退 `"未标厂商"`（保留在 `ModelVoteEntry` / `getModelVotes()` 中，当前无底紧凑榜单仅直接渲染图标、模型名与右侧单行评分票数） |
| `works` | 否 | 关联作品数（非负有限数字，取整保留在 `ModelVoteEntry` / `getModelVotes()` 中供宿主读取，当前榜单视图不显示副标题行） |
| `score` | 否 | 评分（`0–10` 有限数字，保留 2 位小数以墨绿色紧随模型名后与暖灰括号票数紧凑同排展示为 `× 4.82(63)`） |
| `id` | 否 | 唯一标识，缺省根据 `name` 自动生成 |

另可通过 `rhine.stats().modelVotes` 读取面板当前运行状态 `{ phase, expanded, count, activeSort }`。

---

## 4. 深链参数、模型重排与独立数据容器

### 支持的 URL 查询参数

| 参数 | 行为 |
| --- | --- |
| `?scene=archive` | 跳过启动门控直接进入总览阵列（调试与回归脚本使用）。 |
| `?scene=detail` | 跳过启动门控直接进入当前档案的 3D 详情态（跳过总览预热）。 |
| `?data=<json-url>` | 启动时从同源相对路径或支持 CORS 的 `http(s):` 地址拉取数据集（上限 5 秒，失败或超时回退空状态）。 |

### 模型重排与数据集替换行为

- 调用 `rhine.sortByModel(idOrName)` 或点击左上角票数行触发 `sortArchiveByModel()` 时，数据层按 **精确/变体 → 同厂商 → 其他模型** 进行跨分类档位隔离重排（匹配目标模型与变体的作品全部汇聚到最前列且不与无关模型混列，支持 `/` 多模型标注、模型 `id` 别名及 `DEEPSEEK`/`DS`、`HUNYUAN`/`HY`、`DS-UNKNOWN` 等简称匹配；检索弹窗的 `categories` 与 `rhine.getData().columns` 仍保持真实分类列，重置排序后 100% 恢复原分类列与记录顺序），并派发 `kind: "reorder"` 事件；在启用过渡与波浪动效的总览态下，场景执行约 `6.16 s` 的可打断重排动画（光条滑出 → 卡匣落槽 → 逐张压平 → 分帧切状态/清缓存/换面 → 奇偶排横移 1 列宽对穿 → 重播入场波与光条滑回）；开启减弱动效或处于详情态时零延迟落定。
- 调用 `rhine.setData()` / `rhine.loadData()` 整体替换数据集派发 `kind: "replace"` 事件，会立即中止在途重排动画、重置模型排序，并在存在稳定 `id` 时优先保留当前选中项。

### 独立 Store 工厂（模块化接入）

`src/data.ts` 现提供 `createArchiveStore(initialDataset?)` 工厂与 `ArchiveDataSource` 只读接口；`ArchiveScene` 构造器第 5 参数支持直接注入自定义 `ArchiveDataSource`（缺省使用 `defaultArchiveStore`），第 6 参数支持注入 `resolveAssetUrl` 资产路径解析器；`<ArchiveShowcase />` 在组件实例内部创建并隔离 `createArchiveStore()`。

空状态（无记录）下通过 `<ArchiveShowcase records={...} />` 传入非空数据或调用 `rhine.setData` / `rhine.loadData` 即可异步初始化三维场景；可通过 `onReady` 回调或 `rhine.stats().ready` 观察三维场景就绪。运行期仍不接受空数组替换已有场景。
