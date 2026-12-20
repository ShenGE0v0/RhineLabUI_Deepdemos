import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import {
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { embedDemoData, parseArgs } from "./build-demo-data.mjs";

const REPO_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));

function makeRecord(id = "X-001") {
  return {
    id,
    title: "合成演示记录",
    en: "SYNTHETIC-MODEL",
    department: "测试平台",
    category: "艺术",
    date: "2026-01-01",
    lead: "fixture",
    clearance: "测试",
    abstract: "合成摘要",
    findings: ["合成研究记录"],
    source: "https://example.test/demo/X-001",
    cover: `assets/covers/${id}.webp`,
  };
}

function makeDataset(provenance) {
  const dataset = {
    categories: ["艺术"],
    columns: ["艺术"],
    records: [makeRecord()],
  };
  if (provenance !== undefined) dataset.provenance = provenance;
  return dataset;
}

const LOCAL_PROVENANCE = { usage: "local-test-only", doNotCommit: true };
const PUBLIC_PROVENANCE = { usage: "public" };

async function fixture(t, options = {}) {
  const {
    dataset = makeDataset(LOCAL_PROVENANCE),
    catalogue,
    covers = { "X-001.webp": "cover" },
    sourcePath = "source",
  } = options;
  const root = await mkdtemp(join(tmpdir(), "rhine-demo-data-"));
  t.after(async () => {
    if (!resolve(root).startsWith(resolve(tmpdir()) + sep))
      throw new Error("Unexpected fixture directory");
    await rm(root, { recursive: true, force: true });
  });
  const dist = join(root, "dist");
  const source = join(root, sourcePath);
  await mkdir(join(dist, "assets"), { recursive: true });
  await mkdir(source, { recursive: true });
  await writeFile(
    join(dist, "index.html"),
    '<!doctype html><html><head><script type="module" src="/deepdemos/assets/app.js"></script></head><body></body></html>',
  );
  await writeFile(join(source, "archives.json"), JSON.stringify(dataset));
  if (catalogue !== undefined)
    await writeFile(join(source, "catalogue.json"), JSON.stringify(catalogue));
  if (covers) {
    await mkdir(join(source, "covers"), { recursive: true });
    for (const [name, bytes] of Object.entries(covers))
      await writeFile(join(source, "covers", name), bytes);
  }
  return { root, dist, source };
}

test("embeds local demo data under a normalized base and is repeatable", async (t) => {
  const { dist, source } = await fixture(t, {
    catalogue: makeDataset(LOCAL_PROVENANCE),
  });
  const result = await embedDemoData({
    dist,
    source,
    base: "/deepdemos",
    allowLocalData: true,
  });
  assert.equal(result.records, 1);
  assert.equal(result.covers, 1);
  assert.equal(result.catalogue, true);
  const html = await readFile(join(dist, "index.html"), "utf8");
  assert.match(html, /new URL\("\/deepdemos\/data\/archives\.json"/);
  assert.equal((html.match(/<!-- demo-data-boot -->/g) ?? []).length, 1);
  assert.equal(
    await readFile(join(dist, "assets", "covers", "X-001.webp"), "utf8"),
    "cover",
  );
  assert.equal(
    await readFile(join(dist, "data", "archives.json"), "utf8"),
    await readFile(join(source, "archives.json"), "utf8"),
  );
  const again = await embedDemoData({
    dist,
    source,
    base: "/deepdemos/",
    allowLocalData: true,
  });
  assert.equal(again.records, 1);
  assert.equal(await readFile(join(dist, "index.html"), "utf8"), html);
});

test("local-only, array and provenance-free datasets require explicit opt-in without writing", async (t) => {
  for (const dataset of [
    makeDataset(LOCAL_PROVENANCE),
    makeDataset(undefined),
    [makeRecord()],
  ]) {
    const { dist, source } = await fixture(t, { dataset });
    const before = await readFile(join(dist, "index.html"), "utf8");
    await assert.rejects(
      embedDemoData({ dist, source, base: "/deepdemos/" }),
      /pass --allow-local-data/,
    );
    assert.equal(existsSync(join(dist, "data")), false);
    assert.equal(await readFile(join(dist, "index.html"), "utf8"), before);
  }
  const local = await fixture(t, {
    dataset: makeDataset(PUBLIC_PROVENANCE),
    sourcePath: ".local-test-data/deepdemos",
  });
  await assert.rejects(
    embedDemoData({ dist: local.dist, source: local.source }),
    /pass --allow-local-data/,
  );
  assert.equal(existsSync(join(local.dist, "data")), false);
});

test("rejects repository root and overlapping dist/source paths", async (t) => {
  const { root, dist, source } = await fixture(t);
  await assert.rejects(
    embedDemoData({ dist: REPO_ROOT, source, allowLocalData: true }),
    /outside the ignored dist directory/,
  );
  await assert.rejects(
    embedDemoData({
      dist: join(root, "dist", "nested"),
      source: join(root, "dist"),
      allowLocalData: true,
    }),
    /overlapping paths/,
  );
  await assert.rejects(
    embedDemoData({ dist: source, source, allowLocalData: true }),
    /overlapping paths/,
  );
  assert.equal(existsSync(join(dist, "data")), false);
});

test("a local-only catalogue is rejected before any output is written", async (t) => {
  const { dist, source } = await fixture(t, {
    dataset: makeDataset(PUBLIC_PROVENANCE),
    catalogue: makeDataset(LOCAL_PROVENANCE),
  });
  await assert.rejects(
    embedDemoData({ dist, source }),
    /catalogue\.json has no publishable provenance/,
  );
  assert.equal(existsSync(join(dist, "data")), false);
});

test("rejects invalid datasets, malformed bases and broken HTML before writing", async (t) => {
  const invalid = makeDataset(PUBLIC_PROVENANCE);
  invalid.records[0].title = "";
  {
    const { dist, source } = await fixture(t, { dataset: invalid });
    await assert.rejects(embedDemoData({ dist, source }), /档案数据校验失败/);
    assert.equal(existsSync(join(dist, "data")), false);
  }
  {
    const { dist, source } = await fixture(t);
    await assert.rejects(
      embedDemoData({
        dist,
        source,
        base: "//evil.test/",
        allowLocalData: true,
      }),
      /Invalid base path/,
    );
    assert.equal(existsSync(join(dist, "data")), false);
  }
  {
    const { dist, source } = await fixture(t);
    await writeFile(
      join(dist, "index.html"),
      "<html><body>no head</body></html>",
    );
    await assert.rejects(
      embedDemoData({ dist, source, allowLocalData: true }),
      /Unable to inject/,
    );
    assert.equal(existsSync(join(dist, "data")), false);
  }
});

test("repeated runs remove stale covers and catalogue copies", async (t) => {
  const { dist, source } = await fixture(t, {
    catalogue: makeDataset(PUBLIC_PROVENANCE),
    covers: { "X-001.webp": "a", "X-002.webp": "b" },
  });
  await embedDemoData({ dist, source, allowLocalData: true });
  assert.equal(existsSync(join(dist, "data", "catalogue.json")), true);
  await rm(join(source, "catalogue.json"));
  await rm(join(source, "covers", "X-002.webp"));
  await embedDemoData({ dist, source, allowLocalData: true });
  assert.equal(existsSync(join(dist, "data", "catalogue.json")), false);
  assert.deepEqual((await readdir(join(dist, "assets", "covers"))).sort(), [
    "X-001.webp",
  ]);
});

test("parseArgs rejects unknown or space-separated options", () => {
  assert.throws(
    () => parseArgs(["--base", "/deepdemos/"]),
    /Unknown or invalid argument/,
  );
  assert.throws(
    () => parseArgs(["--sourse=foo"]),
    /Unknown or invalid argument/,
  );
  assert.deepEqual(parseArgs(["--base=/deepdemos/", "--allow-local-data"]), {
    dist: "dist",
    source: ".local-test-data/deepdemos",
    base: "/deepdemos/",
    allowLocalData: true,
  });
});
