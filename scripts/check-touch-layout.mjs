// Run against the web preview. PLAYWRIGHT_MODULE may point to a local installation.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE
  ? pathToFileURL(resolve(process.env.PLAYWRIGHT_MODULE)).href
  : "playwright");
const url = new URL(process.env.REVIEW_URL || "http://127.0.0.1:5190/");
url.searchParams.set("scene", "archive");
const browser = await chromium.launch({
  channel: process.env.REVIEW_CHANNEL || "chrome",
  args: process.platform === "win32"
    ? ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"]
    : [],
});

try {
  const page = await browser.newPage({
    viewport: { width: 667, height: 375 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url.href);
  await page.waitForFunction(
    () => window.rhine?.stats().startup === "started" && !document.querySelector("#loading"),
  );

  const resize = async (width, height) => {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(({ width, height }) => {
      const stage = document.querySelector("#stage");
      const rect = stage.getBoundingClientRect();
      return stage.dataset.touch === "true" &&
        Math.abs(rect.width - width) < 0.1 && Math.abs(rect.height - height) < 0.1;
    }, { width, height });
  };
  const search = page.getByRole("button", { name: "检索", exact: true });
  const saved = page.getByRole("button", { name: "收藏", exact: true });
  const close = page.getByRole("button", { name: "关闭窗口" });
  const panel = page.locator("#detail-access");
  const toggle = page.locator("#detail-access-toggle");

  for (const [width, height] of [[667, 375], [1180, 820]]) {
    await resize(width, height);
    await search.tap();
    const categories = page.locator(".category-filters button");
    await categories.first().waitFor();
    const misses = await categories.evaluateAll((buttons) => buttons.flatMap((button) => {
      const r = button.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      return [-21.5, 21.5].filter((offset) => !button.contains(
        document.elementFromPoint(x, y + offset),
      )).map((offset) => ({ category: button.textContent, offset }));
    }));
    assert.deepEqual(misses, [], `分类按钮在 ${width}×${height} 保留 44 CSS px 命中区`);
    await close.tap();
  }

  await resize(320, 568);
  await saved.tap();
  await page.getByRole("dialog", { name: "收藏档案" }).waitFor();
  await close.tap();
  await search.tap();
  await page.locator("button[data-result]").first().tap();
  await toggle.waitFor();
  const closedY = await page.waitForFunction(() => {
    const stats = window.rhine.stats();
    return stats.canInspect && stats.stickerCenter[1];
  }).then((handle) => handle.jsonValue());
  const cassetteClearsSheet = () => page.waitForFunction((previousY) => {
    const stats = window.rhine.stats();
    const sheet = document.querySelector('#detail-access[data-panel="sheet"]');
    if (!sheet || stats.detailDrawer !== 1 || stats.detailCassetteBottom === null) return false;
    const [x, y] = stats.stickerCenter;
    return x > 0 && x < innerWidth && y > 0 &&
      stats.detailCassetteBottom < sheet.getBoundingClientRect().top && y < previousY - 30;
  }, closedY);
  await toggle.tap();
  await cassetteClearsSheet();
  assert.equal(await toggle.getAttribute("aria-expanded"), "true");
  assert.equal(await page.locator("#detail-access-copy").isVisible(), false);
  await resize(844, 390);
  await page.locator('#detail-access[data-panel="off"]').waitFor({ state: "attached" });
  await resize(320, 568);
  await cassetteClearsSheet();
  const back = page.getByRole("button", { name: "返回总览" });
  const cdp = await page.context().newCDPSession(page);
  await back.focus();
  await page.keyboard.press("/");
  await close.waitFor();
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
  await page.locator('#stage[data-touch="false"]').waitFor();
  await page.keyboard.press("Escape");
  await close.waitFor({ state: "hidden" });
  assert.equal(await page.locator(":focus").getAttribute("id"), "three-scene");
  assert.equal(await page.locator("#stage").getAttribute("data-mode"), "detail");
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await cassetteClearsSheet();
  await back.tap();
  await panel.waitFor({ state: "hidden" });
  assert.equal(await toggle.getAttribute("aria-expanded"), "false");

  const votes = page.locator("#model-votes-panel");
  const bar = votes.locator(".model-votes-bar");
  if (await votes.getAttribute("data-phase") !== "expanded") await bar.tap();
  await bar.focus();
  await page.keyboard.press("Tab");
  assert.equal(await votes.getAttribute("data-countdown"), "paused");
  await votes.locator(".model-vote-row").nth(1).tap();
  assert.equal(await votes.getAttribute("data-row-hovered"), "false");
  await page.locator('#model-votes-panel[data-phase="collapsed"]').waitFor({ timeout: 10000 });
  assert.deepEqual(errors, []);
  console.log("Touch navigation, 44 CSS px category hit areas, detail framing and vote panel passed.");
} finally {
  await browser.close();
}
