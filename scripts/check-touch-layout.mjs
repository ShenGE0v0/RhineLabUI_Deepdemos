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
  channel: process.platform === "win32"
    ? (process.env.REVIEW_CHANNEL || "chrome")
    : undefined,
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
  await page.addInitScript(() => localStorage.setItem("rhine-saved", '["X-001"]'));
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
  const search = page.locator('#mobile-dock button[data-action="open-search"]');
  const saved = page.locator('#mobile-dock button[data-action="open-saved"]');
  const close = page.getByRole("button", { name: "关闭窗口" });
  const sheet = page.locator("#mobile-detail-sheet");
  const expand = page.locator("#mobile-sheet-expand");
  const collapse = page.locator("#mobile-sheet-collapse");
  const back = page.locator("#mobile-detail-back");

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

  const votes = page.locator("#model-votes-panel");
  const bar = votes.locator(".model-votes-bar");
  await resize(667, 375);
  assert.equal(await votes.getAttribute("data-phase"), "collapsed");
  if (await votes.getAttribute("data-phase") !== "expanded") await bar.tap();
  const rowRect = await votes.locator(".model-vote-row").last().boundingBox();
  const dockRect = await page.locator("#mobile-dock").boundingBox();
  assert.ok(rowRect && dockRect && rowRect.y + rowRect.height < dockRect.y);

  const cover = page.getByRole("button", { name: "打开当前作品详情" });
  await cover.tap();
  await back.waitFor();
  assert.equal(await sheet.isHidden(), true);
  await back.tap();
  await search.waitFor();
  await cover.press("Space");
  await back.waitFor();
  await back.tap();

  await resize(320, 568);
  await saved.tap();
  await page.getByRole("dialog", { name: "收藏档案" }).waitFor();
  await page.getByRole("button", { name: /X-001/ }).tap();
  await back.waitFor();
  assert.equal(await page.evaluate(() => window.rhine.stats().selected), "X-001");
  await back.tap();
  await cover.press("Enter");
  await expand.waitFor();
  assert.equal(await sheet.getAttribute("data-state"), "bar");
  await back.tap();
  await search.tap();
  await page.locator("button[data-result]").first().tap();
  await expand.waitFor();
  const closedY = await page.waitForFunction(() => {
    const stats = window.rhine.stats();
    return stats.canInspect && stats.stickerCenter[1] / innerHeight;
  }).then((handle) => handle.jsonValue());
  const cassetteClearsSheet = () => page.waitForFunction((previousY) => {
    const stats = window.rhine.stats();
    const openSheet = document.querySelector('#mobile-detail-sheet[data-state="open"]');
    if (!openSheet || stats.detailDrawer !== 1 || stats.detailCassetteBottom === null) return false;
    const [x, y] = stats.stickerCenter;
    return x > 0 && x < innerWidth && y > 0 &&
      stats.detailCassetteBottom < openSheet.getBoundingClientRect().top &&
      y / innerHeight < previousY - 0.05;
  }, closedY);
  await expand.tap();
  await cassetteClearsSheet();
  assert.equal(await page.locator("#mobile-sheet-copy").isVisible(), false);
  const updateNotice = page.locator("#pwa-update-notice");
  await updateNotice.evaluate((el) => { el.hidden = false; });
  const sourceHit = await page.locator("#mobile-sheet-source").evaluate((el) => {
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  });
  assert.equal(sourceHit, true, "PWA update prompt leaves the archive link tappable");
  await updateNotice.evaluate((el) => { el.hidden = true; });
  for (const [tw, th] of [[768, 1024], [1024, 1366]]) {
    await resize(tw, th);
    await cassetteClearsSheet();
  }
  await resize(844, 390);
  await page.locator('#mobile-detail-sheet[data-state="off"]').waitFor({ state: "attached" });
  await page.locator("#three-scene").press("/");
  await close.waitFor();
  await resize(320, 568);
  await cassetteClearsSheet();
  assert.equal(await sheet.evaluate((el) => el.inert), true);
  await close.press("Escape");
  await close.waitFor({ state: "hidden" });
  assert.equal(await sheet.evaluate((el) => el.inert), false);
  await page.locator("#mobile-sheet-scroll").press("ArrowDown");
  assert.equal(await page.locator("#stage").getAttribute("data-mode"), "detail");
  await collapse.tap();
  await expand.waitFor();
  await expand.tap();
  await cassetteClearsSheet();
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
  await sheet.waitFor({ state: "hidden" });

  if (await votes.getAttribute("data-phase") !== "expanded") await bar.tap();
  await bar.focus();
  await page.keyboard.press("Tab");
  assert.equal(await votes.getAttribute("data-countdown"), "paused");
  await votes.locator(".model-vote-row").nth(1).tap();
  assert.equal(await votes.getAttribute("data-row-hovered"), "false");
  await page.locator('#model-votes-panel[data-phase="collapsed"]').waitFor({ timeout: 10000 });

  await page.close();
  const animatedPage = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    reducedMotion: "no-preference",
    serviceWorkers: "block",
  });
  animatedPage.on("pageerror", (error) => errors.push(error.message));
  await animatedPage.goto(url.href);
  await animatedPage.waitForFunction(() => window.rhine?.stats().intro !== null && Boolean(window.rhine));
  await animatedPage.setViewportSize({ width: 667, height: 375 });
  await animatedPage.locator('#model-votes-panel[data-phase="collapsed"]').waitFor();
  await animatedPage.locator('#mobile-dock[data-visibility="visible"]').waitFor();
  const animatedCover = animatedPage.getByRole("button", { name: "打开当前作品详情" });
  await animatedCover.waitFor();
  const staleCoverClick = await animatedPage.evaluate(() => {
    const cover = document.querySelector("#clean-archive-cover");
    const initialSrc = cover.dataset.src;
    window.rhine.select(1);
    cover.click();
    return { stale: cover.dataset.src === initialSrc, mode: window.rhine.stats().mode };
  });
  assert.deepEqual(staleCoverClick, { stale: true, mode: "archive" });
  await animatedCover.waitFor();
  const reversal = await animatedPage.evaluate(async () => {
    document.querySelector('#mobile-dock [data-action="open-search"]').click();
    const backdrop = document.querySelector(".modal-backdrop");
    const content = backdrop.querySelector(".search-field");
    while (Number(backdrop.style.opacity) < 0.25 && backdrop.dataset.transition === "opening") {
      await new Promise(requestAnimationFrame);
    }
    const before = Number(backdrop.style.opacity);
    const contentBefore = content.style.opacity;
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    const contentAfter = content.style.opacity;
    await new Promise(requestAnimationFrame);
    return { before, after: Number(backdrop.style.opacity), contentBefore, contentAfter };
  });
  assert.ok(reversal.before < 1 && reversal.after <= reversal.before, JSON.stringify(reversal));
  assert.equal(reversal.contentAfter, reversal.contentBefore);
  const animatedClose = animatedPage.getByRole("button", { name: "关闭窗口" });
  await animatedClose.waitFor({ state: "hidden" });
  const pointerSession = await animatedPage.context().newCDPSession(animatedPage);
  const animatedDock = animatedPage.locator("#mobile-dock");
  await pointerSession.send("Emulation.setTouchEmulationEnabled", { enabled: false });
  await animatedPage.locator('#stage[data-touch="false"]').waitFor();
  await animatedPage.locator("#three-scene").press("/");
  await animatedClose.waitFor();
  await pointerSession.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await animatedDock.waitFor();
  assert.equal(await animatedDock.evaluate((el) => el.inert), true);
  await animatedClose.press("Escape");
  await animatedClose.waitFor({ state: "hidden" });
  await animatedDock.getByRole("button", { name: "检索" }).tap();
  await animatedClose.waitFor();
  await animatedClose.tap();
  await animatedClose.waitFor({ state: "hidden" });
  assert.deepEqual(errors, []);
  console.log("Touch navigation, detail framing, keyboard focus, modal reversal and vote panel passed.");
} finally {
  await browser.close();
}
