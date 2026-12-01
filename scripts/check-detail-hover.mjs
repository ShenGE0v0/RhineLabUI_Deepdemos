import { browserArchiveTestFixture } from "./archive-test-fixture.mjs";
/**
 * 详情页旋转手势结束后，悬停与光标必须自动恢复。
 *
 * 回归点：拖动旋转期间到达的指针样本会被悬停闸门跳过；旋转落定后若不补算，
 * 光标会一直停在 grab、贴纸折角不掀、标签不响应，直到用户再挪一次鼠标。
 *
 * 用法：
 *   node scripts/check-detail-hover.mjs
 *   $env:REVIEW_URL = "http://127.0.0.1:5173/?scene=detail"; node scripts/check-detail-hover.mjs
 *   $env:CHROME_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"; node scripts/check-detail-hover.mjs
 *
 * 环境变量：REVIEW_URL（默认 http://127.0.0.1:5190/?scene=detail）、CHROME_PATH。
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import os from "node:os";
import { join } from "node:path";

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);
const CHROME = CHROME_CANDIDATES.find((candidate) => existsSync(candidate)) ?? CHROME_CANDIDATES[0];
const rawUrl = new URL(process.env.REVIEW_URL || "http://127.0.0.1:5190/?scene=detail");
if (!rawUrl.searchParams.has("scene")) rawUrl.searchParams.set("scene", "detail");
const url = rawUrl.href;
const RECOVER_TIMEOUT_MS = 12000;
const CDP_TIMEOUT_MS = 20000;

if (!existsSync(CHROME)) {
  console.error(`找不到 Chrome：${CHROME}（可用 CHROME_PATH 覆盖）`);
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** 抢一个空闲端口，避免与 dev-shot 等脚本的固定区间重叠。 */
function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

const port = await freePort();
const profile = mkdtempSync(join(os.tmpdir(), "rhine-detail-hover-"));
const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    "--ignore-gpu-blocklist",
    "--use-angle=d3d11",
    "--no-sandbox",
    "--hide-scrollbars",
    "--mute-audio",
    "--disable-background-timer-throttling",
    "--disable-backgrounding-occluded-windows",
    "--disable-renderer-backgrounding",
    "--disable-features=CalculateNativeWinOcclusion",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    "--window-size=1440,900",
    "about:blank",
  ],
  { stdio: "ignore" },
);

let ws;
let seq = 0;
const pending = new Map();
const errors = [];
let launchError;
chrome.once("error", (error) => { launchError = error; });
const chromeClosed = new Promise((resolve) => chrome.once("close", resolve));

const send = (method, params = {}) => {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`CDP 调用超时：${method}`));
    }, CDP_TIMEOUT_MS);
    pending.set(id, { resolve, reject, timer });
    try {
      ws.send(JSON.stringify({ id, method, params }));
    } catch (error) {
      clearTimeout(timer);
      pending.delete(id);
      reject(error);
    }
  });
};

/** CDP 连接断开时立刻失败，避免脚本永久挂起。 */
const rejectPending = (error) => {
  for (const [id, entry] of pending) {
    clearTimeout(entry.timer);
    entry.reject(error);
    pending.delete(id);
  }
};

const evaluate = async (expression) => {
  const response = await send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (response.result?.exceptionDetails) {
    throw new Error(JSON.stringify(response.result.exceptionDetails));
  }
  return response.result?.result?.value;
};

const readState = () =>
  evaluate(
    `(() => {
      const s = rhine.stats();
      const c = document.querySelector('#three-scene canvas');
      return JSON.stringify({
        startup: s.startup,
        canInspect: s.canInspect,
        rotation: s.rotation,
        detailHover: s.detailHover,
        cursor: c ? c.style.cursor : null,
        stickerCenter: s.stickerCenter,
      });
    })()`,
  ).then((value) => JSON.parse(value));

const mouse = (type, x, y, extra = {}) =>
  send("Input.dispatchMouseEvent", { type, x, y, ...extra });

async function drag(x, y, deltaX) {
  await mouse("mouseMoved", x, y, { button: "none", buttons: 0 });
  await mouse("mousePressed", x, y, { button: "left", buttons: 1, clickCount: 1 });
  for (let step = 1; step <= 6; step++) {
    await mouse("mouseMoved", x + step * deltaX / 6, y, {
      button: "left",
      buttons: 1,
    });
    await sleep(24);
  }
  await mouse("mouseReleased", x + deltaX, y, {
    button: "left",
    buttons: 0,
    clickCount: 1,
  });
}

async function waitFor(expression, timeout = 45000, step = 150) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await evaluate(expression)) return true;
    await sleep(step);
  }
  return false;
}

/** 简单断言：失败时记录而不是立刻退出，保证 Chrome 能被回收。 */
function check(condition, message) {
  if (!condition) errors.push(message);
  console.log(`${condition ? "PASS" : "FAIL"} ${message}`);
}

try {
  const target = await (async () => {
    const start = Date.now();
    while (Date.now() - start < 20000) {
      if (launchError) throw launchError;
      if (chrome.exitCode !== null) throw new Error(`Chrome 提前退出：${chrome.exitCode}`);
      try {
        const response = await fetch(`http://127.0.0.1:${port}/json/list`, {
          signal: AbortSignal.timeout(2000),
        });
        const list = await response.json();
        const page = list.find((item) => item.type === "page");
        if (page) return page;
      } catch {
        /* 浏览器还没起来 */
      }
      await sleep(200);
    }
    throw new Error("Chrome 调试端口未就绪");
  })();

  ws = new WebSocket(target.webSocketDebuggerUrl);
  ws.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    const entry = message.id ? pending.get(message.id) : undefined;
    if (entry) {
      pending.delete(message.id);
      clearTimeout(entry.timer);
      if (message.error) {
        entry.reject(new Error(`CDP 调用失败：${JSON.stringify(message.error)}`));
      } else {
        entry.resolve(message);
      }
      return;
    }
    if (message.method === "Runtime.exceptionThrown") {
      const detail = message.params.exceptionDetails;
      errors.push(`页面异常：${detail?.exception?.description ?? detail?.text}`);
    }
  });
  ws.addEventListener("close", () => rejectPending(new Error("CDP 连接已关闭")));
  ws.addEventListener("error", () => rejectPending(new Error("CDP 连接出错")));
  await new Promise((resolve, reject) => {
    const handshake = new AbortController();
    const finish = (error) => {
      clearTimeout(timer);
      handshake.abort();
      if (error) reject(error);
      else resolve();
    };
    const timer = setTimeout(() => finish(new Error("CDP 握手超时")), CDP_TIMEOUT_MS);
    const options = { signal: handshake.signal };
    ws.addEventListener("open", () => finish(), options);
    ws.addEventListener("error", () => finish(new Error("CDP 握手失败")), options);
    ws.addEventListener("close", () => finish(new Error("CDP 握手前连接关闭")), options);
  });

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await send("Page.bringToFront");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__DEEPDEMOS_DATA__ = ${JSON.stringify(browserArchiveTestFixture())}` });
  await send("Page.navigate", { url });

  const ready = await waitFor(
    `Boolean(window.rhine) && !document.querySelector('#loading') && rhine.stats().startup === 'started'`,
  );
  if (!ready) throw new Error("详情页未启动");
  check(ready, "详情页已启动");
  const inspectable = await waitFor(`rhine.stats().canInspect === true`);
  check(inspectable, "详情卡进入可检视状态");

  const base = await readState();
  check(
    Array.isArray(base.stickerCenter) && base.stickerCenter.length === 2,
    "stats 暴露贴纸中心点",
  );

  // stats 的投影使用容器布局像素；实际窗口可能按比例缩放，需要换算成视口坐标。
  const layout = await evaluate(
    `(() => {
      const c = document.querySelector('#three-scene canvas');
      const r = c.getBoundingClientRect();
      return JSON.stringify({
        clientWidth: c.clientWidth,
        clientHeight: c.clientHeight,
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
      });
    })()`,
  ).then((value) => JSON.parse(value));
  const toViewport = ([x, y]) => [
    layout.left + (x / layout.clientWidth) * layout.width,
    layout.top + (y / layout.clientHeight) * layout.height,
  ];
  const [sx, sy] = toViewport(base.stickerCenter).map(Math.round);

  const clampX = (value) =>
    Math.min(layout.left + layout.width - 8, Math.max(layout.left + 8, value));
  const clampY = (value) =>
    Math.min(layout.top + layout.height - 8, Math.max(layout.top + 8, value));

  // 悬停贴纸中心：应当拿到贴纸热点与指针光标。
  await mouse("mouseMoved", sx, sy, { button: "none", buttons: 0 });
  await sleep(320);
  const resting = await readState();
  check(
    resting.detailHover === "note",
    `静置悬停贴纸中心可命中（实际 ${resting.detailHover}）`,
  );
  check(resting.cursor === "pointer", `静置光标为 pointer（实际 ${resting.cursor}）`);

  // 从贴纸下方拖动旋转 120px（约 0.48 rad），松手后立刻回到原点，然后不再移动鼠标。
  const dragX = clampX(sx - 220);
  const dragY = clampY(sy + 190);
  await drag(dragX, dragY, 120);

  await sleep(50);
  await mouse("mouseMoved", sx, sy, { button: "none", buttons: 0 });

  // 这 250ms 内旋转尚未收敛，贴纸应当还未响应，说明确实复现了被吞掉的样本。
  await sleep(250);
  const early = await readState();
  console.log(
    `旋转后首帧：rotation=${early.rotation?.toFixed(3)} hover=${early.detailHover} cursor=${early.cursor}`,
  );
  check(
    early.detailHover === null,
    `旋转收敛前贴纸保持未悬停（实际 ${early.detailHover}）`,
  );

  const startedAt = Date.now();
  let recovered = null;
  while (Date.now() - startedAt < RECOVER_TIMEOUT_MS) {
    const state = await readState();
    if (state.detailHover === "note") {
      recovered = { ...state, elapsed: (Date.now() - startedAt) / 1000 };
      break;
    }
    await sleep(120);
  }

  check(
    Boolean(recovered),
    `旋转落定后无需移动鼠标即恢复悬停（限时 ${RECOVER_TIMEOUT_MS / 1000}s）`,
  );
  if (recovered) {
    console.log(
      `恢复于 ${recovered.elapsed.toFixed(2)}s：rotation=${recovered.rotation.toFixed(3)} hover=${recovered.detailHover} cursor=${recovered.cursor}`,
    );
    check(
      recovered.cursor === "pointer",
      `恢复后光标为 pointer（实际 ${recovered.cursor}）`,
    );
    check(Math.abs(recovered.rotation - base.rotation) > 0.3, "拖动确实旋转了卡匣");

    // 反向拖回原角度，在贴纸上松手后完全不移动鼠标。
    await drag(sx + 120, sy, -120);
    const recoveredOnRelease = await waitFor(`(() => {
      const stats = rhine.stats();
      return Math.abs(stats.rotation - ${base.rotation}) < 0.015 &&
        stats.detailHover === 'note' &&
        document.querySelector('#three-scene canvas').style.cursor === 'pointer';
    })()`, RECOVER_TIMEOUT_MS);
    check(recoveredOnRelease, "在贴纸上松手后无额外鼠标移动也能恢复悬停");

    // 用实际鼠标按下取得 pointerId，再派发取消事件。取消后光标保持原位。
    await evaluate(`document.querySelector('#three-scene canvas').addEventListener(
      'pointerdown', (e) => { window.__reviewPointerId = e.pointerId; }, { once: true }
    )`);
    await mouse("mousePressed", sx, sy, { button: "left", buttons: 1, clickCount: 1 });
    const cancelled = await evaluate(`(() => {
      if (!Number.isInteger(window.__reviewPointerId)) return false;
      document.querySelector('#three-scene canvas').dispatchEvent(new PointerEvent('pointercancel', {
        bubbles: true, pointerId: window.__reviewPointerId, pointerType: 'mouse',
        clientX: ${sx}, clientY: ${sy}
      }));
      return true;
    })()`);
    await sleep(350);
    const afterCancel = await readState();
    await mouse("mouseReleased", sx, sy, { button: "left", buttons: 0, clickCount: 1 });
    check(
      cancelled && afterCancel.detailHover === null && afterCancel.cursor !== "pointer",
      `手势取消后清除旧悬停（实际 ${afterCancel.detailHover} / ${afterCancel.cursor}）`,
    );
  }
} catch (error) {
  errors.push(error?.stack ?? String(error));
  console.error(error);
} finally {
  try {
    ws?.close();
  } catch {
    /* 忽略关闭异常 */
  }
  chrome.kill();
  await Promise.race([chromeClosed, sleep(3000)]);
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    /* 临时目录可能已被浏览器回收 */
  }
}

if (errors.length) {
  console.error(`\n${errors.length} 项失败：`);
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log("\n详情旋转后悬停恢复：通过");
}
