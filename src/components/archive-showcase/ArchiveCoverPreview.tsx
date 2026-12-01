import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  MIST_HIDE_DURATION_MS,
  MIST_RETURN_DURATION_MS,
  MIST_SWITCH_DURATION_MS,
  applyMistEtchDissolve,
  bindEtchMask,
  clamp01,
  clearMistEtchStyles,
  easeMistReveal,
  easeOutQuad,
} from "@/mist-etch-dissolve";
import { isHttpUrl } from "@/url";
import { EtchMaskDefs } from "./EtchMaskDefs";
import { useEtchMaskHandle } from "./shared";

export interface ArchiveCoverPreviewHandle {
  finish: () => void;
  resize: () => void;
}

export interface ArchiveCoverPreviewProps {
  src: string | null;
  visible: boolean;
  animated: boolean;
  touchInteractive: boolean;
  modalOpen: boolean;
  onTouchOpen: () => void;
  onReturnFocusToScene?: () => void;
}

type AnimKind = "none" | "reveal" | "morph" | "hide";

const SWEEP_DEBOUNCE_MS = 85;
const SWEEP_MAX_WAIT_MS = 220;
const BURST_WINDOW_MS = 140;
const MAX_IMAGE_CACHE = 16;
const MAX_CANVAS_DIM = 1024;

function measureCanvasBox(el: HTMLElement): {
  cssW: number;
  cssH: number;
  pw: number;
  ph: number;
  borderRadiusPx: number;
} | null {
  const rect = el.getBoundingClientRect();
  const cssW = rect.width > 0 ? rect.width : el.offsetWidth;
  const cssH = rect.height > 0 ? rect.height : el.offsetHeight;
  if (cssW <= 0 || cssH <= 0) return null;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let pw = Math.max(1, Math.round(cssW * dpr));
  let ph = Math.max(1, Math.round(cssH * dpr));
  const peak = Math.max(pw, ph);
  if (peak > MAX_CANVAS_DIM) {
    const scale = MAX_CANVAS_DIM / peak;
    pw = Math.max(1, Math.round(pw * scale));
    ph = Math.max(1, Math.round(ph * scale));
  }
  const parsedRadius = parseFloat(getComputedStyle(el).borderTopLeftRadius);
  const radiusCss = Number.isFinite(parsedRadius) ? parsedRadius : 4;
  const localCssW = el.offsetWidth > 0 ? el.offsetWidth : cssW;
  return {
    cssW,
    cssH,
    pw,
    ph,
    borderRadiusPx: Math.max(0, (radiusCss / localCssW) * pw),
  };
}

export const ArchiveCoverPreview = forwardRef<
  ArchiveCoverPreviewHandle,
  ArchiveCoverPreviewProps
>(function ArchiveCoverPreview(
  {
    src,
    visible,
    animated,
    touchInteractive,
    modalOpen,
    onTouchOpen,
    onReturnFocusToScene,
  },
  ref,
) {
  const uid = useId().replace(/:/g, "");
  const rootRef = useRef<HTMLDivElement | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const outFrameRef = useRef<HTMLDivElement | null>(null);
  const inFrameRef = useRef<HTMLDivElement | null>(null);
  const outCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const shellMask = useEtchMaskHandle(`clean-cover-mist-${uid}`, 14, 9, 317);
  const outMask = useEtchMaskHandle(`clean-cover-out-mist-${uid}`, 14, 9, 389);
  const inMask = useEtchMaskHandle(`clean-cover-in-mist-${uid}`, 14, 9, 461);

  const imageCacheRef = useRef(new Map<string, HTMLImageElement>());
  const activeImgRef = useRef<HTMLImageElement | null>(null);
  const outImgRef = useRef<HTMLImageElement | null>(null);
  const outSrcRef = useRef<string | null>(null);
  const activeLoaderRef = useRef<HTMLImageElement | null>(null);

  const pwRef = useRef(0);
  const phRef = useRef(0);
  const cssWRef = useRef(0);
  const radiusPxRef = useRef(4);

  const animKindRef = useRef<AnimKind>("none");
  const animStartRef = useRef(0);
  const animDurationRef = useRef(MIST_SWITCH_DURATION_MS);
  const outActiveRef = useRef(false);
  const outStartRef = useRef(0);
  const outDurationRef = useRef(Math.round(MIST_SWITCH_DURATION_MS * 0.62));
  const inStartRef = useRef(0);
  const inDelayRef = useRef(Math.round(MIST_SWITCH_DURATION_MS * 0.14));
  const inDurationRef = useRef(
    MIST_SWITCH_DURATION_MS - Math.round(MIST_SWITCH_DURATION_MS * 0.14),
  );
  const hasOutPixelsRef = useRef(false);
  const rafRef = useRef(0);

  const loadTokenRef = useRef(0);
  const desiredVisibleRef = useRef(false);
  const desiredSrcRef = useRef<string | null>(null);
  const displayedSrcRef = useRef<string | null>(null);
  const loadingSrcRef = useRef<string | null>(null);
  const hasImageRef = useRef(false);
  const hasCanvasPixelsRef = useRef(false);

  const lastDispatchAtRef = useRef(-Infinity);
  const burstFirstQueuedAtRef = useRef(0);
  const coalesceTimerRef = useRef(0);
  const pendingSrcRef = useRef<string | null>(null);
  const pendingAnimatedRef = useRef(false);
  const disposedRef = useRef(false);

  const [settledState, setSettledState] = useState<{
    visible: boolean;
    dissolving: boolean;
    src: string | null;
  }>({ visible: false, dissolving: false, src: null });

  const syncDomAttrs = useCallback(
    (attrs: {
      visible?: string;
      hiding?: string;
      instant?: string;
      dissolving?: string;
      src?: string;
    }) => {
      const root = rootRef.current;
      if (!root) return;
      if (attrs.visible !== undefined) root.dataset.visible = attrs.visible;
      if (attrs.hiding !== undefined) root.dataset.hiding = attrs.hiding;
      if (attrs.instant !== undefined) root.dataset.instant = attrs.instant;
      if (attrs.dissolving !== undefined)
        root.dataset.dissolving = attrs.dissolving;
      if (attrs.src !== undefined) root.dataset.src = attrs.src;
      setSettledState((prev) => {
        const nextVisible = root.dataset.visible === "true";
        const nextDissolving = root.dataset.dissolving === "true";
        const nextSrc = root.dataset.src || null;
        if (
          prev.visible === nextVisible &&
          prev.dissolving === nextDissolving &&
          prev.src === nextSrc
        ) {
          return prev;
        }
        return {
          visible: nextVisible,
          dissolving: nextDissolving,
          src: nextSrc,
        };
      });
    },
    [],
  );

  const clearLoader = useCallback(() => {
    if (!activeLoaderRef.current) return;
    activeLoaderRef.current.onload = null;
    activeLoaderRef.current.onerror = null;
    activeLoaderRef.current = null;
  }, []);

  const clearCoalesce = useCallback(() => {
    if (coalesceTimerRef.current) {
      window.clearTimeout(coalesceTimerRef.current);
      coalesceTimerRef.current = 0;
    }
    pendingSrcRef.current = null;
    pendingAnimatedRef.current = false;
    burstFirstQueuedAtRef.current = 0;
  }, []);

  const cancelRaf = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
  }, []);

  const clearOutgoingFrame = useCallback(() => {
    outActiveRef.current = false;
    outImgRef.current = null;
    outSrcRef.current = null;
    hasOutPixelsRef.current = false;
    const outCtx = outCanvasRef.current?.getContext("2d");
    outCtx?.clearRect(0, 0, pwRef.current, phRef.current);
    clearMistEtchStyles(outFrameRef.current ?? undefined);
    if (outFrameRef.current) outFrameRef.current.hidden = true;
  }, []);

  const syncCanvasSize = useCallback((preserveOut = false): boolean => {
    const root = rootRef.current;
    const displayCanvas = displayCanvasRef.current;
    const outCanvas = outCanvasRef.current;
    if (!root || !displayCanvas || !outCanvas) return false;

    const measured = measureCanvasBox(root);
    if (!measured) return false;
    const { cssW, pw, ph, borderRadiusPx } = measured;
    cssWRef.current = cssW;
    radiusPxRef.current = borderRadiusPx;

    if (
      pw === pwRef.current &&
      ph === phRef.current &&
      displayCanvas.width === pw &&
      displayCanvas.height === ph &&
      outCanvas.width === pw &&
      outCanvas.height === ph
    ) {
      return true;
    }

    let savedOut: HTMLCanvasElement | null = null;
    if (
      preserveOut &&
      hasOutPixelsRef.current &&
      outCanvas.width > 0 &&
      outCanvas.height > 0
    ) {
      savedOut = document.createElement("canvas");
      savedOut.width = outCanvas.width;
      savedOut.height = outCanvas.height;
      savedOut.getContext("2d")?.drawImage(outCanvas, 0, 0);
    }

    pwRef.current = pw;
    phRef.current = ph;
    displayCanvas.width = pw;
    displayCanvas.height = ph;
    outCanvas.width = pw;
    outCanvas.height = ph;

    const outCtx = outCanvas.getContext("2d");
    if (savedOut && outCtx) {
      outCtx.clearRect(0, 0, pw, ph);
      outCtx.drawImage(savedOut, 0, 0, pw, ph);
    }
    return true;
  }, []);

  const renderImageToCanvas = useCallback(
    (ctx: CanvasRenderingContext2D | null | undefined, img: HTMLImageElement) => {
      const pw = pwRef.current;
      const ph = phRef.current;
      if (!ctx || pw <= 0 || ph <= 0) return;
      ctx.clearRect(0, 0, pw, ph);

      const iw = img.naturalWidth || pw;
      const ih = img.naturalHeight || ph;
      const coverScale = Math.max(pw / iw, ph / ih);
      const dw = iw * coverScale;
      const dh = ih * coverScale;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, (pw - dw) / 2, (ph - dh) / 2, dw, dh);

      const strokeW = Math.max(1, pw / Math.max(1, cssWRef.current || pw));
      const inset = strokeW * 0.5;
      ctx.save();
      ctx.strokeStyle = "rgba(124, 110, 92, 0.24)";
      ctx.lineWidth = strokeW;
      const r = Math.max(0, radiusPxRef.current - inset);
      if (typeof ctx.roundRect === "function" && r > 0) {
        ctx.beginPath();
        ctx.roundRect(inset, inset, pw - strokeW, ph - strokeW, r);
        ctx.stroke();
      } else {
        ctx.strokeRect(inset, inset, pw - strokeW, ph - strokeW);
      }
      ctx.restore();
    },
    [],
  );

  const drawCurrentFrame = useCallback(
    (now: number) => {
      const displayCtx = displayCanvasRef.current?.getContext("2d");
      if (!displayCtx || pwRef.current <= 0 || phRef.current <= 0) return;

      if (animKindRef.current === "reveal") {
        const raw = clamp01(
          (now - animStartRef.current) / animDurationRef.current,
        );
        const eased = easeMistReveal(raw);
        const localT = clamp01((eased - 0.08) / 0.86);
        applyMistEtchDissolve(
          shellRef.current ?? undefined,
          shellMask.getHandle(),
          localT,
          false,
          "cover",
        );
        return;
      }

      if (animKindRef.current === "morph") {
        if (outActiveRef.current) {
          const rawOut = clamp01(
            (now - outStartRef.current) / outDurationRef.current,
          );
          applyMistEtchDissolve(
            outFrameRef.current ?? undefined,
            outMask.getHandle(),
            easeOutQuad(rawOut),
            true,
            "cover",
            "switch",
          );
          if (rawOut >= 1) {
            clearOutgoingFrame();
          }
        }
        const elapsedIn = now - inStartRef.current - inDelayRef.current;
        const rawIn =
          elapsedIn <= 0 ? 0 : clamp01(elapsedIn / inDurationRef.current);
        applyMistEtchDissolve(
          inFrameRef.current ?? undefined,
          inMask.getHandle(),
          easeMistReveal(rawIn),
          false,
          "cover",
          "switch",
        );
        return;
      }

      if (animKindRef.current === "hide") {
        const raw = clamp01(
          (now - animStartRef.current) / animDurationRef.current,
        );
        const eased = easeOutQuad(raw);
        const localT = clamp01((eased - 0.08) / 0.84);
        applyMistEtchDissolve(
          shellRef.current ?? undefined,
          shellMask.getHandle(),
          localT,
          true,
          "cover",
        );
      }
    },
    [clearOutgoingFrame, inMask, outMask, shellMask],
  );

  const stepRef = useRef<(now: number) => void>(() => {});
  const scheduleRaf = useCallback(() => {
    if (!rafRef.current) {
      rafRef.current = requestAnimationFrame((now) => stepRef.current(now));
    }
  }, []);

  stepRef.current = (now: number) => {
    rafRef.current = 0;
    if (disposedRef.current || animKindRef.current === "none") return;

    if (animKindRef.current === "morph") {
      drawCurrentFrame(now);
      const rawIn = clamp01(
        (now - inStartRef.current - inDelayRef.current) / inDurationRef.current,
      );
      if (outActiveRef.current || rawIn < 1) {
        scheduleRaf();
        return;
      }
      animKindRef.current = "none";
      clearOutgoingFrame();
      clearMistEtchStyles(inFrameRef.current ?? undefined);
      syncDomAttrs({ dissolving: "false" });
      return;
    }

    const raw = clamp01(
      (now - animStartRef.current) / animDurationRef.current,
    );
    if (raw < 1) {
      drawCurrentFrame(now);
      scheduleRaf();
      return;
    }

    const finishedKind = animKindRef.current;
    animKindRef.current = "none";
    clearMistEtchStyles(shellRef.current ?? undefined);
    clearOutgoingFrame();
    clearMistEtchStyles(inFrameRef.current ?? undefined);

    if (finishedKind === "hide") {
      displayCanvasRef.current
        ?.getContext("2d")
        ?.clearRect(0, 0, pwRef.current, phRef.current);
      hasCanvasPixelsRef.current = false;
      syncDomAttrs({ dissolving: "false", hiding: "false", visible: "false" });
    } else {
      syncDomAttrs({ dissolving: "false" });
    }
  };

  const settleInstantShow = useCallback(
    (img: HTMLImageElement, nextSrc: string, instant: boolean) => {
      cancelRaf();
      animKindRef.current = "none";
      loadingSrcRef.current = null;
      clearOutgoingFrame();
      clearMistEtchStyles(inFrameRef.current ?? undefined);
      clearMistEtchStyles(shellRef.current ?? undefined);
      activeImgRef.current = img;
      displayedSrcRef.current = nextSrc;
      hasImageRef.current = true;
      const displayCtx = displayCanvasRef.current?.getContext("2d");
      if (syncCanvasSize() && displayCtx) {
        renderImageToCanvas(displayCtx, img);
        hasCanvasPixelsRef.current = true;
      }
      syncDomAttrs({
        instant: instant ? "true" : "false",
        hiding: "false",
        dissolving: "false",
        src: nextSrc,
        visible: "true",
      });
    },
    [
      cancelRaf,
      clearOutgoingFrame,
      renderImageToCanvas,
      syncCanvasSize,
      syncDomAttrs,
    ],
  );

  const settleInstantHide = useCallback(
    (preserveInstant: boolean) => {
      cancelRaf();
      animKindRef.current = "none";
      loadingSrcRef.current = null;
      clearOutgoingFrame();
      clearMistEtchStyles(inFrameRef.current ?? undefined);
      clearMistEtchStyles(shellRef.current ?? undefined);
      displayCanvasRef.current
        ?.getContext("2d")
        ?.clearRect(0, 0, pwRef.current, phRef.current);
      hasCanvasPixelsRef.current = false;
      syncDomAttrs({
        ...(preserveInstant ? { instant: "true" } : {}),
        hiding: "false",
        dissolving: "false",
        visible: "false",
      });
    },
    [cancelRaf, clearOutgoingFrame, syncDomAttrs],
  );

  const presentLoaded = useCallback(
    (img: HTMLImageElement, nextSrc: string, useAnim: boolean) => {
      if (disposedRef.current) return;

      const useDissolve = useAnim && !document.hidden;
      if (!useDissolve) {
        settleInstantShow(img, nextSrc, !useAnim);
        return;
      }

      const now = performance.now();
      const displayCtx = displayCanvasRef.current?.getContext("2d");

      if (animKindRef.current === "reveal") {
        const revealRaw = clamp01(
          (now - animStartRef.current) / animDurationRef.current,
        );
        if (revealRaw < 0.35) {
          if (!syncCanvasSize()) {
            settleInstantShow(img, nextSrc, false);
            return;
          }
          activeImgRef.current = img;
          displayedSrcRef.current = nextSrc;
          hasImageRef.current = true;
          renderImageToCanvas(displayCtx, img);
          hasCanvasPixelsRef.current = true;
          syncDomAttrs({ src: nextSrc });
          return;
        }
        clearMistEtchStyles(shellRef.current ?? undefined);
      }

      const wasVisible =
        hasImageRef.current &&
        rootRef.current?.dataset.visible === "true" &&
        hasCanvasPixelsRef.current &&
        animKindRef.current !== "hide";

      if (wasVisible) {
        clearMistEtchStyles(shellRef.current ?? undefined);
        const inProgress =
          animKindRef.current === "morph"
            ? clamp01(
                (now - inStartRef.current - inDelayRef.current) /
                  inDurationRef.current,
              )
            : 1;
        const keepExistingOut =
          animKindRef.current === "morph" &&
          outActiveRef.current &&
          hasOutPixelsRef.current &&
          inProgress < 0.42;

        if (!syncCanvasSize(keepExistingOut)) {
          settleInstantShow(img, nextSrc, false);
          return;
        }

        const outCtx = outCanvasRef.current?.getContext("2d");
        if (
          !keepExistingOut &&
          outCtx &&
          displayCanvasRef.current &&
          displayCanvasRef.current.width > 0 &&
          displayCanvasRef.current.height > 0 &&
          pwRef.current > 0 &&
          phRef.current > 0
        ) {
          outCtx.clearRect(0, 0, pwRef.current, phRef.current);
          outCtx.drawImage(displayCanvasRef.current, 0, 0);
          outImgRef.current = activeImgRef.current;
          outSrcRef.current = displayedSrcRef.current;
          hasOutPixelsRef.current = true;
          if (outFrameRef.current) outFrameRef.current.hidden = false;
          outDurationRef.current = Math.round(MIST_SWITCH_DURATION_MS * 0.62);
          outStartRef.current = now;
          outActiveRef.current = true;
          bindEtchMask(outFrameRef.current ?? undefined, outMask.getHandle());
        }

        activeImgRef.current = img;
        displayedSrcRef.current = nextSrc;
        hasImageRef.current = true;
        renderImageToCanvas(displayCtx, img);
        hasCanvasPixelsRef.current = true;

        inDelayRef.current = keepExistingOut
          ? 0
          : Math.round(MIST_SWITCH_DURATION_MS * 0.14);
        inDurationRef.current = MIST_SWITCH_DURATION_MS - inDelayRef.current;
        inStartRef.current = now;
        bindEtchMask(inFrameRef.current ?? undefined, inMask.getHandle());

        animKindRef.current = "morph";
        animStartRef.current = now;
        animDurationRef.current = Math.max(
          outActiveRef.current
            ? outStartRef.current + outDurationRef.current - now
            : 0,
          inDelayRef.current + inDurationRef.current,
        );
      } else {
        clearOutgoingFrame();
        clearMistEtchStyles(inFrameRef.current ?? undefined);
        clearMistEtchStyles(shellRef.current ?? undefined);
        if (!syncCanvasSize()) {
          settleInstantShow(img, nextSrc, false);
          return;
        }
        animKindRef.current = "reveal";
        animDurationRef.current = MIST_RETURN_DURATION_MS;
        animStartRef.current = now;
        activeImgRef.current = img;
        displayedSrcRef.current = nextSrc;
        hasImageRef.current = true;
        renderImageToCanvas(displayCtx, img);
        hasCanvasPixelsRef.current = true;
        bindEtchMask(shellRef.current ?? undefined, shellMask.getHandle());
      }

      syncDomAttrs({
        instant: "false",
        hiding: "false",
        dissolving: "true",
        src: nextSrc,
        visible: "true",
      });

      drawCurrentFrame(now);
      scheduleRaf();
    },
    [
      clearOutgoingFrame,
      drawCurrentFrame,
      inMask,
      outMask,
      renderImageToCanvas,
      scheduleRaf,
      settleInstantShow,
      shellMask,
      syncCanvasSize,
      syncDomAttrs,
    ],
  );

  const rememberCachedImage = useCallback(
    (nextSrc: string, img: HTMLImageElement) => {
      if (/^blob:/i.test(nextSrc)) return;
      const cache = imageCacheRef.current;
      if (cache.has(nextSrc)) {
        cache.delete(nextSrc);
      } else if (cache.size >= MAX_IMAGE_CACHE) {
        const oldest = cache.keys().next().value;
        if (oldest !== undefined) cache.delete(oldest);
      }
      cache.set(nextSrc, img);
    },
    [],
  );

  const dispatchShow = useCallback(
    (nextSrc: string, useAnim: boolean) => {
      lastDispatchAtRef.current = performance.now();
      loadingSrcRef.current = null;

      const cached = imageCacheRef.current.get(nextSrc);
      if (cached && cached.complete && cached.naturalWidth > 0) {
        rememberCachedImage(nextSrc, cached);
        loadTokenRef.current++;
        clearLoader();
        presentLoaded(cached, nextSrc, useAnim);
        return;
      }

      const token = ++loadTokenRef.current;
      loadingSrcRef.current = nextSrc;
      clearLoader();

      const img = new Image();
      activeLoaderRef.current = img;
      img.decoding = "async";
      img.referrerPolicy = isHttpUrl(nextSrc) ? "no-referrer" : "";

      let settled = false;
      const onReady = () => {
        if (settled) return;
        settled = true;
        if (activeLoaderRef.current === img) clearLoader();
        void img
          .decode()
          .catch(() => {})
          .then(() => {
            if (loadingSrcRef.current === nextSrc) loadingSrcRef.current = null;
            if (
              disposedRef.current ||
              token !== loadTokenRef.current ||
              !desiredVisibleRef.current ||
              desiredSrcRef.current !== nextSrc
            ) {
              return;
            }
            rememberCachedImage(nextSrc, img);
            presentLoaded(img, nextSrc, useAnim);
          });
      };

      img.onload = onReady;
      img.onerror = () => {
        if (settled) return;
        settled = true;
        if (activeLoaderRef.current === img) clearLoader();
        img.removeAttribute("src");
        if (loadingSrcRef.current === nextSrc) loadingSrcRef.current = null;
        if (
          disposedRef.current ||
          token !== loadTokenRef.current ||
          !desiredVisibleRef.current ||
          desiredSrcRef.current !== nextSrc
        ) {
          return;
        }
        activeImgRef.current = null;
        displayedSrcRef.current = null;
        hasImageRef.current = false;
        syncDomAttrs({ src: "" });
        settleInstantHide(!useAnim);
      };

      img.src = nextSrc;
      if (img.complete && img.naturalWidth > 0) {
        queueMicrotask(onReady);
      }
    },
    [
      clearLoader,
      presentLoaded,
      rememberCachedImage,
      settleInstantHide,
      syncDomAttrs,
    ],
  );

  const flushPending = useCallback(() => {
    coalesceTimerRef.current = 0;
    if (
      disposedRef.current ||
      !desiredVisibleRef.current ||
      !pendingSrcRef.current ||
      pendingSrcRef.current !== desiredSrcRef.current
    ) {
      clearCoalesce();
      return;
    }
    const nextSrc = pendingSrcRef.current;
    const useAnim = pendingAnimatedRef.current;
    pendingSrcRef.current = null;
    pendingAnimatedRef.current = false;
    burstFirstQueuedAtRef.current = 0;
    dispatchShow(nextSrc, useAnim);
  }, [clearCoalesce, dispatchShow]);

  useEffect(() => {
    disposedRef.current = false;
    const imageCache = imageCacheRef.current;
    const displayCanvas = displayCanvasRef.current;
    const outCanvas = outCanvasRef.current;
    const inFrame = inFrameRef.current ?? undefined;
    const shell = shellRef.current ?? undefined;
    return () => {
      disposedRef.current = true;
      loadTokenRef.current += 1;
      loadingSrcRef.current = null;
      desiredVisibleRef.current = false;
      desiredSrcRef.current = null;
      displayedSrcRef.current = null;
      hasImageRef.current = false;
      hasCanvasPixelsRef.current = false;
      hasOutPixelsRef.current = false;
      pwRef.current = 0;
      phRef.current = 0;
      clearCoalesce();
      clearLoader();
      cancelRaf();
      clearOutgoingFrame();
      clearMistEtchStyles(inFrame);
      clearMistEtchStyles(shell);
      animKindRef.current = "none";
      activeImgRef.current = null;
      imageCache.clear();
      if (displayCanvas) {
        displayCanvas.width = 0;
        displayCanvas.height = 0;
      }
      if (outCanvas) {
        outCanvas.width = 0;
        outCanvas.height = 0;
      }
    };
  }, [cancelRaf, clearCoalesce, clearLoader, clearOutgoingFrame]);

  useEffect(() => {
    if (disposedRef.current) return;

    if (!visible || !src) {
      clearCoalesce();
      clearLoader();
      loadTokenRef.current++;
      loadingSrcRef.current = null;
      desiredVisibleRef.current = false;
      desiredSrcRef.current = null;

      if (
        !hasImageRef.current ||
        rootRef.current?.dataset.visible === "false" ||
        !hasCanvasPixelsRef.current
      ) {
        settleInstantHide(!animated);
        return;
      }

      if (animKindRef.current === "hide") {
        if (!animated || document.hidden) {
          settleInstantHide(!animated);
        }
        return;
      }

      if (!animated || document.hidden || !hasCanvasPixelsRef.current) {
        settleInstantHide(!animated);
        return;
      }

      const now = performance.now();
      if (animKindRef.current === "morph") {
        const inProgress = clamp01(
          (now - inStartRef.current - inDelayRef.current) /
            inDurationRef.current,
        );
        const displayCtx = displayCanvasRef.current?.getContext("2d");
        if (
          inProgress < 0.45 &&
          hasOutPixelsRef.current &&
          displayCtx &&
          outCanvasRef.current &&
          outCanvasRef.current.width > 0 &&
          outCanvasRef.current.height > 0 &&
          pwRef.current > 0 &&
          phRef.current > 0
        ) {
          displayCtx.clearRect(0, 0, pwRef.current, phRef.current);
          displayCtx.drawImage(outCanvasRef.current, 0, 0);
          if (outImgRef.current) activeImgRef.current = outImgRef.current;
          displayedSrcRef.current = outSrcRef.current;
          syncDomAttrs({ src: outSrcRef.current ?? "" });
        }
        clearOutgoingFrame();
        clearMistEtchStyles(inFrameRef.current ?? undefined);
      }

      cancelRaf();
      animKindRef.current = "hide";
      animDurationRef.current = MIST_HIDE_DURATION_MS;
      animStartRef.current = now;
      bindEtchMask(shellRef.current ?? undefined, shellMask.getHandle());
      syncDomAttrs({
        instant: "false",
        hiding: "true",
        dissolving: "true",
        visible: "true",
      });
      drawCurrentFrame(now);
      scheduleRaf();
      return;
    }

    desiredVisibleRef.current = true;
    desiredSrcRef.current = src;

    if (!animated || document.hidden) {
      clearCoalesce();
      if (
        hasImageRef.current &&
        displayedSrcRef.current === src &&
        activeImgRef.current
      ) {
        loadTokenRef.current++;
        clearLoader();
        loadingSrcRef.current = null;
        settleInstantShow(activeImgRef.current, src, true);
        return;
      }
      dispatchShow(src, false);
      return;
    }

    if (
      animKindRef.current === "hide" &&
      hasImageRef.current &&
      displayedSrcRef.current === src &&
      activeImgRef.current &&
      hasCanvasPixelsRef.current
    ) {
      const now = performance.now();
      const hideRaw = clamp01(
        (now - animStartRef.current) / animDurationRef.current,
      );
      const resumeRaw = clamp01(1 - hideRaw);
      cancelRaf();
      clearCoalesce();
      clearLoader();
      loadTokenRef.current++;
      loadingSrcRef.current = null;
      clearOutgoingFrame();
      clearMistEtchStyles(inFrameRef.current ?? undefined);
      animKindRef.current = "reveal";
      animDurationRef.current = MIST_RETURN_DURATION_MS;
      animStartRef.current = now - resumeRaw * animDurationRef.current;
      syncDomAttrs({
        instant: "false",
        hiding: "false",
        dissolving: "true",
        visible: "true",
      });
      bindEtchMask(shellRef.current ?? undefined, shellMask.getHandle());
      drawCurrentFrame(now);
      scheduleRaf();
      return;
    }

    if (
      hasImageRef.current &&
      displayedSrcRef.current === src &&
      animKindRef.current !== "hide" &&
      rootRef.current?.dataset.visible === "true"
    ) {
      clearCoalesce();
      loadTokenRef.current++;
      clearLoader();
      loadingSrcRef.current = null;
      syncDomAttrs({ hiding: "false", visible: "true" });
      return;
    }

    if (pendingSrcRef.current === src) return;

    if (loadingSrcRef.current === src && animKindRef.current !== "hide") {
      clearCoalesce();
      return;
    }

    const now = performance.now();
    const inBurst =
      animKindRef.current === "reveal" ||
      animKindRef.current === "morph" ||
      now - lastDispatchAtRef.current < BURST_WINDOW_MS;

    if (!inBurst) {
      clearCoalesce();
      dispatchShow(src, true);
      return;
    }

    pendingSrcRef.current = src;
    pendingAnimatedRef.current = true;
    if (!burstFirstQueuedAtRef.current) {
      burstFirstQueuedAtRef.current = now;
    }

    if (now - burstFirstQueuedAtRef.current >= SWEEP_MAX_WAIT_MS) {
      if (coalesceTimerRef.current) {
        window.clearTimeout(coalesceTimerRef.current);
        coalesceTimerRef.current = 0;
      }
      flushPending();
      return;
    }

    if (coalesceTimerRef.current) {
      window.clearTimeout(coalesceTimerRef.current);
    }
    coalesceTimerRef.current = window.setTimeout(
      flushPending,
      SWEEP_DEBOUNCE_MS,
    );
  }, [
    src,
    visible,
    animated,
    cancelRaf,
    clearCoalesce,
    clearLoader,
    clearOutgoingFrame,
    dispatchShow,
    drawCurrentFrame,
    flushPending,
    scheduleRaf,
    settleInstantHide,
    settleInstantShow,
    shellMask,
    syncDomAttrs,
  ]);

  const finish = useCallback(() => {
    if (disposedRef.current) return;
    clearCoalesce();
    clearOutgoingFrame();
    clearMistEtchStyles(inFrameRef.current ?? undefined);
    clearMistEtchStyles(shellRef.current ?? undefined);
    if (animKindRef.current === "none") return;

    const kind = animKindRef.current;
    cancelRaf();
    animKindRef.current = "none";

    if (kind === "hide") {
      displayCanvasRef.current
        ?.getContext("2d")
        ?.clearRect(0, 0, pwRef.current, phRef.current);
      hasCanvasPixelsRef.current = false;
      syncDomAttrs({
        dissolving: "false",
        instant: "false",
        hiding: "false",
        visible: "false",
      });
      return;
    }

    const displayCtx = displayCanvasRef.current?.getContext("2d");
    if (
      activeImgRef.current &&
      displayCtx &&
      pwRef.current > 0 &&
      phRef.current > 0
    ) {
      renderImageToCanvas(displayCtx, activeImgRef.current);
      hasCanvasPixelsRef.current = true;
    }
    syncDomAttrs({ dissolving: "false", instant: "false", hiding: "false" });
  }, [
    cancelRaf,
    clearCoalesce,
    clearOutgoingFrame,
    renderImageToCanvas,
    syncDomAttrs,
  ]);

  const resize = useCallback(() => {
    if (disposedRef.current) return;
    const prevPw = pwRef.current;
    const prevPh = phRef.current;
    const isAnimating = animKindRef.current !== "none";
    const preserveOut = animKindRef.current === "morph" && outActiveRef.current;
    if (!syncCanvasSize(preserveOut)) return;
    if (pwRef.current === prevPw && phRef.current === prevPh) return;

    const displayCtx = displayCanvasRef.current?.getContext("2d");
    const outCtx = outCanvasRef.current?.getContext("2d");

    if (isAnimating) {
      if (activeImgRef.current && displayCtx) {
        renderImageToCanvas(displayCtx, activeImgRef.current);
        hasCanvasPixelsRef.current = true;
      }
      if (outActiveRef.current && outImgRef.current && outCtx) {
        renderImageToCanvas(outCtx, outImgRef.current);
        hasOutPixelsRef.current = true;
      }
      drawCurrentFrame(performance.now());
      return;
    }

    if (
      hasImageRef.current &&
      activeImgRef.current &&
      rootRef.current?.dataset.visible === "true" &&
      displayCtx
    ) {
      renderImageToCanvas(displayCtx, activeImgRef.current);
      hasCanvasPixelsRef.current = true;
    }
  }, [drawCurrentFrame, renderImageToCanvas, syncCanvasSize]);

  useImperativeHandle(ref, () => ({ finish, resize }), [finish, resize]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (root.dataset.visible === undefined) root.dataset.visible = "false";
    if (root.dataset.hiding === undefined) root.dataset.hiding = "false";
    if (root.dataset.instant === undefined) root.dataset.instant = "false";
    if (root.dataset.dissolving === undefined) root.dataset.dissolving = "false";
    if (root.dataset.src === undefined) root.dataset.src = "";
  }, []);

  const canOpen =
    touchInteractive &&
    settledState.visible &&
    !settledState.dissolving &&
    settledState.src !== null &&
    settledState.src === src;

  useEffect(() => {
    if (!canOpen && document.activeElement === rootRef.current) {
      onReturnFocusToScene?.();
    }
  }, [canOpen, onReturnFocusToScene]);

  return (
    <div
      id="clean-archive-cover"
      ref={rootRef}
      className="clean-archive-cover"
      aria-hidden={canOpen ? undefined : "true"}
      role={canOpen ? "button" : undefined}
      aria-label={canOpen ? "打开当前作品详情" : undefined}
      tabIndex={canOpen ? 0 : undefined}
      onClick={() => {
        if (modalOpen) return;
        const root = rootRef.current;
        if (
          !touchInteractive ||
          !root ||
          root.dataset.visible !== "true" ||
          root.dataset.dissolving === "true" ||
          root.dataset.src !== (src ?? "")
        ) {
          return;
        }
        onTouchOpen();
      }}
      onKeyDown={(e) => {
        if (!canOpen) return;
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        rootRef.current?.click();
      }}
    >
      <EtchMaskDefs masks={[shellMask, outMask, inMask]} />
      <div ref={shellRef} className="clean-cover-shell">
        <div
          ref={outFrameRef}
          className="clean-cover-frame clean-cover-frame--out"
          aria-hidden="true"
          hidden
        >
          <canvas
            ref={outCanvasRef}
            className="clean-cover-canvas"
            aria-hidden="true"
          />
        </div>
        <div
          ref={inFrameRef}
          className="clean-cover-frame clean-cover-frame--in"
        >
          <canvas
            ref={displayCanvasRef}
            className="clean-cover-canvas"
            aria-hidden="true"
          />
        </div>
      </div>
    </div>
  );
});
