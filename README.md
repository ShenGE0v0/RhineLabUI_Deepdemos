# DEEPDEMOS 档案库

可接入外部作品数据的 Three.js 三维档案界面。**仓库为无业务数据版本**：不包含作品记录、描述、提示词、作者信息、评分榜单、作品封面或导出 TXT。`content/archives.json` 仅保留空结构；模型、字体和厂商图标是界面运行资产。

## 本地运行

使用 Node.js `>=24.0.0` 与 pnpm `>=10.0.0`，浏览器需支持 WebGL 2。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

未接入数据时显示「暂无档案」，不启动三维场景。若本机存在 Git 忽略的 `.local-test-data/deepdemos/archives.json`，开发服会自动加载测试数据，并在浏览器标题标明「本地测试数据」。本地封面也仅由开发中间件提供。新克隆没有本地数据时可正常启动与构建。

## 组件接入与独立预览

主包入口 [src/index.ts](src/index.ts) 导出纯受控 React 18 组件 `<ArchiveShowcase />`（接收 `records` / `columns` / `categories` / `modelVotes` / `coverResolver` / `resolveAssetUrl` 及受控状态与回调），UI 基础控件统一经 [src/components/ui/](src/components/ui/index.ts) 接入 JetBrains Ring UI 7（`@jetbrains/ring-ui-built`），并搭配禁用 Preflight 的 Tailwind CSS 4 与 CSS Modules 保持无底暖纸视觉与宿主样式隔离。

独立预览壳 [src/preview/PreviewApp.tsx](src/preview/PreviewApp.tsx) 支持在入口脚本前设置 `window.__DEEPDEMOS_DATA__`，或访问 `/?data=/api/demos.json`。也可在空页面调用：

```js
await rhine.loadData("/api/demos.json");
// 或 await rhine.setData({ records: [...], columns: [...], categories: [...] });
```

加载失败、超时或没有数据时停留空状态，不生成演示记录。成功加载非空数据后启动真实三维界面。运行中的非空数据集替换仍要求至少一条记录；空初始化与运行时清空是不同契约。票数榜单默认也为空，`setModelVotes(null)` 清空榜单。

完整接口、URL 与字段见 [数据接入](docs/DATA-INTEGRATION.md)。分类数量和每列条数由外部数据决定，不再要求五类八份。

## 本地临时测试数据

抓取数据、原四十份档案备份、TXT 和封面仅在 `.local-test-data/`，不得提交或发布。`pnpm sync:deepdemos` 只写本地目录；已有四十份参考数据时更新同一批槽位，没有参考时仅生成完整目录，不伪造默认数据。

本机演示预览可使用 `pnpm build:demo` 与 `pnpm preview:demo`：前者只把本地快照嵌入被 Git 忽略的 `dist/`，后者以 `/deepdemos/` 基址提供本地预览；产物包含 `local-test-only` / `doNotCommit` 数据，不得提交或发布。

完整测试目录入口为 `/?scene=archive&data=/__local-test-data/catalogue.json`。操作说明见 [本地测试数据](content/README.md)。测试脚本中的合成夹具使用 `example.test` 和虚构记录，不是业务数据，也不打入网页。

## 构建与验证

```sh
pnpm typecheck
pnpm lint
pnpm check:ui
pnpm test
pnpm test:unit
pnpm test:data
pnpm build
pnpm preview
pnpm build:demo
pnpm preview:demo
```

生产构建与预览没有本地数据接口，默认显示空状态。构建会拒绝非空 `content/archives.json` 和公开目录中的业务数据残留。

`pnpm build:demo` 仅用于本机演示预览：将 `.local-test-data/deepdemos/` 的 `archives.json`、封面与 `catalogue.json` 嵌入被 Git 忽略的 `dist/`，以 `/deepdemos/` 为基址并注入启动数据适配器；`pnpm preview:demo` 以同一基址提供本地预览，完整目录可通过 `?data=/deepdemos/data/catalogue.json` 访问。该产物包含标注 `local-test-only` / `doNotCommit` 的本地测试数据，**不得提交 Git 或发布**；再次执行 `pnpm build` 会以无数据生产构建清空并覆盖 `dist/`。

开发约束见 [AGENTS](docs/AGENTS.md)，源码与验证路由见 [HANDOFF](docs/HANDOFF.md)，设计规范见 [DESIGN](docs/DESIGN.md)。

生产构建会自动裁剪未引用的字体分片、构建元数据及重复模型；使用中的 MiSans 常规、半粗、粗体完整字库保留。仓库字体源文件保留原字节，优化针对发布目录。

## 许可与署名

本仓库使用 [MIT 许可证](LICENSE)，版权声明与上游一致：`Copyright (c) 2026 LBEILC`。

从上游保留的渲染优化，署名见 [PR #15 贡献署名](docs/PR15-ATTRIBUTION.md)。

档案所引用的作品版权归原作者所有。厂商图标来自 [Lobe Icons](https://github.com/lobehub/lobe-icons)（`@lobehub/icons-static-svg` 1.104.0）。本地文件名对照和 MIT 文本在 [public/licenses/lobe-icons.txt](public/licenses/lobe-icons.txt)。图标里的品牌标志归各自权利人所有。

界面字体是小米 MiSans。页面加载的是 `misans-webfont` 4.3.1 分包，来源说明见 [public/fonts/NOTICE.txt](public/fonts/NOTICE.txt)，字体许可见 [public/fonts/MiSans-license.pdf](public/fonts/MiSans-license.pdf)。
