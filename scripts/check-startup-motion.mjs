import { installBrowserTestData } from "./archive-test-fixture.mjs";
// Run against the web preview. Set PLAYWRIGHT_MODULE to a local test installation if needed.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE
  ? pathToFileURL(resolve(process.env.PLAYWRIGHT_MODULE)).href
  : 'playwright');
const channel = process.env.REVIEW_CHANNEL || 'chrome';
const browser = await chromium.launch({
  channel,
  headless: true,
  args: process.platform === 'win32' ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : [],
});
const report = { channel, version: browser.version(), checks: [] };

try {
  for (const [failedScript, buttonSelector] of [
    [/\/(?:src\/startup-shell\.ts|assets\/index-[^/]+\.js)$/, '#loading .entry-start'],
    [/\/(?:src\/main\.ts|assets\/main-[^/]+\.js)$/, '#loading .error-state button'],
  ]) {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    try {
      const page = await context.newPage();
      await page.route(url => failedScript.test(url.pathname), route => route.abort());
      await installBrowserTestData(page);
      await page.goto(process.env.REVIEW_URL || 'http://127.0.0.1:5190/');
      const reconnect = page.locator(`${buttonSelector}:enabled`);
      await reconnect.waitFor();
      assert.match(await reconnect.textContent(), /重新连接|RECONNECT/);
      assert.match(await page.locator('#loading').textContent(), /CONNECTION INTERRUPTED/);
      assert.equal(await page.locator('#loading > i').isVisible(), false);
      assert.equal(await reconnect.evaluate(button => document.activeElement === button), true);
    } finally {
      await context.close();
    }
  }

  for (const browserMotion of ['no-preference', 'reduce']) {
    const reduced = browserMotion === 'reduce';
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: browserMotion,
      serviceWorkers: 'block',
    });
    const page = await context.newPage();
    if (!reduced) {
      await page.addInitScript(() => {
        window.__introProgramLinks = [];
        window.__badgeDraws = [];
        const drawImage = CanvasRenderingContext2D.prototype.drawImage;
        CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
          if (
            (this.canvas.width === 2048 && this.canvas.height === 1485) ||
            (this.canvas.width === 1024 && this.canvas.height === 743) ||
            (this.canvas.width === 1952 && this.canvas.height === 1032) ||
            (this.canvas.width === 976 && this.canvas.height === 516)
          ) {
            if (image?.src) window.__badgeDraws.push(image.src);
          }
          return drawImage.call(this, image, ...args);
        };
        for (const proto of [
          window.WebGL2RenderingContext?.prototype,
          window.WebGLRenderingContext?.prototype,
        ]) {
          if (!proto?.linkProgram) continue;
          const orig = proto.linkProgram;
          proto.linkProgram = function (...args) {
            const s = window.rhine?.stats?.();
              if (s?.startup === 'started' && s?.intro) {
              window.__introProgramLinks.push({
                elapsed: s.intro.elapsed,
                ext: s.extraction,
              });
            }
            return orig.apply(this, args);
          };
        }
      });
    }
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (/WebGL.*(?:INVALID_|bufferSubData|out of bounds)/i.test(message.text())) {
        errors.push(message.text());
      }
    });
    try {
      let releaseScripts;
      let initialLoading;
      if (!reduced) {
        const scriptsReady = new Promise(resolve => { releaseScripts = resolve; });
        await page.route('**/*', async route => {
          if (route.request().resourceType() === 'script') await scriptsReady;
          await route.continue();
        });
      }
      try {
        await installBrowserTestData(page);
        await page.goto(process.env.REVIEW_URL || 'http://127.0.0.1:5190/', { waitUntil: 'commit' });
        if (releaseScripts) {
          await page.locator('#loading .loading-wordmark').waitFor({ timeout: 5000 });
          await page.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length > 0, null, { timeout: 5000 });
          assert.equal(await page.locator('.entry-start').isDisabled(), true);
          assert.equal(await page.evaluate(() => typeof window.rhine), 'undefined');
          initialLoading = await page.locator('#loading').elementHandle();
        }
      } finally {
        releaseScripts?.();
      }
      const startButton = page.locator('.entry-start:enabled');
      if (initialLoading) {
        await startButton.waitFor({ timeout: 30000 });
        assert.ok(await page.locator('#loading').evaluate((loading, initial) => loading === initial, initialLoading));
        await initialLoading.dispose();
      }
      await startButton.press('Enter', { timeout: 30000 });

      if (!reduced) {
        const early = await page.waitForFunction(() => {
          const state = window.rhine?.stats();
          if (state?.startup === 'started' && state.intro && state.intro.elapsed < 0.5) return state;
        });
        const state = await early.jsonValue();
        assert.equal(state.mode, 'archive');
        assert.equal(state.hoverCell, null, 'Entry must not synthesize a pointer preselection');
        assert.equal(state.extraction, 0, 'The archive begins flat');
        const crest = await (await page.waitForFunction(() => {
          const stats = window.rhine?.stats();
          if (stats?.intro?.elapsed >= 1.17 && stats.intro.elapsed < 1.35) return stats;
        })).jsonValue();
        assert.ok(crest.modelPosition[1] > state.modelPosition[1] + 0.25, 'The first wave lifts the starting card');
        assert.equal(crest.extraction, 0);
        assert.equal(crest.hoverCell, null);
        assert.ok(crest.archiveCount > 0 && crest.archiveCount <= crest.archiveCapacity);
        const preLight = await (await page.waitForFunction(() => {
          const stats = window.rhine?.stats();
          if (stats?.intro && stats.intro.elapsed >= 1.45 && !stats.intro.fullLiftUnlocked) {
            return stats;
          }
        })).jsonValue();
        assert.equal(preLight.extraction, 0, 'No preselection lift before the underlight arrives');
        assert.equal(preLight.hoverCell, null);
        const lit = await (await page.waitForFunction(() => {
          const stats = window.rhine?.stats();
          if (stats?.intro?.fullLiftUnlocked) return stats;
        })).jsonValue();
        assert.ok(lit.overviewSlotLights.selected.intensity >= 0.35);
      }

      await page.waitForFunction(() => {
        const state = window.rhine?.stats();
        return state?.startup === 'started' && !state.intro && state.extraction >= 0.38;
      }, null, { timeout: 20000 });
      const settled = await page.evaluate(() => window.rhine.stats());
      assert.equal(settled.mode, 'archive');
      assert.equal(settled.motion.reduced, reduced);
      assert.equal(settled.motion.preset, reduced ? 'reduced' : 'full');
      assert.equal(settled.hoverCell, null);
      if (!reduced) {
        assert.deepEqual(
          await page.evaluate(() => window.__introProgramLinks),
          [],
          'No WebGL shader programs may compile mid-intro',
        );
      }

      let openedFrom;
      if (!reduced) {
        await page.evaluate(() => window.rhine.replayIntro());
        await page.waitForFunction(() => {
          const stats = window.rhine?.stats();
          return stats?.intro && stats.intro.elapsed >= 0.7 && stats.intro.elapsed < 1.3;
        });
        const switchedEarly = await page.evaluate(async () => {
          window.rhine.select(1);
          const after = await new Promise(resolve => requestAnimationFrame(() => resolve(window.rhine.stats())));
          return after;
        });
        assert.equal(switchedEarly.intro, null);
        assert.ok(
          Math.abs(switchedEarly.overviewSlotLights.bar.row - switchedEarly.overviewSlotLights.selected.cell.row) <= 2,
          'Interrupting before light fade-in must snap the hidden bar instead of flashing at row - 22',
        );
        await page.evaluate(() => window.rhine.select(0));

        await page.evaluate(() => window.rhine.replayIntro());
        const replayPreLight = await (await page.waitForFunction(() => {
          const stats = window.rhine?.stats();
          if (stats?.intro && stats.intro.elapsed >= 1.45 && !stats.intro.fullLiftUnlocked) {
            return stats;
          }
        })).jsonValue();
        assert.equal(replayPreLight.extraction, 0, 'Replayed intro stays flush before the underlight arrives');
        await page.waitForFunction(() => {
          const stats = window.rhine.stats();
          return stats.intro?.fullLiftUnlocked && stats.extraction > 0.06;
        });
        const handoff = await page.evaluate(async () => {
          const before = window.rhine.stats();
          window.rhine.detail();
          const after = await new Promise(resolve => {
            function sample() {
              const stats = window.rhine.stats();
              if (stats.renderedFrames > before.renderedFrames) resolve(stats);
              else requestAnimationFrame(sample);
            }
            requestAnimationFrame(sample);
          });
          return { before, after };
        });
        assert.equal(handoff.after.mode, 'detail');
        assert.equal(handoff.after.intro, null);
        assert.ok(handoff.after.modelPosition[1] >= handoff.before.modelPosition[1] - 0.05,
          'Opening mid-lift must not drop the rising card');
        openedFrom = handoff.before.extraction;
      } else {
        await page.locator('#three-scene').press('Enter');
        const opening = await page.evaluate(() => window.rhine.stats());
        assert.equal(opening.mode, 'detail');
        assert.ok(opening.extraction >= settled.extraction - 0.02, 'Opening must continue from the current height');
        openedFrom = opening.extraction;
      }
      await page.waitForFunction(() => window.rhine.stats().extraction > 3.9);
      if (!reduced) {
        await page.evaluate(() => window.rhine.archive());
        await page.waitForFunction(() => {
          const stats = window.rhine.stats();
          return stats.mode === 'archive' && stats.cameraDetail === 0 && stats.extraction === 0.4;
        }, null, { timeout: 20000 });
        await page.evaluate(() => window.rhine.replayIntro());
        await page.waitForFunction(() => {
          const stats = window.rhine.stats();
          return stats.intro && stats.intro.elapsed >= 1.45 && !stats.intro.fullLiftUnlocked;
        });
        const preLightHandoff = await page.evaluate(async () => {
          const before = window.rhine.stats();
          window.rhine.detail();
          const after = await new Promise(resolve => {
            function sample() {
              const stats = window.rhine.stats();
              if (stats.renderedFrames > before.renderedFrames) resolve(stats);
              else requestAnimationFrame(sample);
            }
            requestAnimationFrame(sample);
          });
          return { before, after };
        });
        assert.equal(preLightHandoff.after.mode, 'detail');
        assert.equal(preLightHandoff.after.intro, null);
        assert.ok(preLightHandoff.after.modelPosition[1] >= preLightHandoff.before.modelPosition[1] - 0.05,
          'Opening before the light arrives must not drop the wave-raised card');
        await page.waitForFunction(() => window.rhine.stats().extraction > 3.9);

        await page.evaluate(() => window.rhine.archive());
        await page.waitForFunction(() => {
          const stats = window.rhine.stats();
          return stats.mode === 'archive' && stats.cameraDetail === 0 && stats.extraction === 0.4;
        }, null, { timeout: 20000 });
        const photo = await page.evaluate(() => {
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = 2;
          const src = canvas.toDataURL();
          window.__badgeDraws.length = 0;
          window.rhine.replayIntro();
          window.rhine.setCardStats({ downloads: 123 });
          window.rhine.setCardPhoto(src);
          return src;
        });
        await page.waitForFunction(() => {
          const intro = window.rhine.stats().intro;
          return intro && intro.elapsed >= 0.7;
        });
        assert.deepEqual(await page.evaluate(() => window.__badgeDraws), [],
          'Photo and stats updates must not redraw the badge during intro');
        await page.waitForFunction(src => !window.rhine.stats().intro && window.__badgeDraws.includes(src), photo);
      }
      const introProgramLinks = reduced ? [] : await page.evaluate(() => window.__introProgramLinks);
      assert.deepEqual(introProgramLinks, [], 'Replays must not link shaders during intro');
      assert.deepEqual(errors, []);
      report.checks.push({
        browserMotion,
        initialLift: settled.extraction,
        openedFrom,
        introProgramLinks: introProgramLinks.length,
      });
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}

await mkdir('.tools/responsive', { recursive: true });
await writeFile(`.tools/responsive/startup-${channel}.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
