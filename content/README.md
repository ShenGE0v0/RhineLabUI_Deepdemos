# 外部档案与本地测试数据

仓库无业务数据。`archives.json` 必须保持：

```json
{ "categories": [], "columns": [], "records": [] }
```

不得向此文件、`public/archives/` 或 `public/assets/covers/` 写入实际作品资料。校验与构建会拒绝残留数据；`export:archives` 仅验证空结构，不再生成生产 TXT。

## 外部数据结构

数据集为 `{ records, columns?, categories?, modelVotes? }`，非空数据可通过宿主预注入、`?data=` 或 `rhine.setData/loadData` 接入。字段都按纯文本处理，禁止 HTML/Markdown 注入。

| 字段 | 说明 |
| --- | --- |
| `id` | 建议提供稳定且唯一的编号 |
| `title` | 作品标题 |
| `en` | 模型名称，供厂商图标与模型排序识别 |
| `category` | 分类，由外部数据决定列布局 |
| `department/date/lead/clearance` | 平台、日期、作者与类型 |
| `abstract/findings` | 作品描述与补充记录 |
| `prompt` | 公开的首轮提示词；没有时隐藏复制按钮，不从描述推断 |
| `source` | 原作 HTTP(S) 链接 |
| `cover` | 同源、CORS HTTP(S)、data:image 或 blob 封面地址 |
| `stats` | `{ sample?, downloads?, comments? }` |

默认 Store 可空初始化。已运行三维界面的数据替换仍要求非空，避免把零列传入场景。空页面的 `await rhine.setData(payload)` / `await rhine.loadData(url)` 会进入真实应用，调用返回不等同于 GPU 场景加载完成，最终状态用 `rhine.stats().ready` 判断。

## DeepDemos 临时测试快照

**仅本机临时测试，不提交 Git、不随生产包发布。** `.local-test-data/deepdemos/` 中的 JSON 标注 `local-test-only` / `doNotCommit`：

| 本地文件 | 用途 |
| --- | --- |
| `catalogue.json` | 完整公开作品目录及模型统计 |
| `archives.json` | 现有四十份测试参考数据 |
| `archives/*.txt` | 测试 TXT |
| `covers/*` | 原四十份封面，仅开发模式提供 |
| `baseline.json / baseline-archives/*` | 剥离前原始档案及 TXT 备份 |

`pnpm dev` 自动加载现有参考数据并标注浏览器标题；显式 `?data=` 或宿主数据优先。完整目录用 `/?scene=archive&data=/__local-test-data/catalogue.json`。其他作品仍使用远程封面，受联网与源站 CORS 限制。

本机演示预览可执行 `pnpm build:demo`，再用 `pnpm preview:demo` 打开 `/deepdemos/`；脚本要求显式 `--allow-local-data`，会把 `archives.json`、封面与 `catalogue.json` 复制到 Git 忽略的 `dist/` 并注入启动适配器（完整目录入口为 `?data=/deepdemos/data/catalogue.json`）。该产物仍属本地测试快照，**不得提交 Git 或发布**；重新执行 `pnpm build` 会以无数据生产构建覆盖 `dist/`。

`pnpm sync:deepdemos` 分页抓取公开作品和模型接口，只写本地目录。已有参考数据时按原 `source` 更新并保留槽位与本地封面；首次抓取没有参考时只生成完整目录。模型统计与分页异常立即中止。数据原文不写进工具代码或文档。

校验脚本使用独立合成夹具，不依赖上述本地数据。新克隆缺少快照时，相关本地快照检查明确跳过，其余检查照常运行。
