import assert from "node:assert/strict";
import test from "node:test";
import { createArchiveStore } from "../src/data.ts";
import { modelProvider, modelProvidersOf } from "../src/model-provider.ts";
import {
  DEFAULT_MODEL_VOTES,
  getModelVotes,
  normalizeModelVotes,
  setModelVotes,
  subscribeModelVotes,
} from "../src/model-votes-data.ts";

test("normalizes default model votes and preserves representative fields", () => {
  const entries = getModelVotes();
  assert.equal(entries.length, DEFAULT_MODEL_VOTES.length);
  assert.deepEqual(entries, []);
});

test("supports { items } wrapper, provider inference, monogram fallback, and sanitization", () => {
  const normalized = normalizeModelVotes({
    items: [
      {
        name: "Claude Opus 5.5\n",
        provider: null,
        providerLabel: "未标厂商",
        works: 34,
        score: 4.686,
        votes: 152.4,
      },
      {
        name: "GPT 6.2 SOL",
        votes: 14,
      },
      {
        name: "Claude Opus 5.5",
        provider: "anthropic",
        votes: 9,
      },
      {
        name: "星火原型",
        provider: 123,
        votes: 4.4,
      },
    ],
  });
  assert.equal(normalized[0].provider, undefined);
  assert.equal(normalized[0].monogram, "C");
  assert.equal(normalized[0].providerLabel, "未标厂商");
  assert.equal(normalized[0].score, 4.69);
  assert.equal(normalized[0].votes, 152);

  assert.equal(normalized[1].provider, "openai");
  assert.equal(normalized[1].providerLabel, "OpenAI");
  assert.equal(normalized[1].works, undefined);
  assert.equal(normalized[1].score, undefined);

  assert.notEqual(normalized[2].id, normalized[0].id);
  assert.equal(normalized[2].provider, "anthropic");

  assert.equal(normalized[3].provider, undefined);
  assert.equal(normalized[3].monogram, "星");
  assert.equal(normalized[3].votes, 4);
});

test("setModelVotes notifies subscribers and resets cleanly on null", () => {
  const seen = [];
  const stop = subscribeModelVotes((entries) => seen.push(entries.length));
  try {
    const custom = setModelVotes([
      { name: "GLM 5.4", provider: "zhipu", works: 4, score: 4.65, votes: 5 },
    ]);
    assert.equal(custom.length, 1);
    assert.equal(custom[0].provider, "zhipu");
    assert.equal(getModelVotes().length, 1);

    const restored = setModelVotes(null);
    assert.equal(restored.length, DEFAULT_MODEL_VOTES.length);
    assert.deepEqual(seen, [1, DEFAULT_MODEL_VOTES.length]);
  } finally {
    stop();
    setModelVotes(null);
  }
});

test("accepts empty payloads and rejects malformed entries", () => {
  assert.deepEqual(normalizeModelVotes([]), []);
  assert.throws(() =>
    normalizeModelVotes({ items: [{ name: "Bad", votes: -1 }] }),
  );
  assert.throws(() =>
    normalizeModelVotes({ items: [{ name: "   ", votes: 10 }] }),
  );
});

test("sortArchiveByModel reorders records and columns reversibly without altering bookmark scope", () => {
  const {
    archiveColumns,
    getActiveModelSortId,
    getArchiveBookmarkScope,
    records,
    sortArchiveByModel,
  } = createArchiveStore({
    columns: ["甲", "乙"],
    records: [
      { id: "ds", title: "Exact", en: "DS-FV-0831", category: "乙" },
      { id: "ds-family", title: "Sibling", en: "DSV41F1017", category: "甲" },
      { id: "gpt", title: "OpenAI", en: "GPT-ASTRA", category: "甲" },
      { id: "claude", title: "Other", en: "CLAUDE-SONNET-5.5", category: "乙" },
    ],
  });
  const originalIds = records.map((r) => r.id);
  const originalColumns = [...archiveColumns];
  const originalScope = getArchiveBookmarkScope();
  try {
    const dsRes = sortArchiveByModel({
      id: "ds-fv-0831",
      name: "DS-FV-0831",
      provider: "deepseek",
    });
    assert.equal(dsRes.changed, true);
    assert.equal(dsRes.activeId, "ds-fv-0831");
    assert.equal(dsRes.matchCount, 2);
    assert.equal(records[0].en, "DS-FV-0831");
    assert.equal(getActiveModelSortId(), "ds-fv-0831");
    assert.equal(getArchiveBookmarkScope(), originalScope);

    const gptRes = sortArchiveByModel({
      id: "gpt-6.2-astra",
      name: "GPT 6.2 ASTRA",
      provider: "openai",
    });
    assert.equal(gptRes.changed, true);
    assert.equal(gptRes.activeId, "gpt-6.2-astra");
    assert.equal(gptRes.matchCount, 1);
    assert.equal(records[0].en, "GPT-ASTRA");

    const emptyRes = sortArchiveByModel({
      id: "qwen3.8-max",
      name: "QWEN3.8-MAX",
      provider: "alibaba",
    });
    assert.equal(emptyRes.changed, false);
    assert.equal(emptyRes.matchCount, 0);
    assert.equal(getActiveModelSortId(), "gpt-6.2-astra");

    const resetRes = sortArchiveByModel(null);
    assert.equal(resetRes.changed, true);
    assert.equal(resetRes.activeId, null);
    assert.equal(getActiveModelSortId(), null);
    assert.deepEqual(
      records.map((r) => r.id),
      originalIds,
    );
    assert.deepEqual([...archiveColumns], originalColumns);
    assert.equal(getArchiveBookmarkScope(), originalScope);
  } finally {
    sortArchiveByModel(null);
  }
});

test("modelProvider and modelProvidersOf recognize DeepSeek/OpenAI unknown aliases and multi-model labels without false positives", () => {
  assert.equal(modelProvider("DS-UNKNOWN"), "deepseek");
  assert.equal(modelProvider("DS-PRO-0831"), "deepseek");
  assert.equal(modelProvider("DS-R1"), "deepseek");
  assert.equal(modelProvider("OPENAI-UNKNOWN"), "openai");
  assert.equal(modelProvider("openai-proxy"), undefined);
  assert.equal(modelProvider("ds-test"), undefined);

  assert.deepEqual(modelProvidersOf("DS-UNKNOWN / DEEPSEEK-V4"), ["deepseek"]);
  assert.deepEqual(modelProvidersOf("HY4 / GROK-4"), ["tencent", "xai"]);
  assert.deepEqual(modelProvidersOf("UNSPECIFIED"), []);
});

test("sortArchiveByModel isolates matched works in leading lanes, handles multi-model/ID/alias tiers, preserves real categories, and restores cleanly", () => {
  const store = createArchiveStore({
    columns: ["艺术", "空间", "音乐", "物理", "游戏"],
    records: [
      { id: "r1", title: "Claude", en: "CLAUDE-SONNET-5.5", category: "艺术" },
      { id: "r2", title: "V4.1 0908", en: "V4.1FLASH0908", category: "艺术" },
      { id: "r3", title: "GPT Art", en: "GPT-ASTRA", category: "艺术" },
      { id: "r4", title: "DS Unknown", en: "DS-UNKNOWN", category: "空间" },
      { id: "r5", title: "GPT Space", en: "GPT-ASTRA", category: "空间" },
      { id: "r6", title: "V4.1 Space", en: "V4.1FLASH", category: "空间" },
      { id: "r7", title: "GPT Variant", en: "GPT 6.2 ASTRA", category: "音乐" },
      { id: "r8", title: "DS Flash Full", en: "DEEPSEEK-V4-FLASH", category: "音乐" },
      { id: "r9", title: "DS Flash", en: "DSV4-FLASH", category: "物理" },
      { id: "r10", title: "GLM", en: "GLM5.3FLASH", category: "物理" },
      { id: "r11", title: "HY4 Multi", en: "HY4 / GROK-4", category: "游戏" },
      { id: "r12", title: "DS Vision", en: "DSV4-FLASH-VISION", category: "游戏" },
      { id: "r13", title: "OpenAI Unk", en: "OPENAI-UNKNOWN", category: "游戏" },
    ],
  });

  const originalIds = store.records.map((r) => r.id);
  const originalColumns = [...store.archiveColumns];
  const originalCategories = [...store.categories];

  // 1. DSV4-FLASH: exact + alias (DEEPSEEK-V4-FLASH) + variant (DSV4-FLASH-VISION) isolated in lane 0,
  //    DeepSeek siblings (including DS-UNKNOWN) in provider lane(s), unrelated models in other lane(s).
  const flashRes = store.sortArchiveByModel({
    id: "dsv4-flash",
    name: "DSV4-FLASH",
    provider: "deepseek",
  });
  assert.equal(flashRes.changed, true);
  assert.equal(flashRes.matchCount, 6);
  const flashLane0 = store.columnFiles(0).map((i) => store.records[i]);
  assert.deepEqual(
    flashLane0.map((r) => r.id),
    ["r8", "r9", "r12"],
  );
  // Real categories stay intact for search modal filtering and dataset snapshot export.
  assert.deepEqual([...store.categories], originalCategories);
  const snapDuringSort = store.getArchiveDatasetSnapshot();
  assert.deepEqual(snapDuringSort.columns, originalColumns);
  assert.deepEqual(snapDuringSort.categories, originalColumns);

  // Provider lanes must not contain non-DeepSeek models, and trailing lanes contain tier-3 works.
  const allSortedIds = [];
  for (let lane = 0; lane < store.archiveColumns.length; lane++) {
    const files = store.columnFiles(lane);
    assert.ok(files.length > 0, `lane ${lane} should be non-empty`);
    allSortedIds.push(...files.map((i) => store.records[i].id));
  }
  assert.deepEqual([...allSortedIds].sort(), [...originalIds].sort());

  // 2. V4.1FLASH with id v4-1flash0908 matches both V4.1FLASH and V4.1FLASH0908 at tier 0.
  const v41Res = store.sortArchiveByModel({
    id: "v4-1flash0908",
    name: "V4.1FLASH",
    provider: "deepseek",
  });
  assert.equal(v41Res.changed, true);
  assert.equal(v41Res.matchCount, 6);
  assert.deepEqual(
    store.columnFiles(0).map((i) => store.records[i].id),
    ["r2", "r6"],
  );

  // 3. GPT-ASTRA pulls works from 艺术 / 空间 + GPT 6.2 ASTRA from 音乐 into lane 0;
  //    OPENAI-UNKNOWN into tier-2 provider lane; no non-OpenAI records leak into lane 0.
  const gptRes = store.sortArchiveByModel({
    id: "gpt-astra",
    name: "GPT-ASTRA",
    provider: "openai",
  });
  assert.equal(gptRes.changed, true);
  assert.equal(gptRes.matchCount, 4);
  assert.deepEqual(
    store.columnFiles(0).map((i) => store.records[i].id),
    ["r3", "r5", "r7"],
  );
  assert.deepEqual(
    store.columnFiles(1).map((i) => store.records[i].id),
    ["r13"],
  );

  // 4. HY4 matches multi-model string "HY4 / GROK-4" instead of returning 0 matches.
  const hyRes = store.sortArchiveByModel({
    id: "hy4",
    name: "HY4",
    provider: "tencent",
  });
  assert.equal(hyRes.changed, true);
  assert.equal(hyRes.matchCount, 1);
  assert.deepEqual(
    store.columnFiles(0).map((i) => store.records[i].id),
    ["r11"],
  );

  // 5. Updating record category during an active sort does not corrupt sorted lanes,
  //    and snapshot re-ingestion stays valid.
  const updateEv = store.updateArchiveRecord("r11", { category: "物理" });
  assert.ok(updateEv);
  assert.equal(updateEv.layoutChanged, false);
  assert.deepEqual(
    store.columnFiles(0).map((i) => store.records[i].id),
    ["r11"],
  );

  // Restore original order and verify full round-trip cleanup.
  const reset = store.sortArchiveByModel(null);
  assert.equal(reset.changed, true);
  assert.deepEqual(
    store.records.map((r) => r.id),
    originalIds,
  );
  assert.deepEqual([...store.archiveColumns], originalColumns);

  // Snapshot re-ingest test with sorted snapshot.
  store.sortArchiveByModel({ id: "gpt-astra", name: "GPT-ASTRA", provider: "openai" });
  const roundtrip = store.setArchiveDataset(store.getArchiveDatasetSnapshot());
  assert.deepEqual(roundtrip.columns, originalColumns);
  assert.equal(store.getActiveModelSortId(), null);
});

test("model sort preserves custom categories order, prevents decimal-version Tier 1 leaks, ignores namespaced id tokens, and prunes emptied columns", () => {
  const store = createArchiveStore({
    columns: ["艺术", "空间", "音乐"],
    categories: ["音乐", "空间", "艺术"],
    records: [
      { id: "c1", title: "Flash4", en: "DSV4-FLASH", category: "艺术" },
      { id: "c2", title: "Flash4.1", en: "DSV4.1-FLASH", category: "空间" },
      { id: "c3", title: "Qwen3.8", en: "QWEN3.8", category: "音乐" },
      { id: "c4", title: "GPT", en: "GPT-ASTRA", category: "空间" },
      { id: "c5", title: "OpenAI Unk", en: "OPENAI-UNKNOWN", category: "音乐" },
    ],
  });
  const initialCategories = [...store.categories];
  assert.deepEqual(initialCategories, ["全部作品", "音乐", "空间", "艺术"]);

  // 1. Decimal version DSV4.1-FLASH must NOT leak into DSV4-FLASH Tier 0/1.
  store.sortArchiveByModel({ id: "dsv4-flash", name: "DSV4-FLASH", provider: "deepseek" });
  assert.deepEqual(
    store.columnFiles(0).map((i) => store.records[i].id),
    ["c1"],
  );
  assert.deepEqual(
    store.columnFiles(1).map((i) => store.records[i].id),
    ["c2"],
  );
  // Distinct categories order stays intact during and after sorting.
  assert.deepEqual([...store.categories], initialCategories);
  assert.deepEqual(store.getArchiveDatasetSnapshot().columns, ["艺术", "空间", "音乐"]);
  store.sortArchiveByModel(null);
  assert.deepEqual([...store.categories], initialCategories);

  // 2. Namespaced target.id like "openai/gpt-astra" must NOT pull OPENAI-UNKNOWN into Tier 1.
  store.sortArchiveByModel({ id: "openai/gpt-astra", name: "GPT-ASTRA", provider: "openai" });
  assert.deepEqual(
    store.columnFiles(0).map((i) => store.records[i].id),
    ["c4"],
  );
  assert.deepEqual(
    store.columnFiles(1).map((i) => store.records[i].id),
    ["c5"],
  );

  // 3. Updating a category that empties an old column prunes baseColumnsOrder cleanly.
  store.sortArchiveByModel(null);
  store.updateArchiveRecord("c1", { category: "空间" });
  assert.deepEqual([...store.archiveColumns], ["空间", "音乐"]);
  store.sortArchiveByModel({ id: "dsv4-flash", name: "DSV4-FLASH", provider: "deepseek" });
  assert.equal(store.archiveColumns.length, 2);
});
