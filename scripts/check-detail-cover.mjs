import { installBrowserTestData } from "./archive-test-fixture.mjs";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE
    ? pathToFileURL(resolve(process.env.PLAYWRIGHT_MODULE)).href
    : "playwright"
);
const url = new URL(process.env.REVIEW_URL || "http://127.0.0.1:5191/");
url.searchParams.set("scene", "detail");
const browser = await chromium.launch({
  channel: process.env.REVIEW_CHANNEL || "chrome",
  args:
    process.platform === "win32"
      ? ["--use-angle=d3d11", "--ignore-gpu-blocklist"]
      : [],
});

try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "no-preference",
    serviceWorkers: "block",
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      message.text().includes("THREE.WebGLProgram")
    ) {
      errors.push(message.text());
    }
  });
  await installBrowserTestData(page);
  await page.goto(url.href);
  await page.waitForFunction(
    () =>
      document.querySelector("#three-scene")?.dataset.inspection === "ready",
  );

  const result = await page.evaluate(async () => {
    const { ArchiveScene } = await import("/src/scene.ts");
    const { COVER_CANVAS_H, COVER_CANVAS_W, COVER_H, COVER_W } =
      await import("/src/detail-card-surface.ts");
    const originalGetStats = ArchiveScene.prototype.getStats;
    let scene;
    ArchiveScene.prototype.getStats = function () {
      scene = this;
      return originalGetStats.call(this);
    };
    try {
      rhine.stats();
    } finally {
      ArchiveScene.prototype.getStats = originalGetStats;
    }

    const canvas = scene.renderer.domElement;
    const openedUrls = [];
    window.open = (url) => {
      openedUrls.push(url);
      return null;
    };
    const advance = (frames) => {
      for (let i = 0; i < frames; i++) scene.update(scene.clock + 0.05);
    };
    const state = () => rhine.stats().coverDissolve;
    const progress = () => scene.detailCoverDissolveProgress.value;
    rhine.setDetailCardOpen(true);
    const sourceRect = scene.detailPulloutLayout.openSourceRect;
    const sourceX = sourceRect.x + sourceRect.w / 2;
    const sourceY = sourceRect.y + sourceRect.h / 2;
    const group = scene.detailCoverGroup;
    const local = group.position
      .clone()
      .set(
        (sourceX / COVER_CANVAS_W - 0.5) * COVER_W,
        (0.5 - sourceY / COVER_CANVAS_H) * COVER_H,
        0,
      );
    const ndc = group.localToWorld(local).project(scene.camera);
    const bounds = canvas.getBoundingClientRect();
    const point = {
      clientX: bounds.left + ((ndc.x + 1) * bounds.width) / 2,
      clientY: bounds.top + ((1 - ndc.y) * bounds.height) / 2,
    };
    const clickSourcePoint = () => {
      for (const type of ["pointerdown", "pointerup"]) {
        canvas.dispatchEvent(
          new PointerEvent(type, {
            ...point,
            bubbles: true,
            pointerId: 99,
            pointerType: "mouse",
            button: 0,
          }),
        );
      }
    };

    clickSourcePoint();
    advance(8);
    clickSourcePoint();
    const opening = { state: state(), progress: progress() };
    rhine.setDetailCardOpen(false);
    scene.update(scene.clock);
    const reversing = { state: state(), progress: progress() };
    clickSourcePoint();
    advance(2);
    const closingProgress = progress();
    rhine.setDetailCardOpen(true);
    scene.update(scene.clock);
    const reopeningProgress = progress();
    const prematureClicks = openedUrls.length;
    advance(20);
    const openState = state();
    clickSourcePoint();
    rhine.setDetailCardOpen(false);
    advance(20);
    return {
      opening,
      reversing,
      closingProgress,
      reopeningProgress,
      prematureClicks,
      openState,
      openedUrls,
      closedState: state(),
    };
  });

  assert.equal(result.opening.state.state, "hide");
  assert.ok(result.opening.progress > 0 && result.opening.progress < 1);
  assert.equal(result.reversing.state.state, "reveal");
  assert.equal(result.reversing.progress, result.opening.progress);
  assert.equal(
    result.reversing.state.visibility,
    result.opening.state.visibility,
  );
  assert.ok(result.closingProgress < result.reversing.progress);
  assert.equal(result.reopeningProgress, result.closingProgress);
  assert.equal(result.prematureClicks, 0);
  assert.deepEqual(result.openState, { state: "hidden", visibility: 0 });
  assert.equal(result.openedUrls.length, 1);
  assert.deepEqual(result.closedState, { state: "visible", visibility: 1 });

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(() => rhine.stats().motion.reduced);
  const reduced = await page.evaluate(() => {
    rhine.setDetailCardOpen(true);
    const open = rhine.stats().coverDissolve;
    rhine.setDetailCardOpen(false);
    return { open, closed: rhine.stats().coverDissolve };
  });
  assert.deepEqual(reduced.open, { state: "hidden", visibility: 0 });
  assert.deepEqual(reduced.closed, { state: "visible", visibility: 1 });
  assert.deepEqual(errors, []);
  console.log(
    "Detail cover hit testing, both mid-flight reversals and reduced motion passed.",
  );
} finally {
  await browser.close();
}
