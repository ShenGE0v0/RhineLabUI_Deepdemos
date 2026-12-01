import { escapeHtml } from "./html";
import { isDirectCoverUrl, sanitizeCoverUrl, sanitizeHttpUrl } from "./url.ts";
import {
  normalizeQuality,
  superPerformanceQuality,
  type RenderQuality,
} from "./render-quality";
import "./style.css";
import "./responsive.css";
import { viewportLayout } from "./viewport-layout";
import { assetUrl } from "./asset-url";
import { initPwa, syncPwaNotice } from "./pwa";
import { ArchiveScene } from "./scene";
import { MistDissolveSurface, MistModalTransition } from "./mist-dissolve-surface";
import {
  MIST_HIDE_DURATION_MS,
  MIST_RETURN_DURATION_MS,
} from "./mist-etch-dissolve";
import { wrap, type ArchiveNavigation } from "./archive-loop";
import {
  records,
  categories,
  archiveColumns,
  columnFiles,
  fileLocation,
  getActiveModelSortId,
  getArchiveDataVersion,
  getArchiveDatasetSnapshot,
  getArchiveDatasetVersion,
  hasStableArchiveId,
  resolveRecordCover,
  resolveRecordPrompt,
  setArchiveDataset,
  setCoverResolver,
  sortArchiveByModel,
  subscribeArchiveData,
  updateArchiveRecord,
  type ArchiveDataChangeEvent,
  type ArchiveModelSortTarget,
} from "./data";
import {
  createFetchAdapter,
  resolveBootstrapDataset,
  resolveBootstrapModelVotes,
  type ArchiveDataPayload,
  type FetchAdapterOptions,
} from "./data-source";
import {
  getModelVotes,
  setModelVotes,
  subscribeModelVotes,
} from "./model-votes-data";
import { ModelVotesPanel } from "./model-votes-panel";
import {
  modelProvider,
  modelProviderAssetPath,
  type ModelProvider,
} from "./model-provider";
import { BlockDissolveTitle } from "./block-dissolve-title";
import { CleanCoverPreview } from "./clean-cover-preview";
import { MistDissolveToast } from "./mist-dissolve-toast";
import {
  createMotionPreferences,
  motionEnabled,
  motionPresetFor,
  type MotionKey,
  type MotionPreset,
  type StoredMotion,
} from "./motion-preferences";
import { StartupGate, showStartupError } from "./startup";
import { enableGamepad } from "./gamepad";

const $ = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;

$("#stage").innerHTML = `
  <div id="three-scene" class="three-scene"></div>
  <div class="archive-atmosphere"></div>
  <div id="clean-archive-title" class="clean-archive-title" aria-hidden="true"></div>
  <div id="clean-archive-cover" class="clean-archive-cover" aria-hidden="true" data-visible="false"></div>
  <aside id="model-votes-panel" class="model-votes" aria-label="模型票数排行" data-phase="hidden"></aside>
  <nav id="mobile-dock" class="mobile-dock" aria-label="档案导航" data-visibility="hidden" inert>
    <button type="button" data-action="open-search">检索</button>
  </nav>
  <button id="mobile-detail-back" class="mobile-detail-back" type="button" data-action="back-to-archive" data-visibility="hidden" inert>← 返回</button>
  <div id="clean-title-live" class="clean-title-live" aria-live="polite" aria-atomic="true"></div>
  <div id="detail-access" class="detail-access" hidden>
    <button id="detail-access-toggle" type="button" aria-expanded="false" aria-controls="detail-access-content">查看详情</button>
    <section id="detail-access-content" tabindex="0" aria-labelledby="detail-access-title" hidden>
      <h2 id="detail-access-title"></h2>
      <p id="detail-access-meta"></p>
      <h3>描述</h3><p id="detail-access-description"></p>
      <h3>第一轮提示词</h3><p id="detail-access-prompt"></p>
      <button id="detail-access-copy" type="button">复制提示词</button>
      <h3>档案记录</h3><p id="detail-access-findings"></p>
      <a id="detail-access-source" target="_blank" rel="noopener noreferrer">打开原作品 ↗</a>
    </section>
  </div>
  <section id="mobile-detail-sheet" class="mobile-detail-sheet" aria-label="作品详情" data-state="off" hidden inert>
    <div class="mobile-sheet-bar">
      <button id="mobile-sheet-expand" type="button" data-action="toggle-detail-sheet" aria-expanded="false" aria-controls="mobile-sheet-body">展开详情 ↑</button>
      <span class="mobile-sheet-bar-sep" aria-hidden="true"></span>
      <a id="mobile-sheet-bar-source" target="_blank" rel="noopener noreferrer">打开原作品 ↗</a>
    </div>
    <div id="mobile-sheet-body" class="mobile-sheet-body" hidden>
      <header class="mobile-sheet-head">
        <span id="mobile-sheet-meta" class="mobile-sheet-meta"></span>
        <button id="mobile-sheet-collapse" type="button" data-action="toggle-detail-sheet" aria-expanded="true" aria-controls="mobile-sheet-body">收起 ↓</button>
      </header>
      <div id="mobile-sheet-scroll" class="mobile-sheet-scroll" tabindex="0" role="region" aria-label="详情正文">
        <div class="mobile-sheet-title-row">
          <img id="mobile-sheet-provider" class="mobile-sheet-provider" alt="" aria-hidden="true" hidden />
          <h2 id="mobile-sheet-title" class="mobile-sheet-title"></h2>
        </div>
        <p id="mobile-sheet-model" class="mobile-sheet-model"></p>
        <div class="mobile-sheet-section">
          <h3>描述</h3>
          <p id="mobile-sheet-description"></p>
        </div>
        <div class="mobile-sheet-section">
          <div class="mobile-sheet-section-head">
            <h3>第一轮提示词</h3>
            <button id="mobile-sheet-copy" type="button" data-action="copy-detail-prompt" hidden>复制提示词</button>
          </div>
          <p id="mobile-sheet-prompt"></p>
        </div>
        <div class="mobile-sheet-section">
          <h3>档案记录</h3>
          <p id="mobile-sheet-findings"></p>
        </div>
      </div>
      <footer class="mobile-sheet-foot">
        <span id="mobile-sheet-host" class="mobile-sheet-host"></span>
        <a id="mobile-sheet-source" target="_blank" rel="noopener noreferrer">打开原作品 ↗</a>
      </footer>
    </div>
  </section>
  <div id="pwa-update-notice" class="pwa-update-notice" role="status" hidden><span>新版本已就绪</span><button data-pwa-action="update">更新并重启 ↻</button></div>
  <div id="modal-root"></div><div id="toast" class="toast" role="status"></div>
`;
$("#three-scene").tabIndex = -1;

type Mode = "archive" | "detail";
let mode: Mode = "archive",
  selected = 0,
  ready = false;
let selectedId = records[selected].id;
let selectedIdIsStable = hasStableArchiveId(selectedId);
let modal: "search" | null = null,
  searchQuery = "",
  filter = categories[0] ?? "全部作品";
const reviewParams = new URLSearchParams(location.search);
let previousFocus: HTMLElement | null = null;
let modalTransition: MistModalTransition | undefined;
let modalClosing = false;
let modalSiblings: { node: HTMLElement; inert: boolean }[] = [];
let pendingDetailFocus = false;
const detailAccess = $("#detail-access");
const detailAccessToggle = $<HTMLButtonElement>("#detail-access-toggle");
const detailAccessContent = $("#detail-access-content");
const detailAccessCopy = $<HTMLButtonElement>("#detail-access-copy");
const detailAccessSource = $<HTMLAnchorElement>("#detail-access-source");
const cleanCoverEl = $("#clean-archive-cover");
let cleanCoverTargetSrc: string | null = null;
const mobileDockEl = $("#mobile-dock");
const mobileDetailBackEl = $("#mobile-detail-back");
const mobileSheet = $("#mobile-detail-sheet");
const mobileSheetBar = mobileSheet.querySelector<HTMLElement>(".mobile-sheet-bar")!;
const mobileSheetExpand = $<HTMLButtonElement>("#mobile-sheet-expand");
const mobileSheetBarSep = mobileSheet.querySelector<HTMLElement>(".mobile-sheet-bar-sep")!;
const mobileSheetBarSource = $<HTMLAnchorElement>("#mobile-sheet-bar-source");
const mobileSheetBody = mobileSheet.querySelector<HTMLElement>(".mobile-sheet-body")!;
const mobileSheetCollapse = $<HTMLButtonElement>("#mobile-sheet-collapse");
const mobileSheetScroll = $("#mobile-sheet-scroll");
const mobileSheetProvider = $<HTMLImageElement>("#mobile-sheet-provider");
const mobileSheetCopy = $<HTMLButtonElement>("#mobile-sheet-copy");
const mobileSheetSource = $<HTMLAnchorElement>("#mobile-sheet-source");
const stageRoot = $("#stage");
const mobileDockDissolve = new MistDissolveSurface({
  svgHost: stageRoot,
  blocks: [{ el: mobileDockEl, variant: "text", cols: 10, rows: 3 }],
  revealDuration: MIST_RETURN_DURATION_MS,
  hideDuration: MIST_HIDE_DURATION_MS,
});
const mobileBackDissolve = new MistDissolveSurface({
  svgHost: stageRoot,
  blocks: [{ el: mobileDetailBackEl, variant: "text", cols: 8, rows: 3 }],
  revealDuration: MIST_RETURN_DURATION_MS,
  hideDuration: 420,
});
const mobileSheetBarDissolve = new MistDissolveSurface({
  svgHost: mobileSheet,
  blocks: [{ el: mobileSheetBar, variant: "text", cols: 10, rows: 3 }],
  revealDuration: MIST_RETURN_DURATION_MS,
  hideDuration: 380,
});
const mobileSheetBodyDissolve = new MistDissolveSurface({
  svgHost: mobileSheet,
  blocks: [
    {
      el: mobileSheetBody.querySelector<HTMLElement>(".mobile-sheet-head")!,
      variant: "text",
      cols: 10,
      rows: 3,
      delay: 0,
      span: 0.72,
      hideDelay: 0,
      hideSpan: 0.8,
    },
    {
      el: mobileSheetProvider,
      variant: "icon",
      cols: 5,
      rows: 5,
      delay: 0.04,
      span: 0.7,
      hideDelay: 0.04,
      hideSpan: 0.8,
    },
    {
      el: $("#mobile-sheet-title"),
      variant: "text",
      cols: 10,
      rows: 4,
      delay: 0.1,
      span: 0.72,
      hideDelay: 0.02,
      hideSpan: 0.8,
    },
    {
      el: $("#mobile-sheet-model"),
      variant: "text",
      cols: 10,
      rows: 3,
      delay: 0.14,
      span: 0.7,
      hideDelay: 0.04,
      hideSpan: 0.8,
    },
    ...[...mobileSheetBody.querySelectorAll<HTMLElement>(".mobile-sheet-section")].map(
      (section, index) => ({
        el: section,
        variant: "text" as const,
        cols: 12,
        rows: 4,
        delay: 0.18 + index * 0.06,
        span: 0.68,
        hideDelay: 0.06 + index * 0.02,
        hideSpan: 0.8,
      }),
    ),
    {
      el: mobileSheetBody.querySelector<HTMLElement>(".mobile-sheet-foot")!,
      variant: "text",
      cols: 10,
      rows: 3,
      delay: 0.28,
      span: 0.7,
      hideDelay: 0.12,
      hideSpan: 0.8,
    },
  ],
  revealDuration: MIST_RETURN_DURATION_MS,
  hideDuration: 380,
});
let mobileSheetCopiedTimer = 0;
let mobileSheetCopyRecord: (typeof records)[number] | undefined;
function readLocal<T>(key: string, fallback: T): T {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    return parsed === null || parsed === undefined ? fallback : (parsed as T);
  } catch {
    return fallback;
  }
}
/** Storage can be unavailable (private mode, quota, blocked origin). Tell the
 * operator once instead of letting settings silently fail to persist. */
let storageWarned = false;
function writeLocal(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    if (!storageWarned) {
      storageWarned = true;
      notify("当前无法保存设置，重新加载后可能丢失。");
    }
    return false;
  }
}
const storedPrefs = readLocal<
  Partial<{
    reduced: boolean;
    quality: boolean;
    rendering: RenderQuality;
    superPerformance: boolean;
    motion: StoredMotion;
    motionPreset: MotionPreset;
    motionCustom: boolean;
  }>
>("rhine-settings", {});
const hasCustomMotionPrefs =
  storedPrefs.motionCustom === true ||
  (storedPrefs.motionCustom === undefined &&
    (storedPrefs.reduced !== undefined ||
      (storedPrefs.motion !== undefined &&
        motionPresetFor(createMotionPreferences(storedPrefs.motion, undefined)) ===
          "custom")));
const reducedMotionQuery =
  typeof matchMedia === "function"
    ? matchMedia("(prefers-reduced-motion: reduce)")
    : null;
const initialMotion = createMotionPreferences(
  hasCustomMotionPrefs ? storedPrefs.motion : undefined,
  hasCustomMotionPrefs
    ? storedPrefs.reduced
    : (reducedMotionQuery?.matches ?? false),
);
const initialMotionPreset = motionPresetFor(initialMotion);
const prefs = {
  motion: initialMotion,
  motionPreset: initialMotionPreset,
  quality: storedPrefs.quality ?? true,
  superPerformance: storedPrefs.superPerformance ?? false,
  rendering: normalizeQuality(
    storedPrefs.rendering,
    storedPrefs.quality !== false,
  ),
};
const motionActive = (key: MotionKey) => motionEnabled(prefs.motion, key);
const motionIsReduced = () =>
  Object.values(prefs.motion).every((value) => !value);
let hoveredIndex: number | null = null;
const cleanTitleLive = $("#clean-title-live");
const cleanTitle = new BlockDissolveTitle({
  root: $("#clean-archive-title"),
  resolveProviderUrl: (provider) => assetUrl(modelProviderAssetPath(provider)),
  initialTitle: "",
  initialProvider: undefined,
});
cleanTitleLive.textContent = records[selected]?.title ?? "";
function syncCleanTitle(
  animated = motionActive("rollingText") && mode === "archive",
  announce = false,
) {
  const index =
    mode === "archive" && hoveredIndex !== null ? hoveredIndex : selected;
  const record = records[index];
  const title = record?.title ?? "";
  if (!started || (mode === "archive" && Boolean(scene?.isIntroActive))) {
    cleanTitle.update({ title: "", provider: undefined, animated: false });
    if (announce && cleanTitleLive.textContent !== title) {
      cleanTitleLive.textContent = title;
    }
    return;
  }
  const next = {
    title,
    provider: modelProvider(record?.en ?? ""),
    animated,
  };
  if (mode !== "archive") {
    if (announce && cleanTitleLive.textContent !== next.title) {
      cleanTitleLive.textContent = next.title;
    }
    return;
  }
  cleanTitle.update(next);
  if (announce && cleanTitleLive.textContent !== next.title) {
    cleanTitleLive.textContent = next.title;
  }
}
const toast = new MistDissolveToast({
  root: $("#toast"),
  shouldAnimate: () => motionActive("surfaceTransitions"),
});
const cleanCover = new CleanCoverPreview($("#clean-archive-cover"));
const modelVotesPanel = new ModelVotesPanel({
  root: $("#model-votes-panel"),
  resolveProviderUrl: (provider) => assetUrl(modelProviderAssetPath(provider)),
  entries: getModelVotes(),
  shouldAnimate: () => motionActive("surfaceTransitions"),
  onSelectModel: (entry) => {
    if (mode !== "archive" || modal) return;
    const result = applyModelSort({
      id: entry.id,
      name: entry.name,
      provider: entry.provider,
    });
    if (result.matchCount > 0 || result.changed) {
      modelVotesPanel.setOpen(false);
    }
  },
});
function applyModelSort(target: ArchiveModelSortTarget | null) {
  if (target && target.id === getActiveModelSortId()) {
    const reset = sortArchiveByModel(null);
    if (modelVotesPanel.stats().activeSort !== reset.activeId) {
      modelVotesPanel.setActiveModel(reset.activeId);
    }
    return reset;
  }
  const result = sortArchiveByModel(target);
  if (target !== null && result.matchCount === 0) {
    if ($("#stage").dataset.orientation === "portrait") {
      modelVotesPanel.setOpen(false);
    }
    notify(`当前档案库暂无 ${target.name} 对应作品`);
    return result;
  }
  if (modelVotesPanel.stats().activeSort !== result.activeId) {
    modelVotesPanel.setActiveModel(result.activeId);
  }
  return result;
}
const stopModelVotesSync = subscribeModelVotes((entries) => {
  modelVotesPanel.setEntries(entries);
  const currentSort = getActiveModelSortId();
  if (currentSort && !entries.some((item) => item.id === currentSort)) {
    sortArchiveByModel(null);
  }
  modelVotesPanel.setActiveModel(getActiveModelSortId());
  window.dispatchEvent(
    new CustomEvent("rhine:model-votes-change", { detail: entries }),
  );
});
const cardPhotoOverrides = new Map<number, string | null>();
function sanitizeManualCover(src: unknown): string | null {
  return sanitizeCoverUrl(src) ?? null;
}
function resolveCleanCoverUrl(index: number): string | null {
  const raw = cardPhotoOverrides.has(index)
    ? (cardPhotoOverrides.get(index) ?? null)
    : resolveRecordCover(records[index], index);
  if (!raw) return null;
  return isDirectCoverUrl(raw) ? raw : assetUrl(raw);
}
function syncCleanCover(
  animated = motionActive("surfaceTransitions") && mode === "archive",
) {
  const visible =
    started && mode === "archive" && !Boolean(scene?.isIntroActive);
  if (!visible) {
    cleanCoverTargetSrc = null;
    cleanCover.update({ src: null, visible: false, animated });
    syncMobileChrome();
    return;
  }
  const index = hoveredIndex !== null ? hoveredIndex : selected;
  cleanCoverTargetSrc = resolveCleanCoverUrl(index);
  cleanCover.update({
    src: cleanCoverTargetSrc,
    visible: true,
    animated,
  });
  syncMobileChrome();
}
const reviewEntry = reviewParams.has("scene");
let started = false;
const loading = $("#loading");
const entry = reviewEntry
  ? undefined
  : new StartupGate({ root: loading, start: () => completeStartup() });
let scene: ArchiveScene | undefined;
let columnMemory: number[] = [];
function rebuildColumnMemory() {
  columnMemory = archiveColumns.map((_, lane) => columnFiles(lane)[0] ?? 0);
  if (records.length > 0 && selected >= 0 && selected < records.length) {
    columnMemory[fileLocation(selected).lane] = selected;
  }
}
rebuildColumnMemory();
function superPerformanceEnabled() {
  return prefs.superPerformance;
}
function effectiveRenderQuality() {
  return superPerformanceEnabled() ? superPerformanceQuality : prefs.rendering;
}
function applyMotionPrefs() {
  if (!motionActive("rollingText")) {
    cleanTitle.finish();
  }
  if (!motionActive("surfaceTransitions")) {
    cleanTitle.finish();
    cleanCover.finish();
    modelVotesPanel.finish();
    modalTransition?.finish();
    mobileDockDissolve.finish();
    mobileBackDissolve.finish();
    mobileSheetBodyDissolve.finish();
    mobileSheetBarDissolve.finish();
  }
  scene?.setMotion(prefs.motion);
  const reducedMotion = motionIsReduced();
  $("#stage").classList.toggle("reduce-motion", reducedMotion);
  loading.classList.toggle("reduce-motion", reducedMotion);
  $("#stage").classList.toggle(
    "reduce-surfaces",
    !motionActive("surfaceTransitions"),
  );
}
const onSystemMotionChange = (event: MediaQueryListEvent) => {
  if (hasCustomMotionPrefs) return;
  prefs.motion = createMotionPreferences(undefined, event.matches);
  prefs.motionPreset = motionPresetFor(prefs.motion);
  applyMotionPrefs();
};
reducedMotionQuery?.addEventListener?.("change", onSystemMotionChange);
function savePrefs() {
  writeLocal("rhine-settings", { ...prefs, motionCustom: hasCustomMotionPrefs });
  applyMotionPrefs();
  scene?.setSuperPerformance(superPerformanceEnabled());
  scene?.setQuality(effectiveRenderQuality());
}
let previousLayout = "";
let previousOrientTouch = "";
let dockVisibleState = false;
let backVisibleState = false;
let sheetTargetState: MobileSheetState = "off";
let pendingMobileBarExpandFocus = false;
/** A thumb has no keyboard: coarse pointers get their own touch UI. */
const pointerIsCoarse = () => matchMedia("(pointer: coarse)").matches;
type MobileSheetState = "off" | "bar" | "open";

/** 与 3D 标签头同款的分类标注文案（无底、无框，仅靠前缀与字重区分）。 */
function categoryLabel(category: string | undefined): string {
  const name = (category ?? "").replace(/\s+/gu, " ").trim();
  return name ? `分类 ${name}` : "";
}

function clearMobileSheetCopyFeedback() {
  if (mobileSheetCopiedTimer) {
    window.clearTimeout(mobileSheetCopiedTimer);
    mobileSheetCopiedTimer = 0;
  }
  mobileSheetCopyRecord = undefined;
}

function showMobileSheetCopyFeedback(record: (typeof records)[number] | undefined) {
  clearMobileSheetCopyFeedback();
  if (!record) return;
  mobileSheetCopyRecord = record;
  mobileSheetCopiedTimer = window.setTimeout(() => {
    mobileSheetCopiedTimer = 0;
    mobileSheetCopyRecord = undefined;
    syncMobileDetailSheet();
  }, 1800);
  syncMobileDetailSheet();
}

function mobileSheetStateFor(
  coarse: boolean,
  orientation: string,
  open: boolean,
): MobileSheetState {
  if (mode !== "detail" || !coarse || orientation !== "portrait" || !records[selected]) {
    return "off";
  }
  return open ? "open" : "bar";
}

function usingMobileDetailSheet(open = scene?.isDetailCardOpen ?? false): boolean {
  return (
    mobileSheetStateFor(
      pointerIsCoarse(),
      $("#stage").dataset.orientation ?? "",
      open,
    ) !== "off"
  );
}

function setMobileSurfaceInert(node: HTMLElement, inert: boolean) {
  const stored = modalSiblings.find((sibling) => sibling.node === node);
  if (stored) stored.inert = inert;
  else node.inert = inert;
}

function mobileCoverCanOpen() {
  return (
    started &&
    mode === "archive" &&
    pointerIsCoarse() &&
    !Boolean(scene?.isIntroActive) &&
    cleanCoverEl.dataset.visible === "true" &&
    cleanCoverEl.dataset.dissolving !== "true" &&
    cleanCoverEl.dataset.src === cleanCoverTargetSrc
  );
}

function syncMobileCoverAction() {
  if (mobileCoverCanOpen()) {
    cleanCoverEl.removeAttribute("aria-hidden");
    cleanCoverEl.setAttribute("role", "button");
    cleanCoverEl.setAttribute("aria-label", "打开当前作品详情");
    cleanCoverEl.tabIndex = 0;
  } else {
    if (document.activeElement === cleanCoverEl) {
      $("#three-scene").focus({ preventScroll: true });
    }
    cleanCoverEl.setAttribute("aria-hidden", "true");
    cleanCoverEl.removeAttribute("role");
    cleanCoverEl.removeAttribute("aria-label");
    cleanCoverEl.removeAttribute("tabindex");
  }
}

const coverStateObserver = new MutationObserver(syncMobileCoverAction);
coverStateObserver.observe(cleanCoverEl, {
  attributes: true,
  attributeFilter: ["data-visible", "data-src", "data-dissolving"],
});

function syncMobileChrome(animated = motionActive("surfaceTransitions")) {
  const stage = $("#stage");
  const intro = String(Boolean(scene?.isIntroActive));
  if (stage.dataset.intro !== intro) stage.dataset.intro = intro;
  const coarse = pointerIsCoarse();
  syncMobileCoverAction();
  const wantDock = started && mode === "archive" && coarse && !Boolean(scene?.isIntroActive);
  if (wantDock !== dockVisibleState || !animated) {
    dockVisibleState = wantDock;
    const canAnim = animated && coarse && !document.hidden;
    if (wantDock) {
      setMobileSurfaceInert(mobileDockEl, false);
      if (!canAnim) {
        mobileDockDissolve.cancel();
        mobileDockEl.dataset.visibility = "visible";
      } else {
        mobileDockEl.dataset.visibility = "revealing";
        mobileDockDissolve.reveal(true, () => {
          if (dockVisibleState) mobileDockEl.dataset.visibility = "visible";
        });
      }
    } else {
      if (!modal && mobileDockEl.contains(document.activeElement)) {
        $("#three-scene").focus({ preventScroll: true });
      }
      setMobileSurfaceInert(mobileDockEl, true);
      if (!canAnim) {
        mobileDockDissolve.cancel();
        mobileDockEl.dataset.visibility = "hidden";
      } else {
        mobileDockEl.dataset.visibility = "hiding";
        mobileDockDissolve.hide(true, () => {
          if (!dockVisibleState) mobileDockEl.dataset.visibility = "hidden";
        });
      }
    }
  }

  const wantBack = started && mode === "detail" && coarse;
  if (wantBack !== backVisibleState || !animated) {
    backVisibleState = wantBack;
    const canAnim = animated && coarse && !document.hidden;
    if (wantBack) {
      setMobileSurfaceInert(mobileDetailBackEl, false);
      if (!canAnim) {
        mobileBackDissolve.cancel();
        mobileDetailBackEl.dataset.visibility = "visible";
      } else {
        mobileDetailBackEl.dataset.visibility = "revealing";
        mobileBackDissolve.reveal(true, () => {
          if (backVisibleState) mobileDetailBackEl.dataset.visibility = "visible";
        });
      }
    } else {
      if (!modal && mobileDetailBackEl.contains(document.activeElement)) {
        $("#three-scene").focus({ preventScroll: true });
      }
      setMobileSurfaceInert(mobileDetailBackEl, true);
      if (!canAnim) {
        mobileBackDissolve.cancel();
        mobileDetailBackEl.dataset.visibility = "hidden";
      } else {
        mobileDetailBackEl.dataset.visibility = "hiding";
        mobileBackDissolve.hide(true, () => {
          if (!backVisibleState) mobileDetailBackEl.dataset.visibility = "hidden";
        });
      }
    }
  }
}

function populateMobileSheetBar(record: (typeof records)[number]) {
  const source = sanitizeHttpUrl(record.source);
  mobileSheetBarSource.hidden = !source;
  mobileSheetBarSep.hidden = !source;
  if (source) mobileSheetBarSource.href = source;
  else mobileSheetBarSource.removeAttribute("href");
  return source;
}

function populateMobileSheetBody(record: (typeof records)[number]) {
  const source = sanitizeHttpUrl(record.source);
  const prompt = resolveRecordPrompt(record);
  if (
    (!prompt && document.activeElement === mobileSheetCopy) ||
    (!source && document.activeElement === mobileSheetSource)
  ) {
    mobileSheetCollapse.focus({ preventScroll: true });
  }
  $("#mobile-sheet-meta").textContent = [
    record.id,
    categoryLabel(record.category),
    record.date,
  ]
    .filter(Boolean)
    .join(" · ");
  const prov = modelProvider(record.en);
  if (prov) {
    mobileSheetProvider.src = assetUrl(modelProviderAssetPath(prov));
    mobileSheetProvider.hidden = false;
  } else {
    mobileSheetProvider.hidden = true;
    mobileSheetProvider.removeAttribute("src");
  }
  $("#mobile-sheet-title").textContent = record.title;
  $("#mobile-sheet-model").textContent = record.en;
  $("#mobile-sheet-description").textContent = record.abstract;
  $("#mobile-sheet-prompt").textContent = prompt || "暂无首轮提示词。";
  mobileSheetCopy.hidden = !prompt;
  const copied = Boolean(prompt && mobileSheetCopyRecord === record);
  mobileSheetCopy.textContent = copied ? "已复制 ✓" : "复制提示词";
  mobileSheetCopy.dataset.copied = String(copied);
  $("#mobile-sheet-findings").textContent = record.findings.join("\n");
  let hostLabel = "DEEPDEMOS ARCHIVE";
  if (source) {
    try {
      hostLabel = new URL(source).hostname;
    } catch {
      hostLabel = "DEEPDEMOS ARCHIVE";
    }
  }
  $("#mobile-sheet-host").textContent = hostLabel;
  mobileSheetSource.hidden = !source;
  if (source) mobileSheetSource.href = source;
  else mobileSheetSource.removeAttribute("href");
  return source;
}

function syncMobileDetailSheet(animated = motionActive("surfaceTransitions")) {
  const stage = $("#stage");
  const coarse = pointerIsCoarse();
  const nextState = mobileSheetStateFor(
    coarse,
    stage.dataset.orientation ?? "",
    scene?.isDetailCardOpen ?? false,
  );
  const record = records[selected];
  const stateChanged = nextState !== sheetTargetState;

  if (!stateChanged) {
    if (nextState !== "off" && record) {
      if (nextState === "bar") {
        const source = populateMobileSheetBar(record);
        if (!source && document.activeElement === mobileSheetBarSource) {
          mobileSheetExpand.focus({ preventScroll: true });
        }
      } else {
        populateMobileSheetBody(record);
      }
    }
    return;
  }

  const prev = sheetTargetState;
  sheetTargetState = nextState;

  const canAnimate =
    animated && coarse && stage.dataset.orientation === "portrait" && !document.hidden;

  if (nextState === "off") {
    pendingMobileBarExpandFocus = false;
    if (!modal && mobileSheet.contains(document.activeElement)) {
      $("#three-scene").focus({ preventScroll: true });
    }
    setMobileSurfaceInert(mobileSheet, true);
    stage.dataset.detailSheet = "off";
    const finalizeOff = () => {
      if (sheetTargetState !== "off") return;
      mobileSheetBarDissolve.cancel();
      mobileSheetBodyDissolve.cancel();
      mobileSheet.hidden = true;
      mobileSheetBar.hidden = true;
      mobileSheetBody.hidden = true;
      mobileSheet.dataset.state = "off";
      mobileSheetScroll.scrollTop = 0;
      clearMobileSheetCopyFeedback();
    };
    if (canAnimate && prev !== "off" && !mobileSheet.hidden) {
      const closingBody = !mobileSheetBody.hidden;
      mobileSheet.dataset.state = closingBody ? "closing-open" : "closing-bar";
      if (closingBody) {
        mobileSheetBodyDissolve.hide(true, finalizeOff);
      } else {
        mobileSheetBarDissolve.hide(true, finalizeOff);
      }
    } else {
      finalizeOff();
    }
    return;
  }

  if (!record) return;
  stage.dataset.detailSheet = nextState;
  mobileSheet.hidden = false;

  if (nextState === "bar") {
    if (prev === "open" && canAnimate && !mobileSheetBody.hidden) {
      const returnFocus = mobileSheetBody.contains(document.activeElement);
      if (returnFocus) {
        $("#three-scene").focus({ preventScroll: true });
      }
      setMobileSurfaceInert(mobileSheet, true);
      mobileSheet.dataset.state = "closing-open";
      mobileSheetBodyDissolve.hide(true, () => {
        if (sheetTargetState !== "bar") return;
        const latest = records[selected];
        if (!latest) return;
        setMobileSurfaceInert(mobileSheet, false);
        mobileSheetBody.hidden = true;
        mobileSheetScroll.scrollTop = 0;
        mobileSheet.dataset.state = "bar";
        mobileSheetBar.hidden = false;
        populateMobileSheetBar(latest);
        const shouldFocusExpand = returnFocus || pendingMobileBarExpandFocus;
        pendingMobileBarExpandFocus = false;
        if (
          shouldFocusExpand &&
          (document.activeElement === $("#three-scene") ||
            document.activeElement === document.body)
        ) {
          mobileSheetExpand.focus({ preventScroll: true });
        }
        mobileSheetBarDissolve.reveal(motionActive("surfaceTransitions"));
      });
      return;
    }

    mobileSheetBodyDissolve.cancel();
    setMobileSurfaceInert(mobileSheet, false);
    const source = populateMobileSheetBar(record);
    mobileSheetBar.hidden = false;
    if (
      pendingMobileBarExpandFocus ||
      mobileSheetBody.contains(document.activeElement) ||
      (!source && document.activeElement === mobileSheetBarSource)
    ) {
      pendingMobileBarExpandFocus = false;
      mobileSheetExpand.focus({ preventScroll: true });
    }
    mobileSheetBody.hidden = true;
    mobileSheetScroll.scrollTop = 0;
    mobileSheet.dataset.state = "bar";
    mobileSheetBarDissolve.reveal(prev === "off" && canAnimate);
    return;
  }

  pendingMobileBarExpandFocus = false;
  mobileSheetBarDissolve.cancel();
  setMobileSurfaceInert(mobileSheet, false);
  mobileSheet.dataset.state = "open";
  mobileSheetBody.hidden = false;
  populateMobileSheetBody(record);
  if (mobileSheetBar.contains(document.activeElement)) {
    mobileSheetCollapse.focus({ preventScroll: true });
  }
  mobileSheetBar.hidden = true;
  mobileSheetBodyDissolve.reveal(canAnimate);
}

function fit() {
  const stage = $("#stage");
  const viewport = $("#viewport");
  const coarse = pointerIsCoarse();
  const { width, height, scale, kind, orientation } = viewportLayout(
    viewport.clientWidth,
    viewport.clientHeight,
    coarse,
  );
  stage.style.width = `${width}px`;
  stage.style.height = `${height}px`;
  stage.style.transform = `translate(-50%, -50%) scale(${scale})`;
  stage.dataset.layout = kind;
  stage.dataset.orientation = orientation;
  stage.dataset.touch = String(coarse);
  stage.style.setProperty("--stage-scale", String(scale));
  // The software keyboard resizes dialogs without recomposing the 3D scene.
  const visible = window.visualViewport;
  const stageTop = (viewport.clientHeight - height * scale) / 2;
  stage.style.setProperty(
    "--modal-top",
    `${Math.max(0, (visible?.offsetTop ?? 0) - stageTop) / scale}px`,
  );
  stage.style.setProperty(
    "--modal-height",
    `${Math.min(height, (visible?.height ?? viewport.clientHeight) / scale)}px`,
  );
  $("#viewport").style.setProperty("--scale", String(scale));
  const layoutKey = JSON.stringify([
    width,
    height,
    scale,
    kind,
    orientation,
    devicePixelRatio,
  ]);
  let resized = false;
  if (layoutKey !== previousLayout) {
    previousLayout = layoutKey;
    scene?.resize();
    resized = true;
  }
  const nextOrientTouch = `${orientation}:${coarse}`;
  const orientTouchChanged =
    previousOrientTouch !== "" && previousOrientTouch !== nextOrientTouch;
  previousOrientTouch = nextOrientTouch;
  const mobileAnim = !orientTouchChanged && motionActive("surfaceTransitions");
  syncMobileChrome(mobileAnim);
  const prevSheet = mobileSheet.dataset.state ?? "off";
  syncMobileDetailSheet(mobileAnim);
  syncDetailAccess();
  // A pointer change (hybrid tablet, DevTools) keeps layoutKey identical but
  // toggles portrait sheet framing in the 3D scene.
  if (!resized && mode === "detail" && prevSheet !== (mobileSheet.dataset.state ?? "off")) {
    scene?.resize();
  }
  cleanTitle.resize();
  cleanCover.resize();
  modelVotesPanel.resize();
}
window.addEventListener("resize", fit);
// Any real input wakes the idle-settled array immediately, so the breathing
// never stops while someone is actually using the terminal.
for (const type of ["pointermove", "pointerdown", "keydown", "wheel"] as const)
  document.addEventListener(type, () => scene?.wake(), {
    passive: true,
    capture: true,
  });
window.visualViewport?.addEventListener("resize", fit);
window.visualViewport?.addEventListener("scroll", fit);
matchMedia("(pointer: coarse)").addEventListener("change", fit);
fit();
function focusArchiveOverview() {
  if (mode !== "archive") return;
  $("#three-scene").focus({ preventScroll: true });
}

function syncDetailAccess() {
  const record = records[selected];
  const hideForMobileSheet = usingMobileDetailSheet();
  const hadFocus = detailAccess.contains(document.activeElement);
  detailAccess.hidden = mode !== "detail" || !record || hideForMobileSheet;
  if (detailAccess.hidden) {
    if (hideForMobileSheet && hadFocus) {
      if (!mobileSheet.inert) {
        const sheetTarget = scene?.isDetailCardOpen
          ? mobileSheetCollapse
          : mobileSheetExpand;
        if (!sheetTarget.hidden) {
          sheetTarget.focus({ preventScroll: true });
        } else {
          $("#three-scene").focus({ preventScroll: true });
        }
      } else {
        if (!scene?.isDetailCardOpen) pendingMobileBarExpandFocus = true;
        $("#three-scene").focus({ preventScroll: true });
      }
    }
    detailAccessToggle.textContent = "查看详情";
    detailAccessToggle.setAttribute("aria-expanded", "false");
    detailAccessContent.hidden = true;
    return;
  }
  const open = scene?.isDetailCardOpen ?? false;
  detailAccessToggle.textContent = open ? "收起详情" : "查看详情";
  detailAccessToggle.setAttribute("aria-expanded", String(open));
  if (!open && detailAccessContent.contains(document.activeElement)) {
    detailAccessToggle.focus({ preventScroll: true });
  }
  detailAccessContent.hidden = !open;
  if (!open) {
    detailAccessContent.scrollTop = 0;
    return;
  }
  const prompt = resolveRecordPrompt(record);
  $("#detail-access-title").textContent = record.title;
  $("#detail-access-meta").textContent = [
    record.id,
    categoryLabel(record.category),
    record.date,
    record.en,
  ]
    .filter(Boolean)
    .join(" · ");
  $("#detail-access-description").textContent = record.abstract;
  $("#detail-access-prompt").textContent = prompt || "暂无首轮提示词。";
  $("#detail-access-findings").textContent = record.findings.join("\n");
  const source = sanitizeHttpUrl(record.source);
  if (
    (!prompt && document.activeElement === detailAccessCopy) ||
    (!source && document.activeElement === detailAccessSource)
  ) {
    detailAccessContent.focus({ preventScroll: true });
  }
  detailAccessCopy.hidden = !prompt;
  detailAccessSource.hidden = !source;
  if (source) detailAccessSource.href = source;
  else detailAccessSource.removeAttribute("href");
}
detailAccessToggle.addEventListener("click", () => {
  if (scene) scene.setDetailCardOpen(!scene.isDetailCardOpen);
});
detailAccessCopy.addEventListener("click", () => void scene?.copyDetailPrompt());
detailAccess.addEventListener("focusin", () => { pendingDetailFocus = false; });
cleanCoverEl.addEventListener("click", () => {
  if (modal || !mobileCoverCanOpen()) return;
  if (hoveredIndex !== null && hoveredIndex !== selected) {
    select(hoveredIndex, { axis: "lane", direction: 0 });
  }
  openFile();
});
cleanCoverEl.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  cleanCoverEl.click();
});

function setMode(next: Mode) {
  const previousMode = mode;
  if (next !== "archive") {
    hoveredIndex = null;
    syncCleanTitle(false);
    cleanTitle.finish();
  }
  mode = next;
  $("#stage").dataset.mode = next;
  if (previousMode !== next) fit();
  if (next === "archive" && previousMode !== "archive") {
    cleanTitle.finish();
    syncCleanTitle(false);
  }
  syncCleanCover(motionActive("surfaceTransitions"));
  if (previousMode === "detail" && next !== "detail") {
    pendingDetailFocus = false;
    if (!modal && next === "archive") focusArchiveOverview();
  }
  scene?.setMode(next);
  syncDetailAccess();
  syncMobileChrome();
  syncMobileDetailSheet();
  if (started) {
    const surfaceMotion = motionActive("surfaceTransitions");
    cleanTitle.setArchiveVisible(next === "archive", surfaceMotion);
    modelVotesPanel.setArchiveVisible(next === "archive", surfaceMotion);
  }
  if (next === "detail" && previousMode !== "detail") {
    pendingDetailFocus = true;
  }
}
function select(index: number, navigation?: ArchiveNavigation) {
  selected = wrap(Math.trunc(index), records.length);
  columnMemory[fileLocation(selected).lane] = selected;
  if (mode === "detail") setMode("archive");
  scene?.select(selected, navigation);
  updateSelection(navigation);
}
function stepFile(direction: number) {
  const files = columnFiles(fileLocation(selected).lane);
  if (files.length < 2) return;
  select(
    files[wrap(files.indexOf(selected) + direction, files.length)],
    { axis: "row", direction },
  );
}
function stepColumn(direction: number) {
  if (archiveColumns.length < 2) return;
  const lane = fileLocation(selected).lane;
  const next = wrap(lane + direction, archiveColumns.length);
  select(columnMemory[next], { axis: "lane", direction });
}
function updateSelection(
  _navigation?: ArchiveNavigation,
  animate = true,
) {
  const r = records[selected];
  selectedId = r.id;
  selectedIdIsStable = hasStableArchiveId(selectedId);
  hoveredIndex = null;
  syncCleanTitle(animate && motionActive("rollingText") && mode === "archive", true);
  syncCleanCover(animate && motionActive("surfaceTransitions") && mode === "archive");
  clearMobileSheetCopyFeedback();
  syncDetailAccess();
  syncMobileDetailSheet();
}
function openFile() {
  if (!ready) return;
  closeModal(() => {
    setMode("detail");
  });
}
function notify(message: string) {
  toast.show(message, motionActive("surfaceTransitions"));
}

function openModal() {
  if (!ready || modalClosing) return;
  if (!modal) {
    previousFocus = document.activeElement as HTMLElement;
    modalSiblings = [...$("#stage").children]
      .filter(
        (node): node is HTMLElement =>
          node instanceof HTMLElement && node.id !== "modal-root",
      )
      .map((node) => ({ node, inert: node.inert }));
    modalSiblings.forEach(({ node }) => (node.inert = true));
  }
  modalClosing = false;
  modal = "search";
  modelVotesPanel.setPaused(true);
  searchQuery = "";
  filter = categories[0] ?? "全部作品";
  renderModal();
}
function closeModal(afterClose?: () => void) {
  if (!modal) {
    afterClose?.();
    return;
  }
  if (modalClosing) return;
  modalClosing = true;
  modalTransition!.hide(!motionActive("surfaceTransitions"), () => {
    modal = null;
    modalClosing = false;
    modalTransition?.dispose();
    modalTransition = undefined;
    $("#modal-root").replaceChildren();
    modalSiblings.forEach(({ node, inert }) => (node.inert = inert));
    modalSiblings = [];
    modelVotesPanel.setPaused(false);
    previousFocus?.focus({ preventScroll: true });
    if (document.activeElement === document.body) {
      $("#three-scene").focus({ preventScroll: true });
    }
    afterClose?.();
  });
}
function renderModal() {
  if (!modal || modalClosing) return;
  modalTransition?.dispose();
  $("#modal-root").innerHTML =
    `<div class="modal-backdrop"><section class="terminal-modal" role="dialog" aria-modal="true" aria-label="档案检索"><div class="modal-top"><span>DEEPDEMOS / ARCHIVE DIRECTORY</span><button data-action="close-modal" aria-label="关闭窗口">CLOSE <span>×</span></button></div><h2>ARCHIVE INDEX<small>作品检索</small></h2><div class="search-field"><span>⌕</span><input id="archive-search" type="search" autocomplete="off" placeholder="输入作品编号、名称或模型" aria-label="检索档案"/><span class="key">ESC</span></div><div class="category-filters">${categories.map((c, i) => `<button data-filter="${escapeHtml(c)}" class="${i === 0 ? "active" : ""}">${escapeHtml(c)}</button>`).join("")}</div><div class="result-header"><span>FILE / 作品</span><span>PLATFORM / 平台</span><span>ACCESS</span></div><div id="search-results" class="search-results"></div><div class="modal-bottom"><span id="result-count" role="status" aria-live="polite" aria-atomic="true"></span><span>DEMO ARCHIVE <i>●</i> CONNECTED</span></div></section></div>`;
  const backdrop = $(".modal-backdrop");
  backdrop.hidden = true;
  modalTransition = new MistModalTransition(backdrop, $(".terminal-modal"));
  modalTransition.show(!motionActive("surfaceTransitions"));
  $<HTMLInputElement>("#archive-search").value = searchQuery;
  renderResults();
  requestAnimationFrame(() => {
    if (backdrop.isConnected && !modalClosing) $("#archive-search").focus();
  });
  $("#modal-root")
    .querySelector(".modal-backdrop")
    ?.addEventListener("click", (e) => {
      if (e.target === e.currentTarget) closeModal();
    });
}
function renderResults() {
  if (modalClosing || modal !== "search") return;
  const allLabel = categories[0] ?? "全部作品";
  const results = records
    .map((r, i) => ({ r, i }))
    .filter(
      ({ r }) =>
        (filter === allLabel || r.category === filter) &&
        `${r.id} ${r.title} ${r.en} ${r.department} ${r.lead}`
          .toLowerCase()
          .includes(searchQuery.toLowerCase()),
    );
  $("#search-results").innerHTML = results.length
    ? results
        .map(
          ({ r, i }) =>
            `<button class="result-row" data-result="${i}"><span class="result-name"><b>${escapeHtml(r.id)}</b><span>${escapeHtml(r.title)}<small>${escapeHtml(r.en)}</small></span></span><span>${escapeHtml(r.department)}</span><span>${r.clearance === "RESTRICTED" ? "CATALOG ONLY" : "AUTHORIZED"} <i>↗</i></span></button>`,
        )
        .join("")
    : `<div class="empty-results"><span>∅</span><strong>没有匹配的作品</strong><p>尝试其他名称、作品编号，或切换分类。</p><button data-action="reset-search">重置检索 →</button></div>`;
  $("#result-count").textContent =
    `${String(results.length).padStart(2, "0")} RECORDS FOUND`;
}

document.addEventListener("input", (e) => {
  if ((e.target as HTMLElement).id === "archive-search") {
    searchQuery = (e.target as HTMLInputElement).value;
    renderResults();
  }
});
document.addEventListener("click", (e) => {
  if (!started) return;
  if (modalClosing) return;
  const el = (e.target as Element).closest<HTMLElement>("button");
  if (!el) return;
  if (el.dataset.result) {
    const record = records[Number(el.dataset.result)];
    if (!record) return;
    closeModal(() => {
      const index = records.indexOf(record);
      if (index < 0) return;
      select(index);
      openFile();
    });
    return;
  }
  if (el.dataset.filter) {
    filter = el.dataset.filter;
    document
      .querySelectorAll("[data-filter]")
      .forEach((b) =>
        b.classList.toggle(
          "active",
          (b as HTMLElement).dataset.filter === filter,
        ),
      );
    renderResults();
    return;
  }
  const action = el.dataset.action;
  if (action === "close-modal") closeModal();
  if (action === "open-search") openModal();
  if (action === "back-to-archive") setMode("archive");
  if (action === "toggle-detail-sheet") {
    if (scene) scene.setDetailCardOpen(!scene.isDetailCardOpen);
  }
  if (action === "copy-detail-prompt") void scene?.copyDetailPrompt();
  if (action === "reset-search") {
    searchQuery = "";
    filter = categories[0] ?? "全部作品";
    renderModal();
  }
});
document.addEventListener("keydown", (e) => {
  if (!started || e.defaultPrevented) return;
  if (modalClosing) {
    e.preventDefault();
    return;
  }
  const typing =
    e.target instanceof HTMLInputElement ||
    e.target instanceof HTMLTextAreaElement ||
    (e.target instanceof HTMLElement && e.target.isContentEditable);
  if (e.key === "Escape") {
    if (modal) closeModal();
    else if (mode === "detail") {
      if (scene?.isDetailCardOpen) {
        scene.setDetailCardOpen(false);
      } else {
        setMode("archive");
      }
    }
    return;
  }
  if (modal && e.key === "Tab") {
    const focusables = [
      ...$("#modal-root").querySelectorAll<HTMLElement>(
        'a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]',
      ),
    ];
    const visible = focusables.filter(
      (el) =>
        el.tabIndex >= 0 &&
        !el.matches(":disabled") &&
        el.getClientRects().length > 0,
    );
    const first = visible[0],
      last = visible.at(-1);
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
    return;
  }
  if (typing || modal || !ready) return;
  const hasModifier = e.ctrlKey || e.metaKey || e.altKey;
  if (!hasModifier && e.key === "/") {
    e.preventDefault();
    openModal();
  }
  if (
    detailAccess.contains(document.activeElement) ||
    mobileSheet.contains(document.activeElement)
  ) return;
  if (
    (e.ctrlKey || e.metaKey) &&
    !e.altKey &&
    !e.shiftKey &&
    e.key.toLowerCase() === "a" &&
    mode === "detail" &&
    scene?.isDetailCardOpen
  ) {
    if (scene.selectAllDetailText()) {
      e.preventDefault();
    }
    return;
  }
  if (hasModifier) return;
  if (e.key === "ArrowLeft") {
    e.preventDefault();
    stepColumn(-1);
  }
  if (e.key === "ArrowRight") {
    e.preventDefault();
    stepColumn(1);
  }
  if (["ArrowUp", "ArrowDown"].includes(e.key)) {
    e.preventDefault();
    stepFile(e.key === "ArrowUp" ? -1 : 1);
  }
  if (
    e.key === "Enter" &&
    (document.activeElement === document.body ||
      ["stage", "three-scene"].includes(
        document.activeElement?.id ?? "",
      ) ||
      document.activeElement instanceof HTMLCanvasElement)
  ) {
    e.preventDefault();
    if (mode === "archive") openFile();
    else if (scene) {
      const open = !scene.isDetailCardOpen;
      if (!open && usingMobileDetailSheet(false)) {
        pendingMobileBarExpandFocus = true;
      }
      scene.setDetailCardOpen(open);
      if (usingMobileDetailSheet(open)) {
        if (open) {
          mobileSheetCollapse.focus({ preventScroll: true });
        } else if (!mobileSheetBar.hidden) {
          pendingMobileBarExpandFocus = false;
          mobileSheetExpand.focus({ preventScroll: true });
        }
      } else {
        detailAccessToggle.focus({ preventScroll: true });
      }
    }
  }
});

let frameCount = 0,
  frameStart = performance.now(),
  fps = 0;
// The scene is a continuous render loop, so without a ceiling it always runs at
// the display refresh rate. A 144 Hz panel then costs 2.4x the GPU time of 60 Hz
// for a picture that is mostly a slow idle drift.
let lastRenderedAt = -Infinity;
function frameInterval() {
  const cap = effectiveRenderQuality().frameRate;
  if (!cap) return 0;
  // Unfocused tabs and idle breathing settle cleanly at a low rate to save
  // GPU power without delaying active interactions.
  const focused =
    typeof document.hasFocus !== "function" || document.hasFocus();
  if (!focused && !document.hidden) {
    return 1000 / Math.min(cap, 20);
  }
  const settled =
    !document.hidden && ((scene?.isIdle ?? false) || (scene?.isSettled ?? false));
  return 1000 / (settled ? Math.min(cap, 15) : cap);
}
const sceneEl = $("#three-scene");
let lastFrameError = "";
function frame(ms: number) {
  try {
    if (document.hidden) return;
    const interval = frameInterval();
    const elapsed = ms - lastRenderedAt;
    const tolerance = 1.5;
    if (elapsed < interval - tolerance) return;
    // Retain the fractional interval so the tolerance absorbs jitter without
    // letting a faster display render every frame above the selected cap.
    lastRenderedAt = interval > 0 && Number.isFinite(elapsed)
      ? lastRenderedAt + Math.max(1, Math.floor((elapsed + tolerance) / interval)) * interval
      : ms;
    const time = ms / 1000;
    scene?.update(time);
    lastFrameError = "";
    if (
      scene &&
      mode === "detail" &&
      pendingDetailFocus &&
      scene.detailVisibility >= 0.1 &&
      !modal
    ) {
      if (!sceneEl.closest("[inert]")) {
        sceneEl.focus({ preventScroll: true });
        if (document.activeElement === sceneEl) pendingDetailFocus = false;
      }
    }
    frameCount++;
    if (ms - frameStart > 1000) {
      fps = (frameCount * 1000) / (ms - frameStart);
      frameStart = ms;
      frameCount = 0;
      sceneEl.dataset.fps = String(Math.round(fps));
    }
  } catch (error) {
    const key =
      error instanceof Error ? `${error.name}:${error.message}` : String(error);
    if (key !== lastFrameError) {
      lastFrameError = key;
      console.error("[archive] 渲染帧更新异常，已保持循环继续运行。", error);
    }
  } finally {
    requestAnimationFrame(frame);
  }
}
function bindScene(scene: ArchiveScene) {
  scene.select(selected);
  scene.onSelect = (i, cell) => {
    if (mode !== "archive" || modal) return;
    select(i, cell ? { cell } : undefined);
  };
  // A second press on the same card opens it. The card is already selected and
  // lifting, so the detail transition picks up from the current height.
  scene.onOpen = (i) => {
    if (mode !== "archive" || modal) return;
    if (i !== selected) select(i);
    openFile();
  };
  scene.onHover = (i) => {
    if (mode !== "archive" || modal) {
      if (hoveredIndex !== null) {
        hoveredIndex = null;
        syncCleanTitle(false);
        syncCleanCover(false);
      }
      return;
    }
    hoveredIndex = i;
    syncCleanTitle();
    syncCleanCover();
  };
  scene.onNavigate = (axis, direction) => {
    if (mode !== "archive" || modal) return;
    if (axis === "lane") stepColumn(direction);
    else stepFile(direction);
  };
  scene.onIntroChange = (active) => {
    if (!started) return;
    syncMobileChrome();
    syncCleanTitle(!active && motionActive("surfaceTransitions") && mode === "archive");
    syncCleanCover(!active && motionActive("surfaceTransitions") && mode === "archive");
    if (mode === "archive") {
      if (active) {
        modelVotesPanel.startIntro(motionActive("surfaceTransitions"));
      } else {
        modelVotesPanel.interruptIntro();
      }
    }
  };
  scene.onDetailCardOpenChange = () => {
    syncDetailAccess();
    syncMobileDetailSheet();
  };
  const copyTextToClipboard = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Try the legacy clipboard path when the modern API rejects.
    }
    const helper = document.createElement("textarea");
    const previousFocus = document.activeElement;
    helper.value = text;
    helper.readOnly = true;
    helper.style.position = "fixed";
    helper.style.opacity = "0";
    document.body.append(helper);
    let copied = false;
    try {
      helper.select();
      copied = document.execCommand("copy");
    } catch {
      // Some browsers disallow both clipboard paths.
    } finally {
      helper.remove();
      if (previousFocus instanceof HTMLElement) {
        previousFocus.focus({ preventScroll: true });
      }
    }
    return copied;
  };
  scene.onCopyPrompt = async (text) => {
    const targetRecord = records[selected];
    const copied = await copyTextToClipboard(text);
    if (copied) showMobileSheetCopyFeedback(targetRecord);
    notify(copied ? "已复制第一轮提示词" : "复制失败，请检查浏览器剪贴板权限");
    return copied;
  };
  scene.onCopySelection = async (text) => {
    const copied = await copyTextToClipboard(text);
    notify(copied ? "已复制选中文本" : "复制失败，请检查浏览器剪贴板权限");
    return copied;
  };
}
const onDocumentCopy = (e: ClipboardEvent) => {
  if (!started || mode !== "detail" || !scene?.isDetailCardOpen || modal) return;
  const active = document.activeElement;
  if (
    active instanceof HTMLInputElement ||
    active instanceof HTMLTextAreaElement ||
    (active instanceof HTMLElement && active.isContentEditable)
  ) {
    return;
  }
  const domSelection = window.getSelection()?.toString() ?? "";
  if (domSelection.length > 0) return;
  const selectedText = scene.getSelectedDetailText();
  if (!selectedText) return;
  if (e.clipboardData) {
    e.clipboardData.setData("text/plain", selectedText);
    e.preventDefault();
    scene.markDetailSelectionCopied();
    notify("已复制选中文本");
  } else {
    e.preventDefault();
    void scene.copySelectedDetailText();
  }
};
document.addEventListener("copy", onDocumentCopy);

function prewarmDatasetProviders() {
  if (reviewParams.get("scene") === "detail") return;
  const initialProvider = modelProvider(records[selected]?.en ?? "");
  cleanTitle.prewarmProviders(
    new Set(
      records
        .map((record) => modelProvider(record.en))
        .filter(
          (p): p is ModelProvider => Boolean(p) && p !== initialProvider,
        ),
    ),
  );
}
let bootstrapRequest: AbortController | undefined;
let datasetRequest: AbortController | undefined;
let syncedDataVersion = getArchiveDataVersion();
let syncedDatasetVersion = getArchiveDatasetVersion();

function syncDatasetLayout(nextIndex: number) {
  selected = nextIndex;
  hoveredIndex = null;
  cardPhotoOverrides.clear();
  filter = categories[0] ?? "全部作品";
  rebuildColumnMemory();
  scene?.reloadData(selected);
  updateSelection(undefined, false);
  if (modal === "search") renderModal();
  if (started) prewarmDatasetProviders();
}

function syncArchiveData(event: ArchiveDataChangeEvent) {
  const missedUpdate = event.version !== syncedDataVersion + 1;
  syncedDataVersion = event.version;
  if (event.datasetVersion !== syncedDatasetVersion) {
    syncedDatasetVersion = event.datasetVersion;
    bootstrapRequest?.abort();
    datasetRequest?.abort();
    const preservedIndex = selectedIdIsStable && hasStableArchiveId(selectedId)
      ? records.findIndex((record) => record.id === selectedId)
      : -1;
    cardPhotoOverrides.clear();
    syncDatasetLayout(Math.max(0, preservedIndex));
    modelVotesPanel.setActiveModel(getActiveModelSortId());
  } else if (event.kind === "reorder") {
    selected = 0;
    hoveredIndex = null;
    cardPhotoOverrides.clear();
    rebuildColumnMemory();
    scene?.reloadData(0, {
      animate: motionActive("selectionTransition"),
      rearrange:
        motionActive("selectionTransition") && motionActive("selectionWave"),
    });
    updateSelection(undefined, true);
    if (modal === "search") renderModal();
    modelVotesPanel.setActiveModel(getActiveModelSortId());
  } else if (event.kind === "cover-resolver") {
    cardPhotoOverrides.clear();
    if (missedUpdate) syncDatasetLayout(selected);
    else {
      scene?.reloadData(selected);
      syncCleanCover(false);
    }
  } else if (event.kind === "update") {
    const { previousRecord, updatedIndex, layoutChanged, statsChanged } = event;
    const updated = records[updatedIndex];
    const coverChanged =
      resolveRecordCover(previousRecord, updatedIndex) !==
      resolveRecordCover(updated, updatedIndex);
    if (coverChanged) cardPhotoOverrides.delete(updatedIndex);
    if (layoutChanged || missedUpdate) {
      syncDatasetLayout(selected);
    } else {
      scene?.refreshRecord(updatedIndex, {
        coverChanged,
        statsChanged,
      });
      if (updatedIndex === selected) {
        updateSelection(undefined, false);
      } else if (updatedIndex === hoveredIndex) {
        syncCleanTitle(false);
        syncCleanCover(false);
      }
      renderResults();
    }
  }
  window.dispatchEvent(
    new CustomEvent("rhine:data-change", {
      detail: getArchiveDatasetSnapshot(),
    }),
  );
}

function applyDatasetPayload(payload: ArchiveDataPayload) {
  bootstrapRequest?.abort();
  const snapshot = setArchiveDataset(payload);
  if (payload && !Array.isArray(payload) && payload.modelVotes) {
    try {
      setModelVotes(payload.modelVotes);
    } catch (error) {
      console.warn("[model-votes] 外部模型票数数据无效，保持当前榜单。", error);
    }
  }
  return snapshot;
}

async function loadExternalDataset(url: string, options?: FetchAdapterOptions) {
  const adapter = createFetchAdapter(url, options);
  bootstrapRequest?.abort();
  datasetRequest?.abort();
  const request = new AbortController();
  datasetRequest = request;
  try {
    const payload = await adapter.load(request.signal);
    if (request.signal.aborted) throw request.signal.reason;
    datasetRequest = undefined;
    return applyDatasetPayload(payload);
  } finally {
    if (datasetRequest === request) datasetRequest = undefined;
  }
}

async function start() {
  try {
    const needsBootstrap = records.length === 0;
    const request = needsBootstrap ? new AbortController() : undefined;
    bootstrapRequest = request;
    const bootstrapPromise = request
      ? resolveBootstrapDataset(reviewParams, request.signal)
      : Promise.resolve(null);
    const bootstrapVotesPromise = request
      ? resolveBootstrapModelVotes(request.signal)
      : Promise.resolve(null);
    scene = new ArchiveScene($("#three-scene"));
    const [, bootstrapDataset, , bootstrapModelVotes] = await Promise.all([
      scene.load(),
      bootstrapPromise,
      // With unicode-range faces, preload the brand characters, not every
      // font shard. Other archive text loads on demand.
      document.fonts.load(
        "700 40px MiSans",
        "DEEPDEMOS AI DEMO ARCHIVE",
      ),
      bootstrapVotesPromise,
    ]);
    bootstrapRequest = undefined;
    if (bootstrapDataset && request && !request.signal.aborted) {
      try {
        setArchiveDataset(bootstrapDataset);
      } catch (error) {
        console.warn("[archive] 外部启动数据集注入失败，保持当前数据。", error);
      }
    }
    const pendingVotes =
      bootstrapModelVotes ??
      (bootstrapDataset && !Array.isArray(bootstrapDataset)
        ? bootstrapDataset.modelVotes
        : undefined);
    if (pendingVotes && request && !request.signal.aborted) {
      try {
        setModelVotes(pendingVotes);
      } catch (error) {
        console.warn("[model-votes] 启动模型票数注入失败，保持当前榜单。", error);
      }
    }
    modelVotesPanel.preloadIcons();
    await document.fonts.load(
      "700 28px MiSans",
      `DEEPDEMOS ${records[selected]?.title ?? ""}`,
    );
    bindScene(scene);
    savePrefs();
    select(selected);
    if (reviewParams.get("scene") !== "detail") await scene.warmUpOverview();
    ready = true;
    if (entry) entry.ready();
    else completeStartup();
  } catch (error) {
    bootstrapRequest?.abort();
    bootstrapRequest = undefined;
    console.error(error);
    showStartupError(loading, error);
  }
}
function completeStartup() {
  if (started || !ready) return;
  started = true;
  const fade = motionActive("surfaceTransitions") ? 600 : 0;
  setMode(reviewParams.get("scene") === "detail" ? "detail" : "archive");
  // Place the grid in frame immediately and play the 4-stage overview entrance.
  scene?.revealImmediately();
  if (reviewParams.get("scene") !== "detail") scene?.playIntro();
  syncMobileChrome();
  if (mode === "archive" && !scene?.isIntroActive) {
    modelVotesPanel.startIntro(false);
  }
  syncCleanTitle(false);
  syncCleanCover(false);
  $("#stage").inert = false;
  syncPwaNotice();
  loading.classList.add("loaded");
  loading.inert = true;
  setTimeout(() => {
    const restoreFocus =
      loading.contains(document.activeElement) ||
      document.activeElement === document.body;
    loading.remove();
    if (restoreFocus) focusArchiveOverview();
  }, fade);
  frameStart = performance.now();
  frameCount = 0;
  lastRenderedAt = -Infinity;
  requestAnimationFrame(frame);
  if (reviewParams.get("scene") !== "detail") {
    setTimeout(() => prewarmDatasetProviders(), 3500);
  }
  // Do not compete with font downloads or the 3.2 s overview
  // intro animation. Full offline installation begins once settled.
  setTimeout(() => void initPwa(), 4500);
}
updateSelection();
const stopDataSync = subscribeArchiveData(syncArchiveData);
void start();
enableGamepad();
// Deterministic review controls: the running application, never a video surrogate.
const rhine = {
    archive: () => setMode("archive"),
    detail: () => openFile(),
    setDetailCardOpen: (open: boolean) => scene?.setDetailCardOpen(Boolean(open)),
    select: (i: number) => {
      if (!records.length || !Number.isFinite(i)) return;
      select(i);
    },
    replayIntro: () => {
      scene?.playIntro();
      syncMobileChrome();
    },
    slotLightGain: (gain: number) => scene?.setOverviewSlotLightGain(gain),
    setCardPhoto: (src: string | null, index?: number) => {
      if (!records.length) return;
      const target =
        index === undefined || !Number.isFinite(index)
          ? selected
          : Math.max(0, Math.min(records.length - 1, Math.floor(index)));
      const safeSrc = src === null ? null : sanitizeManualCover(src);
      if (src !== null && safeSrc === null) return;
      scene?.setCardPhoto(safeSrc, target);
      cardPhotoOverrides.set(target, safeSrc);
      syncCleanCover(motionActive("surfaceTransitions") && mode === "archive");
    },
    setCardStats: (
      stats: {
        sample?: string;
        downloads?: number;
        comments?: number;
      } | null,
      index?: number,
    ) => scene?.setCardStats(stats, index),
    setData: applyDatasetPayload,
    loadData: loadExternalDataset,
    updateRecord: updateArchiveRecord,
    setCoverResolver,
    getData: getArchiveDatasetSnapshot,
    setModelVotes,
    getModelVotes,
    setModelVotesOpen: (open: boolean) => modelVotesPanel.setOpen(Boolean(open)),
    sortByModel: (idOrName?: string | null) => {
      if (idOrName == null) return applyModelSort(null);
      const clean = String(idOrName).trim();
      if (!clean) return applyModelSort(null);
      const matched = getModelVotes().find(
        (item) => item.id === clean || item.name === clean,
      );
      return applyModelSort(
        matched
          ? { id: matched.id, name: matched.name, provider: matched.provider }
          : { id: clean, name: clean, provider: modelProvider(clean) },
      );
    },
    stats: () => ({
      ...scene?.getStats(),
      fps: Math.round(fps),
      mode,
      ready,
      startup: started ? "started" : (entry?.phase ?? "loading"),
      motion: { reduced: motionIsReduced(), preset: prefs.motionPreset },
      selected: records[selected]?.id ?? "",
      modelVotes: modelVotesPanel.stats(),
    }),
};
declare global {
  interface Window {
    rhine: typeof rhine;
  }
}
window.rhine = rhine;
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    document.removeEventListener("copy", onDocumentCopy);
    reducedMotionQuery?.removeEventListener?.("change", onSystemMotionChange);
    coverStateObserver.disconnect();
    clearMobileSheetCopyFeedback();
    stopDataSync();
    stopModelVotesSync();
    bootstrapRequest?.abort();
    datasetRequest?.abort();
    modalTransition?.dispose();
    mobileDockDissolve.dispose();
    mobileBackDissolve.dispose();
    mobileSheetBarDissolve.dispose();
    mobileSheetBodyDissolve.dispose();
    cleanTitle.finish();
    cleanCover.dispose();
    toast.dispose();
    modelVotesPanel.dispose();
  });
