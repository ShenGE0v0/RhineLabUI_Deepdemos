import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const suite = args.find((arg) => !arg.startsWith("-")) ?? "unit";
const requireBrowser =
  args.includes("--require-browser") ||
  process.env.CI === "true" ||
  process.env.CI === "1";

const UNIT_CHECKS = [
  ["--experimental-strip-types", "--test", "scripts/check-url.mjs"],
  ["--experimental-strip-types", "--test", "scripts/check-store.mjs"],
  ["--experimental-strip-types", "--test", "scripts/check-content.mjs"],
  ["--experimental-strip-types", "scripts/check-viewport.mjs"],
  ["--experimental-strip-types", "scripts/check-model-votes.mjs"],
  ["--experimental-strip-types", "scripts/check-appearance.mjs"],
  ["--experimental-strip-types", "scripts/check-archive.mjs"],
  ["--experimental-strip-types", "scripts/check-archive-drag.mjs"],
  ["--experimental-strip-types", "scripts/check-archive-visibility.mjs"],
  ["--experimental-strip-types", "scripts/check-decryption.mjs"],
  ["--experimental-strip-types", "scripts/check-shell.mjs"],
  ["--experimental-strip-types", "scripts/check-internal-optics.mjs"],
  ["--experimental-strip-types", "scripts/check-loop.mjs"],
  ["--experimental-strip-types", "scripts/check-quality.mjs"],
  ["--experimental-strip-types", "scripts/check-render-updates.mjs"],
  ["--experimental-strip-types", "scripts/check-motion.mjs"],
  ["--experimental-strip-types", "scripts/check-motion-preferences.mjs"],
  ["--experimental-strip-types", "scripts/check-pr15-port.mjs"],
  ["--experimental-strip-types", "--test", "scripts/check-detail-selection.mjs"],
  ["--test", "scripts/check-pwa-redirect.mjs"],
];

const DATA_CHECKS = [
  ["scripts/export-records.mjs"],
  ["--experimental-strip-types", "--test", "scripts/check-url.mjs"],
  ["--experimental-strip-types", "--test", "scripts/check-store.mjs"],
  ["--experimental-strip-types", "--test", "scripts/check-content.mjs"],
  ["--experimental-strip-types", "scripts/check-model-votes.mjs"],
];

function previewUrl(scene) {
  const base = new URL(
    process.env.REVIEW_PREVIEW_URL ||
      process.env.REVIEW_URL ||
      "http://127.0.0.1:5190/",
  );
  if (scene === null) base.searchParams.delete("scene");
  else if (scene) base.searchParams.set("scene", scene);
  return base.href;
}

function devUrl() {
  return process.env.REVIEW_DEV_URL || "http://127.0.0.1:5191/";
}

// Each browser script gets its exact target server without port or query conflicts:
// - Preview checks default to REVIEW_PREVIEW_URL / REVIEW_URL (127.0.0.1:5190)
// - Detail cover and rearrange checks target Vite dev via REVIEW_DEV_URL (127.0.0.1:5191)
// - PWA check binds its own ephemeral port against dist/
const BROWSER_CHECKS = [
  {
    args: ["scripts/check-startup-motion.mjs"],
    env: { REVIEW_URL: previewUrl(null) },
  },
  {
    args: ["scripts/check-touch-layout.mjs"],
    env: { REVIEW_URL: previewUrl(null) },
  },
  {
    args: ["scripts/check-detail-hover.mjs"],
    env: { REVIEW_URL: previewUrl("detail") },
  },
  {
    args: ["scripts/check-detail-cover.mjs"],
    env: { REVIEW_URL: devUrl() },
  },
  {
    args: ["scripts/check-rearrange.mjs"],
    env: { REVIEW_URL: devUrl() },
  },
  {
    args: ["scripts/check-pwa.mjs"],
    env: {},
  },
];

async function hasPlaywright() {
  const specifier = process.env.PLAYWRIGHT_MODULE
    ? pathToFileURL(resolve(process.env.PLAYWRIGHT_MODULE)).href
    : "playwright";
  try {
    await import(specifier);
    return true;
  } catch {
    return false;
  }
}

function runList(list, label) {
  let passed = 0;
  for (const item of list) {
    const nodeArgs = Array.isArray(item) ? item : item.args;
    const extraEnv = Array.isArray(item) ? undefined : item.env;
    const scriptName = nodeArgs.at(-1);
    const result = spawnSync(process.execPath, nodeArgs, {
      stdio: "inherit",
      env: extraEnv ? { ...process.env, ...extraEnv } : process.env,
    });
    if (result.status !== 0) {
      console.error(
        `[test:${label}] FAILED (${result.status ?? "signal"}): ${scriptName}`,
      );
      process.exit(result.status ?? 1);
    }
    passed++;
  }
  console.log(`[test:${label}] ${passed}/${list.length} checks passed.`);
}

if (suite === "unit") {
  runList(UNIT_CHECKS, "unit");
} else if (suite === "data") {
  runList(DATA_CHECKS, "data");
} else if (suite === "browser") {
  if (!(await hasPlaywright())) {
    const message =
      "[test:browser] Playwright 未安装。请安装 playwright 或设置 PLAYWRIGHT_MODULE 指向本机缓存路径后再运行（预览服默认 5190 / REVIEW_PREVIEW_URL，开发服默认 5191 / REVIEW_DEV_URL）。";
    if (requireBrowser) {
      console.error(message);
      process.exit(1);
    }
    console.warn(`${message}（本地模式已跳过；CI 或传入 --require-browser 将直接失败）`);
    process.exit(0);
  }
  runList(BROWSER_CHECKS, "browser");
} else {
  console.error(`Unknown test suite: ${suite}. Use unit, data, or browser.`);
  process.exit(1);
}
