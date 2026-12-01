# DEEPDEMOS 档案库

用可交互的三维阵列浏览 AI 作品。当前内置四十份档案，按艺术生成、空间场景、音乐交互、物理模拟和游戏原型分成五列。技术栈是 TypeScript、Three.js、Vite，以及原生 DOM。

作品信息整理自 [DeepDemos](https://deepdemos.top/)。这个仓库在 [LBEILC / RhineLabUI](https://github.com/LBEILC/RhineLabUI) 的三维档案系统上继续开发，重做了品牌、作品数据、卡匣外观，以及入场和详情镜头。[content/archives.json](content/archives.json) 和导出的 TXT 都保留原作链接，作品版权归原作者。

## 本地运行

请使用 **Node.js 20.19 及以上的 20.x，或 22.12 及以上**（与 Vite 7 的要求一致），并用支持 WebGL 2 的浏览器打开。

```sh
git clone https://github.com/ShenGE0v0/RhineLabUI_Deepdemos.git
cd RhineLabUI_Deepdemos
npm ci
npm run dev
```

终端会打印本地地址，默认是 `http://127.0.0.1:5173/`。资源就绪后，点击「点击进入」，或按 Enter。Windows 也可以双击 [启动终端.cmd](启动终端.cmd)：缺少 `node_modules` 时脚本会先执行 `npm ci`，然后启动开发服务器并打开浏览器。

```sh
npm run build
npm run preview
```

`npm run build` 会做 TypeScript 检查、静态构建，并生成 PWA 资源清单，产物在 `dist/`。`npm run preview` 同样只监听 `127.0.0.1`。部署到 Cloudflare Pages 时使用 `npm run build:cloudflare`，步骤见 [Cloudflare 部署](docs/CLOUDFLARE-DEPLOYMENT.md)。

## 浏览档案

阵列从左到右是五个分类，每列八份档案，可以循环翻阅。

- 左右方向键切换分类列。上下方向键或滚轮在当前列翻档。也可以拖动阵列。
- 鼠标悬停会轻轻抬起卡片，右上角同时预览标题和封面。双击卡片，或在阵列获得焦点后按 Enter，进入详情。
- 选中的卡匣正面显示标题、模型名、厂商图标、封面和互动统计，右上角贴纸预览作品描述。点击模型票数中的一行，可按该模型重排阵列；再点一次当前模型，恢复原来的顺序。横屏时列表在左上角，竖屏时在左下角。
- 详情镜头推近到卡匣的四分之三正面，卡匣保持磨砂质感。桌面端点「查看详情 →」，中部相纸原地微粒融换为暖棉纸详情页，可以阅读简介和档案记录，并打开原作；纸卡白边与接触投影留在原处，镜头构图不动。档案收录了第一轮提示词时，详情里会显示原文和复制按钮。按 Esc：如果详情页或竖屏阅读层还开着，先收起它；再按一次回到阵列。
- 手机和平板按真实 CSS 像素排版。触控设备的总览界面底部有「检索」入口。有封面时，轻触右上角封面可进入详情。竖屏详情把卡匣留在上半区，正文放在底部阅读层。
- 按 `/`，或点「检索」，打开检索。输入会匹配作品名、编号、模型名、平台和作者，也可以按分类筛选。

每条档案的 `source` 指向 DeepDemos 上的原作页面。可下载文本在 [public/archives/](public/archives/)，文件名形如 `DEEPDEMOS-X-001.txt`。

## 本地临时测试数据

从 DeepDemos 抓取的临时数据仅保存在 Git 忽略的 `.local-test-data/deepdemos/`，JSON 内标注 `local-test-only` / `doNotCommit`，不得提交或发布。`npm run sync:deepdemos` 只刷新这个本地目录，不改仓库内置档案。

运行 `npm run dev` 时，存在本地四十份测试数据则自动加载，并在浏览器标题显示「本地测试数据」；完整目录入口为 `/?scene=archive&data=/__local-test-data/catalogue.json`。生产构建与 `npm run preview` 使用仓库内置数据，不提供本地数据接口。详细说明见 [测试快照说明](content/README.md#deepdemos-临时测试快照)。

## 修改档案

内置数据的源文件是 [content/archives.json](content/archives.json)。改演示内容时编辑这份 JSON 即可，字段说明见 [档案数据维护](content/README.md)。

请保持五个分类、每类恰好八份，编号按 `X-001` 到 `X-040` 排列，槽位不要对调。收藏界面已移除，页面不再读写 `rhine-saved`；数据层仍保留 `bookmarkScope` 与稳定编号接口，供将来接回收藏。文本按纯文本书写。每条 `source` 必须是原作的 HTTP 或 HTTPS 链接。内置四十份档案目前都没有 `prompt`，详情会显示「暂无首轮提示词」；补上非空的 `prompt` 后，详情里才会出现提示词和复制按钮。

| 路径 | 用途 |
| --- | --- |
| [content/archives.json](content/archives.json) | 档案信息、分类、封面、统计快照和原作链接 |
| [public/archives/](public/archives/) | 由数据导出、可供下载的 TXT |
| [public/assets/archive-cassette.glb](public/assets/archive-cassette.glb) | 页面加载的卡匣模型 |
| [public/assets/covers/](public/assets/covers/) | 四十份封面 |
| [public/assets/model-providers/](public/assets/model-providers/) | 模型厂商图标 |
| [src/](src/) | 页面、三维场景、卡面和交互 |

`npm run dev` 和 `npm run build` 在启动前都会校验数据并重写 TXT。也可以单独运行：

```sh
npm run export:archives
npm run check:content
```

开发服务器运行期间，保存 `archives.json` 会更新页面上的档案；磁盘上的 TXT 要执行 `npm run export:archives`，或重启开发服务器，才会重写。运行时接入外部数据见 [外部数据接入指南](docs/DATA-INTEGRATION.md)。五列、每列八份只约束仓库里的这份演示数据。

卡匣的 Blender 源文件放在仓库同级的本地工作区 `design-preview/`，不包含在本仓库中。页面加载的是 `public/assets/archive-cassette.glb`。

## 文档

| 文档 | 用途 |
| --- | --- |
| [网页交接](docs/HANDOFF.md) | 当前代码基线、资产校验、调试入口和待办 |
| [开发规范与交付流程](docs/AGENTS.md) | 技术边界、编码约束、命令速查和交付流程 |
| [设计规范](docs/DESIGN.md) | 页面形态、阵列、卡匣、布光、卡面和动效 |
| [总体审计与整改设计](docs/AUDIT.md) | 分领域审计结论、问题分级和整改迭代 |
| [变更与复验记录](docs/CHANGELOG.md) | 里程碑合入和历次复验日志 |
| [外部数据接入指南](docs/DATA-INTEGRATION.md) | 动态数据、`window.rhine` 和模型票数 |
| [档案数据维护](content/README.md) | `archives.json` 的字段和导出校验 |
| [Cloudflare 部署](docs/CLOUDFLARE-DEPLOYMENT.md) | 静态托管构建和缓存 |
| [PWA 离线说明](docs/PWA.md) | 主屏幕安装、离线缓存和更新恢复 |

更多检查脚本见 [开发规范与交付流程](docs/AGENTS.md) 的命令速查。

## 许可与署名

本仓库使用 [MIT 许可证](LICENSE)，版权声明与上游一致：`Copyright (c) 2026 LBEILC`。

从上游保留的渲染优化，署名见 [PR #15 贡献署名](docs/PR15-ATTRIBUTION.md)。

档案所引用的作品版权归原作者所有。厂商图标来自 [Lobe Icons](https://github.com/lobehub/lobe-icons)（`@lobehub/icons-static-svg` 1.104.0）。本地文件名对照和 MIT 文本在 [public/licenses/lobe-icons.txt](public/licenses/lobe-icons.txt)。图标里的品牌标志归各自权利人所有。

界面字体是小米 MiSans。页面加载的是 `misans-webfont` 4.3.1 分包，来源说明见 [public/fonts/NOTICE.txt](public/fonts/NOTICE.txt)，字体许可见 [public/fonts/MiSans-license.pdf](public/fonts/MiSans-license.pdf)。
