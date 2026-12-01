import { mkdir, readFile, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import {
  loadContent,
  validateContent,
  archiveText,
} from "./archive-content.mjs";

const ORIGIN = "https://deepdemos.top";
const PAGE_SIZE = 100;
const TYPE_CATEGORIES = {
  art: "艺术生成",
  spatial: "空间场景",
  music: "音乐交互",
  simulation: "物理模拟",
  game: "游戏原型",
  action: "游戏原型",
};
const CATEGORY_NAMES = [...new Set(Object.values(TYPE_CATEGORIES)), "其他作品"];
const root = new URL("../", import.meta.url);
const text = (value) => (typeof value === "string" ? value.trim() : "");
const count = (value) => Number.isInteger(value) && value >= 0;

async function getJson(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(25_000),
        headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
      return await response.json();
    } catch (error) {
      if (attempt === 2) throw error;
      await delay(1000 * (attempt + 1));
    }
  }
}

// Request pages sequentially. Abort before writing if the catalogue moves or
// pagination repeats/truncates records; a partial scrape must not replace data.
async function collect(endpoint) {
  const items = [];
  const seen = new Set();
  let total;
  for (let page = 1; total === undefined || items.length < total; page++) {
    const url = new URL(`/api/v1/${endpoint}`, ORIGIN);
    url.searchParams.set("page", String(page));
    url.searchParams.set("page_size", String(PAGE_SIZE));
    const data = await getJson(url);
    if (
      !count(data.total) ||
      data.total === 0 ||
      data.total > 100_000 ||
      data.page !== page ||
      data.page_size !== PAGE_SIZE ||
      !Array.isArray(data.items) ||
      data.items.length === 0 ||
      data.items.length > PAGE_SIZE
    ) {
      throw new Error(`Invalid ${endpoint} page ${page}`);
    }
    total ??= data.total;
    if (total !== data.total)
      throw new Error(`${endpoint} changed during pagination; rerun sync`);
    for (const item of data.items) {
      if (!text(item.slug) || seen.has(item.slug)) {
        throw new Error(`Missing/duplicate slug on ${endpoint} page ${page}`);
      }
      if (endpoint === "demos" && item.status !== "approved") {
        throw new Error(`Non-public demo: ${item.slug}`);
      }
      seen.add(item.slug);
      items.push(item);
    }
    console.log(`${endpoint}: ${items.length}/${total}`);
    if (items.length < total) await delay(300);
  }
  if (items.length !== total)
    throw new Error(`Incomplete ${endpoint} catalogue`);
  return items;
}

export function mapDemo(item) {
  if (
    !text(item.slug) ||
    !text(item.title) ||
    !Array.isArray(item.tags) ||
    !count(item.rating_count) ||
    !count(item.download_count) ||
    !count(item.comment_count) ||
    !Number.isFinite(item.rating_avg) ||
    item.rating_avg < 0 ||
    item.rating_avg > 5 ||
    !/^\d{4}-\d{2}-\d{2}T/.test(item.created_at)
  ) {
    throw new Error(`Malformed demo: ${item.slug}`);
  }
  const tags = (key) =>
    item.tags
      .filter((tag) => tag.key === key)
      .map((tag) => text(tag.value))
      .filter(Boolean);
  const model = tags("model").join(" / ") || "未标注";
  const platform = tags("platform").join(" / ") || "未标注";
  const category =
    tags("type")
      .map((type) =>
        Object.hasOwn(TYPE_CATEGORIES, type)
          ? TYPE_CATEGORIES[type]
          : undefined,
      )
      .find(Boolean) || "其他作品";
  const findings = [
    `生成模型：${model}`,
    ...(platform === "未标注" ? [] : [`使用平台：${platform}`]),
    ...tags("type").map((value) => `原站类型：${value}`),
    ...tags("category").map((value) => `题材：${value}`),
    ...tags("game").map((value) => `游戏标签：${value}`),
    ...(item.gen_rounds == null ? [] : [`生成轮数：${item.gen_rounds}`]),
    ...(item.gen_minutes == null
      ? []
      : [`生成耗时（分钟）：${item.gen_minutes}`]),
  ];
  let cover;
  if (text(item.cover_url)) {
    const url = new URL(item.cover_url, ORIGIN);
    if (!["https:", "http:"].includes(url.protocol))
      throw new Error(`Invalid cover: ${item.slug}`);
    cover = url.href;
  }
  return {
    id: item.slug,
    title: item.title,
    en: model.toUpperCase(),
    department: platform,
    category,
    date: item.created_at.slice(0, 10),
    lead: text(item.author) || "public",
    clearance: (text(item.demo_type) || "web").toUpperCase(),
    abstract: text(item.description) || "暂无作品简介。",
    // Keep the published prompt verbatim, including line breaks and spacing.
    ...(text(item.prompt) ? { prompt: item.prompt } : {}),
    findings,
    source: new URL(`/demo/${encodeURIComponent(item.slug)}`, ORIGIN).href,
    ...(cover ? { cover } : {}),
    stats: {
      sample: item.rating_count
        ? `${item.rating_avg.toFixed(1)} / 5 · n=${item.rating_count}`
        : "暂无评分 · n=0",
      downloads: item.download_count,
      comments: item.comment_count,
    },
  };
}

export function refreshBuiltin(content, records) {
  const bySource = new Map(records.map((record) => [record.source, record]));
  return validateContent({
    ...content,
    records: content.records.map((previous) => {
      const current = bySource.get(previous.source);
      if (!current)
        throw new Error(
          `Builtin source missing from public catalogue: ${previous.source}`,
        );
      return {
        ...current,
        id: previous.id,
        category: previous.category,
        cover: previous.cover,
      };
    }),
  });
}

export function modelVotes(models) {
  for (const model of models) {
    const unrated = model.votes === 0 && model.score === null;
    if (
      !text(model.slug) ||
      !text(model.name) ||
      !count(model.votes) ||
      !count(model.demo_count) ||
      (!unrated &&
        (!Number.isFinite(model.score) || model.score < 0 || model.score > 10))
    ) {
      throw new Error(`Malformed model statistics: ${model.slug}`);
    }
  }
  const rated = models.filter((model) => model.votes > 0);
  if (rated.length < 6)
    throw new Error("At least six rated models are required");
  return rated
    .sort((a, b) => b.votes - a.votes || a.slug.localeCompare(b.slug))
    .slice(0, 6)
    .map((model) => ({
      id: model.slug,
      name: model.name.toUpperCase(),
      ...(text(model.vendor)
        ? { provider: model.vendor, providerLabel: model.vendor }
        : {}),
      works: model.demo_count,
      score: model.score,
      votes: model.votes,
    }));
}

async function sync() {
  await loadContent();
  let original;
  try { original = JSON.parse(await readFile(new URL(".local-test-data/deepdemos/archives.json", root), "utf8")); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  const startedAt = new Date().toISOString();
  const demos = await collect("demos");
  const models = await collect("models");
  const records = demos.map(mapDemo);
  const builtin = original ? refreshBuiltin(original, records) : { categories: [], columns: [], records: [] };
  const localCovers = new Map(
    builtin.records.map((record) => [record.source, record.cover]),
  );
  for (const record of records) {
    if (localCovers.get(record.source))
      record.cover = localCovers.get(record.source);
  }
  const columns = CATEGORY_NAMES.filter((name) =>
    records.some((record) => record.category === name),
  );
  const snapshot = {
    provenance: {
      source: `${ORIGIN}/demos`,
      api: `${ORIGIN}/api/v1/demos`,
      startedAt,
      fetchedAt: new Date().toISOString(),
      recordCount: records.length,
      promptCount: records.filter((record) => text(record.prompt)).length,
      modelCount: models.length,
      modelVotes:
        "Public /api/v1/models: six most-voted models, score field; counts are site-wide.",
      categories:
        "art/spatial/music/simulation/game/action map to the five demo categories; other/missing types stay in 其他作品.",
      covers:
        "Existing forty covers remain local; other covers use original HTTP(S) URLs and require network/CORS.",
    },
    categories: columns,
    columns,
    records,
    modelVotes: modelVotes(models),
  };
  const local = new URL(".local-test-data/deepdemos/", root);
  const marker = {
    usage: "local-test-only",
    doNotCommit: true,
    label: "本地临时测试数据，请勿提交或发布",
  };
  Object.assign(snapshot.provenance, marker);
  const localBuiltin = {
    ...builtin,
    modelVotes: snapshot.modelVotes,
    provenance: {
      ...snapshot.provenance,
      ...marker,
      recordCount: builtin.records.length,
      promptCount: builtin.records.filter((record) => text(record.prompt))
        .length,
    },
  };
  await mkdir(local, { recursive: true });
  await writeFile(
    new URL("catalogue.json", local),
    JSON.stringify(snapshot, null, 2) + "\n",
  );
  if (builtin.records.length) {
    await mkdir(new URL("archives/", local), { recursive: true });
    await writeFile(
      new URL("archives.json", local),
      JSON.stringify(localBuiltin, null, 2) + "\n",
    );
  }
  for (const record of builtin.records) {
    await writeFile(
      new URL(`archives/DEEPDEMOS-${record.id}.txt`, local),
      archiveText(record),
    );
  }
  console.log(
    `Saved ${records.length} public demos (${snapshot.provenance.promptCount} prompts), ${models.length} models.`,
  );
  console.log(
    `Saved ${builtin.records.length} local test slots (${localBuiltin.provenance.promptCount} prompts); tracked data unchanged.`,
  );
  await writeFile(
    new URL("README.md", local),
    builtin.records.length
      ? `# 本地临时测试数据\n\n此目录仅供本机开发测试，已由 Git 忽略，不提交、不发布。catalogue.json 为完整目录；archives.json 与 archives/ 为 ${builtin.records.length} 份测试档案及 TXT。\n`
      : "# 本地临时测试数据\n\n此目录仅供本机开发测试，已由 Git 忽略，不提交、不发布。catalogue.json 为完整目录；当前无本地测试档案槽位备份。\n",
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await sync();
}
