import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { wrap, type ArchiveNavigation } from "@/archive-loop";
import { assetUrl as defaultAssetUrl } from "@/asset-url";
import {
  createArchiveStore,
  type ArchiveCoverResolver,
  type ArchiveDatasetInput,
  type ArchiveModelSortTarget,
  type ArchiveRecord,
  type ArchiveRecordInput,
} from "@/data";
import {
  createFetchAdapter,
  type ArchiveDataPayload,
  type FetchAdapterOptions,
} from "@/data-source";
import { enableGamepad } from "@/gamepad";
import {
  modelProvider,
  modelProviderAssetPath,
  type ModelProvider,
} from "@/model-provider";
import {
  normalizeModelVotes,
  type ModelVoteEntry,
  type ModelVotePayload,
} from "@/model-votes-data";
import {
  createMotionPreferences,
  motionEnabled,
  motionPresetFor,
  type MotionKey,
  type MotionPreferences,
} from "@/motion-preferences";
import {
  normalizeQuality,
  superPerformanceQuality,
  type RenderQuality,
} from "@/render-quality";
import { ArchiveScene } from "@/scene";
import { isDirectCoverUrl, sanitizeCoverUrl } from "@/url";
import { viewportLayout } from "@/viewport-layout";
import {
  ArchiveCoverPreview,
  type ArchiveCoverPreviewHandle,
} from "./ArchiveCoverPreview";
import styles from "./ArchiveShowcase.module.css";
import {
  ArchiveStartupOverlay,
  type StartupPhase,
} from "./ArchiveStartupOverlay";
import {
  ArchiveTitleOverlay,
  type ArchiveTitleOverlayHandle,
} from "./ArchiveTitleOverlay";
import { ArchiveToast, type ArchiveToastHandle } from "./ArchiveToast";
import {
  DetailAccessRegion,
  type DetailAccessRegionHandle,
} from "./DetailAccessRegion";
import { MobileControls, type MobileControlsHandle } from "./MobileControls";
import {
  MobileDetailSheet,
  type MobileDetailSheetHandle,
  type MobileSheetState,
} from "./MobileDetailSheet";
import {
  ModelVotesOverlay,
  type ModelVotesOverlayHandle,
} from "./ModelVotesOverlay";
import { SearchModal, type SearchModalHandle } from "./SearchModal";
import { copyTextToClipboard } from "./shared";
import type {
  ArchiveShowcaseHandle,
  ArchiveShowcaseProps,
  ShowcaseMode,
} from "./types";

function readSystemReducedMotion(): boolean {
  return typeof matchMedia === "function"
    ? matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;
}

function readPointerCoarse(): boolean {
  return typeof matchMedia === "function"
    ? matchMedia("(pointer: coarse)").matches
    : false;
}

export const ArchiveShowcase = forwardRef<
  ArchiveShowcaseHandle,
  ArchiveShowcaseProps
>(function ArchiveShowcase(props, ref) {
  const {
    records: rawRecords,
    columns,
    categories: rawCategories,
    modelVotes: rawModelVotes,
    coverResolver,
    resolveAssetUrl = defaultAssetUrl,
    mode: controlledMode,
    defaultMode = "archive",
    onModeChange,
    selectedId: controlledSelectedId,
    defaultSelectedIndex = 0,
    onSelectRecord,
    detailOpen: controlledDetailOpen,
    onDetailOpenChange,
    activeModelSortId: controlledSortId,
    onModelSortChange,
    skipStartupGate = true,
    reducedMotion: reducedMotionProp,
    quality: qualityProp,
    superPerformance = false,
    className,
    style,
    onReady,
    onError,
    onCopyPrompt,
    exposeWindowDebugApi = false,
    startupPortalTarget,
  } = props;

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneContainerRef = useRef<HTMLDivElement | null>(null);
  const atmosphereRef = useRef<HTMLDivElement | null>(null);
  const titleOverlayRef = useRef<ArchiveTitleOverlayHandle | null>(null);
  const coverPreviewRef = useRef<ArchiveCoverPreviewHandle | null>(null);
  const modelVotesRef = useRef<ModelVotesOverlayHandle | null>(null);
  const mobileControlsRef = useRef<MobileControlsHandle | null>(null);
  const mobileSheetRef = useRef<MobileDetailSheetHandle | null>(null);
  const detailAccessRef = useRef<DetailAccessRegionHandle | null>(null);
  const searchModalRef = useRef<SearchModalHandle | null>(null);
  const toastRef = useRef<ArchiveToastHandle | null>(null);

  const storeRef = useRef(createArchiveStore());
  const sceneRef = useRef<ArchiveScene | null>(null);

  const [storeRevision, setStoreRevision] = useState(0);
  const [uncontrolledMode, setUncontrolledMode] =
    useState<ShowcaseMode>(defaultMode);
  const activeMode = controlledMode ?? uncontrolledMode;

  const [selectedIndex, setSelectedIndex] = useState(defaultSelectedIndex);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [detailCardOpen, setDetailCardOpen] = useState(
    Boolean(controlledDetailOpen),
  );
  const [introActive, setIntroActive] = useState(false);

  const [startupPhase, setStartupPhase] = useState<StartupPhase>(() =>
    rawRecords.length === 0 ? "empty" : "loading",
  );
  const [startupOverlayVisible, setStartupOverlayVisible] = useState(
    () => rawRecords.length === 0 || !skipStartupGate,
  );
  const [startupFading, setStartupFading] = useState(false);
  const [startupError, setStartupError] = useState<unknown>(undefined);
  const [started, setStarted] = useState(false);
  const [ready, setReady] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalClosing, setModalClosing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFilter, setSearchFilter] = useState("全部作品");

  const [systemReduced, setSystemReduced] = useState(readSystemReducedMotion);
  const effectiveReduced =
    reducedMotionProp !== undefined ? reducedMotionProp : systemReduced;
  const motionPrefs = useMemo<MotionPreferences>(
    () => createMotionPreferences(undefined, effectiveReduced),
    [effectiveReduced],
  );
  const motionPrefsRef = useRef(motionPrefs);
  motionPrefsRef.current = motionPrefs;

  const [coarsePointer, setCoarsePointer] = useState(readPointerCoarse);
  const [orientation, setOrientation] = useState<"portrait" | "landscape">(
    "landscape",
  );

  const [cardPhotoOverrideSeq, setCardPhotoOverrideSeq] = useState(0);
  const cardPhotoOverridesRef = useRef(new Map<number, string | null>());
  const columnMemoryRef = useRef<number[]>([]);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const pendingDetailFocusRef = useRef(false);
  const selectedIdRef = useRef("");
  const selectedIdStableRef = useRef(false);
  const fpsRef = useRef(0);
  const activeModeRef = useRef(activeMode);
  activeModeRef.current = activeMode;
  const selectedIndexRef = useRef(selectedIndex);
  selectedIndexRef.current = selectedIndex;
  const startedRef = useRef(started);
  startedRef.current = started;
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const modalOpenRef = useRef(modalOpen);
  modalOpenRef.current = modalOpen;
  const modalClosingRef = useRef(modalClosing);
  modalClosingRef.current = modalClosing;
  const skipStartupGateRef = useRef(skipStartupGate);
  skipStartupGateRef.current = skipStartupGate;
  const controlledModeRef = useRef(controlledMode);
  controlledModeRef.current = controlledMode;
  const controlledSelectedIdRef = useRef(controlledSelectedId);
  controlledSelectedIdRef.current = controlledSelectedId;
  const controlledDetailOpenRef = useRef(controlledDetailOpen);
  controlledDetailOpenRef.current = controlledDetailOpen;
  const controlledSortIdRef = useRef(controlledSortId);
  controlledSortIdRef.current = controlledSortId;
  const startupPhaseRef = useRef<StartupPhase>(startupPhase);
  startupPhaseRef.current = startupPhase;
  const exposeWindowDebugApiRef = useRef(exposeWindowDebugApi);
  exposeWindowDebugApiRef.current = exposeWindowDebugApi;
  const runtimeTimersRef = useRef<Set<number>>(new Set());
  const focusRafRef = useRef(0);
  const loadRequestRef = useRef<AbortController | null>(null);
  const suppressDetailCallbackRef = useRef(false);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const onModeChangeRef = useRef(onModeChange);
  onModeChangeRef.current = onModeChange;
  const onSelectRecordRef = useRef(onSelectRecord);
  onSelectRecordRef.current = onSelectRecord;
  const onDetailOpenChangeRef = useRef(onDetailOpenChange);
  onDetailOpenChangeRef.current = onDetailOpenChange;
  const onModelSortChangeRef = useRef(onModelSortChange);
  onModelSortChangeRef.current = onModelSortChange;
  const onCopyPromptRef = useRef(onCopyPrompt);
  onCopyPromptRef.current = onCopyPrompt;
  const resolveAssetUrlRef = useRef(resolveAssetUrl);
  resolveAssetUrlRef.current = resolveAssetUrl;

  const [runtimeVotesOverride, setRuntimeVotesOverride] = useState<
    ModelVotePayload | null | undefined
  >(undefined);

  const effectiveVotesPayload =
    runtimeVotesOverride !== undefined ? runtimeVotesOverride : rawModelVotes;

  const modelVotes = useMemo<ModelVoteEntry[]>(() => {
    if (!effectiveVotesPayload) return [];
    try {
      return normalizeModelVotes(effectiveVotesPayload);
    } catch (error) {
      console.warn("[model-votes] 模型票数数据无效，保持空榜单。", error);
      return [];
    }
  }, [effectiveVotesPayload]);

  const effectiveQuality = useMemo<RenderQuality>(
    () =>
      superPerformance
        ? superPerformanceQuality
        : normalizeQuality(qualityProp, true),
    [qualityProp, superPerformance],
  );
  const effectiveQualityRef = useRef(effectiveQuality);
  effectiveQualityRef.current = effectiveQuality;
  const superPerformanceRef = useRef(superPerformance);
  superPerformanceRef.current = superPerformance;

  const motionActive = useCallback(
    (key: MotionKey) => motionEnabled(motionPrefsRef.current, key),
    [],
  );
  const motionIsReduced = useCallback(
    () => Object.values(motionPrefsRef.current).every((v) => !v),
    [],
  );

  const notify = useCallback(
    (message: string) => {
      toastRef.current?.show(message, motionActive("surfaceTransitions"));
    },
    [motionActive],
  );

  const returnFocusToScene = useCallback(() => {
    sceneContainerRef.current?.focus({ preventScroll: true });
  }, []);

  const scheduleTimeout = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(() => {
      runtimeTimersRef.current.delete(id);
      fn();
    }, delayMs);
    runtimeTimersRef.current.add(id);
    return id;
  }, []);

  const dispatchDataChange = useCallback(
    (kind: "replace" | "update" | "reorder" = "replace") => {
      window.dispatchEvent(
        new CustomEvent("rhine:data-change", {
          detail: {
            kind,
            ...storeRef.current.getArchiveDatasetSnapshot(),
          },
        }),
      );
    },
    [],
  );

  useEffect(() => {
    const timers = runtimeTimersRef.current;
    return () => {
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
      if (focusRafRef.current) {
        cancelAnimationFrame(focusRafRef.current);
        focusRafRef.current = 0;
      }
      loadRequestRef.current?.abort();
      loadRequestRef.current = null;
    };
  }, []);

  const rebuildColumnMemory = useCallback((idx: number) => {
    const store = storeRef.current;
    columnMemoryRef.current = store.archiveColumns.map(
      (_, lane) => store.columnFiles(lane)[0] ?? 0,
    );
    if (
      store.records.length > 0 &&
      idx >= 0 &&
      idx < store.records.length
    ) {
      columnMemoryRef.current[store.fileLocation(idx).lane] = idx;
    }
  }, []);

  const prewarmDatasetProviders = useCallback(() => {
    if (activeModeRef.current === "detail") return;
    const store = storeRef.current;
    const initialProvider = modelProvider(
      store.records[selectedIndexRef.current]?.en ?? "",
    );
    titleOverlayRef.current?.prewarmProviders(
      new Set(
        store.records
          .map((record) => modelProvider(record.en))
          .filter(
            (p): p is ModelProvider => Boolean(p) && p !== initialProvider,
          ),
      ),
    );
  }, []);

  // Sync incoming dataset props into the component-scoped store.
  const hasMountedStoreRef = useRef(false);
  useEffect(() => {
    if (!rawRecords.length) {
      if (hasMountedStoreRef.current || storeRef.current.records.length > 0) {
        storeRef.current = createArchiveStore();
        cardPhotoOverridesRef.current.clear();
        setCardPhotoOverrideSeq((s) => s + 1);
        setHoveredIndex(null);
        setSelectedIndex(0);
        selectedIndexRef.current = 0;
        selectedIdRef.current = "";
        selectedIdStableRef.current = false;
        columnMemoryRef.current = [];
        setModalOpen(false);
        setModalClosing(false);
        setReady(false);
        readyRef.current = false;
        setStarted(false);
        startedRef.current = false;
        setDetailCardOpen(Boolean(controlledDetailOpenRef.current));
        setStoreRevision((v) => v + 1);
        hasMountedStoreRef.current = false;
      }
      setStartupPhase("empty");
      setStartupOverlayVisible(true);
      setStartupFading(false);
      setStartupError(undefined);
      return;
    }
    const payload: ArchiveDatasetInput = {
      records: [...rawRecords],
      ...(columns ? { columns: [...columns] } : {}),
      ...(rawCategories ? { categories: [...rawCategories] } : {}),
      ...(coverResolver !== undefined ? { coverResolver } : {}),
    };
    const store = storeRef.current;
    const prevStable = selectedIdStableRef.current;
    const prevId = selectedIdRef.current;
    store.setArchiveDataset(payload);
    cardPhotoOverridesRef.current.clear();
    setCardPhotoOverrideSeq((s) => s + 1);

    const controlledTargetId = controlledSelectedIdRef.current;
    const controlledIdx =
      controlledTargetId !== undefined
        ? store.records.findIndex((r) => r.id === controlledTargetId)
        : -1;
    const preserved =
      controlledIdx >= 0
        ? controlledIdx
        : prevStable && store.hasStableArchiveId(prevId)
          ? store.records.findIndex((r) => r.id === prevId)
          : -1;
    const nextIdx =
      preserved >= 0
        ? preserved
        : Math.max(0, Math.min(store.records.length - 1, defaultSelectedIndex));

    setSelectedIndex(nextIdx);
    selectedIndexRef.current = nextIdx;
    const rec = store.records[nextIdx];
    selectedIdRef.current = rec?.id ?? "";
    selectedIdStableRef.current = rec
      ? store.hasStableArchiveId(rec.id)
      : false;
    setHoveredIndex(null);
    setSearchFilter(store.categories[0] ?? "全部作品");
    rebuildColumnMemory(nextIdx);
    sceneRef.current?.reloadData(nextIdx);
    setStoreRevision((v) => v + 1);
    if (startedRef.current) prewarmDatasetProviders();
    hasMountedStoreRef.current = true;
  }, [
    rawRecords,
    columns,
    rawCategories,
    coverResolver,
    defaultSelectedIndex,
    prewarmDatasetProviders,
    rebuildColumnMemory,
  ]);

  // Sync controlled selectedId prop if provided.
  useEffect(() => {
    if (controlledSelectedId === undefined) return;
    const store = storeRef.current;
    if (!store.records.length) return;
    const idx = store.records.findIndex((r) => r.id === controlledSelectedId);
    if (idx < 0 || idx === selectedIndexRef.current) return;
    setSelectedIndex(idx);
    selectedIndexRef.current = idx;
    selectedIdRef.current = store.records[idx].id;
    selectedIdStableRef.current = store.hasStableArchiveId(
      store.records[idx].id,
    );
    rebuildColumnMemory(idx);
    sceneRef.current?.select(idx);
  }, [controlledSelectedId, storeRevision, rebuildColumnMemory]);

  // Sync controlled detailOpen prop if provided.
  useEffect(() => {
    if (controlledDetailOpen === undefined) return;
    setDetailCardOpen(controlledDetailOpen);
    const scene = sceneRef.current;
    if (!scene) return;
    suppressDetailCallbackRef.current = true;
    try {
      if (ready && started && activeMode === "detail") {
        scene.setDetailCardOpen(controlledDetailOpen);
      } else if (!controlledDetailOpen) {
        scene.setDetailCardOpen(false);
      }
    } finally {
      suppressDetailCallbackRef.current = false;
    }
  }, [controlledDetailOpen, ready, started, activeMode]);

  // Sync controlled activeModelSortId prop if provided.
  useEffect(() => {
    if (controlledSortId === undefined) return;
    const store = storeRef.current;
    if (!store.records.length) return;
    const current = store.getActiveModelSortId();
    if (current === controlledSortId) return;
    if (controlledSortId === null) {
      store.sortArchiveByModel(null);
    } else {
      const matched = modelVotes.find(
        (m) => m.id === controlledSortId || m.name === controlledSortId,
      );
      store.sortArchiveByModel(
        matched
          ? { id: matched.id, name: matched.name, provider: matched.provider }
          : {
              id: controlledSortId,
              name: controlledSortId,
              provider: modelProvider(controlledSortId),
            },
      );
    }
    const controlledIdx =
      controlledSelectedIdRef.current !== undefined
        ? store.records.findIndex(
            (r) => r.id === controlledSelectedIdRef.current,
          )
        : -1;
    const nextIdx = controlledIdx >= 0 ? controlledIdx : 0;
    setSelectedIndex(nextIdx);
    selectedIndexRef.current = nextIdx;
    const rec = store.records[nextIdx];
    selectedIdRef.current = rec?.id ?? "";
    selectedIdStableRef.current = rec
      ? store.hasStableArchiveId(rec.id)
      : false;
    rebuildColumnMemory(nextIdx);
    const animateSort = startedRef.current && motionActive("selectionTransition");
    sceneRef.current?.reloadData(nextIdx, {
      animate: animateSort,
      rearrange: animateSort && motionActive("selectionWave"),
    });
    setStoreRevision((v) => v + 1);
    if (exposeWindowDebugApiRef.current) {
      dispatchDataChange("reorder");
    }
  }, [
    controlledSortId,
    storeRevision,
    modelVotes,
    motionActive,
    rebuildColumnMemory,
    dispatchDataChange,
  ]);

  // Listen to system reduced motion changes.
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e: MediaQueryListEvent) => setSystemReduced(e.matches);
    query.addEventListener?.("change", onChange);
    return () => query.removeEventListener?.("change", onChange);
  }, []);

  // Apply motion & quality updates to running 3D scene.
  useEffect(() => {
    if (!motionActive("rollingText")) {
      titleOverlayRef.current?.finish();
    }
    if (!motionActive("surfaceTransitions")) {
      titleOverlayRef.current?.finish();
      coverPreviewRef.current?.finish();
      modelVotesRef.current?.finish();
      searchModalRef.current?.finish();
      mobileControlsRef.current?.finish();
      mobileSheetRef.current?.finish();
    }
    sceneRef.current?.setMotion(motionPrefs);
    sceneRef.current?.setSuperPerformance(superPerformance);
    sceneRef.current?.setQuality(effectiveQuality);
  }, [motionPrefs, motionActive, superPerformance, effectiveQuality]);

  // Sync mode changes into 3D scene and overlays.
  const prevModeRef = useRef<ShowcaseMode>(activeMode);
  const setMode = useCallback((next: ShowcaseMode) => {
    if (controlledModeRef.current === undefined) {
      setUncontrolledMode(next);
    }
    if (next !== activeModeRef.current) {
      onModeChangeRef.current?.(next);
    }
  }, []);

  useEffect(() => {
    const previousMode = prevModeRef.current;
    prevModeRef.current = activeMode;
    if (activeMode !== "archive") {
      setHoveredIndex(null);
      titleOverlayRef.current?.finish();
    }
    if (stageRef.current) {
      stageRef.current.dataset.mode = activeMode;
    }
    if (previousMode !== activeMode) {
      sceneRef.current?.resize();
    }
    if (previousMode === "detail" && activeMode !== "detail") {
      pendingDetailFocusRef.current = false;
      if (!modalOpenRef.current && activeMode === "archive") {
        sceneContainerRef.current?.focus({ preventScroll: true });
      }
    }
    sceneRef.current?.setMode(activeMode);
    if (startedRef.current) {
      const surfaceMotion = motionActive("surfaceTransitions");
      modelVotesRef.current?.setArchiveVisible(
        activeMode === "archive",
        surfaceMotion,
      );
    }
    if (activeMode === "detail" && previousMode !== "detail") {
      pendingDetailFocusRef.current = true;
    }
  }, [activeMode, motionActive]);

  const closeModal = useCallback(
    (afterClose?: () => void) => {
      if (!modalOpenRef.current) {
        afterClose?.();
        return;
      }
      if (modalClosingRef.current) return;
      setModalClosing(true);
      const reduced = !motionActive("surfaceTransitions");
      searchModalRef.current?.hide(reduced, () => {
        setModalOpen(false);
        setModalClosing(false);
        modelVotesRef.current?.setPaused(false);
        const prev = previousFocusRef.current;
        previousFocusRef.current = null;
        if (
          prev &&
          prev.isConnected &&
          !prev.closest("[inert]") &&
          typeof prev.focus === "function"
        ) {
          prev.focus({ preventScroll: true });
        }
        if (
          !prev ||
          !prev.isConnected ||
          Boolean(prev.closest("[inert]")) ||
          document.activeElement !== prev
        ) {
          returnFocusToScene();
        }
        if (focusRafRef.current) cancelAnimationFrame(focusRafRef.current);
        focusRafRef.current = requestAnimationFrame(() => {
          focusRafRef.current = 0;
          const active = document.activeElement;
          if (
            !active ||
            active === document.body ||
            Boolean(active.closest("#modal-root"))
          ) {
            returnFocusToScene();
          }
        });
        afterClose?.();
      });
    },
    [motionActive, returnFocusToScene],
  );

  const openModal = useCallback(() => {
    if (!readyRef.current || modalClosingRef.current) return;
    if (!modalOpenRef.current) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
    }
    setModalClosing(false);
    setModalOpen(true);
    modelVotesRef.current?.setPaused(true);
    setSearchQuery("");
    setSearchFilter(storeRef.current.categories[0] ?? "全部作品");
  }, []);

  const selectIndex = useCallback(
    (index: number, navigation?: ArchiveNavigation) => {
      const store = storeRef.current;
      if (!store.records.length) return;
      const next = wrap(Math.trunc(index), store.records.length);
      setSelectedIndex(next);
      selectedIndexRef.current = next;
      const rec = store.records[next];
      selectedIdRef.current = rec.id;
      selectedIdStableRef.current = store.hasStableArchiveId(rec.id);
      setHoveredIndex(null);
      columnMemoryRef.current[store.fileLocation(next).lane] = next;
      if (activeModeRef.current === "detail") setMode("archive");
      sceneRef.current?.select(next, navigation);
      mobileSheetRef.current?.clearCopiedFeedback();
      onSelectRecordRef.current?.(rec, next);
      if (controlledSelectedIdRef.current !== undefined) {
        scheduleTimeout(() => {
          const expected = controlledSelectedIdRef.current;
          if (expected === undefined) return;
          const activeStore = storeRef.current;
          if (activeStore.records[selectedIndexRef.current]?.id === expected) {
            return;
          }
          const expectedIdx = activeStore.records.findIndex(
            (r) => r.id === expected,
          );
          if (expectedIdx >= 0) {
            setSelectedIndex(expectedIdx);
            selectedIndexRef.current = expectedIdx;
            selectedIdRef.current = activeStore.records[expectedIdx].id;
            selectedIdStableRef.current = activeStore.hasStableArchiveId(
              activeStore.records[expectedIdx].id,
            );
            rebuildColumnMemory(expectedIdx);
            sceneRef.current?.select(expectedIdx);
          }
        }, 0);
      }
    },
    [rebuildColumnMemory, scheduleTimeout, setMode],
  );

  const stepFile = useCallback(
    (direction: number) => {
      const store = storeRef.current;
      const files = store.columnFiles(
        store.fileLocation(selectedIndexRef.current).lane,
      );
      if (files.length < 2) return;
      selectIndex(
        files[
          wrap(files.indexOf(selectedIndexRef.current) + direction, files.length)
        ],
        { axis: "row", direction },
      );
    },
    [selectIndex],
  );

  const stepColumn = useCallback(
    (direction: number) => {
      const store = storeRef.current;
      if (store.archiveColumns.length < 2) return;
      const lane = store.fileLocation(selectedIndexRef.current).lane;
      const next = wrap(lane + direction, store.archiveColumns.length);
      selectIndex(columnMemoryRef.current[next] ?? 0, {
        axis: "lane",
        direction,
      });
    },
    [selectIndex],
  );

  const openFile = useCallback(() => {
    if (!readyRef.current) return;
    closeModal(() => setMode("detail"));
  }, [closeModal, setMode]);

  const applyModelSort = useCallback(
    (target: ArchiveModelSortTarget | null) => {
      const store = storeRef.current;
      if (target && target.id === store.getActiveModelSortId()) {
        const reset = store.sortArchiveByModel(null);
        onModelSortChangeRef.current?.(reset.activeId);
        setSelectedIndex(0);
        selectedIndexRef.current = 0;
        rebuildColumnMemory(0);
        sceneRef.current?.reloadData(0, {
          animate: motionActive("selectionTransition"),
          rearrange:
            motionActive("selectionTransition") && motionActive("selectionWave"),
        });
        setStoreRevision((v) => v + 1);
        if (exposeWindowDebugApiRef.current && reset.changed) {
          dispatchDataChange("reorder");
        }
        return reset;
      }
      const result = store.sortArchiveByModel(target);
      if (target !== null && result.matchCount === 0) {
        if (stageRef.current?.dataset.orientation === "portrait") {
          modelVotesRef.current?.setOpen(false);
        }
        notify(`当前档案库暂无 ${target.name} 对应作品`);
        return result;
      }
      onModelSortChangeRef.current?.(result.activeId);
      setSelectedIndex(0);
      selectedIndexRef.current = 0;
      rebuildColumnMemory(0);
      sceneRef.current?.reloadData(0, {
        animate: motionActive("selectionTransition"),
        rearrange:
          motionActive("selectionTransition") && motionActive("selectionWave"),
      });
      setStoreRevision((v) => v + 1);
      if (exposeWindowDebugApiRef.current && result.changed) {
        dispatchDataChange("reorder");
      }
      return result;
    },
    [dispatchDataChange, motionActive, notify, rebuildColumnMemory],
  );

  // Viewport fitting via ResizeObserver on component container + visualViewport + coarse pointer.
  const prevLayoutKeyRef = useRef("");
  const fit = useCallback(() => {
    const viewport = viewportRef.current;
    const stage = stageRef.current;
    if (!viewport || !stage) return;
    const coarse = readPointerCoarse();
    setCoarsePointer(coarse);
    const vw = viewport.clientWidth || window.innerWidth || 1920;
    const vh = viewport.clientHeight || window.innerHeight || 1080;
    const { width, height, scale, kind, orientation: nextOrient } =
      viewportLayout(vw, vh, coarse);
    setOrientation(nextOrient);
    stage.style.width = `${width}px`;
    stage.style.height = `${height}px`;
    stage.style.transform = `translate(-50%, -50%) scale(${scale})`;
    stage.dataset.layout = kind;
    stage.dataset.orientation = nextOrient;
    stage.dataset.touch = String(coarse);
    stage.style.setProperty("--stage-scale", String(scale));
    const visible = window.visualViewport;
    const rect = viewport.getBoundingClientRect();
    const stageTop = rect.top + (vh - height * scale) / 2;
    stage.style.setProperty(
      "--modal-top",
      `${Math.max(0, (visible?.offsetTop ?? 0) - stageTop) / scale}px`,
    );
    stage.style.setProperty(
      "--modal-height",
      `${Math.min(height, (visible?.height ?? vh) / scale)}px`,
    );
    viewport.style.setProperty("--scale", String(scale));

    const layoutKey = JSON.stringify([
      width,
      height,
      scale,
      kind,
      nextOrient,
      devicePixelRatio,
    ]);
    if (layoutKey !== prevLayoutKeyRef.current) {
      prevLayoutKeyRef.current = layoutKey;
      sceneRef.current?.resize();
    }
    coverPreviewRef.current?.resize();
    modelVotesRef.current?.resize();
  }, []);

  useEffect(() => {
    fit();
    const viewport = viewportRef.current;
    const ro =
      typeof ResizeObserver === "function" && viewport
        ? new ResizeObserver(() => fit())
        : null;
    if (ro && viewport) ro.observe(viewport);
    window.addEventListener("resize", fit);
    window.visualViewport?.addEventListener("resize", fit);
    window.visualViewport?.addEventListener("scroll", fit);
    const coarseQuery =
      typeof matchMedia === "function" ? matchMedia("(pointer: coarse)") : null;
    coarseQuery?.addEventListener?.("change", fit);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", fit);
      window.visualViewport?.removeEventListener("resize", fit);
      window.visualViewport?.removeEventListener("scroll", fit);
      coarseQuery?.removeEventListener?.("change", fit);
    };
  }, [fit]);

  const completeStartup = useCallback(() => {
    if (startedRef.current || !readyRef.current) return;
    startedRef.current = true;
    setStarted(true);
    setStartupPhase("started");
    const fade = motionActive("surfaceTransitions") ? 600 : 0;
    setStartupFading(true);
    const initialMode = activeModeRef.current;
    if (stageRef.current) stageRef.current.dataset.mode = initialMode;
    sceneRef.current?.setMode(initialMode);
    sceneRef.current?.revealImmediately();
    if (initialMode !== "detail") sceneRef.current?.playIntro();
    if (initialMode === "detail" && controlledDetailOpenRef.current) {
      suppressDetailCallbackRef.current = true;
      try {
        sceneRef.current?.setDetailCardOpen(true);
      } finally {
        suppressDetailCallbackRef.current = false;
      }
    }
    if (initialMode === "archive" && !sceneRef.current?.isIntroActive) {
      modelVotesRef.current?.startIntro(false);
    }
    if (stageRef.current) stageRef.current.inert = false;
    scheduleTimeout(() => {
      const loadingEl =
        startupPortalTarget ?? viewportRef.current?.querySelector("#loading");
      const restoreFocus =
        Boolean(loadingEl?.contains(document.activeElement)) ||
        document.activeElement === document.body;
      setStartupOverlayVisible(false);
      setStartupFading(false);
      if (restoreFocus && activeModeRef.current === "archive") {
        returnFocusToScene();
      }
    }, fade);
    if (initialMode !== "detail") {
      scheduleTimeout(() => prewarmDatasetProviders(), 3500);
    }
  }, [
    motionActive,
    prewarmDatasetProviders,
    returnFocusToScene,
    scheduleTimeout,
    startupPortalTarget,
  ]);

  // Mount & dispose the Three.js ArchiveScene and rAF loop when non-empty data exists.
  const hasRecords = rawRecords.length > 0;
  useEffect(() => {
    if (!hasRecords) return;
    const container = sceneContainerRef.current;
    if (!container) return;

    let cancelled = false;
    let rafId = 0;
    let frameCount = 0;
    let frameStart = performance.now();
    let lastRenderedAt = -Infinity;
    let lastFrameError = "";

    setReady(false);
    readyRef.current = false;
    setStarted(false);
    startedRef.current = false;
    setStartupPhase("loading");
    setStartupOverlayVisible(!skipStartupGateRef.current);
    setStartupFading(false);
    setStartupError(undefined);

    const scene = new ArchiveScene(
      container,
      undefined,
      false,
      "baseline",
      storeRef.current,
      (path) => resolveAssetUrlRef.current(path),
    );
    sceneRef.current = scene;

    scene.onSelect = (i, cell) => {
      if (activeModeRef.current !== "archive" || modalOpenRef.current) return;
      selectIndex(i, cell ? { cell } : undefined);
    };
    scene.onOpen = (i) => {
      if (activeModeRef.current !== "archive" || modalOpenRef.current) return;
      if (i !== selectedIndexRef.current) selectIndex(i);
      openFile();
    };
    scene.onHover = (i) => {
      if (activeModeRef.current !== "archive" || modalOpenRef.current) {
        setHoveredIndex(null);
        return;
      }
      setHoveredIndex(i);
    };
    scene.onNavigate = (axis, direction) => {
      if (activeModeRef.current !== "archive" || modalOpenRef.current) return;
      if (axis === "lane") stepColumn(direction);
      else stepFile(direction);
    };
    scene.onIntroChange = (active) => {
      setIntroActive(active);
      if (!startedRef.current) return;
      if (activeModeRef.current === "archive") {
        if (active) {
          modelVotesRef.current?.startIntro(motionActive("surfaceTransitions"));
        } else {
          modelVotesRef.current?.interruptIntro();
        }
      }
    };
    scene.onDetailCardOpenChange = () => {
      if (suppressDetailCallbackRef.current) return;
      const nextOpen = scene.isDetailCardOpen;
      if (controlledDetailOpenRef.current === undefined) {
        setDetailCardOpen(nextOpen);
        onDetailOpenChangeRef.current?.(nextOpen);
      } else {
        onDetailOpenChangeRef.current?.(nextOpen);
        scheduleTimeout(() => {
          const expected = controlledDetailOpenRef.current;
          if (expected === undefined || sceneRef.current !== scene) return;
          if (scene.isDetailCardOpen !== Boolean(expected)) {
            suppressDetailCallbackRef.current = true;
            try {
              scene.setDetailCardOpen(Boolean(expected));
            } finally {
              suppressDetailCallbackRef.current = false;
            }
          }
          setDetailCardOpen(Boolean(expected));
        }, 0);
      }
    };
    scene.onCopyPrompt = async (text) => {
      const targetRecord = storeRef.current.records[selectedIndexRef.current];
      let copied: boolean;
      try {
        if (onCopyPromptRef.current && targetRecord) {
          const res = await onCopyPromptRef.current(text, targetRecord);
          copied =
            res === undefined ? await copyTextToClipboard(text) : Boolean(res);
        } else {
          copied = await copyTextToClipboard(text);
        }
      } catch {
        copied = false;
      }
      if (copied && targetRecord) {
        mobileSheetRef.current?.showCopiedFeedback(targetRecord);
      }
      notify(copied ? "已复制第一轮提示词" : "复制失败，请检查浏览器剪贴板权限");
      return copied;
    };
    scene.onCopySelection = async (text) => {
      const copied = await copyTextToClipboard(text);
      notify(copied ? "已复制选中文本" : "复制失败，请检查浏览器剪贴板权限");
      return copied;
    };

    const frameInterval = () => {
      const cap = effectiveQualityRef.current.frameRate;
      if (!cap) return 0;
      const focused =
        typeof document.hasFocus !== "function" || document.hasFocus();
      if (!focused && !document.hidden) {
        return 1000 / Math.min(cap, 20);
      }
      const settled =
        !document.hidden && (scene.isIdle || scene.isSettled);
      return 1000 / (settled ? Math.min(cap, 15) : cap);
    };

    const frame = (ms: number) => {
      if (cancelled) return;
      try {
        if (!document.hidden) {
          const interval = frameInterval();
          const elapsed = ms - lastRenderedAt;
          const tolerance = 1.5;
          if (elapsed >= interval - tolerance) {
            lastRenderedAt =
              interval > 0 && Number.isFinite(elapsed)
                ? lastRenderedAt +
                  Math.max(1, Math.floor((elapsed + tolerance) / interval)) *
                    interval
                : ms;
            scene.update(ms / 1000);
            lastFrameError = "";
            if (
              activeModeRef.current === "detail" &&
              pendingDetailFocusRef.current &&
              scene.detailVisibility >= 0.1 &&
              !modalOpenRef.current
            ) {
              if (!container.closest("[inert]")) {
                container.focus({ preventScroll: true });
                if (document.activeElement === container) {
                  pendingDetailFocusRef.current = false;
                }
              }
            }
            frameCount++;
            if (ms - frameStart > 1000) {
              const nextFps = (frameCount * 1000) / (ms - frameStart);
              fpsRef.current = nextFps;
              frameStart = ms;
              frameCount = 0;
              container.dataset.fps = String(Math.round(nextFps));
            }
          }
        }
      } catch (error) {
        const key =
          error instanceof Error
            ? `${error.name}:${error.message}`
            : String(error);
        if (key !== lastFrameError) {
          lastFrameError = key;
          console.error(
            "[archive] 渲染帧更新异常，已保持循环继续运行。",
            error,
          );
        }
      } finally {
        if (!cancelled) {
          rafId = requestAnimationFrame(frame);
        }
      }
    };

    const wakeScene = () => scene.wake();
    for (const type of [
      "pointermove",
      "pointerdown",
      "keydown",
      "wheel",
    ] as const) {
      document.addEventListener(type, wakeScene, {
        passive: true,
        capture: true,
      });
    }

    const cleanupGamepad = enableGamepad();

    void (async () => {
      try {
        await Promise.all([
          scene.load(),
          document.fonts
            ?.load?.("700 40px MiSans", "DEEPDEMOS AI DEMO ARCHIVE")
            .catch(() => []),
        ]);
        if (cancelled) return;
        modelVotesRef.current?.resize();
        await document.fonts
          ?.load?.(
            "700 28px MiSans",
            `DEEPDEMOS ${storeRef.current.records[selectedIndexRef.current]?.title ?? ""}`,
          )
          .catch(() => []);
        if (cancelled) return;
        scene.setMotion(motionPrefsRef.current);
        scene.setSuperPerformance(superPerformanceRef.current);
        scene.setQuality(effectiveQualityRef.current);
        scene.select(selectedIndexRef.current);
        if (activeModeRef.current !== "detail") {
          await scene.warmUpOverview();
        }
        if (cancelled) return;
        readyRef.current = true;
        setReady(true);
        frameStart = performance.now();
        frameCount = 0;
        lastRenderedAt = -Infinity;
        rafId = requestAnimationFrame(frame);
        if (skipStartupGateRef.current) {
          completeStartup();
        } else {
          setStartupPhase("waiting");
        }
        onReadyRef.current?.();
      } catch (error) {
        if (cancelled) return;
        console.error(error);
        setStartupError(error);
        setStartupPhase("error");
        setStartupOverlayVisible(true);
        onErrorRef.current?.(error);
      }
    })();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      cleanupGamepad();
      for (const type of [
        "pointermove",
        "pointerdown",
        "keydown",
        "wheel",
      ] as const) {
        document.removeEventListener(type, wakeScene, { capture: true });
      }
      scene.dispose();
      if (sceneRef.current === scene) {
        sceneRef.current = null;
      }
    };
  }, [
    hasRecords,
    completeStartup,
    motionActive,
    notify,
    openFile,
    scheduleTimeout,
    selectIndex,
    stepColumn,
    stepFile,
  ]);

  // Global keyboard & copy handlers scoped to mounted showcase.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!startedRef.current || e.defaultPrevented) return;
      const active = document.activeElement;
      const inShowcase =
        modalOpenRef.current ||
        !active ||
        active === document.body ||
        Boolean(viewportRef.current?.contains(active));
      if (!inShowcase) return;
      if (modalClosingRef.current) {
        e.preventDefault();
        return;
      }
      const typing =
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable);

      if (e.key === "Escape") {
        if (modalOpenRef.current) closeModal();
        else if (activeModeRef.current === "detail") {
          if (sceneRef.current?.isDetailCardOpen) {
            sceneRef.current.setDetailCardOpen(false);
          } else {
            setMode("archive");
          }
        }
        return;
      }

      if (modalOpenRef.current && e.key === "Tab") {
        const modalRoot = viewportRef.current?.querySelector("#modal-root");
        if (!modalRoot) return;
        const focusables = [
          ...modalRoot.querySelectorAll<HTMLElement>(
            'a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]',
          ),
        ];
        const visible = focusables.filter(
          (el) =>
            el.tabIndex >= 0 &&
            !el.matches(":disabled") &&
            el.getClientRects().length > 0,
        );
        const first = visible[0];
        const last = visible.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
        return;
      }

      if (typing || modalOpenRef.current || !readyRef.current) return;
      const hasModifier = e.ctrlKey || e.metaKey || e.altKey;
      if (!hasModifier && e.key === "/") {
        e.preventDefault();
        openModal();
      }
      const mobileSheetEl = viewportRef.current?.querySelector(
        "#mobile-detail-sheet",
      );
      if (
        detailAccessRef.current?.containsActiveElement() ||
        Boolean(mobileSheetEl?.contains(document.activeElement))
      ) {
        return;
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        !e.shiftKey &&
        e.key.toLowerCase() === "a" &&
        activeModeRef.current === "detail" &&
        sceneRef.current?.isDetailCardOpen
      ) {
        if (sceneRef.current.selectAllDetailText()) {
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
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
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
        if (activeModeRef.current === "archive") {
          openFile();
        } else if (sceneRef.current) {
          const open = !sceneRef.current.isDetailCardOpen;
          if (controlledDetailOpenRef.current !== undefined) {
            onDetailOpenChangeRef.current?.(open);
            return;
          }
          const willUsePortraitSheet =
            readPointerCoarse() &&
            stageRef.current?.dataset.orientation === "portrait" &&
            Boolean(storeRef.current.records[selectedIndexRef.current]);
          if (!open && willUsePortraitSheet) {
            mobileSheetRef.current?.queueBarExpandFocus();
          }
          sceneRef.current.setDetailCardOpen(open);
          if (willUsePortraitSheet) {
            if (open) mobileSheetRef.current?.focusCollapse();
            else mobileSheetRef.current?.focusExpand();
          } else {
            detailAccessRef.current?.focusToggle();
          }
        }
      }
    };

    const onCopy = (e: ClipboardEvent) => {
      if (
        !startedRef.current ||
        activeModeRef.current !== "detail" ||
        !sceneRef.current?.isDetailCardOpen ||
        modalOpenRef.current
      ) {
        return;
      }
      const active = document.activeElement;
      const inShowcase =
        !active ||
        active === document.body ||
        Boolean(viewportRef.current?.contains(active));
      if (!inShowcase) return;
      if (
        active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement ||
        (active instanceof HTMLElement && active.isContentEditable)
      ) {
        return;
      }
      const domSelection = window.getSelection()?.toString() ?? "";
      if (domSelection.length > 0) return;
      const selectedText = sceneRef.current.getSelectedDetailText();
      if (!selectedText) return;
      if (e.clipboardData) {
        e.clipboardData.setData("text/plain", selectedText);
        e.preventDefault();
        sceneRef.current.markDetailSelectionCopied();
        notify("已复制选中文本");
      } else {
        e.preventDefault();
        void sceneRef.current.copySelectedDetailText();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("copy", onCopy);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("copy", onCopy);
    };
  }, [closeModal, notify, openFile, openModal, setMode, stepColumn, stepFile]);

  const buildStats = useCallback(
    () => ({
      ...sceneRef.current?.getStats(),
      fps: Math.round(fpsRef.current),
      mode: activeModeRef.current,
      ready: readyRef.current,
      startup: startedRef.current ? "started" : startupPhaseRef.current,
      motion: {
        reduced: motionIsReduced(),
        preset: motionPresetFor(motionPrefsRef.current),
      },
      selected:
        storeRef.current.records[selectedIndexRef.current]?.id ?? "",
      modelVotes: modelVotesRef.current?.stats() ?? {
        phase: "hidden",
        expanded: false,
        count: 0,
        activeSort: null,
      },
    }),
    [motionIsReduced],
  );

  useImperativeHandle(
    ref,
    () => ({
      setMode,
      selectIndex: (i) => selectIndex(i),
      setDetailOpen: (open) => sceneRef.current?.setDetailCardOpen(Boolean(open)),
      replayIntro: () => sceneRef.current?.playIntro(),
      sortByModel: (idOrName) => {
        if (idOrName == null) return applyModelSort(null);
        const clean = String(idOrName).trim();
        if (!clean) return applyModelSort(null);
        const matched = modelVotes.find(
          (item) => item.id === clean || item.name === clean,
        );
        return applyModelSort(
          matched
            ? { id: matched.id, name: matched.name, provider: matched.provider }
            : { id: clean, name: clean, provider: modelProvider(clean) },
        );
      },
      setModelVotesOpen: (open) =>
        modelVotesRef.current?.setOpen(Boolean(open)),
      openSearch: openModal,
      closeSearch: () => closeModal(),
      getStats: buildStats,
    }),
    [
      applyModelSort,
      buildStats,
      closeModal,
      modelVotes,
      openModal,
      selectIndex,
      setMode,
    ],
  );

  // Optional debug API on window.rhine for standalone preview / Playwright scripts.
  useEffect(() => {
    if (!exposeWindowDebugApi) return;
    const applyRuntimePayload = (payload: ArchiveDataPayload) => {
      const snapshot = storeRef.current.setArchiveDataset(payload);
      if (
        payload &&
        !Array.isArray(payload) &&
        payload.modelVotes !== undefined
      ) {
        const normalized = payload.modelVotes
          ? normalizeModelVotes(payload.modelVotes)
          : [];
        setRuntimeVotesOverride(payload.modelVotes);
        window.dispatchEvent(
          new CustomEvent("rhine:model-votes-change", { detail: normalized }),
        );
      }
      cardPhotoOverridesRef.current.clear();
      setCardPhotoOverrideSeq((v) => v + 1);
      setHoveredIndex(null);
      setSelectedIndex(0);
      selectedIndexRef.current = 0;
      const firstRec = storeRef.current.records[0];
      selectedIdRef.current = firstRec?.id ?? "";
      selectedIdStableRef.current = firstRec
        ? storeRef.current.hasStableArchiveId(firstRec.id)
        : false;
      setSearchFilter(storeRef.current.categories[0] ?? "全部作品");
      rebuildColumnMemory(0);
      sceneRef.current?.reloadData(0);
      setStoreRevision((v) => v + 1);
      dispatchDataChange("replace");
      return snapshot;
    };
    const rhineDebug = {
      archive: () => setMode("archive"),
      detail: () => openFile(),
      setDetailCardOpen: (open: boolean) =>
        sceneRef.current?.setDetailCardOpen(Boolean(open)),
      select: (i: number) => {
        if (!storeRef.current.records.length || !Number.isFinite(i)) return;
        selectIndex(i);
      },
      replayIntro: () => sceneRef.current?.playIntro(),
      slotLightGain: (gain: number) =>
        sceneRef.current?.setOverviewSlotLightGain(gain),
      setCardPhoto: (src: string | null, index?: number) => {
        const len = storeRef.current.records.length;
        if (!len) return;
        const target =
          index === undefined || !Number.isFinite(index)
            ? selectedIndexRef.current
            : Math.max(0, Math.min(len - 1, Math.floor(index)));
        const safeSrc = src === null ? null : sanitizeCoverUrl(src) ?? null;
        if (src !== null && safeSrc === null) return;
        sceneRef.current?.setCardPhoto(safeSrc, target);
        cardPhotoOverridesRef.current.set(target, safeSrc);
        setCardPhotoOverrideSeq((v) => v + 1);
      },
      setCardStats: (
        stats: { sample?: string; downloads?: number; comments?: number } | null,
        index?: number,
      ) => sceneRef.current?.setCardStats(stats, index),
      setData: (payload: ArchiveDataPayload) => applyRuntimePayload(payload),
      loadData: async (url: string, options?: FetchAdapterOptions) => {
        loadRequestRef.current?.abort();
        const controller = new AbortController();
        loadRequestRef.current = controller;
        try {
          const payload = await createFetchAdapter(url, options).load(
            controller.signal,
          );
          if (controller.signal.aborted) throw controller.signal.reason;
          return applyRuntimePayload(payload);
        } finally {
          if (loadRequestRef.current === controller) {
            loadRequestRef.current = null;
          }
        }
      },
      updateRecord: (
        idOrIndex: string | number,
        patch: Partial<ArchiveRecordInput>,
      ) => {
        const ev = storeRef.current.updateArchiveRecord(idOrIndex, patch);
        if (ev && ev.kind === "update") {
          if (ev.layoutChanged) {
            sceneRef.current?.reloadData(selectedIndexRef.current);
          } else {
            sceneRef.current?.refreshRecord(ev.updatedIndex, {
              coverChanged: false,
              statsChanged: ev.statsChanged,
            });
          }
          setStoreRevision((v) => v + 1);
          dispatchDataChange("update");
        }
        return ev;
      },
      setCoverResolver: (fn: ArchiveCoverResolver | null) => {
        storeRef.current.setCoverResolver(fn);
        cardPhotoOverridesRef.current.clear();
        setCardPhotoOverrideSeq((v) => v + 1);
        sceneRef.current?.reloadData(selectedIndexRef.current);
        setStoreRevision((v) => v + 1);
      },
      getData: storeRef.current.getArchiveDatasetSnapshot,
      setModelVotes: (payload: ModelVotePayload | null) => {
        const normalized = payload ? normalizeModelVotes(payload) : [];
        setRuntimeVotesOverride(payload);
        window.dispatchEvent(
          new CustomEvent("rhine:model-votes-change", { detail: normalized }),
        );
        return normalized;
      },
      getModelVotes: () => modelVotes,
      setModelVotesOpen: (open: boolean) =>
        modelVotesRef.current?.setOpen(Boolean(open)),
      sortByModel: (idOrName?: string | null) => {
        if (idOrName == null) return applyModelSort(null);
        const clean = String(idOrName).trim();
        if (!clean) return applyModelSort(null);
        const matched = modelVotes.find(
          (item) => item.id === clean || item.name === clean,
        );
        return applyModelSort(
          matched
            ? { id: matched.id, name: matched.name, provider: matched.provider }
            : { id: clean, name: clean, provider: modelProvider(clean) },
        );
      },
      stats: buildStats,
    };
    Object.assign(window, { rhine: rhineDebug });
    return () => {
      if ((window as unknown as { rhine?: unknown }).rhine === rhineDebug) {
        delete (window as unknown as { rhine?: unknown }).rhine;
      }
    };
  }, [
    exposeWindowDebugApi,
    applyModelSort,
    buildStats,
    dispatchDataChange,
    modelVotes,
    openFile,
    rebuildColumnMemory,
    selectIndex,
    setMode,
  ]);

  // Derived active / hovered record state for 2D overlays.
  const store = storeRef.current;
  const currentRecords = useMemo(
    () => [...storeRef.current.records],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storeRevision],
  );
  const currentCategories = useMemo(
    () => [...storeRef.current.categories],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storeRevision],
  );
  void cardPhotoOverrideSeq;
  const activeIndex =
    activeMode === "archive" && hoveredIndex !== null
      ? hoveredIndex
      : selectedIndex;
  const currentSelectedRecord: ArchiveRecord | undefined =
    store.records[selectedIndex];
  const displayRecord: ArchiveRecord | undefined = store.records[activeIndex];
  const displayTitle =
    !started || (activeMode === "archive" && introActive)
      ? ""
      : (displayRecord?.title ?? "");
  const displayProvider =
    !started || (activeMode === "archive" && introActive)
      ? undefined
      : modelProvider(displayRecord?.en ?? "");
  const coverVisible =
    started && activeMode === "archive" && !introActive;

  let resolvedCoverUrl: string | null = null;
  if (coverVisible) {
    const raw = cardPhotoOverridesRef.current.has(activeIndex)
      ? (cardPhotoOverridesRef.current.get(activeIndex) ?? null)
      : store.resolveRecordCover(displayRecord, activeIndex);
    if (raw) {
      resolvedCoverUrl = isDirectCoverUrl(raw)
        ? raw
        : resolveAssetUrl(raw);
    }
  }

  const promptText = store.resolveRecordPrompt(currentSelectedRecord);
  const mobileSheetState: MobileSheetState =
    activeMode !== "detail" ||
    !coarsePointer ||
    orientation !== "portrait" ||
    !currentSelectedRecord
      ? "off"
      : detailCardOpen
        ? "open"
        : "bar";
  const hideDetailAccessForSheet = mobileSheetState !== "off";
  const dockVisible =
    started && activeMode === "archive" && coarsePointer && !introActive;
  const backVisible = started && activeMode === "detail" && coarsePointer;
  const stageInert =
    !started && rawRecords.length > 0;
  const modalSiblingsInert = modalOpen;

  useEffect(() => {
    if (stageRef.current) stageRef.current.inert = stageInert;
  }, [stageInert]);

  useEffect(() => {
    if (sceneContainerRef.current) {
      sceneContainerRef.current.inert = modalSiblingsInert;
    }
    if (atmosphereRef.current) {
      atmosphereRef.current.inert = modalSiblingsInert;
    }
  }, [modalSiblingsInert]);

  const viewportClasses = [
    styles.showcaseViewport,
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  const stageClasses = [
    effectiveReduced ? "reduce-motion" : "",
    !motionActive("surfaceTransitions") ? "reduce-surfaces" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div id="viewport" ref={viewportRef} className={viewportClasses} style={style}>
      <div
        id="stage"
        ref={stageRef}
        className={stageClasses || undefined}
        data-mode={activeMode}
        data-intro={String(introActive)}
      >
        <div
          id="three-scene"
          ref={sceneContainerRef}
          className="three-scene"
          tabIndex={-1}
        />
        <div ref={atmosphereRef} className="archive-atmosphere" />
        <ArchiveTitleOverlay
          ref={titleOverlayRef}
          title={displayTitle}
          provider={displayProvider}
          animated={motionActive("rollingText") && activeMode === "archive"}
          archiveVisible={activeMode === "archive"}
          surfaceAnimated={motionActive("surfaceTransitions")}
          liveTitle={displayRecord?.title ?? ""}
          resolveProviderUrl={(p) =>
            resolveAssetUrl(modelProviderAssetPath(p))
          }
        />
        <ArchiveCoverPreview
          ref={coverPreviewRef}
          src={resolvedCoverUrl}
          visible={coverVisible}
          animated={motionActive("surfaceTransitions") && activeMode === "archive"}
          touchInteractive={
            started &&
            activeMode === "archive" &&
            coarsePointer &&
            !introActive
          }
          modalOpen={modalOpen}
          onTouchOpen={() => {
            if (hoveredIndex !== null && hoveredIndex !== selectedIndex) {
              selectIndex(hoveredIndex, { axis: "lane", direction: 0 });
            }
            openFile();
          }}
          onReturnFocusToScene={returnFocusToScene}
        />
        <ModelVotesOverlay
          ref={modelVotesRef}
          entries={modelVotes}
          activeSortId={
            controlledSortId !== undefined
              ? controlledSortId
              : store.getActiveModelSortId()
          }
          resolveProviderUrl={(p) =>
            resolveAssetUrl(modelProviderAssetPath(p))
          }
          shouldAnimate={() => motionActive("surfaceTransitions")}
          onSelectModel={(entry) => {
            if (activeMode !== "archive" || modalOpen) return;
            if (controlledSortId !== undefined) {
              const next = entry.id === controlledSortId ? null : entry.id;
              onModelSortChangeRef.current?.(next);
              return;
            }
            const res = applyModelSort({
              id: entry.id,
              name: entry.name,
              provider: entry.provider,
            });
            if (res.matchCount > 0 || res.changed) {
              modelVotesRef.current?.setOpen(false);
            }
          }}
        />
        <MobileControls
          ref={mobileControlsRef}
          dockVisible={dockVisible}
          backVisible={backVisible}
          animated={motionActive("surfaceTransitions")}
          coarse={coarsePointer}
          modalOpen={modalOpen}
          modalSiblingsInert={modalSiblingsInert}
          onOpenSearch={openModal}
          onBackToArchive={() => setMode("archive")}
          onReturnFocusToScene={returnFocusToScene}
        />
        <DetailAccessRegion
          ref={detailAccessRef}
          visible={
            activeMode === "detail" &&
            Boolean(currentSelectedRecord) &&
            !hideDetailAccessForSheet
          }
          open={detailCardOpen}
          record={currentSelectedRecord}
          promptText={promptText}
          onToggle={() => {
            if (controlledDetailOpen !== undefined) {
              onDetailOpenChangeRef.current?.(!detailCardOpen);
              return;
            }
            if (sceneRef.current) {
              sceneRef.current.setDetailCardOpen(
                !sceneRef.current.isDetailCardOpen,
              );
            }
          }}
          onCopyPrompt={() => void sceneRef.current?.copyDetailPrompt()}
          onFocusIn={() => {
            pendingDetailFocusRef.current = false;
          }}
        />
        <MobileDetailSheet
          ref={mobileSheetRef}
          sheetState={mobileSheetState}
          record={currentSelectedRecord}
          promptText={promptText}
          animated={motionActive("surfaceTransitions")}
          coarse={coarsePointer}
          isPortrait={orientation === "portrait"}
          modalOpen={modalOpen}
          modalSiblingsInert={modalSiblingsInert}
          resolveAssetUrl={resolveAssetUrl}
          onToggleSheet={() => {
            if (controlledDetailOpen !== undefined) {
              onDetailOpenChangeRef.current?.(!detailCardOpen);
              return;
            }
            if (sceneRef.current) {
              sceneRef.current.setDetailCardOpen(
                !sceneRef.current.isDetailCardOpen,
              );
            }
          }}
          onCopyPrompt={() => void sceneRef.current?.copyDetailPrompt()}
          onReturnFocusToScene={returnFocusToScene}
          onSheetStateDomChange={(state) => {
            if (stageRef.current) stageRef.current.dataset.detailSheet = state;
            sceneRef.current?.resize();
          }}
        />
        <div id="modal-root">
          <SearchModal
            ref={searchModalRef}
            open={modalOpen}
            closing={modalClosing}
            records={currentRecords}
            categories={currentCategories}
            query={searchQuery}
            filter={searchFilter}
            reduced={!motionActive("surfaceTransitions")}
            onQueryChange={setSearchQuery}
            onFilterChange={setSearchFilter}
            onSelectRecord={(record) => {
              closeModal(() => {
                const idx = storeRef.current.records.indexOf(record);
                if (idx < 0) return;
                selectIndex(idx);
                openFile();
              });
            }}
            onReset={() => {
              setSearchQuery("");
              setSearchFilter(storeRef.current.categories[0] ?? "全部作品");
            }}
            onClose={() => closeModal()}
          />
        </div>
        <ArchiveToast
          ref={toastRef}
          shouldAnimate={() => motionActive("surfaceTransitions")}
        />
      </div>
      <ArchiveStartupOverlay
        phase={startupPhase}
        visible={startupOverlayVisible}
        fading={startupFading}
        hideControls={!skipStartupGate && activeMode !== "archive"}
        reducedMotion={effectiveReduced}
        error={startupError}
        onEnter={completeStartup}
        portalTarget={startupPortalTarget}
      />
    </div>
  );
});
