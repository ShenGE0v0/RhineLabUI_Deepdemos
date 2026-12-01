import { archiveTestFixture } from "./archive-test-fixture.mjs";
import assert from "node:assert/strict";
import { readFile, stat, mkdtemp, mkdir, writeFile, copyFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import vm from "node:vm";
import { test } from "node:test";
import {
  loadContent,
  localCoverPath,
  validateContent,
  archiveText,
} from "./archive-content.mjs";
import { escapeHtml } from "../src/html.ts";
import { modelVotes } from "./sync-deepdemos.mjs";
import {
  getArchiveBookmarkScope,
  hasStableArchiveId,
  normalizeArchiveDataset,
  getArchiveDatasetSnapshot,
  resolveRecordPrompt,
  setArchiveDataset,
  subscribeArchiveData,
  updateArchiveRecord,
} from "../src/data.ts";
import {
  BOOTSTRAP_DATA_TIMEOUT_MS,
  createFetchAdapter,
  resolveBootstrapDataset,
} from "../src/data-source.ts";

const repositoryContent = await loadContent();
const content = archiveTestFixture();
test("local test defaults defer to a later host alias and builds reject legacy public snapshots", async () => {
  const temporary = await mkdtemp(join(tmpdir(), "rhine-local-data-check-"));
  try {
    await mkdir(join(temporary, "scripts"));
    await mkdir(join(temporary, ".local-test-data/deepdemos"), { recursive: true });
    await writeFile(join(temporary, ".local-test-data/deepdemos/archives.json"), "{}");
    const pluginFile = join(temporary, "scripts/local-test-data-plugin.mjs");
    await copyFile(new URL("./local-test-data-plugin.mjs", import.meta.url), pluginFile);
    const { localTestDataPlugin } = await import(pathToFileURL(pluginFile).href);
    const plugin = localTestDataPlugin();
    plugin.configResolved({ command: "build" });
    assert.equal(plugin.transformIndexHtml(), undefined);
    plugin.buildStart();

    await mkdir(join(temporary, "content"), { recursive: true });
    await writeFile(join(temporary, "content/archives.json"), JSON.stringify({ categories: [], columns: [], records: [{ id: "1" }] }));
    assert.throws(() => plugin.buildStart(), /Repository content must be empty/);
    await writeFile(join(temporary, "content/archives.json"), JSON.stringify({ categories: [], columns: [], records: [] }));

    await mkdir(join(temporary, "public/archives"), { recursive: true });
    await writeFile(join(temporary, "public/archives/DEEPDEMOS-X-001.txt"), "forbidden");
    assert.throws(() => plugin.buildStart(), /Business archive files/);
    await rm(join(temporary, "public/archives/DEEPDEMOS-X-001.txt"));

    await mkdir(join(temporary, "public/assets/covers"), { recursive: true });
    await writeFile(join(temporary, "public/assets/covers/X-001.webp"), "forbidden");
    assert.throws(() => plugin.buildStart(), /Business archive files/);
    await rm(join(temporary, "public/assets/covers/X-001.webp"));

    await mkdir(join(temporary, "public/data"), { recursive: true });
    await writeFile(join(temporary, "public/data/deepdemos.json"), "{}");
    assert.throws(() => plugin.buildStart(), /Local test data must stay/);
    plugin.configResolved({ command: "serve", isPreview: true });
    assert.equal(plugin.transformIndexHtml(), undefined);
    plugin.configResolved({ command: "serve", isPreview: false });

    let middleware;
    plugin.configureServer({
      middlewares: {
        use(fn) {
          middleware = fn;
        },
      },
    });
    await mkdir(join(temporary, ".local-test-data/deepdemos/covers"), { recursive: true });
    await writeFile(join(temporary, ".local-test-data/deepdemos/covers/X-001.webp"), Buffer.from("webp-bytes"));
    const invokeMiddleware = async (url) => {
      const headers = new Map();
      let ended = false;
      let body;
      const res = {
        statusCode: 200,
        setHeader(k, v) { headers.set(k.toLowerCase(), v); },
        end(chunk) { ended = true; body = chunk; },
      };
      let nextCalled = false;
      await middleware({ url, method: "GET" }, res, () => { nextCalled = true; });
      return { statusCode: res.statusCode, headers, ended, body, nextCalled };
    };
    const hitCover = await invokeMiddleware("/assets/covers/X-001.webp");
    assert.equal(hitCover.statusCode, 200);
    assert.equal(hitCover.headers.get("content-type"), "image/webp");
    assert.equal(Buffer.from(hitCover.body).toString(), "webp-bytes");
    const missCover = await invokeMiddleware("/assets/covers/X-999.webp");
    assert.equal(missCover.statusCode, 404);
    assert.equal(missCover.headers.get("content-type"), "application/json; charset=utf-8");
    assert.equal(JSON.parse(missCover.body).error, "Local test data is unavailable");

    const script = plugin.transformIndexHtml()[0].children;
    const events = [];
    const window = {};
    const document = { title: "Archive", addEventListener: (_, fn) => events.push(fn) };
    vm.runInNewContext(script, { window, document, location: { search: "" }, URLSearchParams });
    const host = { records: [{ title: "Host data" }] };
    window.__RHINE_DATA__ = { load: () => host };
    assert.equal(await window.__DEEPDEMOS_DATA__.load(), host);
    events.forEach((fn) => fn());
    assert.equal(document.title, "Archive");
  } finally {
    const absolute = resolve(temporary);
    if (!absolute.startsWith(resolve(tmpdir()) + sep) || !absolute.includes("rhine-local-data-check-")) {
      throw new Error("Unexpected test directory");
    }
    await rm(absolute, { recursive: true, force: true });
  }
});

test("the optional local DeepDemos snapshot loads completely with unique IDs and its own categories", async (t) => {
  let snapshot;
  try {
    snapshot = JSON.parse(await readFile(new URL("../.local-test-data/deepdemos/catalogue.json", import.meta.url), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") { t.skip("Local-only test snapshot is not present in a clean checkout"); return; }
    throw error;
  }
  const normalized = normalizeArchiveDataset(snapshot);
  assert.equal(normalized.records.length, snapshot.provenance.recordCount);
  assert.equal(new Set(snapshot.records.map((record) => record.id)).size, snapshot.records.length);
  assert.equal(snapshot.records.filter((record) => record.prompt?.trim()).length, snapshot.provenance.promptCount);
  assert.deepEqual(normalized.columns, snapshot.columns);
  assert.equal(snapshot.modelVotes.length, 6);
  assert.equal(snapshot.provenance.usage, "local-test-only");
  assert.equal(snapshot.provenance.doNotCommit, true);
  assert.ok(snapshot.records.every((record) => /^https:\/\/deepdemos\.top\/demo\//.test(record.source)));
});

test("sync rejects malformed model statistics instead of silently changing the leaderboard", () => {
  const models = Array.from({ length: 7 }, (_, i) => ({
    slug: `model-${i}`, name: `Model ${i}`, votes: 10 - i, demo_count: 2, score: 4.5,
  }));
  assert.equal(modelVotes(models)[0].id, "model-0");
  assert.throws(() => modelVotes(models.map((model, i) => i === 0 ? { ...model, votes: "10" } : model)), /Malformed model statistics/);
  assert.throws(() => modelVotes(models.slice(0, 5)), /six rated models/);
  assert.equal(modelVotes([...models, { slug: "unrated", name: "Unrated", votes: 0, demo_count: 0, score: null }]).length, 6);
});

test("detail prompts use only the original text supplied by the dataset", () => {
  const { records } = normalizeArchiveDataset([
    { title: "Missing", abstract: "A short description" },
    { title: "Present", prompt: "  first line\nsecond line  " },
    { title: "Cleared", prompt: null },
  ]);
  assert.deepEqual(records.map(resolveRecordPrompt), ["", "first line\nsecond line", ""]);
});

test("repository content and public directories contain no archive payloads", async () => {
  assert.deepEqual(repositoryContent, {categories: [], columns: [], records: []});
  for (const dir of ["../public/archives/", "../public/assets/covers/"]) {
    try { assert.equal((await (await import("node:fs/promises")).readdir(new URL(dir, import.meta.url))).length, 0); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
  }
});

test("external bookmark scopes require stable, unique record IDs", () => {
  assert.equal(getArchiveBookmarkScope(), "builtin");
  assert.equal(getArchiveDatasetSnapshot().records.length, 0);
  const external = setArchiveDataset({
    bookmarkScope: "example",
    records: [
      { title: "Generated" },
      { id: "D-001", title: "Explicit" },
      { id: "duplicate", title: "First" },
      { id: "duplicate", title: "Second" },
    ],
  });
  assert.equal(getArchiveBookmarkScope(), "external:example");
  assert.notEqual(external.records[0].id, "D-001");
  assert.ok(hasStableArchiveId("D-001"));
  assert.ok(!hasStableArchiveId(external.records[0].id));
  assert.ok(external.records.slice(2).every(({ id }) => !hasStableArchiveId(id)));
  const change = updateArchiveRecord("D-001", { id: "renamed", category: "Other" });
  assert.equal(change.previousRecord.id, "D-001");
  assert.equal(change.previousStableId, true);
  assert.equal(change.layoutChanged, true);
  assert.ok(hasStableArchiveId("renamed"));
  assert.ok(!hasStableArchiveId("D-001"));
  setArchiveDataset([{ id: "X-001", title: "Unrelated external record" }]);
  assert.equal(getArchiveBookmarkScope(), null);
});

test("a failing data subscriber does not prevent later consumers from syncing", (t) => {
  const warn = t.mock.method(console, "error", () => {});
  const stopFailing = subscribeArchiveData(() => { throw new Error("test subscriber"); });
  const events = [];
  const stopRecording = subscribeArchiveData((event) => events.push(event));
  try {
    const snapshot = setArchiveDataset([{ title: "Active record" }]);
    assert.equal(snapshot.records[0].title, "Active record");
    assert.deepEqual(events.map(({ kind }) => kind), ["replace"]);
    assert.equal(warn.mock.callCount(), 1);
  } finally {
    stopRecording();
    stopFailing();
  }
});

test("hung bootstrap adapters are aborted and fall back even when they ignore the signal", async (t) => {
  t.mock.method(console, "warn", () => {});
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let signal;
  const previousWindow = globalThis.window;
  globalThis.window = {
    __DEEPDEMOS_DATA__: { load(requestSignal) {
      signal = requestSignal;
      return new Promise(() => {});
    } },
  };
  try {
    const result = resolveBootstrapDataset(new URLSearchParams());
    await Promise.resolve();
    t.mock.timers.tick(BOOTSTRAP_DATA_TIMEOUT_MS);
    assert.equal(await result, null);
    assert.equal(signal.aborted, true);
    assert.equal(signal.reason.name, "TimeoutError");
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

test("fetched JSON cannot choose another dataset's bookmark scope or clear global coverResolver", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({
    bookmarkScope: "not-authorized-by-host",
    coverResolver: null,
    records: [{ id: "X-001", title: "External record" }],
  }));
  const url = "https://example.test/archives.json";
  const bare = await createFetchAdapter(url).load();
  assert.equal(bare.bookmarkScope, undefined);
  assert.equal(bare.coverResolver, undefined);
  const hostResolver = (cover) => `https://cdn.example.test/${cover}`;
  const scoped = await createFetchAdapter(url, {
    bookmarkScope: "host-scope",
    coverResolver: hostResolver,
  }).load();
  assert.equal(scoped.bookmarkScope, "host-scope");
  assert.equal(scoped.coverResolver, hostResolver);
  const transformed = await createFetchAdapter(url, {
    transform: (raw) => raw,
  }).load();
  assert.equal(transformed.bookmarkScope, "not-authorized-by-host");
  assert.equal(transformed.coverResolver, null);
});

const invalidCases = [
  [
    "missing title",
    (c) => {
      delete c.records[0].title;
    },
    /records\[0\].title/,
  ],
  [
    "blank abstract",
    (c) => {
      c.records[0].abstract = "  ";
    },
    /abstract/,
  ],
  [
    "duplicate ID",
    (c) => {
      c.records[1].id = "X-001";
    },
    /重复编号/,
  ],
  [
    "unknown category",
    (c) => {
      c.records[0].category = "未知";
    },
    /未知分类/,
  ],
  [
    "null record",
    (c) => {
      c.records[0] = null;
    },
    /必须是档案对象/,
  ],
  [
    "empty findings",
    (c) => {
      c.records[0].findings = [];
    },
    /findings/,
  ],
  [
    "non-text findings",
    (c) => {
      c.records[0].findings = [42];
    },
    /findings/,
  ],
  [
    "unsafe URL",
    (c) => {
      c.records[0].source = "javascript:alert(1)";
    },
    /HTTPS/,
  ],
  [
    "invalid URL",
    (c) => {
      c.records[0].source = "example.com";
    },
    /HTTPS/,
  ],
  [
    "leading slash cover",
    (c) => {
      c.records[0].cover = "/assets/covers/X-001.webp";
    },
    /不得以 \/ 开头/,
  ],
  [
    "unsafe cover URL",
    (c) => {
      c.records[0].cover = "javascript:alert(1)";
    },
    /HTTP 或 HTTPS/,
  ],
  [
    "cover path with an encoded parent segment",
    (c) => {
      c.records[0].cover = "assets/%2e%2e/X-001.webp";
    },
    /路径跳转/,
  ],
  [
    "duplicate categories",
    (c) => {
      c.categories[1] = c.categories[0];
    },
    /不能重复/,
  ],
  [
    "reserved category",
    (c) => {
      c.categories[0] = "全部档案";
    },
    /全部档案/,
  ],
  [
    "mismatched columns",
    (c) => {
      c.columns[0] = "其他";
    },
    /相同的分类/,
  ],
];
for (const [name, mutate, error] of invalidCases) {
  test(`rejects ${name}`, () => {
    const invalid = structuredClone(content);
    mutate(invalid);
    assert.throws(() => validateContent(invalid), error);
  });
}
test("accepts empty content and arbitrary column counts, while rejecting invalid empty-data categories", () => {
  const empty = { categories: [], columns: [], records: [] };
  assert.deepEqual(validateContent(empty), empty);
  assert.throws(
    () => validateContent({ categories: ["A"], columns: ["A"], records: [] }),
    /空数据不得声明分类/,
  );
  assert.throws(
    () =>
      validateContent({
        categories: ["全部作品"],
        columns: ["全部作品"],
        records: [{ ...content.records[0], category: "全部作品" }],
      }),
    /全部作品/,
  );
  const twoColumns = {
    categories: ["甲", "乙"],
    columns: ["乙", "甲"],
    records: [
      { ...content.records[0], id: "A-1", category: "甲" },
      { ...content.records[1], id: "A-2", category: "甲" },
      { ...content.records[2], id: "B-1", category: "乙" },
    ],
  };
  assert.equal(validateContent(twoColumns), twoColumns);
});

test("accepts independent filter and column order", () => {
  const edited = structuredClone(content);
  edited.categories.reverse();
  assert.equal(validateContent(edited), edited);
});
test("plain-text punctuation stays literal in HTML and downloadable text", () => {
  const title = `<玻璃> & "实验" 'A'`;
  const edited = structuredClone(content);
  edited.records[0].title = title;
  validateContent(edited);
  assert.equal(
    escapeHtml(title),
    "&lt;玻璃&gt; &amp; &quot;实验&quot; &#39;A&#39;",
  );
  assert.ok(archiveText(edited.records[0]).includes(title));
});

test("download text normalizes mixed source line endings without changing the source", () => {
  const record = { ...content.records[0], abstract: "一\r\n二\r三\n四", findings: ["甲\r\n乙"] };
  const exported = archiveText(record);
  assert.ok(exported.includes("一\n二\n三\n四"));
  assert.ok(exported.includes("1. 甲\n乙"));
  assert.ok(!exported.includes("\r"));
  assert.equal(record.abstract, "一\r\n二\r三\n四");
});
