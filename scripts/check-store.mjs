import assert from "node:assert/strict";
import test from "node:test";
import {
  archiveColumns,
  createArchiveStore,
  defaultArchiveStore,
  records,
} from "../src/data.ts";
import { fileAtCell, selectionCell } from "../src/archive-loop.ts";

test("an empty store can receive data without depending on repository records", () => {
  const store = createArchiveStore();
  assert.deepEqual(store.records, []);
  assert.deepEqual(store.archiveColumns, []);
  const reference = store.records;
  store.setArchiveDataset([{ id: "test", title: "Synthetic injected archive" }]);
  assert.equal(store.records, reference);
  assert.equal(store.records[0].id, "test");
  assert.throws(() => store.setArchiveDataset([]), /至少一条/);
  assert.equal(store.records[0].id, "test");
  assert.throws(
    () =>
      createArchiveStore({
        categories: ["A"],
        columns: ["A"],
        records: [],
      }),
    /空档案数据集不能声明非空分类/,
  );
  assert.throws(() => createArchiveStore(null), /档案数据集必须是数组或对象/);
});

test("createArchiveStore creates isolated instances independent of defaultArchiveStore", () => {
  const defaultCount = defaultArchiveStore.records.length;
  const storeA = createArchiveStore([
    { id: "A-1", title: "Alpha", category: "CatA", en: "DS-FV-0831", cover: "a1.webp" },
    { id: "A-2", title: "Beta", category: "CatB", en: "Claude 5", cover: "a2.webp" },
  ]);
  const storeB = createArchiveStore([
    { id: "B-1", title: "Gamma", category: "Solo", en: "GPT-6", cover: "b1.webp" },
  ]);

  assert.equal(defaultArchiveStore.records.length, defaultCount);
  assert.equal(storeA.records.length, 2);
  assert.equal(storeA.archiveColumns.length, 2);
  assert.equal(storeB.records.length, 1);
  assert.equal(storeB.archiveColumns.length, 1);

  const eventsA = [];
  const eventsB = [];
  const stopA = storeA.subscribeArchiveData((e) => eventsA.push(e.kind));
  const stopB = storeB.subscribeArchiveData((e) => eventsB.push(e.kind));
  try {
    storeA.updateArchiveRecord("A-1", { title: "Alpha Updated" });
    assert.equal(storeA.records[0].title, "Alpha Updated");
    assert.equal(storeB.records[0].title, "Gamma");
    assert.deepEqual(eventsA, ["update"]);
    assert.deepEqual(eventsB, []);

    storeA.setCoverResolver((cover) => (cover ? `/cdn-a/${cover}` : null));
    assert.equal(storeA.resolveRecordCover(storeA.records[0], 0), "/cdn-a/a1.webp");
    assert.equal(storeB.resolveRecordCover(storeB.records[0], 0), "b1.webp");

    const sortResult = storeA.sortArchiveByModel({
      id: "claude-5",
      name: "Claude 5",
    });
    assert.equal(sortResult.changed, true);
    assert.equal(sortResult.matchCount, 1);
    assert.equal(storeA.records[0].id, "A-2");
    assert.equal(storeB.records[0].id, "B-1");
    assert.equal(defaultArchiveStore.records.length, defaultCount);

    const cell = selectionCell(1, { lane: 0, row: 12 }, undefined, 0, storeA);
    assert.equal(fileAtCell(cell, 0, storeA), 1);
    assert.equal(fileAtCell({ lane: 0, row: 12 }, 0, storeB), 0);

    // Module-level exports remain live references to defaultArchiveStore arrays.
    assert.equal(records, defaultArchiveStore.records);
    assert.equal(archiveColumns, defaultArchiveStore.archiveColumns);
    defaultArchiveStore.setArchiveDataset([{ id: "test", title: "Synthetic default" }]);
    const originalTitle = records[0].title;
    defaultArchiveStore.updateArchiveRecord(0, { title: `${originalTitle} (check)` });
    assert.equal(records[0].title, `${originalTitle} (check)`);
    defaultArchiveStore.updateArchiveRecord(0, { title: originalTitle });
    assert.equal(records[0].title, originalTitle);
  } finally {
    stopA();
    stopB();
  }
});
