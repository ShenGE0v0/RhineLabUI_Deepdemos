import { installBrowserTestData } from "./archive-test-fixture.mjs";
// Requires the Vite dev server so the test can inspect actual instance matrices.
// REVIEW_URL defaults to http://127.0.0.1:5191/; PLAYWRIGHT_MODULE may use a local install.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE
  ? pathToFileURL(resolve(process.env.PLAYWRIGHT_MODULE)).href
  : "playwright");
const url = new URL(process.env.REVIEW_URL || "http://127.0.0.1:5191/");
url.searchParams.set("scene", "archive");
const browser = await chromium.launch({
  channel: process.env.REVIEW_CHANNEL || "chrome",
  args: process.platform === "win32"
    ? ["--use-angle=d3d11", "--ignore-gpu-blocklist"] : [],
});
const errors = [];
const report = {};

try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 }, serviceWorkers: "block",
  });
  page.on("pageerror", error => errors.push(error.message));
  await installBrowserTestData(page);
  await page.goto(url.href);
  await page.waitForFunction(() => window.rhine?.stats().startup === "started" &&
    !window.rhine.stats().intro && !document.querySelector("#loading"));
  await page.evaluate(async () => {
    const { ArchiveScene } = await import("/src/scene.ts");
    const original = ArchiveScene.prototype.getStats;
    ArchiveScene.prototype.getStats = function (...args) {
      window.__rearrangeScene = this;
      return original.apply(this, args);
    };
    try { rhine.stats(); } finally { ArchiveScene.prototype.getStats = original; }
  });

  // Real pointer and keyboard activation must leave focus on the collapsed bar.
  const panel = page.locator("#model-votes-panel");
  const bar = panel.locator(".model-votes-bar");
  await page.evaluate(() => rhine.setModelVotesOpen(true));
  await panel.locator(".model-vote-row").first().click();
  assert.equal(await panel.getAttribute("data-phase"), "collapsed");
  assert.equal(await bar.evaluate(el => document.activeElement === el), true);
  await page.keyboard.press("Enter");
  assert.equal(await page.locator("#stage").getAttribute("data-mode"), "archive");
  assert.equal(await panel.getAttribute("data-phase"), "expanded");
  await bar.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  assert.equal(await panel.getAttribute("data-phase"), "collapsed");
  assert.equal(await bar.evaluate(el => document.activeElement === el), true);
  report.focus = "pointer and keyboard activation retain bar focus";

  report.overrides = await page.evaluate(async () => {
    const scene = window.__rearrangeScene;
    const tick = () => scene.update(scene.clock);
    const sort = () => {
      rhine.sortByModel(rhine.stats().modelVotes.activeSort ? null : rhine.getModelVotes()[0].id);
      if (!scene.rearrange) throw new Error("Expected active rearrangement");
    };
    scene.finishRearrange(true);
    sort();
    const photo = "data:image/svg+xml," + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="20"><rect width="32" height="20" fill="red"/></svg>');
    rhine.setCardPhoto(photo, 0);
    rhine.setCardPhoto(null, 1);
    rhine.setCardStats({ sample: "audit override", downloads: 12345 }, 0);
    rhine.setCardStats({ comments: 77 }, 0);
    // The actual swap must retain writes made after the data order changed.
    scene.rearrange.elapsed = 2.4;
    tick();
    await new Promise(resolve => setTimeout(resolve, 150));
    const swapped = scene.cardPhotoSrc.get(0) === photo &&
      scene.cardPhotos.get(0)?.complete && scene.cardPhotoSrc.get(1) === "" &&
      scene.cardStatsOverrides.get(0)?.downloads === 12345 &&
      scene.cardStatsOverrides.get(0)?.comments === 77;
    scene.finishRearrange(true);
    sort();
    rhine.setCardPhoto(photo, 0);
    rhine.setCardPhoto(null, 1);
    rhine.setCardStats({ downloads: 4321 }, 0);
    rhine.setCardStats({ comments: 88 }, 1);
    rhine.setCardStats(null, 1);
    scene.finishRearrange(true);
    const interrupted = scene.cardPhotoSrc.get(0) === photo &&
      scene.cardPhotoSrc.get(1) === "" && !scene.cardStatsOverrides.has(1) &&
      scene.cardStatsOverrides.get(0)?.downloads === 4321;
    sort();
    rhine.setCardPhoto(photo, 0);
    rhine.setCardStats({ downloads: 4321 }, 0);
    const record = rhine.getData().records[0];
    const replacement = photo.replace("red", "blue");
    rhine.updateRecord(record.id, { cover: replacement, stats: { downloads: 9876 } });
    scene.finishRearrange(true);
    const updatedRecordWins = !scene.cardStatsOverrides.has(0) &&
      scene.cardPhotoSrc.get(0) === replacement;
    return { swapped: Boolean(swapped), interrupted, updatedRecordWins };
  });
  assert.deepEqual(report.overrides, { swapped: true, interrupted: true, updatedRecordWins: true });

  // Compare rendered instance heights at zero simulation delta. Releasing a
  // nested blend must start at its actual geometry, including previous sorts.
  report.continuity = await page.evaluate(() => {
    const scene = window.__rearrangeScene;
    const tick = () => scene.update(scene.clock);
    scene.rearrangeRelease = null;
    scene.setMotion({ ...scene.motion, idleWave: false });
    const sort = () => {
      rhine.sortByModel(rhine.stats().modelVotes.activeSort ? null : rhine.getModelVotes()[0].id);
      tick();
    };
    const heights = () => new Map(scene.drawnCells.map((cell, i) => [
      `${cell.lane}:${cell.row}`, scene.instances[0].instanceMatrix.array[i * 16 + 13],
    ]));
    const delta = (a, b) => {
      const common = [...a.keys()].filter(key => b.has(key));
      if (common.length < 20) throw new Error("Insufficient common rendered cells");
      return Math.max(...common.map(key => Math.abs(a.get(key) - b.get(key))));
    };
    sort();
    scene.rearrange.elapsed = 1.3;
    tick();
    sort();
    scene.rearrange.elapsed = 0.2;
    tick();
    const beforeThirdSort = heights();
    sort();
    const restartDelta = delta(beforeThirdSort, heights());
    scene.rearrange.elapsed = 0.2;
    tick();
    const beforeRelease = heights();
    scene.finishRearrange();
    tick();
    const releaseDelta = delta(beforeRelease, heights());
    // Negative control: removing the snapshot recreates the original jump.
    const previous = scene.rearrangeRelease.prevField;
    scene.rearrangeRelease.prevField = null;
    tick();
    const negativeControlDelta = delta(beforeRelease, heights());
    scene.rearrangeRelease.prevField = previous;
    tick();
    return { restartDelta, releaseDelta, negativeControlDelta };
  });
  assert.ok(report.continuity.restartDelta < 0.0001, JSON.stringify(report.continuity));
  assert.ok(report.continuity.releaseDelta < 0.0001, JSON.stringify(report.continuity));
  assert.ok(report.continuity.negativeControlDelta > 0.05, JSON.stringify(report.continuity));

  // Exercise a complete wall-clock animation, then navigation and data reload.
  await page.evaluate(() => {
    rhine.sortByModel(rhine.stats().modelVotes.activeSort ? null : rhine.getModelVotes()[0].id);
  });
  await page.waitForFunction(() => rhine.stats().rearrange?.swapped);
  assert.ok(await page.evaluate(() => Math.abs(rhine.stats().rearrange.swapShiftX) <= 5.1));
  await page.waitForFunction(() => !rhine.stats().rearrange, null, { timeout: 20000 });
  await page.evaluate(() => { rhine.sortByModel(null); rhine.select(1); });
  assert.equal(await page.evaluate(() => rhine.stats().rearrange), null);
  await page.evaluate(() => {
    rhine.sortByModel(rhine.getModelVotes()[0].id);
    rhine.setData(rhine.getData());
  });
  assert.equal(await page.evaluate(() => rhine.stats().rearrange), null);
  report.lifecycle = "complete animation, navigation interruption and dataset replacement passed";
  await page.evaluate(() => {
    rhine.sortByModel(rhine.getModelVotes()[0].id);
    rhine.setModelVotesOpen(false);
    rhine.detail();
  });
  await page.waitForFunction(() => rhine.stats().mode === "detail");
  await page.evaluate(() => { rhine.archive(); rhine.setModelVotesOpen(false); });
  await panel.locator('.model-votes-active-bar[data-state="docked"]').waitFor();
  report.redundantCollapse = "return reveal completes and restores the sorted-model indicator";
  await page.close();

  const reduced = await browser.newPage({ reducedMotion: "reduce", serviceWorkers: "block" });
  reduced.on("pageerror", error => errors.push(error.message));
  await installBrowserTestData(reduced);
  await reduced.goto(url.href);
  await reduced.waitForFunction(() => window.rhine?.stats().startup === "started");
  assert.equal(await reduced.evaluate(() => {
    rhine.sortByModel(rhine.getModelVotes()[0].id);
    return rhine.stats().rearrange;
  }), null);
  report.reducedMotion = "sort settles synchronously";
  assert.deepEqual(errors, []);
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
