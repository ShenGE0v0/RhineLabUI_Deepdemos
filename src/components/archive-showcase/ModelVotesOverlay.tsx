import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { GhostButton } from "@/components/ui";
import {
  MIST_HIDE_DURATION_MS,
  MIST_RETURN_DURATION_MS,
  applyMistEtchDissolve,
  bindEtchMask,
  clamp01,
  clearMistEtchStyles,
  easeMistReveal,
  easeOutQuad,
} from "@/mist-etch-dissolve";
import type { ModelProvider } from "@/model-provider";
import type { ModelVoteEntry } from "@/model-votes-data";
import {
  type IndicatorRect,
  ModelVotesActiveIndicator,
} from "@/model-votes-indicator";
import { EtchMaskDefs } from "./EtchMaskDefs";
import { useEtchMaskHandle } from "./shared";

export type ModelVotesPhase = "hidden" | "expanded" | "collapsed";

export interface ModelVotesStats {
  phase: ModelVotesPhase;
  expanded: boolean;
  count: number;
  activeSort: string | null;
}

export interface ModelVotesOverlayHandle {
  startIntro: (animated: boolean) => void;
  interruptIntro: () => void;
  setArchiveVisible: (visible: boolean, animated?: boolean) => void;
  setOpen: (open: boolean) => void;
  setPaused: (paused: boolean) => void;
  resize: () => void;
  finish: () => void;
  stats: () => ModelVotesStats;
}

export interface ModelVotesOverlayProps {
  entries: readonly ModelVoteEntry[];
  activeSortId: string | null;
  resolveProviderUrl: (provider: ModelProvider) => string;
  shouldAnimate: () => boolean;
  onSelectModel: (entry: ModelVoteEntry) => void;
}

const MAX_VISIBLE_MODELS = 6;
const BLOCK_FADE_FRACTION = 0.44;
const ICON_LEAD_FRACTION = 0.06;
const INTRO_DISSOLVE_DELAY_MS = 600;
const INTRO_DISSOLVE_DURATION_MS = 1200;
const AUTO_COLLAPSE_MS = 6500;
const LEAVE_COLLAPSE_MS = 2800;
const HOVER_OPEN_DELAY_MS = 180;

type DissolveMode = "none" | "reveal" | "hide";

function shuffleBlockDelays(
  count: number,
  previousFirstIndex: number,
): { delays: number[]; firstIndex: number } {
  const safeCount = Math.max(1, count);
  const order = Array.from({ length: safeCount }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (order.length > 1 && order[0] === previousFirstIndex) {
    [order[0], order[1]] = [order[1], order[0]];
  }
  const maxDelay = 1 - BLOCK_FADE_FRACTION;
  const delays = new Array<number>(safeCount);
  order.forEach((blockIndex, slot) => {
    delays[blockIndex] = safeCount > 1 ? (slot / (safeCount - 1)) * maxDelay : 0;
  });
  return { delays, firstIndex: order[0] };
}

function offsetWithinContainer(
  el: HTMLElement,
  container: HTMLElement,
): { x: number; y: number } {
  let x = 0;
  let y = 0;
  let cur: HTMLElement | null = el;
  while (cur && cur !== container) {
    x += cur.offsetLeft;
    y += cur.offsetTop;
    cur = cur.offsetParent as HTMLElement | null;
  }
  return { x, y };
}

export const ModelVotesOverlay = forwardRef<
  ModelVotesOverlayHandle,
  ModelVotesOverlayProps
>(function ModelVotesOverlay(
  { entries: rawEntries, activeSortId, resolveProviderUrl, shouldAnimate, onSelectModel },
  ref,
) {
  const uid = useId().replace(/:/g, "");
  const entries = useMemo(
    () => rawEntries.slice(0, MAX_VISIBLE_MODELS).map((e) => ({ ...e })),
    [rawEntries],
  );

  const rootRef = useRef<HTMLElement | null>(null);
  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const layoutRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLButtonElement | null>(null);
  const barMetaRef = useRef<HTMLSpanElement | null>(null);
  const stackAnchorRef = useRef<HTMLSpanElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const flyersLayerRef = useRef<HTMLDivElement | null>(null);
  const activeBarRef = useRef<HTMLSpanElement | null>(null);

  const rowButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const iconSlotRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const infoRefs = useRef<(HTMLDivElement | null)[]>([]);
  const flyerRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const flyerInnerRefs = useRef<(HTMLSpanElement | null)[]>([]);

  const headerMask = useEtchMaskHandle(`model-votes-bar-mask-${uid}`, 10, 4, 31);
  const iconMask0 = useEtchMaskHandle(`model-votes-icon-mask-${uid}-0`, 5, 5, 101);
  const iconMask1 = useEtchMaskHandle(`model-votes-icon-mask-${uid}-1`, 5, 5, 118);
  const iconMask2 = useEtchMaskHandle(`model-votes-icon-mask-${uid}-2`, 5, 5, 135);
  const iconMask3 = useEtchMaskHandle(`model-votes-icon-mask-${uid}-3`, 5, 5, 152);
  const iconMask4 = useEtchMaskHandle(`model-votes-icon-mask-${uid}-4`, 5, 5, 169);
  const iconMask5 = useEtchMaskHandle(`model-votes-icon-mask-${uid}-5`, 5, 5, 186);
  const infoMask0 = useEtchMaskHandle(`model-votes-info-mask-${uid}-0`, 10, 5, 211);
  const infoMask1 = useEtchMaskHandle(`model-votes-info-mask-${uid}-1`, 10, 5, 234);
  const infoMask2 = useEtchMaskHandle(`model-votes-info-mask-${uid}-2`, 10, 5, 257);
  const infoMask3 = useEtchMaskHandle(`model-votes-info-mask-${uid}-3`, 10, 5, 280);
  const infoMask4 = useEtchMaskHandle(`model-votes-info-mask-${uid}-4`, 10, 5, 303);
  const infoMask5 = useEtchMaskHandle(`model-votes-info-mask-${uid}-5`, 10, 5, 326);

  const iconMasks = useMemo(
    () => [iconMask0, iconMask1, iconMask2, iconMask3, iconMask4, iconMask5],
    [iconMask0, iconMask1, iconMask2, iconMask3, iconMask4, iconMask5],
  );
  const infoMasks = useMemo(
    () => [infoMask0, infoMask1, infoMask2, infoMask3, infoMask4, infoMask5],
    [infoMask0, infoMask1, infoMask2, infoMask3, infoMask4, infoMask5],
  );
  const allMasks = useMemo(
    () => [headerMask, ...iconMasks, ...infoMasks],
    [headerMask, iconMasks, infoMasks],
  );

  const activeIndicatorRef = useRef<ModelVotesActiveIndicator | null>(null);
  const prewarmedImagesRef = useRef(new Map<ModelProvider, HTMLImageElement>());
  const blockDelaysRef = useRef(new Float32Array(MAX_VISIBLE_MODELS));

  const [phase, setPhaseState] = useState<ModelVotesPhase>("hidden");
  const [hoveredIndex, setHoveredIndexState] = useState(-1);

  const entriesRef = useRef(entries);
  entriesRef.current = entries;
  const activeIdRef = useRef<string | null>(activeSortId);
  activeIdRef.current = activeSortId;
  const shouldAnimateRef = useRef(shouldAnimate);
  shouldAnimateRef.current = shouldAnimate;
  const resolveProviderUrlRef = useRef(resolveProviderUrl);
  resolveProviderUrlRef.current = resolveProviderUrl;

  const phaseRef = useRef<ModelVotesPhase>("hidden");
  const visibleInArchiveRef = useRef(true);
  const activatedRef = useRef(false);
  const hoveredIndexRef = useRef(-1);
  const lastPointerXRef = useRef(-1);
  const lastPointerYRef = useRef(-1);
  const pointerInsideRef = useRef(false);
  const externalPausedRef = useRef(false);
  const lastFirstBlockRef = useRef(-1);
  const dissolveModeRef = useRef<DissolveMode>("none");
  const dissolveDurationRef = useRef(INTRO_DISSOLVE_DURATION_MS);
  const dissolveOnCompleteRef = useRef<(() => void) | null>(null);
  const dissolveStartRef = useRef(0);
  const rafRef = useRef(0);
  const maskActiveRef = useRef(false);
  const introDelayTimerRef = useRef(0);
  const collapseTimerRef = useRef(0);
  const hoverOpenTimerRef = useRef(0);
  const remainingCollapseMsRef = useRef(AUTO_COLLAPSE_MS);
  const collapseStartedAtRef = useRef(0);
  const disposedRef = useRef(false);

  const clearIntroTimers = useCallback(() => {
    if (introDelayTimerRef.current) {
      window.clearTimeout(introDelayTimerRef.current);
      introDelayTimerRef.current = 0;
    }
  }, []);

  const clearCollapseTimer = useCallback(() => {
    if (collapseTimerRef.current) {
      window.clearTimeout(collapseTimerRef.current);
      collapseTimerRef.current = 0;
    }
  }, []);

  const clearHoverOpenTimer = useCallback(() => {
    if (hoverOpenTimerRef.current) {
      window.clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = 0;
    }
  }, []);

  const clearAllTimers = useCallback(() => {
    clearIntroTimers();
    clearCollapseTimer();
    clearHoverOpenTimer();
  }, [clearCollapseTimer, clearHoverOpenTimer, clearIntroTimers]);

  const clearDissolveTargets = useCallback(() => {
    clearMistEtchStyles(barMetaRef.current ?? undefined);
    for (const info of infoRefs.current) {
      clearMistEtchStyles(info ?? undefined);
    }
    for (const inner of flyerInnerRefs.current) {
      clearMistEtchStyles(inner ?? undefined);
    }
  }, []);

  const stopDissolve = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    maskActiveRef.current = false;
    dissolveModeRef.current = "none";
    dissolveOnCompleteRef.current = null;
    if (rootRef.current) {
      rootRef.current.dataset.dissolving = "false";
      rootRef.current.dataset.hiding = "false";
    }
    clearDissolveTargets();
  }, [clearDissolveTargets]);

  const shouldAnimateIndicator = useCallback(() => {
    if (!shouldAnimateRef.current()) return false;
    const root = rootRef.current;
    return !root || root.closest(".reduce-motion, .reduce-surfaces") === null;
  }, []);

  const readStackStep = useCallback(() => {
    const root = rootRef.current;
    if (!root) return 38;
    const raw = getComputedStyle(root).getPropertyValue("--stack-step").trim();
    const parsed = parseFloat(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 38;
  }, []);

  const readFlyerSize = useCallback(() => {
    const root = rootRef.current;
    if (!root) return 32;
    const raw = getComputedStyle(root).getPropertyValue("--flyer-size").trim();
    const parsed = parseFloat(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 32;
  }, []);

  const syncFlyerPositions = useCallback(
    (instant = false) => {
      const stageWrap = stageWrapRef.current;
      const anchorEl = stackAnchorRef.current;
      const flyersLayer = flyersLayerRef.current;
      const count = entriesRef.current.length;
      if (disposedRef.current || !stageWrap || !anchorEl || !flyersLayer || count === 0) {
        return;
      }

      const expanded = phaseRef.current === "expanded";
      if (instant) {
        for (let i = 0; i < count; i++) {
          const flyer = flyerRefs.current[i];
          if (flyer) flyer.style.transition = "none";
        }
      }

      if (expanded) {
        for (let i = 0; i < count; i++) {
          const slot = iconSlotRefs.current[i];
          const flyer = flyerRefs.current[i];
          if (!slot || !flyer) continue;
          const pos = offsetWithinContainer(slot, stageWrap);
          flyer.style.transform = `translate3d(${Math.round(pos.x)}px, ${Math.round(pos.y)}px, 0)`;
        }
      } else {
        const anchor = offsetWithinContainer(anchorEl, stageWrap);
        const step = readStackStep();
        for (let i = 0; i < count; i++) {
          const flyer = flyerRefs.current[i];
          if (!flyer) continue;
          const x = Math.round(anchor.x + i * step);
          const y = Math.round(anchor.y);
          flyer.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        }
      }

      if (instant) {
        void flyersLayer.offsetWidth;
        for (let i = 0; i < count; i++) {
          const flyer = flyerRefs.current[i];
          if (flyer) flyer.style.removeProperty("transition");
        }
      }
    },
    [readStackStep],
  );

  const measureActiveBarRect = useCallback((): IndicatorRect | null => {
    const stageWrap = stageWrapRef.current;
    if (
      disposedRef.current ||
      !stageWrap ||
      !visibleInArchiveRef.current ||
      phaseRef.current !== "expanded" ||
      activeIdRef.current === null
    ) {
      return null;
    }
    const idx = entriesRef.current.findIndex(
      (item) => item.id === activeIdRef.current,
    );
    if (idx < 0) return null;
    const row = rowButtonRefs.current[idx];
    if (!row) return null;
    const pos = offsetWithinContainer(row, stageWrap);
    const height =
      row.offsetHeight > 0 ? Math.max(14, Math.round(row.offsetHeight - 14)) : 20;
    const y = pos.y + (row.offsetHeight > 0 ? row.offsetHeight / 2 : 17);
    return { x: Math.round(pos.x) + 1.25, y, height };
  }, []);

  const measureCollapsedDotRect = useCallback((): IndicatorRect | null => {
    const stageWrap = stageWrapRef.current;
    const anchorEl = stackAnchorRef.current;
    if (
      disposedRef.current ||
      !stageWrap ||
      !anchorEl ||
      !visibleInArchiveRef.current ||
      activeIdRef.current === null
    ) {
      return null;
    }
    const idx = entriesRef.current.findIndex(
      (item) => item.id === activeIdRef.current,
    );
    if (idx < 0) return null;
    const anchor = offsetWithinContainer(anchorEl, stageWrap);
    const step = readStackStep();
    const flyerSize = readFlyerSize();
    return {
      x: Math.round(anchor.x + idx * step) + flyerSize / 2,
      y: Math.round(anchor.y) + flyerSize + 5,
      height: 2.5,
    };
  }, [readFlyerSize, readStackStep]);

  const releaseFocusBeforeInert = useCallback(() => {
    const root = rootRef.current;
    if (!root || typeof document === "undefined") return;
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !root.contains(active)) return;
    const stage = root.closest<HTMLElement>("#stage");
    const hasModal = Boolean(stage?.querySelector(".terminal-modal"));
    const threeScene = stage?.querySelector<HTMLElement>("#three-scene");
    if (!hasModal && threeScene) {
      threeScene.focus({ preventScroll: true });
    } else {
      active.blur();
    }
  }, []);

  const syncIndicatorAfterReveal = useCallback(
    (animated: boolean) => {
      const indicator = activeIndicatorRef.current;
      if (
        !indicator ||
        disposedRef.current ||
        !visibleInArchiveRef.current ||
        activeIdRef.current === null
      ) {
        return;
      }
      const activeIdx = entriesRef.current.findIndex(
        (item) => item.id === activeIdRef.current,
      );
      if (activeIdx < 0) {
        indicator.snapHidden();
        return;
      }
      if (phaseRef.current === "collapsed") {
        const collapsedRect = measureCollapsedDotRect();
        if (collapsedRect) {
          indicator.dockToCollapsed(collapsedRect, activeIdx * 24, animated);
        } else {
          indicator.snapHidden();
        }
        return;
      }
      if (phaseRef.current === "expanded") {
        const barRect = measureActiveBarRect();
        if (barRect) {
          indicator.activate(barRect, animated);
        } else {
          indicator.snapHidden();
        }
      }
    },
    [measureActiveBarRect, measureCollapsedDotRect],
  );

  const setHoveredIndex = useCallback((index: number) => {
    const count = entriesRef.current.length;
    const next =
      disposedRef.current ||
      !visibleInArchiveRef.current ||
      phaseRef.current !== "expanded" ||
      index < 0 ||
      index >= count
        ? -1
        : index;
    if (next === hoveredIndexRef.current) return;
    hoveredIndexRef.current = next;
    setHoveredIndexState(next);
    if (rootRef.current) {
      rootRef.current.dataset.rowHovered = next >= 0 ? "true" : "false";
    }
  }, []);

  const setCountdownState = useCallback(
    (state: "running" | "paused" | "idle") => {
      if (rootRef.current) rootRef.current.dataset.countdown = state;
    },
    [],
  );

  const isHoldingOpen = useCallback(() => {
    const focused = document.activeElement;
    return (
      pointerInsideRef.current ||
      externalPausedRef.current ||
      Boolean(
        focused?.matches(":focus-visible") && layoutRef.current?.contains(focused),
      )
    );
  }, []);

  const setPhaseRef = useRef<(next: ModelVotesPhase, instant?: boolean) => void>(
    () => {},
  );

  const scheduleAutoCollapse = useCallback(
    (delayMs: number) => {
      clearCollapseTimer();
      remainingCollapseMsRef.current = Math.max(400, delayMs);
      if (phaseRef.current !== "expanded" || disposedRef.current) return;

      if (isHoldingOpen()) {
        setCountdownState("paused");
        return;
      }

      collapseStartedAtRef.current = performance.now();
      setCountdownState("running");
      collapseTimerRef.current = window.setTimeout(() => {
        collapseTimerRef.current = 0;
        if (disposedRef.current || phaseRef.current !== "expanded") return;
        if (isHoldingOpen()) {
          setCountdownState("paused");
          return;
        }
        setPhaseRef.current("collapsed");
      }, remainingCollapseMsRef.current);
    },
    [clearCollapseTimer, isHoldingOpen, setCountdownState],
  );

  const pauseCountdown = useCallback(() => {
    if (phaseRef.current !== "expanded") return;
    if (collapseTimerRef.current) {
      const elapsed = performance.now() - collapseStartedAtRef.current;
      remainingCollapseMsRef.current = Math.max(
        600,
        remainingCollapseMsRef.current - elapsed,
      );
      clearCollapseTimer();
    }
    setCountdownState("paused");
  }, [clearCollapseTimer, setCountdownState]);

  const resumeCountdown = useCallback(
    (minRemainingMs = LEAVE_COLLAPSE_MS) => {
      if (phaseRef.current !== "expanded" || isHoldingOpen()) return;
      const targetMs = Math.max(
        minRemainingMs,
        Math.min(AUTO_COLLAPSE_MS, remainingCollapseMsRef.current),
      );
      scheduleAutoCollapse(targetMs);
    },
    [isHoldingOpen, scheduleAutoCollapse],
  );

  const setPhase = useCallback(
    (next: ModelVotesPhase, instantFlyers = false) => {
      const root = rootRef.current;
      const indicator = activeIndicatorRef.current;
      if (!entriesRef.current.length) next = "hidden";
      phaseRef.current = next;
      setPhaseState(next);
      if (!root || !indicator) return;

      root.dataset.phase = next;
      const isHidden = next === "hidden" || !visibleInArchiveRef.current;
      const expanded = next === "expanded";
      if (isHidden) {
        pointerInsideRef.current = false;
        releaseFocusBeforeInert();
      } else if (!expanded && typeof document !== "undefined") {
        const activeEl = document.activeElement;
        if (
          activeEl instanceof HTMLElement &&
          listRef.current?.contains(activeEl)
        ) {
          if (!externalPausedRef.current) {
            barRef.current?.focus({ preventScroll: true });
          }
          if (listRef.current?.contains(document.activeElement)) {
            releaseFocusBeforeInert();
          }
        }
      }
      root.hidden = isHidden;
      root.inert = isHidden || externalPausedRef.current;

      if (!expanded) {
        setHoveredIndex(-1);
        clearCollapseTimer();
        remainingCollapseMsRef.current = AUTO_COLLAPSE_MS;
        setCountdownState("idle");
      }
      if (isHidden) {
        root.style.setProperty("--collapse-lift-delay", "0ms");
        indicator.snapHidden();
        return;
      }

      const animateIndicator = !instantFlyers && shouldAnimateIndicator();
      if (next === "collapsed") {
        const collapsedRect = measureCollapsedDotRect();
        const activeIdx =
          activeIdRef.current !== null
            ? entriesRef.current.findIndex(
                (item) => item.id === activeIdRef.current,
              )
            : -1;
        if (collapsedRect && activeIdx >= 0) {
          const liftDelay = indicator.dockToCollapsed(
            collapsedRect,
            activeIdx * 24,
            animateIndicator,
          );
          root.style.setProperty("--collapse-lift-delay", `${liftDelay}ms`);
        } else {
          root.style.setProperty("--collapse-lift-delay", "0ms");
          indicator.retract(animateIndicator, "collapse");
        }
        syncFlyerPositions(instantFlyers);
        return;
      }

      root.style.setProperty("--collapse-lift-delay", "0ms");
      syncFlyerPositions(instantFlyers);
      if (activeIdRef.current !== null) {
        const barRect = measureActiveBarRect();
        const activeIdx = entriesRef.current.findIndex(
          (item) => item.id === activeIdRef.current,
        );
        if (barRect && activeIdx >= 0) {
          const state = indicator.getState();
          if (state === "docked" || state === "docking") {
            indicator.undockToExpanded(
              barRect,
              activeIdx * 24,
              animateIndicator,
            );
          } else {
            indicator.activate(barRect, animateIndicator);
          }
        } else {
          indicator.retract(animateIndicator, "deactivate");
        }
      }
    },
    [
      clearCollapseTimer,
      measureActiveBarRect,
      measureCollapsedDotRect,
      releaseFocusBeforeInert,
      setCountdownState,
      setHoveredIndex,
      shouldAnimateIndicator,
      syncFlyerPositions,
    ],
  );
  setPhaseRef.current = setPhase;

  const applyDissolveProgress = useCallback(
    (progress: number) => {
      const hiding = dissolveModeRef.current === "hide";
      const headerStart = hiding ? 1 - BLOCK_FADE_FRACTION : 0;
      const headerT = clamp01((progress - headerStart) / BLOCK_FADE_FRACTION);
      applyMistEtchDissolve(
        barMetaRef.current ?? undefined,
        headerMask.getHandle(),
        headerT,
        hiding,
        "text",
      );

      const activeCount = Math.min(
        MAX_VISIBLE_MODELS,
        entriesRef.current.length,
      );
      const includeInfo = phaseRef.current === "expanded";
      for (let i = 0; i < activeCount; i++) {
        const delay = blockDelaysRef.current[i];
        const iconDelay = hiding
          ? delay
          : Math.max(0, delay - ICON_LEAD_FRACTION);
        const localIconT = clamp01(
          (progress - iconDelay) / BLOCK_FADE_FRACTION,
        );
        applyMistEtchDissolve(
          flyerInnerRefs.current[i] ?? undefined,
          iconMasks[i].getHandle(),
          localIconT,
          hiding,
          "icon",
        );

        const infoEl = infoRefs.current[i];
        if (includeInfo && infoEl) {
          const infoDelay = hiding ? Math.max(0, delay - 0.03) : delay;
          const localInfoT = clamp01(
            (progress - infoDelay) / BLOCK_FADE_FRACTION,
          );
          applyMistEtchDissolve(
            infoEl,
            infoMasks[i].getHandle(),
            localInfoT,
            hiding,
            "text",
          );
        }
      }
    },
    [headerMask, iconMasks, infoMasks],
  );

  const stepDissolve = useCallback(
    (now: number) => {
      rafRef.current = 0;
      if (disposedRef.current || !maskActiveRef.current) return;

      const raw = clamp01(
        (now - dissolveStartRef.current) / dissolveDurationRef.current,
      );
      const eased =
        dissolveModeRef.current === "hide"
          ? easeOutQuad(raw)
          : easeMistReveal(raw);
      applyDissolveProgress(eased);
      if (raw < 1) {
        rafRef.current = requestAnimationFrame(stepDissolve);
        return;
      }
      const onComplete = dissolveOnCompleteRef.current;
      stopDissolve();
      onComplete?.();
    },
    [applyDissolveProgress, stopDissolve],
  );

  const startDissolve = useCallback(
    (
      mode: Exclude<DissolveMode, "none">,
      durationMs: number,
      onComplete?: () => void,
    ) => {
      stopDissolve();
      if (typeof document !== "undefined" && document.hidden) {
        onComplete?.();
        return;
      }
      dissolveModeRef.current = mode;
      dissolveDurationRef.current = Math.max(1, durationMs);
      dissolveOnCompleteRef.current = onComplete ?? null;
      if (rootRef.current) {
        rootRef.current.dataset.dissolving = "true";
        rootRef.current.dataset.hiding = mode === "hide" ? "true" : "false";
      }

      const activeCount = Math.min(
        MAX_VISIBLE_MODELS,
        Math.max(1, entriesRef.current.length),
      );
      const { delays, firstIndex } = shuffleBlockDelays(
        activeCount,
        lastFirstBlockRef.current,
      );
      lastFirstBlockRef.current = firstIndex;
      for (let i = 0; i < activeCount; i++) {
        blockDelaysRef.current[i] = delays[i];
      }

      const hiding = mode === "hide";
      bindEtchMask(barMetaRef.current ?? undefined, headerMask.getHandle(), hiding);
      const includeInfo = phaseRef.current === "expanded";
      for (let i = 0; i < activeCount; i++) {
        bindEtchMask(
          flyerInnerRefs.current[i] ?? undefined,
          iconMasks[i].getHandle(),
          hiding,
        );
        if (includeInfo) {
          bindEtchMask(
            infoRefs.current[i] ?? undefined,
            infoMasks[i].getHandle(),
            hiding,
          );
        }
      }

      applyDissolveProgress(0);
      maskActiveRef.current = true;
      dissolveStartRef.current = performance.now();
      rafRef.current = requestAnimationFrame(stepDissolve);
    },
    [
      applyDissolveProgress,
      headerMask,
      iconMasks,
      infoMasks,
      stepDissolve,
      stopDissolve,
    ],
  );

  const isPhoneLandscape = useCallback(() => {
    const stage = rootRef.current?.closest<HTMLElement>("#stage");
    return (
      stage?.dataset.layout === "phone" &&
      stage?.dataset.orientation === "landscape"
    );
  }, []);

  const beginIntroDissolve = useCallback(
    (startCollapsed: boolean) => {
      if (disposedRef.current || !visibleInArchiveRef.current) return;
      setPhase(startCollapsed ? "collapsed" : "expanded", true);
      if (
        !shouldAnimateIndicator() ||
        (typeof document !== "undefined" && document.hidden)
      ) {
        syncIndicatorAfterReveal(false);
        if (!startCollapsed) {
          scheduleAutoCollapse(AUTO_COLLAPSE_MS);
        }
        return;
      }
      if (activeIdRef.current !== null) {
        activeIndicatorRef.current?.snapHidden();
      }
      startDissolve("reveal", INTRO_DISSOLVE_DURATION_MS, () => {
        syncIndicatorAfterReveal(shouldAnimateIndicator());
      });
      if (!startCollapsed) {
        scheduleAutoCollapse(INTRO_DISSOLVE_DURATION_MS + AUTO_COLLAPSE_MS);
      }
    },
    [
      scheduleAutoCollapse,
      setPhase,
      shouldAnimateIndicator,
      startDissolve,
      syncIndicatorAfterReveal,
    ],
  );

  const preloadIcons = useCallback(() => {
    for (const entry of entriesRef.current) {
      if (
        !entry.provider ||
        prewarmedImagesRef.current.has(entry.provider)
      ) {
        continue;
      }
      const img = new Image();
      img.decoding = "async";
      img.src = resolveProviderUrlRef.current(entry.provider);
      prewarmedImagesRef.current.set(entry.provider, img);
    }
  }, []);

  const startIntro = useCallback(
    (animated: boolean) => {
      if (disposedRef.current) return;
      activatedRef.current = true;
      if (!visibleInArchiveRef.current || !entriesRef.current.length) return;
      clearAllTimers();
      stopDissolve();
      preloadIcons();
      const startCollapsed = isPhoneLandscape();

      if (!animated || (typeof document !== "undefined" && document.hidden)) {
        setPhase(startCollapsed ? "collapsed" : "expanded", true);
        if (!startCollapsed) {
          scheduleAutoCollapse(AUTO_COLLAPSE_MS);
        }
        return;
      }

      setPhase("hidden", true);
      introDelayTimerRef.current = window.setTimeout(() => {
        introDelayTimerRef.current = 0;
        if (disposedRef.current || !visibleInArchiveRef.current) return;
        beginIntroDissolve(isPhoneLandscape());
      }, INTRO_DISSOLVE_DELAY_MS);
    },
    [
      beginIntroDissolve,
      clearAllTimers,
      isPhoneLandscape,
      preloadIcons,
      scheduleAutoCollapse,
      setPhase,
      stopDissolve,
    ],
  );

  const interruptIntro = useCallback(() => {
    if (disposedRef.current || !entriesRef.current.length) return;
    if (phaseRef.current === "hidden") {
      clearIntroTimers();
      stopDissolve();
      if (visibleInArchiveRef.current) {
        setPhase("collapsed", true);
      }
      return;
    }
    if (maskActiveRef.current && dissolveModeRef.current === "reveal") {
      stopDissolve();
      syncIndicatorAfterReveal(false);
    }
  }, [clearIntroTimers, setPhase, stopDissolve, syncIndicatorAfterReveal]);

  const setArchiveVisible = useCallback(
    (visible: boolean, animated = false) => {
      if (disposedRef.current) return;
      activatedRef.current = true;
      if (visible === visibleInArchiveRef.current) return;
      visibleInArchiveRef.current = visible;
      clearAllTimers();
      if (!entriesRef.current.length) {
        stopDissolve();
        setPhase("hidden", true);
        return;
      }

      if (!visible) {
        pointerInsideRef.current = false;
        clearCollapseTimer();
        setCountdownState("idle");

        const hiddenNow =
          typeof document !== "undefined" && document.hidden;
        if (phaseRef.current === "hidden" || !animated || hiddenNow) {
          stopDissolve();
          releaseFocusBeforeInert();
          setPhase("hidden", true);
          return;
        }

        releaseFocusBeforeInert();
        if (rootRef.current) {
          rootRef.current.hidden = false;
          rootRef.current.inert = true;
        }
        activeIndicatorRef.current?.retract(
          shouldAnimateIndicator(),
          "collapse",
        );
        startDissolve("hide", MIST_HIDE_DURATION_MS, () => {
          if (!visibleInArchiveRef.current) {
            setPhase("hidden", true);
          }
        });
        return;
      }

      stopDissolve();
      setPhase("collapsed", true);
      if (animated && !(typeof document !== "undefined" && document.hidden)) {
        if (activeIdRef.current !== null) {
          activeIndicatorRef.current?.snapHidden();
        }
        startDissolve("reveal", MIST_RETURN_DURATION_MS, () => {
          syncIndicatorAfterReveal(shouldAnimateIndicator());
        });
      }
    },
    [
      clearAllTimers,
      clearCollapseTimer,
      releaseFocusBeforeInert,
      setCountdownState,
      setPhase,
      shouldAnimateIndicator,
      startDissolve,
      stopDissolve,
      syncIndicatorAfterReveal,
    ],
  );

  const setOpen = useCallback(
    (open: boolean) => {
      if (
        disposedRef.current ||
        !visibleInArchiveRef.current ||
        !entriesRef.current.length
      ) {
        return;
      }
      activatedRef.current = true;
      clearIntroTimers();
      clearHoverOpenTimer();
      if (!open && phaseRef.current === "collapsed") return;
      if (open && phaseRef.current === "expanded") {
        scheduleAutoCollapse(AUTO_COLLAPSE_MS);
        return;
      }
      stopDissolve();
      const wasHidden = phaseRef.current === "hidden";
      if (open) {
        if (wasHidden) setPhase("collapsed", true);
        setPhase("expanded", false);
        scheduleAutoCollapse(AUTO_COLLAPSE_MS);
      } else {
        setPhase("collapsed", wasHidden);
      }
    },
    [
      clearHoverOpenTimer,
      clearIntroTimers,
      scheduleAutoCollapse,
      setPhase,
      stopDissolve,
    ],
  );

  const setPaused = useCallback(
    (paused: boolean) => {
      if (disposedRef.current || externalPausedRef.current === paused) return;
      externalPausedRef.current = paused;
      if (paused) {
        pointerInsideRef.current = false;
        clearHoverOpenTimer();
      }
      if (rootRef.current) {
        rootRef.current.inert =
          phaseRef.current === "hidden" ||
          !visibleInArchiveRef.current ||
          externalPausedRef.current;
      }
      if (phaseRef.current !== "expanded") return;
      if (paused) pauseCountdown();
      else resumeCountdown(LEAVE_COLLAPSE_MS);
    },
    [clearHoverOpenTimer, pauseCountdown, resumeCountdown],
  );

  const resize = useCallback(() => {
    if (
      disposedRef.current ||
      phaseRef.current === "hidden" ||
      (!visibleInArchiveRef.current && !maskActiveRef.current)
    ) {
      return;
    }
    syncFlyerPositions(true);
    activeIndicatorRef.current?.reposition(
      phaseRef.current === "collapsed"
        ? measureCollapsedDotRect()
        : measureActiveBarRect(),
    );
  }, [measureActiveBarRect, measureCollapsedDotRect, syncFlyerPositions]);

  const finish = useCallback(() => {
    if (disposedRef.current || !entriesRef.current.length) return;
    if (maskActiveRef.current) {
      const mode = dissolveModeRef.current;
      stopDissolve();
      if (mode === "hide" && !visibleInArchiveRef.current) {
        setPhase("hidden", true);
      } else if (mode === "reveal" && visibleInArchiveRef.current) {
        syncIndicatorAfterReveal(false);
      }
    }
    if (introDelayTimerRef.current) {
      clearIntroTimers();
      if (visibleInArchiveRef.current) {
        const startCollapsed = isPhoneLandscape();
        setPhase(startCollapsed ? "collapsed" : "expanded", true);
        if (!startCollapsed) {
          scheduleAutoCollapse(AUTO_COLLAPSE_MS);
        }
      }
    }
    activeIndicatorRef.current?.finish();
  }, [
    clearIntroTimers,
    isPhoneLandscape,
    scheduleAutoCollapse,
    setPhase,
    stopDissolve,
    syncIndicatorAfterReveal,
  ]);

  useImperativeHandle(
    ref,
    () => ({
      startIntro,
      interruptIntro,
      setArchiveVisible,
      setOpen,
      setPaused,
      resize,
      finish,
      stats: () => ({
        phase: phaseRef.current,
        expanded: phaseRef.current === "expanded",
        count: entriesRef.current.length,
        activeSort: activeIdRef.current,
      }),
    }),
    [
      finish,
      interruptIntro,
      resize,
      setArchiveVisible,
      setOpen,
      setPaused,
      startIntro,
    ],
  );

  useEffect(() => {
    const activeBarEl = activeBarRef.current;
    if (!activeBarEl) return;
    disposedRef.current = false;
    const indicator = new ModelVotesActiveIndicator({ el: activeBarEl });
    activeIndicatorRef.current = indicator;
    const prewarmed = prewarmedImagesRef.current;
    return () => {
      disposedRef.current = true;
      hoveredIndexRef.current = -1;
      clearAllTimers();
      stopDissolve();
      indicator.dispose();
      activeIndicatorRef.current = null;
      prewarmed.clear();
    };
  }, [clearAllTimers, stopDissolve]);

  const prevCountRef = useRef(0);
  useEffect(() => {
    const wasEmpty = prevCountRef.current === 0;
    const count = entries.length;
    prevCountRef.current = count;
    if (maskActiveRef.current) {
      stopDissolve();
      if (!visibleInArchiveRef.current) {
        setPhase("hidden", true);
      }
    }
    preloadIcons();
    setHoveredIndex(-1);

    if (!count) {
      releaseFocusBeforeInert();
      clearAllTimers();
      stopDissolve();
      activeIndicatorRef.current?.snapHidden();
      setPhase("hidden", true);
      return;
    }

    if (wasEmpty && visibleInArchiveRef.current && activatedRef.current) {
      startIntro(shouldAnimateIndicator());
    }

    if (phaseRef.current !== "hidden" && visibleInArchiveRef.current) {
      syncFlyerPositions(true);
      const rect =
        phaseRef.current === "collapsed"
          ? measureCollapsedDotRect()
          : measureActiveBarRect();
      if (rect) activeIndicatorRef.current?.reposition(rect);
      else activeIndicatorRef.current?.snapHidden();
    }
  }, [
    entries,
    clearAllTimers,
    measureActiveBarRect,
    measureCollapsedDotRect,
    preloadIcons,
    releaseFocusBeforeInert,
    setHoveredIndex,
    setPhase,
    shouldAnimateIndicator,
    startIntro,
    stopDissolve,
    syncFlyerPositions,
  ]);

  const prevSortIdRef = useRef<string | null>(null);
  useEffect(() => {
    const prevId = prevSortIdRef.current;
    prevSortIdRef.current = activeSortId;
    const indicator = activeIndicatorRef.current;
    if (!indicator) return;
    const animated = shouldAnimateIndicator();

    if (activeSortId !== null) {
      if (phaseRef.current === "collapsed") {
        const collapsedRect = measureCollapsedDotRect();
        if (!collapsedRect) {
          indicator.retract(animated, "deactivate");
          return;
        }
        if (prevId !== activeSortId || indicator.getState() !== "docked") {
          const idx = entries.findIndex((item) => item.id === activeSortId);
          indicator.dockToCollapsed(
            collapsedRect,
            Math.max(0, idx) * 24,
            animated,
          );
        }
        return;
      }
      const rect = measureActiveBarRect();
      if (!rect) {
        indicator.retract(animated, "deactivate");
        return;
      }
      const state = indicator.getState();
      if (
        prevId !== activeSortId ||
        state === "hidden" ||
        state === "retracting" ||
        state === "dot" ||
        state === "docked" ||
        state === "docking"
      ) {
        indicator.activate(rect, animated);
      } else {
        indicator.reposition(rect);
      }
    } else if (prevId !== null) {
      indicator.retract(animated, "deactivate");
    }
  }, [
    activeSortId,
    entries,
    measureActiveBarRect,
    measureCollapsedDotRect,
    shouldAnimateIndicator,
  ]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (root.dataset.phase === undefined) {
      root.dataset.phase = "hidden";
      root.hidden = true;
    }
    if (root.dataset.dissolving === undefined) root.dataset.dissolving = "false";
    if (root.dataset.hiding === undefined) root.dataset.hiding = "false";
    if (root.dataset.countdown === undefined) root.dataset.countdown = "idle";
    if (root.dataset.rowHovered === undefined) root.dataset.rowHovered = "false";
  }, []);

  const expanded = phase === "expanded";
  const count = entries.length;

  return (
    <aside
      id="model-votes-panel"
      ref={rootRef}
      className="model-votes"
      aria-label="模型票数排行"
      style={{ "--stack-count": String(Math.max(1, count)) } as CSSProperties}
    >
      <EtchMaskDefs masks={allMasks} />
      <div ref={stageWrapRef} className="model-votes-stage">
        <div
          ref={layoutRef}
          className="model-votes-layout"
          onPointerEnter={(e) => {
            if (
              disposedRef.current ||
              !visibleInArchiveRef.current ||
              e.pointerType !== "mouse"
            ) {
              return;
            }
            pointerInsideRef.current = true;
            lastPointerXRef.current = e.clientX;
            lastPointerYRef.current = e.clientY;
            if (phaseRef.current === "expanded") {
              pauseCountdown();
              activeIndicatorRef.current?.noteActivity(
                measureActiveBarRect(),
                shouldAnimateIndicator(),
              );
              return;
            }
            if (
              phaseRef.current === "collapsed" &&
              !hoverOpenTimerRef.current
            ) {
              hoverOpenTimerRef.current = window.setTimeout(() => {
                hoverOpenTimerRef.current = 0;
                if (
                  !disposedRef.current &&
                  visibleInArchiveRef.current &&
                  pointerInsideRef.current &&
                  phaseRef.current === "collapsed"
                ) {
                  stopDissolve();
                  setPhase("expanded");
                  pauseCountdown();
                }
              }, HOVER_OPEN_DELAY_MS);
            }
          }}
          onPointerMove={(e) => {
            if (
              disposedRef.current ||
              !visibleInArchiveRef.current ||
              phaseRef.current !== "expanded"
            ) {
              return;
            }
            const dx = e.clientX - lastPointerXRef.current;
            const dy = e.clientY - lastPointerYRef.current;
            if (lastPointerXRef.current >= 0 && Math.hypot(dx, dy) < 2) {
              return;
            }
            lastPointerXRef.current = e.clientX;
            lastPointerYRef.current = e.clientY;
            activeIndicatorRef.current?.noteActivity(
              measureActiveBarRect(),
              shouldAnimateIndicator(),
            );
          }}
          onPointerLeave={() => {
            pointerInsideRef.current = false;
            setHoveredIndex(-1);
            clearHoverOpenTimer();
            if (phaseRef.current === "expanded") {
              resumeCountdown(LEAVE_COLLAPSE_MS);
            }
          }}
          onFocusCapture={() => {
            if (
              disposedRef.current ||
              !visibleInArchiveRef.current ||
              phaseRef.current !== "expanded"
            ) {
              return;
            }
            if (isHoldingOpen()) pauseCountdown();
            else resumeCountdown();
          }}
          onBlurCapture={(e) => {
            const related = e.relatedTarget;
            if (related instanceof Node && layoutRef.current?.contains(related)) {
              return;
            }
            if (phaseRef.current === "expanded") {
              resumeCountdown(LEAVE_COLLAPSE_MS);
            }
          }}
        >
          <GhostButton
            ref={barRef}
            className="model-votes-bar"
            aria-expanded={expanded}
            aria-controls="model-votes-body"
            aria-label={expanded ? "折叠模型票数排行" : "展开模型票数排行"}
            onClick={() => {
              if (disposedRef.current || !visibleInArchiveRef.current) return;
              clearIntroTimers();
              clearHoverOpenTimer();
              stopDissolve();
              if (phaseRef.current === "expanded") {
                setPhase("collapsed");
              } else {
                setPhase("expanded");
                scheduleAutoCollapse(AUTO_COLLAPSE_MS);
              }
            }}
          >
            <span
              ref={stackAnchorRef}
              className="model-votes-stack-anchor"
              aria-hidden="true"
            />
            <span ref={barMetaRef} className="model-votes-bar-meta">
              <span className="model-votes-bar-title">模型票数</span>
              <span className="model-votes-bar-count">{count}</span>
              <span className="model-votes-chevron" aria-hidden="true">
                ▾
              </span>
            </span>
          </GhostButton>
          <ul
            id="model-votes-body"
            ref={listRef}
            className="model-votes-grid"
            aria-hidden={!expanded}
            onPointerLeave={() => setHoveredIndex(-1)}
          >
            {entries.map((entry, idx) => {
              const isActive =
                activeSortId !== null && entry.id === activeSortId;
              const isHovered = hoveredIndex === idx;
              const formattedScore =
                entry.score !== undefined ? entry.score.toFixed(2) : null;
              return (
                <li
                  key={entry.id}
                  className="model-vote-item"
                  style={{ "--i": String(idx) } as CSSProperties}
                >
                  <GhostButton
                    ref={(el) => {
                      rowButtonRefs.current[idx] = el;
                    }}
                    className="model-vote-row"
                    data-model-id={entry.id}
                    data-index={String(idx)}
                    data-active={String(isActive)}
                    data-hovered={String(isHovered)}
                    aria-pressed={isActive}
                    tabIndex={expanded ? 0 : -1}
                    onPointerEnter={(e) => {
                      if (e.pointerType === "mouse") setHoveredIndex(idx);
                    }}
                    onFocus={(e) => {
                      if (e.currentTarget.matches(":focus-visible")) {
                        setHoveredIndex(idx);
                      }
                      activeIndicatorRef.current?.noteActivity(
                        measureActiveBarRect(),
                        shouldAnimateIndicator(),
                      );
                    }}
                    onBlur={(e) => {
                      const related = e.relatedTarget;
                      if (
                        related instanceof Element &&
                        related.closest(".model-vote-row")
                      ) {
                        return;
                      }
                      setHoveredIndex(-1);
                    }}
                    onClick={() => {
                      if (
                        disposedRef.current ||
                        !visibleInArchiveRef.current ||
                        phaseRef.current !== "expanded"
                      ) {
                        return;
                      }
                      stopDissolve();
                      onSelectModel(entry);
                      if (phaseRef.current === "expanded") {
                        if (isHoldingOpen()) pauseCountdown();
                        else scheduleAutoCollapse(AUTO_COLLAPSE_MS);
                      }
                    }}
                  >
                    <span
                      ref={(el) => {
                        iconSlotRefs.current[idx] = el;
                      }}
                      className="model-vote-icon-slot"
                      aria-hidden="true"
                    />
                    <div
                      ref={(el) => {
                        infoRefs.current[idx] = el;
                      }}
                      className="model-vote-info"
                    >
                      <strong className="model-vote-name">{entry.name}</strong>
                      <div
                        className="model-vote-metrics"
                        aria-label={
                          formattedScore !== null
                            ? `评分 ${formattedScore}，${entry.votes} 票`
                            : undefined
                        }
                      >
                        {formattedScore !== null ? (
                          <>
                            <span className="model-vote-sep" aria-hidden="true">
                              ×
                            </span>
                            <span className="model-vote-score">
                              {formattedScore}
                            </span>
                            <span className="model-vote-count">
                              ({entry.votes})
                            </span>
                          </>
                        ) : (
                          <span className="model-vote-count">
                            {entry.votes} 票
                          </span>
                        )}
                      </div>
                    </div>
                  </GhostButton>
                </li>
              );
            })}
          </ul>
        </div>
        <div
          ref={flyersLayerRef}
          className="model-votes-flyers"
          aria-hidden="true"
        >
          {entries.map((entry, idx) => {
            const isActive =
              activeSortId !== null && entry.id === activeSortId;
            const isHovered = hoveredIndex === idx;
            return (
              <span
                key={entry.id}
                ref={(el) => {
                  flyerRefs.current[idx] = el;
                }}
                className="model-vote-flyer"
                data-active={String(isActive)}
                data-hovered={String(isHovered)}
                style={
                  {
                    "--i": String(idx),
                    zIndex: count - idx,
                  } as CSSProperties
                }
              >
                <span
                  ref={(el) => {
                    flyerInnerRefs.current[idx] = el;
                  }}
                  className="model-vote-flyer-inner"
                >
                  {entry.provider ? (
                    <img
                      className="model-vote-provider-img"
                      src={resolveProviderUrl(entry.provider)}
                      alt=""
                      decoding="async"
                      aria-hidden="true"
                    />
                  ) : (
                    <span
                      className="model-vote-monogram"
                      aria-hidden="true"
                    >
                      {entry.monogram}
                    </span>
                  )}
                </span>
              </span>
            );
          })}
        </div>
        <span
          ref={activeBarRef}
          className="model-votes-active-bar"
          aria-hidden="true"
          hidden
        />
      </div>
    </aside>
  );
});
