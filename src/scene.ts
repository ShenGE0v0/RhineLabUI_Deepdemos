import * as THREE from "three";
import { ArchiveVisibility } from "./archive-visibility";
import {
  ArchiveDrawCoverage,
  ArchiveShadowCoverage,
} from "./archive-draw-coverage";
import { InstanceUpdates } from "./instance-updates";
import { RenderState } from "./render-state";
import { SharedDepthBokeh } from "./shared-depth";
import { disposeThreeTree } from "./three-resources";
import {
  isDirectCoverUrl,
  isHttpUrl,
  sanitizeCoverUrl,
  sanitizeHttpUrl,
} from "./url.ts";
import { createArchiveLighting, type LightingLook } from "./archive-lighting";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import {
  matchingPreset,
  normalizeQuality,
  OVERVIEW_TRANSMISSION_LIMIT,
  type RenderQuality,
} from "./render-quality";
import { applyTextureQuality, resizeQuality } from "./quality-renderer";
import { CardAppearance } from "./appearance";
import {
  ARRAY_ROLES,
  REVEAL_ROLE,
  surfaceName,
  surfaceRole,
  type SurfaceRole,
} from "./archive-surfaces";
import {
  ArchiveSlotUnderlights,
  MAX_OVERVIEW_SLOT_LIGHTS,
} from "./archive-slot-underlight";
import {
  defaultArchiveStore,
  type ArchiveCardStats,
  type ArchiveDataSource,
  type ArchiveRecord,
} from "./data";
import {
  COVER_CANVAS_H,
  COVER_CANVAS_W,
  COVER_H,
  COVER_LOCAL_X,
  COVER_LOCAL_Y,
  COVER_PAD,
  COVER_W,
  STICKER_CANVAS_H,
  STICKER_CANVAS_W,
  STICKER_H,
  STICKER_LOCAL_X,
  STICKER_LOCAL_Y,
  STICKER_TILT_Z,
  STICKER_W,
  TOGGLE_LOCAL_X,
  TOGGLE_LOCAL_Y,
  drawDetailToggleTrigger,
  drawDetailUnderlayCard,
  drawIndustrialDieCutSticker,
  drawStandaloneDetailToggle,
  hitTestCoverFace,
  hitTestDetailFace,
  hitTestDetailUnderlayCard,
  hitTestStickerFace,
  type DetailHotspot,
  type DetailSurfaceState,
  type PulloutCardLayout,
  type ShowcaseStatRects,
} from "./detail-card-surface";
import {
  expandParagraphSelection,
  expandWordSelection,
  extractSelectedText,
  hasNonEmptySelection,
  hitTestSelectionPoint,
  selectAllSelection,
  selectionPointsEqual,
  type DetailTextSelection,
} from "./detail-card-selection";
import {
  modelProvider,
  modelProviderAssetPath,
  type ModelProvider,
} from "./model-provider";
import {
  cellKey,
  sameCell,
  selectionCell,
  fileAtCell,
  poolCell,
  LOOP_COLUMNS,
  LOOP_ROWS,
  COLUMN_SPACING,
  ROW_SPACING,
  type ArchiveCell,
  type ArchiveNavigation,
} from "./archive-loop";
import { labelMarkSvg } from "./brand";
import { archiveFraming } from "./viewport-layout";
import {
  ArchiveDrag,
  ArchivePlaneMomentum,
  type DragAxis,
  type DragProjection,
  type DragPosition,
} from "./archive-drag";
import { assetUrl as publicAsset } from "./asset-url";
import {
  fullMotion,
  reducedMotion,
  type MotionPreferences,
} from "./motion-preferences";
import {
  baselineSelectionWave,
  rippleEnvelope,
  settlingWave,
  damp,
  columnStrength,
  idleWave,
  INSPECTION_LIFT,
  returnStep,
} from "./motion";
import {
  MIST_HIDE_DURATION_MS,
  MIST_RETURN_DURATION_MS,
  MIST_SWITCH_DURATION_MS,
  clamp01,
  easeMistReveal,
  easeOutCubic,
  easeOutQuad,
} from "./mist-etch-dissolve";
import {
  ARCHIVE_CANVAS_ARIA_LABEL,
  DETAIL_CAMERA_AIM_OPEN_RATE,
  DETAIL_CAMERA_CLOSE_RATE,
  DETAIL_CAMERA_LEAD_END,
  DETAIL_CAMERA_LEAD_START,
  DETAIL_CAMERA_ORBIT_OPEN_RATE,
  DETAIL_CANVAS_ARIA_LABEL,
  DETAIL_LIFT_OPEN_RATE,
  HOVER_PREVIEW_LIFT,
  INTRO_BAR_START_OFFSET,
  INTRO_FULL_LIFT_THRESHOLD,
  INTRO_LIGHT_DURATION,
  INTRO_LIGHT_START,
  INTRO_RELEASE_DURATION,
  INTRO_TOTAL_DURATION,
  LIGHT_OVERVIEW_APERTURE_DELTA,
  LIGHT_OVERVIEW_FILL_COLOR,
  LIGHT_OVERVIEW_FILL_POSITION,
  LIGHT_OVERVIEW_FOCUS_HEIGHT,
  LIGHT_OVERVIEW_HORIZONTAL_SCALE,
  LIGHT_OVERVIEW_KEY_COLOR,
  LIGHT_OVERVIEW_KEY_POSITION,
  LIGHT_OVERVIEW_KEY_TARGET,
  LIGHT_OVERVIEW_ROLL,
  LIGHT_OVERVIEW_VERTICAL_SCALE,
  MAX_FROZEN_SELECTION_PULSES,
  MAX_OUTGOING_POOL,
  MIN_OUTGOING_SPAWN_LIFT,
  OUTGOING_CATCH_UP_RATE,
  OUTGOING_FINISH_LIFT,
  OUTGOING_NORMAL_RETURN_COUNT,
  OVERVIEW_APERTURE,
  OVERVIEW_AZIMUTH,
  OVERVIEW_ELEVATION,
  OVERVIEW_LIFT,
  OVERVIEW_MIST,
  OVERVIEW_RECT_LIGHT_HEIGHT,
  OVERVIEW_RECT_LIGHT_INTENSITY,
  OVERVIEW_RECT_LIGHT_WIDTH,
  OVERVIEW_RECT_LIGHT_Y,
  OVERVIEW_RECT_LIGHT_Z_OFFSET,
  OVERVIEW_RIGHT_X,
  OVERVIEW_RIGHT_Z,
  OVERVIEW_VISUAL_LIFT,
  OVERVIEW_WARMUP_BUDGET_MS,
  REARRANGE_BADGE_CLEAR_TIME,
  REARRANGE_BAR_START_OFFSET,
  REARRANGE_FOLD_START,
  REARRANGE_LIGHT_DURATION,
  REARRANGE_LIGHT_EXIT_DURATION,
  REARRANGE_LIGHT_EXIT_FADE_DURATION,
  REARRANGE_LIGHT_EXIT_FADE_START,
  REARRANGE_LIGHT_EXIT_OFFSET,
  REARRANGE_LIGHT_FADE_IN,
  REARRANGE_LIGHT_START,
  REARRANGE_LIFT_RETURN_DURATION,
  REARRANGE_LIFT_RETURN_START,
  REARRANGE_PRESS_DURATION,
  REARRANGE_RELEASE_DURATION,
  REARRANGE_RISE_START,
  REARRANGE_SWAP_DURATION,
  REARRANGE_SWAP_START,
  REARRANGE_TOTAL_DURATION,
  REFERENCE_ROW_SPACING,
  SELECTED_ROW_ANCHOR_Z,
  SELECTION_WAVE_STOP_FADE_SECONDS,
  WARM,
  columnSwitchWave,
  ease,
  introField,
  loadGltfWithRetry,
  normalizeArchiveScene,
  rearrangeField,
  rearrangeSwapOffset,
  sampleArchiveField,
  shiftArchiveField,
  snapSpring,
  type ArchiveFieldSnapshot,
  type FixedDetailCameraBasis,
  type FixedDetailCameraPose,
  type FrozenSelectionWavePulse,
  type MistDissolveShaderUniforms,
  type RearrangeOverrides,
  type SelectionWavePulse,
} from "./scene-fields";
import {
  applyOverviewUnderlight as applyOverviewUnderlightToGroup,
  ensureRectAreaLightSupport,
  installOverviewFloorLight as installOverviewFloorLightShader,
  installOverviewUnderlight as installOverviewUnderlightShader,
  setGroupSlotLight as setGroupSlotLightUniforms,
  type OverviewUnderlightContext,
} from "./scene-underlight-shaders";
import {
  COVER_LIT_COLOR,
  COVER_LIT_EMISSIVE,
  DETAIL_TOGGLE_HOVER_COLOR,
  DETAIL_TOGGLE_INK_COLOR,
  HOVER_STICKER_LIT_COLOR,
  HOVER_STICKER_LIT_EMISSIVE,
  HOVER_STICKER_SCALE,
  HOVER_STICKER_SHADED_COLOR,
  HOVER_STICKER_SHADED_EMISSIVE,
  MAX_HOVER_STICKER_CACHE,
  MAX_OVERVIEW_COVER_CACHE,
  OVERVIEW_COVER_SCALE,
  STICKER_CORNERS,
  STICKER_HOVER_PEEL,
  STICKER_PLATE_LIFT,
  STICKER_REST_CORNER,
  buildDetailCoverMesh,
  buildDetailStickerMesh,
  buildDetailToggleMesh,
  buildHoverStickerMesh,
  createDetailSurfaceTexture,
  deformStickerGeometry,
  stickerCornerAt,
  stickerPeelLift,
} from "./scene-detail-meshes";
import {
  applyFixedDetailCameraPoseMove,
  applyFixedDetailCameraProjection,
  captureFixedDetailCameraPose,
  fixedDetailCameraBasisChanged as hasFixedDetailCameraBasisChanged,
  solveFixedDetailCameraPose as solveFixedDetailCameraPoseForBounds,
} from "./scene-detail-camera";
import {
  HOVER_BADGE_HEIGHT,
  HOVER_BADGE_SCALE,
  LABEL_HEIGHT,
  LABEL_SCALE,
  LABEL_WIDTH,
  MAX_HOVER_BADGE_CACHE,
  MAX_OVERVIEW_FULL_CACHE,
  MAX_OVERVIEW_HEADER_CACHE,
  OVERVIEW_BADGE_HEIGHT,
  OVERVIEW_BADGE_SCALE,
  OVERVIEW_BADGE_SETTLE_SECONDS,
  OVERVIEW_BADGE_WIDTH,
  OVERVIEW_HEADER_FRACTION,
  OVERVIEW_HEADER_HEIGHT,
  OVERVIEW_HEADER_SCALE,
  OVERVIEW_SETTLE_SCALE,
  paintCassetteLabel,
  paintCoverStickerCanvas,
  paintFullBadgeCanvas,
  paintOverviewHeading,
} from "./scene-card-painting";
import { bindScenePointerEvents } from "./scene-pointer";
import {
  configureArraySurfaceMaterial,
  configureSelectedSurfaceMaterial,
  selectArrayShadowSource,
} from "./scene-materials";
import { executeSceneRenderPass } from "./scene-render";

export class ArchiveScene {
  private inputEvents = new AbortController();
  revealImmediately() {
    this.reveal = this.targetReveal;
  }
  get isIntroActive() {
    return this.intro !== null;
  }
  get isRearrangeActive() {
    return this.rearrange !== null;
  }
  playIntro() {
    this.finishRearrange(true, false);
    this.rearrangeRelease = null;
    if (
      !this.motion.selectionTransition ||
      !this.motion.selectionWave ||
      this.targetDetail > 0 ||
      this.detail > 0.01 ||
      this.fixedDetailCameraHeld ||
      this.returnY !== null ||
      this.rotation !== 0
    ) {
      this.finishIntro();
      if (
        this.targetDetail <= 0 &&
        this.detail <= 0.01 &&
        !this.fixedDetailCameraHeld &&
        this.returnY === null &&
        this.rotation === 0
      ) {
        const chosen = this.cellPosition(this.selectedCell);
        this.columnCamera = { value: chosen.x, velocity: 0 };
        this.rail = { value: SELECTED_ROW_ANCHOR_Z - chosen.z, velocity: 0 };
        this.shoulder = { value: this.selectedCell.row, velocity: 0 };
        this.laneFocus = { value: this.selectedCell.lane, velocity: 0 };
        if (!this.motion.selectionTransition) {
          this.lift = {
            value: OVERVIEW_LIFT * this.targetReveal,
            velocity: 0,
          };
        }
        this.renderState.invalidate();
      }
      return;
    }
    this.cancelPointer();
    for (const { group } of this.outgoing) {
      this.releaseOutgoingGroup(group);
    }
    this.outgoing.length = 0;
    this.introRelease = null;
    const chosen = this.cellPosition(this.selectedCell);
    this.columnCamera = { value: chosen.x, velocity: 0 };
    this.rail = { value: SELECTED_ROW_ANCHOR_Z - chosen.z, velocity: 0 };
    this.shoulder = { value: this.selectedCell.row, velocity: 0 };
    this.laneFocus = { value: this.selectedCell.lane, velocity: 0 };
    this.lift = { value: 0, velocity: 0 };
    this.pulses = [];
    this.frozenPulses = [];
    this.pendingPulse = null;
    this.slotUnderlights.select(this.selectedCell, true);
    this.slotUnderlights.setBarRow(
      this.selectedCell.row - INTRO_BAR_START_OFFSET,
    );
    this.slotUnderlights.setIntroGain(0);
    // If a cover finished decoding before intro starts (e.g. while waiting on
    // the startup button), sync the overview cover once before freezing intro
    // redraws so the rising card never displays a blank cover plate.
    if (
      this.loaded &&
      !this.warmingUp &&
      (this.detailCoverBoundIndex !== this.selectedIndex ||
        this.overviewCoverCache.get(this.selectedIndex)?.stale ||
        this.pendingOverviewBadgeRefresh)
    ) {
      this.bindOverviewCover(this.selectedIndex);
    }
    this.intro = { elapsed: 0, fullLiftUnlocked: false, started: false };
    this.pendingOverviewBadgeRefresh = false;
    this.cameraInitialized = false;
    this.idleGain = 0;
    this.lastInteraction = this.clock;
    this.renderState.invalidate();
    this.onIntroChange?.(true);
  }
  finishIntro(snapBar = false, skipBadgeRefresh = false) {
    if (!this.intro) return;
    const barHidden = this.intro.elapsed < INTRO_LIGHT_START;
    if (this.intro.started && this.intro.elapsed < INTRO_TOTAL_DURATION) {
      this.introRelease = {
        elapsed: this.intro.elapsed,
        age: 0,
        cell: { ...this.selectedCell },
      };
    }
    this.intro = null;
    this.slotUnderlights.setIntroGain(1);
    if (snapBar || barHidden) {
      this.slotUnderlights.select(this.selectedCell, true);
    }
    if (this.pendingOverviewBadgeRefresh) {
      this.pendingOverviewBadgeRefresh = false;
      if (!skipBadgeRefresh) {
        if (this.isDetailBadgeActive()) {
          this.drawFullOverviewBadge(this.selectedIndex);
          this.drawFullDetailCover(this.selectedIndex);
        } else {
          this.bindOverviewFullBadge(this.selectedIndex);
          this.bindOverviewCover(this.selectedIndex);
        }
      }
    }
    this.renderState.invalidate();
    this.onIntroChange?.(false);
  }
  finishRearrange(snapBar = false, skipBadgeRefresh = false) {
    if (!this.rearrange) return;
    const prev = this.rearrange;
    this.rearrange = null;
    if (!prev.swapped) {
      this.applyReloadStateAndOverrides(prev.overrides);
      this.disposeReloadCaches();
      if (!skipBadgeRefresh) this.bindReloadSelectedBadge(this.selectedIndex);
    } else if (prev.swapStage === 1) {
      this.disposeReloadCaches();
      if (!skipBadgeRefresh) this.bindReloadSelectedBadge(this.selectedIndex);
    } else if (prev.swapStage === 2 && !skipBadgeRefresh) {
      this.bindReloadSelectedBadge(this.selectedIndex);
    }
    if (prev.started && prev.elapsed < REARRANGE_TOTAL_DURATION) {
      this.rearrangeRelease = {
        elapsed: prev.elapsed,
        startElapsed: prev.startElapsed,
        startTerrace: prev.startTerrace,
        startSwapElapsed: prev.startSwapElapsed,
        startSwapOriginRow: prev.startSwapOriginRow,
        startSwapScale: prev.startSwapScale,
        prevField: prev.prevField,
        prevFieldBlend: ease((prev.elapsed - prev.startElapsed) / REARRANGE_FOLD_START),
        age: 0,
        cell: { ...this.selectedCell },
      };
    }
    this.slotUnderlights.setIntroGain(1);
    if (snapBar || prev.elapsed < REARRANGE_LIGHT_START) {
      this.slotUnderlights.select(this.selectedCell, true);
    }
    this.renderState.invalidate();
  }
  private async waitInitialProviderLogo(timeoutMs = 300) {
    const modelName = this.data.records[this.selectedIndex]?.en ?? "";
    this.getModelProviderLogo(modelName);
    const provider = modelProvider(modelName);
    const img = provider ? this.modelProviderImages.get(provider) : undefined;
    if (!img || img.complete) return;
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        img.removeEventListener("load", done);
        img.removeEventListener("error", done);
        resolve();
      };
      const timer = setTimeout(done, timeoutMs);
      img.addEventListener("load", done);
      img.addEventListener("error", done);
    });
  }
  async warmUpOverview() {
    if (
      !this.loaded ||
      this.disposed ||
      this.container.clientWidth <= 0 ||
      this.container.clientHeight <= 0
    ) {
      return;
    }
    await this.waitInitialProviderLogo();
    if (
      !this.loaded ||
      this.disposed ||
      this.container.clientWidth <= 0 ||
      this.container.clientHeight <= 0
    ) {
      return;
    }
    // Pass 1: warm up the active overview state (lifted selected card with
    // clearcoat/transmission and visible underlight strip) behind #loading so
    // no shader programs compile mid-intro.
    this.targetReveal = 1;
    this.reveal = 1;
    this.finishIntro(true);
    this.introRelease = null;
    this.finishRearrange(true, false);
    this.rearrangeRelease = null;
    const chosen = this.cellPosition(this.selectedCell);
    this.columnCamera = { value: chosen.x, velocity: 0 };
    this.rail = { value: SELECTED_ROW_ANCHOR_Z - chosen.z, velocity: 0 };
    this.shoulder = { value: this.selectedCell.row, velocity: 0 };
    this.laneFocus = { value: this.selectedCell.lane, velocity: 0 };
    this.lift = {
      value: OVERVIEW_LIFT,
      velocity: 0,
    };
    this.slotUnderlights.select(this.selectedCell, true);
    this.slotUnderlights.setIntroGain(1);
    this.cameraInitialized = false;
    this.last = null;
    this.renderState.invalidate();
    const warmCell = {
      lane: this.selectedCell.lane + 1,
      row: this.selectedCell.row,
    };
    const warmOutgoing = this.hasBakedCardTexture
      ? this.acquireOutgoingGroup()
      : null;
    if (warmOutgoing) {
      this.appearance.apply(
        warmOutgoing,
        this.appearanceInSlot(
          OVERVIEW_LIFT * 0.5,
          this.slotUnderlights.directFor(warmCell),
        ),
      );
      this.appearance.setClarity(warmOutgoing, 0);
      this.scene.add(warmOutgoing);
      this.outgoing.push({
        group: warmOutgoing,
        slot: this.data.fileLocation(
          fileAtCell(warmCell, this.coordinateOrigin.row, this.data),
        ).slot,
        cell: warmCell,
        lift: { value: OVERVIEW_LIFT * 0.5, velocity: 0 },
        returnY: null,
      });
    }
    this.warmingUp = true;
    try {
      this.update(performance.now() / 1000);
    } finally {
      this.warmingUp = false;
      if (warmOutgoing) {
        const idx = this.outgoing.findIndex((o) => o.group === warmOutgoing);
        if (idx >= 0) this.outgoing.splice(idx, 1);
        this.releaseOutgoingGroup(warmOutgoing);
      }
    }

    // Pass 2: reset back to the flat intro frame 0 before revealing the stage.
    this.playIntro();
    this.last = null;
    this.update(performance.now() / 1000);
    const gl = this.renderer.getContext();
    if ("fenceSync" in gl && typeof gl.fenceSync === "function") {
      try {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (sync) {
          try {
            gl.flush();
            const deadline = performance.now() + OVERVIEW_WARMUP_BUDGET_MS;
            while (
              !this.disposed &&
              performance.now() < deadline &&
              gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED
            ) {
              await new Promise<void>((resolve) => setTimeout(resolve, 16));
            }
          } finally {
            gl.deleteSync(sync);
          }
        }
      } catch (error) {
        console.warn("Overview GPU warm-up wait failed", error);
      }
    }
    if (this.disposed) return;
    this.last = null;
    if (this.intro) {
      this.intro.elapsed = 0;
      this.intro.fullLiftUnlocked = false;
      this.intro.started = false;
    }
  }
  dispose() {
    this.disposed = true;
    this.intro = null;
    this.introRelease = null;
    this.rearrange = null;
    this.rearrangeRelease = null;
    if (this.detailCopiedTimer) {
      window.clearTimeout(this.detailCopiedTimer);
      this.detailCopiedTimer = 0;
    }
    this.clearDetailTextSelectionState(false);
    this.detailUnderlayTexture?.dispose();
    this.detailUnderlayTexture = undefined;
    this.detailPulloutLayout = null;
    this.detailStickerTexture = undefined;
    this.detailStickerBackTexture = undefined;
    this.detailStickerShadowTexture = undefined;
    this.detailStickerShadowPeel.value.set(0, 0.24, 0, 0);
    this.detailStickerHoverCorner = -1;
    this.detailStickerGroup = undefined;
    this.detailStickerGeom = undefined;
    this.detailStickerBasePos = undefined;
    this.detailStickerFrontMat = undefined;
    this.detailStickerBackMat = undefined;
    this.detailStickerShadowMat = undefined;
    for (const entry of this.overviewCoverCache.values()) {
      if (entry.texture !== this.detailCoverFrontMat?.map) {
        entry.texture.dispose();
      }
    }
    this.overviewCoverCache.clear();
    if (
      this.detailCoverTexture &&
      this.detailCoverTexture !== this.detailCoverFrontMat?.map
    ) {
      this.detailCoverTexture.dispose();
    }
    this.detailCoverTexture = undefined;
    this.detailCoverBackTexture = undefined;
    this.detailCoverShadowTexture = undefined;
    this.detailCoverGroup = undefined;
    this.detailCoverFrontMat = undefined;
    this.detailCoverBackMat = undefined;
    this.detailCoverShadowMat = undefined;
    this.resetCoverDissolveToVisible();
    this.detailCoverBoundIndex = -1;
    this.detailCoverFullIndex = -1;
    this.detailCoverFullDirty = true;
    this.detailCoverDirty = true;
    for (const entry of this.hoverStickerCache.values()) {
      if (entry.texture !== this.hoverStickerFrontMat?.map) entry.texture.dispose();
    }
    this.hoverStickerCache.clear();
    this.hoverStickerIndex = -1;
    this.hoverStickerCell = null;
    this.hoverStickerGroup = undefined;
    this.hoverStickerFrontMat = undefined;
    this.hoverStickerShadowMat = undefined;
    this.detailToggleInTexture = undefined;
    this.detailToggleOutTexture = undefined;
    this.detailToggleGroup = undefined;
    this.detailToggleInMesh = undefined;
    this.detailToggleOutMesh = undefined;
    this.detailToggleInUniforms = undefined;
    this.detailToggleOutUniforms = undefined;
    this.inputEvents.abort();
    this.cancelPointer();
    for (const prewarm of this.outgoingPrewarm) {
      this.appearance.dispose(prewarm);
      prewarm.clear();
    }
    this.outgoingPrewarm = [];
    for (const pooled of this.outgoingPool) {
      this.appearance.dispose(pooled);
      pooled.clear();
    }
    this.outgoingPool = [];
    disposeThreeTree(this.scene);
    this.overviewBadgeTexture?.dispose();
    this.overviewBadgeTexture = undefined;
    this.labelTexture?.dispose();
    this.labelTexture = undefined;
    for (const entry of this.overviewHeaderCache.values()) {
      entry.texture.dispose();
    }
    this.overviewHeaderCache.clear();
    for (const entry of this.overviewFullCache.values()) {
      entry.texture.dispose();
    }
    this.overviewFullCache.clear();
    this.overviewBadgeUniform.value = undefined;
    for (const entry of this.hoverBadgeCache.values()) {
      entry.texture.dispose();
    }
    this.hoverBadgeCache.clear();
    this.hoverBadgeFallback?.dispose();
    this.hoverBadgeFallback = undefined;
    this.hoverBadgeUniform.value = undefined;
    for (const image of this.modelProviderImages.values()) image.onload = null;
    this.modelProviderImages.clear();
    this.cardPhotos.clear();
    this.cardPhotoSrc.clear();
    this.cardPhotoTokens.clear();
    this.cardStatsOverrides.clear();
    this.appearance.disposeSources();
    this.model.clear();
    this.outgoing = [];
    this.instances = [];
    this.light.shadow.map?.dispose();
    for (const pass of this.composer.passes) pass.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    this.setContextLostNotice(false);
    this.loaded = false;
  }
  private superPerformance = false;
  setSuperPerformance(enabled: boolean) {
    if (this.superPerformance === enabled) return;
    this.superPerformance = enabled;
    for (const inst of this.instances) {
      const original = (inst.userData.fullMaterial ??=
        inst.material) as THREE.MeshPhysicalMaterial;
      if (enabled && !inst.userData.fastMaterial) {
        const fast = original.clone();
        fast.onBeforeCompile = original.onBeforeCompile;
        fast.customProgramCacheKey =
          original.customProgramCacheKey.bind(original);
        fast.transmission = 0;
        fast.clearcoat = 0;
        fast.roughness = Math.max(0.45, original.roughness);
        inst.userData.fastMaterial = fast;
      }
      inst.material = enabled ? inst.userData.fastMaterial : original;
      inst.visible =
        !enabled || surfaceRole(surfaceName(original.name)) !== "fastener";
    }
    this.resize();
  }
  private overviewUnderlightContext(): OverviewUnderlightContext {
    return {
      overviewBottomLight: this.overviewBottomLight,
      arrayBottomLight: this.arrayBottomLight,
      overviewSelectedSlotProximity: this.overviewSelectedSlotProximity,
      overviewSlotLightGain: this.overviewSlotLightGain,
      hoverBadgeInstance: this.hoverBadgeInstance,
      hoverBadgeUniform: this.hoverBadgeUniform,
      overviewBadgeUniform: this.overviewBadgeUniform,
      overviewBadgeHeadingEdge: this.overviewBadgeHeadingEdge,
      overviewBadgeHeightFraction: this.overviewBadgeHeightFraction,
    };
  }
  private installOverviewFloorLight(material: THREE.MeshStandardMaterial) {
    installOverviewFloorLightShader(material, {
      arrayBottomLight: this.arrayBottomLight,
      overviewTrackOffset: this.overviewTrackOffset,
      overviewSlotLightGain: this.overviewSlotLightGain,
      overviewSlotLightsUniform: this.overviewSlotLightsUniform,
    });
  }
  private installOverviewUnderlight(
    material: THREE.MeshStandardMaterial,
    role: SurfaceRole,
    mode: "selected" | "neighbor",
    instanced = false,
  ) {
    return installOverviewUnderlightShader(
      material,
      role,
      mode,
      this.overviewUnderlightContext(),
      instanced,
    );
  }
  private applyOverviewUnderlight(
    group: THREE.Group,
    mode: "selected" | "neighbor",
  ) {
    applyOverviewUnderlightToGroup(
      group,
      mode,
      this.overviewUnderlightContext(),
    );
  }
  private setGroupSlotLight(
    group: THREE.Group,
    direct: number,
    reflection: number,
    lateral: number,
    topRail: number,
  ) {
    setGroupSlotLightUniforms(group, direct, reflection, lateral, topRail);
  }
  private prepareOutgoingPrewarm(name: string) {
    const prewarm = this.model.clone(true);
    prewarm.name = name;
    prewarm.visible = false;
    this.appearance.prepare(prewarm);
    this.applyOverviewUnderlight(prewarm, "neighbor");
    this.appearance.apply(prewarm, 1);
    this.appearance.setClarity(prewarm, 0);
    prewarm.updateMatrixWorld(true);
    return prewarm;
  }
  private async prewarmOutgoingPrograms() {
    if (!this.hasBakedCardTexture || this.outgoingPrewarm.length) return;
    // The first departing card uses a non-instanced neighbor material graph
    // that the visible array never compiles. Compiling it during load keeps the
    // first row navigation from blocking on shader compilation.
    const front = this.prepareOutgoingPrewarm("archive-outgoing-prewarm-front");
    const back = this.prepareOutgoingPrewarm("archive-outgoing-prewarm-back");
    // Three renders double-sided transmissive materials a second time with
    // BackSide during its transmission prepass. Those FLIP_SIDED programs are
    // otherwise first created by the departing card on the input frame.
    back.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const material = child.material;
      if (
        material instanceof THREE.MeshPhysicalMaterial &&
        material.side === THREE.DoubleSide &&
        material.transmission > 0
      ) {
        material.side = THREE.BackSide;
        material.needsUpdate = true;
      }
    });
    const pool = new THREE.Group();
    pool.name = "archive-outgoing-prewarm";
    pool.visible = false;
    pool.add(front, back);
    this.scene.add(pool);
    const compileQuality = async (quality: number) => {
      this.appearance.apply(front, quality);
      this.appearance.apply(back, quality);
      const previousTarget = this.renderer.getRenderTarget();
      const previousCubeFace = this.renderer.getActiveCubeFace();
      const previousMipmapLevel = this.renderer.getActiveMipmapLevel();
      let ready: Promise<THREE.Object3D>;
      try {
        // Beauty and transmission both use a non-XR render target, so they
        // share the same output colorspace and NoToneMapping program bits.
        this.renderer.setRenderTarget(this.composer.readBuffer);
        try {
          ready = this.renderer.compileAsync(pool, this.camera, this.scene);
        } finally {
          // compileAsync creates programs synchronously. Restore before await
          // so the application is not left bound to the composer target.
          this.renderer.setRenderTarget(
            previousTarget,
            previousCubeFace,
            previousMipmapLevel,
          );
        }
        await ready;
      } catch (error) {
        console.warn(
          `[archive] outgoing shader prewarm failed at quality ${quality}`,
          error,
        );
        throw error;
      }
    };
    try {
      // REF_Glass has clearcoat=0 at the fully extracted endpoint and a
      // nonzero clearcoat while returning. Applying both values to the same
      // retained materials keeps both boolean program variants alive.
      await compileQuality(1);
      await compileQuality(0.5);
      this.outgoingPrewarm = [front, back];
    } catch {
      for (const prewarm of [front, back]) {
        this.appearance.dispose(prewarm);
        prewarm.clear();
      }
    } finally {
      this.scene.remove(pool);
      pool.clear();
    }
  }
  /** Override the moving slot highlight only. The constant low underlight
   *  remains visible for same-camera A/B acceptance. */
  setOverviewSlotLightGain(gain: number) {
    const value = THREE.MathUtils.clamp(Number.isFinite(gain) ? gain : 1, 0, 2);
    this.overviewSlotLightGain.value = value;
    this.renderState.invalidate();
    return value;
  }
  private appearanceInSlot(lift: number, directLight: number) {
    const illuminated = THREE.MathUtils.smoothstep(
      directLight * this.overviewSlotLightGain.value,
      0,
      1,
    );
    return ease(lift / OVERVIEW_LIFT) * illuminated;
  }
  private syncOverviewSlotLights() {
    const bar = this.slotUnderlights.barPosition;
    const barIntensity = this.slotUnderlights.barIntensity;
    for (let i = 0; i < this.overviewSlotLightsUniform.value.length; i++) {
      const target = this.overviewSlotLightsUniform.value[i];
      if (i === 0 && barIntensity > 0.001) {
        target.set(bar.lane, bar.row, barIntensity);
      } else {
        target.set(0, 0, 0);
      }
    }
  }
  private slotLightAttribute?: THREE.InstancedBufferAttribute;
  private neighborLightAttribute?: THREE.InstancedBufferAttribute;
  private lateralLightAttribute?: THREE.InstancedBufferAttribute;
  private topRailLightAttribute?: THREE.InstancedBufferAttribute;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  // The reference uses a long lens 72–140 units from the cassette. A 0.1 near
  // plane quantizes adjacent optical layers to the same depth (visible shimmer).
  // All visible foreground geometry is beyond 5; retain the framing and lens.
  readonly camera = new THREE.PerspectiveCamera(34, 16 / 9, 5, 300);
  private composer: EffectComposer;
  private bokeh: BokehPass;
  private readonly overviewBottomLight = { value: 1 };
  private readonly overviewSelectedSlotProximity = { value: 1 };
  private readonly arrayBottomLight = { value: 1 };
  private readonly overviewTrackOffset = { value: new THREE.Vector2() };
  private readonly overviewSlotLightGain = { value: 1 };
  private readonly overviewSlotLightsUniform = {
    value: Array.from(
      { length: MAX_OVERVIEW_SLOT_LIGHTS },
      () => new THREE.Vector3(),
    ),
  };
  private readonly overviewAreaLight = new THREE.RectAreaLight(
    "#ffba60",
    0,
    OVERVIEW_RECT_LIGHT_WIDTH,
    OVERVIEW_RECT_LIGHT_HEIGHT,
  );
  private readonly overviewLightStripMaterial = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#ffd28a"),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false,
  });
  private readonly overviewLightStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 0.22),
    this.overviewLightStripMaterial,
  );
  private readonly studioSkyLight = new THREE.HemisphereLight(
    "#fff3e8",
    "#b88b68",
    0,
  );
  private instances: THREE.InstancedMesh[] = [];
  private outgoingPrewarm: THREE.Group[] = [];
  private outgoingPool: THREE.Group[] = [];
  private matrixUpdates?: InstanceUpdates;
  private slotLightUpdates?: InstanceUpdates;
  private neighborLightUpdates?: InstanceUpdates;
  private lateralLightUpdates?: InstanceUpdates;
  private topRailLightUpdates?: InstanceUpdates;
  private renderState = new RenderState();
  private shadowState = new RenderState();
  private shadowTick = 0;
  private shadowStale = false;
  private warmingUp = false;
  private idleNow = false;
  // -Infinity keeps the first press from ever matching; the archive index is
  // stored rather than the cell so a rebase cannot invalidate a pending press.
  private lastPress = { file: -1, time: -Infinity };
  private renderedFrames = 0;
  private reusedFrames = 0;
  private visibility = new ArchiveVisibility();
  private drawCoverage = new ArchiveDrawCoverage();
  private shadowCoverage?: ArchiveShadowCoverage;
  private instanceCapacity = Math.max(LOOP_COLUMNS * LOOP_ROWS, 640);
  private drawnCells: ArchiveCell[] = [];
  private readonly hiddenCellKeys = new Set<string>();
  private model = new THREE.Group();
  private appearance = new CardAppearance();
  private cursor = new THREE.Vector2();
  private raycaster = new THREE.Raycaster();
  private readonly pickInvMatrix = new THREE.Matrix4();
  private readonly pickInstMatrix = new THREE.Matrix4();
  private readonly pickIdentityMatrix = new THREE.Matrix4();
  private readonly pickLocalRay = new THREE.Ray();
  private readonly pickHitPoint = new THREE.Vector3();
  private readonly focalPointScratch = new THREE.Vector3();
  private cachedCanvasRect: DOMRect | null = null;
  private lastInspectionState = "";
  private dummy = new THREE.Object3D();
  private cells: ArchiveCell[] = [];
  private selectedCell: ArchiveCell = { lane: 2, row: 12 };
  private readonly slotUnderlights = new ArchiveSlotUnderlights(
    this.selectedCell,
  );
  private coordinateOrigin: ArchiveCell = { lane: 0, row: 0 };
  private lift = { value: 0, velocity: 0 };
  private rail = { value: 0, velocity: 0 };
  private shoulder = { value: 12, velocity: 0 };
  private laneFocus = { value: 2, velocity: 0 };
  private columnCamera = { value: 0, velocity: 0 };
  private returnY: number | null = null;
  private canInspect = false;
  private clearance = 0;
  private pulseGain = 1;
  private idleGain = 0;
  private lastInteraction = 0;
  private cameraAim = new THREE.Vector3();
  private fixedDetailCameraHeld = false;
  private detailCameraMove = { value: 0, velocity: 0 };
  private detailCameraAimMove = { value: 0, velocity: 0 };
  private fixedDetailCameraPose?: FixedDetailCameraPose;
  private fixedDetailTargetPose?: FixedDetailCameraPose;
  private fixedDetailLiftTarget?: number;
  private fixedDetailCameraBasis?: FixedDetailCameraBasis;
  private overviewCameraReady = false;
  private cameraInitialized = false;
  private disposed = false;
  private contextLost = false;
  private contextLostNotice: HTMLElement | null = null;
  private consecutiveReusedFrames = 0;
  private lastRenderedFocusDepth?: number;
  private readonly modelBounds = new THREE.Box3();
  private outgoing: {
    group: THREE.Group;
    slot: number;
    cell: ArchiveCell;
    lift: { value: number; velocity: number };
    returnY: number | null;
  }[] = [];
  private pulses: SelectionWavePulse[] = [];
  private frozenPulses: FrozenSelectionWavePulse[] = [];
  private pendingPulse: ArchiveCell | null = null;
  private selectedSlot = 76;
  private detail = 0;
  private targetDetail = 0;
  private reveal = 0;
  private targetReveal = 0;
  private intro: {
    elapsed: number;
    fullLiftUnlocked: boolean;
    started: boolean;
  } | null = null;
  private introRelease: {
    elapsed: number;
    age: number;
    cell: ArchiveCell;
  } | null = null;
  private rearrange: {
    elapsed: number;
    startElapsed: number;
    started: boolean;
    badgeCleared: boolean;
    swapped: boolean;
    swapStage: 0 | 1 | 2 | 3;
    fullLiftUnlocked: boolean;
    startLift: number;
    startTerrace: number;
    startLightGain: number;
    startBarRowOffset: number;
    startSwapElapsed: number | null;
    startSwapOriginRow: number;
    startSwapScale: number;
    prevField: ArchiveFieldSnapshot | null;
    overrides: RearrangeOverrides;
  } | null = null;
  private rearrangeRelease: {
    elapsed: number;
    startElapsed: number;
    startTerrace: number;
    startSwapElapsed: number | null;
    startSwapOriginRow: number;
    startSwapScale: number;
    prevField: ArchiveFieldSnapshot | null;
    prevFieldBlend: number;
    age: number;
    cell: ArchiveCell;
  } | null = null;
  private rearrangeRowOffsets = new Map<number, number>();
  private currentRearrangeShiftX(row: number): number {
    if (this.rearrange) {
      if (this.rearrange.elapsed < REARRANGE_SWAP_START) {
        if (
          this.rearrange.startSwapElapsed === null ||
          this.rearrange.startSwapScale <= 0
        ) {
          return 0;
        }
        const decay =
          this.rearrange.startSwapScale *
          (1 -
            ease(
              (this.rearrange.elapsed - this.rearrange.startElapsed) /
                REARRANGE_LIGHT_EXIT_DURATION,
            ));
        return (
          rearrangeSwapOffset(
            row,
            this.rearrange.startSwapOriginRow,
            this.rearrange.startSwapElapsed,
          ) * decay
        );
      }
      return rearrangeSwapOffset(
        row,
        this.selectedCell.row,
        this.rearrange.elapsed,
      );
    }
    if (this.rearrangeRelease) {
      const releaseT = ease(
        this.rearrangeRelease.age / REARRANGE_RELEASE_DURATION,
      );
      const decay = 1 - releaseT;
      if (
        this.rearrangeRelease.elapsed < REARRANGE_SWAP_START &&
        this.rearrangeRelease.startSwapElapsed !== null &&
        this.rearrangeRelease.startSwapScale > 0
      ) {
        const pressDecay =
          this.rearrangeRelease.startSwapScale *
          (1 -
            ease(
              (this.rearrangeRelease.elapsed -
                this.rearrangeRelease.startElapsed) /
                REARRANGE_LIGHT_EXIT_DURATION,
            ));
        return (
          rearrangeSwapOffset(
            row,
            this.rearrangeRelease.startSwapOriginRow,
            this.rearrangeRelease.startSwapElapsed,
          ) *
          pressDecay *
          decay
        );
      }
      return (
        rearrangeSwapOffset(
          row,
          this.rearrangeRelease.cell.row,
          this.rearrangeRelease.elapsed,
        ) * decay
      );
    }
    return 0;
  }
  private last: number | null = null;
  private pointer = new THREE.Vector2();
  private dragging = false;
  private hoverCell: ArchiveCell | null = null;
  private hoverLifts = new Map<string, number>();
  private archiveDrag = new ArchiveDrag();
  private dragTrack: DragPosition | null = null;
  private navigatingDrag = false;
  private archiveMomentum: {
    motion: ArchivePlaneMomentum;
    time: number;
  } | null = null;
  private holdingArchive = false;
  private cancelPointer = () => {};
  private pendingHover: Pick<
    PointerEvent,
    "clientX" | "clientY" | "pointerType"
  > | null = null;
  private flushHover = () => {};
  /** 详情旋转或拖动结束后，用最后的指针位置补算一次悬停。 */
  private refreshDetailHover = () => {};
  private detailHoverRefreshPending = false;
  private rotation = 0;
  private targetRotation = 0;
  private light: THREE.SpotLight;
  private fillLight: THREE.DirectionalLight;
  private clock = 0;
  private pulseClock = 0;
  private loaded = false;
  private labelCanvas = document.createElement("canvas");
  private labelTexture?: THREE.CanvasTexture;
  private overviewBadgeCanvas = document.createElement("canvas");
  private overviewBadgeTexture?: THREE.CanvasTexture;
  private readonly overviewBadgeUniform = {
    value: undefined as THREE.Texture | undefined,
  };
  private readonly overviewBadgeHeadingEdge = { value: 1 };
  private readonly overviewBadgeHeightFraction = { value: 1 };
  private overviewBadgeFullHeadingEdge = 1;
  private overviewBadgeFullIndex = -1;
  private overviewBadgeFullDirty = true;
  private overviewBadgeFullAfter = 0;
  private overviewBadgeDirty = false;
  private overviewHeaderCache = new Map<
    number,
    {
      canvas: HTMLCanvasElement;
      texture: THREE.CanvasTexture;
      headingEdge: number;
      providerLoaded: boolean;
    }
  >();
  private overviewFullCache = new Map<
    number,
    {
      canvas: HTMLCanvasElement;
      texture: THREE.CanvasTexture;
      headingEdge: number;
      providerLoaded: boolean;
      hasPhoto: boolean;
    }
  >();
  private pendingOverviewBadgeRefresh = false;
  private hoverBadgeFallback?: THREE.CanvasTexture;
  private hoverBadgeCache = new Map<
    number,
    {
      canvas: HTMLCanvasElement;
      texture: THREE.CanvasTexture;
    }
  >();
  private readonly hoverBadgeUniform = {
    value: undefined as THREE.CanvasTexture | undefined,
  };
  private readonly hoverBadgeInstance = { value: -1 };
  private hoverBadgeIndex = -1;
  private readonly modelProviderImages = new Map<
    ModelProvider,
    HTMLImageElement
  >();
  private cardPhotos = new Map<number, HTMLImageElement | null>();
  private cardPhotoSrc = new Map<number, string>();
  private cardPhotoTokens = new Map<number, number>();
  private cardPhotoSeq = 0;
  private cardStatsOverrides = new Map<number, ArchiveCardStats>();
  /** GLB 是否内置了烘焙的 REF 卡面贴图（用于判断总览与离场副本是否共享烘焙卡面）。 */
  private hasBakedCardTexture = false;
  private selectedIndex = 0;
  /** 卡面前表面的模型局部 Z；旧模型没有 card 角色时保留旧铭牌平面值。 */
  private cardPlaneZ = 0.255;
  private glassFrontZ = 0.0505;
  private lastShowcaseStatRects: ShowcaseStatRects = {};
  private detailHoveredHotspot: DetailHotspot | null = null;
  private detailDrawerOpen = false;
  private detailDrawer = { value: 0, velocity: 0 };
  private detailCardScrollY = 0;
  private detailCopiedRecord?: ArchiveRecord;
  private detailCopiedTimer = 0;
  private detailTextSelection: DetailTextSelection | null = null;
  private detailTextSelecting = false;
  private detailTextDragClient: { x: number; y: number } | null = null;
  private detailTextAutoScrollSpeed = 0;
  private detailSelectionCopied = false;
  private detailSelectionCopiedTimer = 0;
  private detailUnderlayCanvas = document.createElement("canvas");
  private detailUnderlayTexture?: THREE.CanvasTexture;
  private detailPulloutLayout: PulloutCardLayout | null = null;
  private detailStickerGroup?: THREE.Group;
  private detailStickerGeom?: THREE.PlaneGeometry;
  private detailStickerBasePos?: Float32Array;
  /** 四角卷翘弹簧，顺序与 STICKER_CORNERS 一致；只有右下角在静置时保留轻卷。 */
  private readonly detailStickerCornerPeel = STICKER_CORNERS.map((_, corner) => ({
    value: corner === STICKER_REST_CORNER ? 0.24 : 0,
    velocity: 0,
  }));
  private readonly detailStickerPeelScratch = new Float32Array(
    STICKER_CORNERS.length,
  );
  private detailStickerLastPeels = [-1, -1, -1, -1];
  /** 指针当前落在哪个角（-1 表示不在贴纸上），仅在贴纸上时参与掀起。 */
  private detailStickerHoverCorner = -1;
  private detailStickerShadowPeel = {
    value: new THREE.Vector4(0, 0.24, 0, 0),
  };
  private detailStickerCanvas = document.createElement("canvas");
  private detailStickerTexture?: THREE.CanvasTexture;
  private detailStickerBackTexture?: THREE.CanvasTexture;
  private detailStickerShadowTexture?: THREE.CanvasTexture;
  private detailStickerFrontMat?: THREE.MeshPhysicalMaterial;
  private detailStickerBackMat?: THREE.MeshPhysicalMaterial;
  private detailStickerShadowMat?: THREE.MeshBasicMaterial;
  private detailCoverGroup?: THREE.Group;
  private detailCoverCanvas = document.createElement("canvas");
  private detailCoverTexture?: THREE.CanvasTexture;
  private detailCoverBackTexture?: THREE.CanvasTexture;
  private detailCoverShadowTexture?: THREE.CanvasTexture;
  private detailCoverFrontMat?: THREE.MeshPhysicalMaterial;
  private detailCoverBackMat?: THREE.MeshPhysicalMaterial;
  private detailCoverShadowMat?: THREE.MeshBasicMaterial;
  private readonly detailCoverDissolveProgress = { value: 0 };
  private detailCoverDissolveMode: "visible" | "hide" | "hidden" | "reveal" =
    "visible";
  private detailCoverFullIndex = -1;
  private detailCoverFullDirty = true;
  private detailCoverDirty = true;
  private detailCoverBoundIndex = -1;
  private overviewCoverCache = new Map<
    number,
    {
      canvas: HTMLCanvasElement;
      texture: THREE.CanvasTexture;
      hasPhoto: boolean;
      stale: boolean;
    }
  >();
  private hoverStickerGroup?: THREE.Group;
  private hoverStickerFrontMat?: THREE.MeshPhysicalMaterial;
  private hoverStickerShadowMat?: THREE.MeshBasicMaterial;
  private hoverStickerCell: ArchiveCell | null = null;
  private hoverStickerIndex = -1;
  private hoverStickerCache = new Map<
    number,
    { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture }
  >();
  private readonly hoverStickerMatrix = new THREE.Matrix4();
  private readonly hoverStickerPos = new THREE.Vector3();
  private readonly hoverStickerQuat = new THREE.Quaternion();
  private detailToggleGroup?: THREE.Group;
  private detailToggleInMesh?: THREE.Mesh;
  private detailToggleOutMesh?: THREE.Mesh;
  private detailToggleInCanvas = document.createElement("canvas");
  private detailToggleOutCanvas = document.createElement("canvas");
  private detailToggleInTexture?: THREE.CanvasTexture;
  private detailToggleOutTexture?: THREE.CanvasTexture;
  private detailToggleInUniforms?: MistDissolveShaderUniforms;
  private detailToggleOutUniforms?: MistDissolveShaderUniforms;
  private detailToggleMode: "hidden" | "reveal" | "visible" | "hide" = "hidden";
  private detailToggleElapsed = 0;
  private detailToggleDuration = MIST_RETURN_DURATION_MS / 1000;
  private detailToggleVisibility = 0;
  private detailToggleLabelOpen = false;
  private detailToggleSwitchActive = false;
  private detailToggleSwitchElapsed = 0;
  private readonly hoverStickerScale = new THREE.Vector3();
  private readonly detailPickPlane = new THREE.Plane();
  private readonly detailPickPoint = new THREE.Vector3();
  private labelMark = new Image();
  private motion: MotionPreferences = fullMotion();
  private quality = normalizeQuality(undefined);
  private appliedQuality = "";
  private smaa = new SMAAPass();
  onSelect?: (index: number, cell?: ArchiveCell) => void;
  /** A second press on the already selected card within the double-press window. */
  onOpen?: (index: number) => void;
  onHover?: (index: number | null) => void;
  onNavigate?: (axis: "row" | "lane", direction: number) => void;
  onIntroChange?: (active: boolean) => void;
  onCopyPrompt?: (text: string) => Promise<boolean>;
  onCopySelection?: (text: string) => Promise<boolean>;
  onDetailCardOpenChange?: () => void;
  constructor(
    private container: HTMLElement,
    private readonly selectionPulse = baselineSelectionWave,
    private readonly deferSelectionPulse = false,
    private readonly lightingLook: LightingLook = "baseline",
    private readonly data: ArchiveDataSource = defaultArchiveStore,
    private readonly resolveAssetUrl: (path: string) => string = publicAsset,
  ) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    const initW = Math.max(1, container.clientWidth);
    const initH = Math.max(1, container.clientHeight);
    const rect = container.getBoundingClientRect();
    const viewW = rect.width > 0 ? rect.width : initW;
    const viewH = rect.height > 0 ? rect.height : initH;
    this.renderer.setPixelRatio(
      Math.min(devicePixelRatio, 1.5) *
        Math.min(viewW / 1920, viewH / 1080),
    );
    this.renderer.setSize(initW, initH);
    this.renderer.info.autoReset = false;
    this.renderer.shadowMap.enabled = true;
    // All composer passes see the same geometry within one application frame.
    // Generate the shadow map in the beauty pass and reuse it in depth/normal passes.
    this.renderer.shadowMap.autoUpdate = false;
    // PCFSoftShadowMap 在 Three.js r18x 已弃用，运行时会被自动降级到 PCFShadowMap，
    // 这里直接设成 PCFShadowMap，避免以后版本移除后报错。
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.domElement.setAttribute(
      "aria-label",
      ARCHIVE_CANVAS_ARIA_LABEL,
    );
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.addEventListener(
      "webglcontextlost",
      (event) => {
        event.preventDefault();
        this.contextLost = true;
        this.consecutiveReusedFrames = 0;
        this.setContextLostNotice(true);
      },
      { signal: this.inputEvents.signal },
    );
    this.renderer.domElement.addEventListener(
      "webglcontextrestored",
      () => {
        this.contextLost = false;
        this.consecutiveReusedFrames = 0;
        this.setContextLostNotice(false);
        this.renderState.invalidate();
        this.shadowState.invalidate();
        this.shadowStale = false;
        this.shadowTick = 0;
      },
      { signal: this.inputEvents.signal },
    );
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.hidden) this.updateCoverDissolve(0, true);
      },
      { signal: this.inputEvents.signal },
    );
    this.scene.background = new THREE.Color(WARM.field);
    // The frame updates world matrices once after simulation; subsequent
    // beauty, normal, depth and transmission renders reuse those same matrices.
    this.scene.matrixWorldAutoUpdate = false;
    this.scene.fog = new THREE.Fog(WARM.field, 22, 47);
    ensureRectAreaLightSupport();
    const { key, fill } = createArchiveLighting(
      this.renderer,
      this.scene,
      lightingLook,
    );
    this.light = key;
    this.fillLight = fill;
    this.light.castShadow = true;
    this.light.target.position.set(0, -2.2, 0);
    this.light.shadow.camera.near = 0.5;
    this.light.shadow.camera.far = 120;
    this.light.shadow.camera.updateProjectionMatrix();
    this.light.shadow.mapSize.set(2048, 2048);
    this.light.shadow.normalBias = lightingLook === "refined" ? 0.018 : 0.035;
    this.light.shadow.bias = lightingLook === "refined" ? -0.00012 : -0.0003;
    this.light.shadow.radius = 4;
    // Rotate local -Z onto world +Y once. The long local X edge stays on X.
    this.overviewAreaLight.rotation.x = Math.PI / 2;
    this.overviewAreaLight.position.set(
      (this.selectedCell.lane - 2) * COLUMN_SPACING,
      OVERVIEW_RECT_LIGHT_Y,
      (this.selectedCell.row - 15.5) * ROW_SPACING +
        OVERVIEW_RECT_LIGHT_Z_OFFSET,
    );
    this.scene.add(this.overviewAreaLight);
    this.overviewLightStrip.rotation.x = -Math.PI / 2;
    this.overviewLightStrip.position.set(
      (this.selectedCell.lane - 2) * COLUMN_SPACING,
      -4.52,
      (this.selectedCell.row - 15.5) * ROW_SPACING +
        OVERVIEW_RECT_LIGHT_Z_OFFSET,
    );
    this.overviewLightStrip.name = "archive-overview-light-strip";
    this.scene.add(this.overviewLightStrip);
    this.scene.add(this.studioSkyLight);
    const floorMaterial = new THREE.MeshStandardMaterial({
      color: WARM.floor,
      roughness: 0.95,
    });
    this.installOverviewFloorLight(floorMaterial);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      floorMaterial,
    );
    floor.rotation.x = -Math.PI / 2;
    floor.name = "archive-floor";
    floor.position.y = -4.63;
    floor.receiveShadow = true;
    floor.renderOrder = -1;
    this.scene.add(floor);
    this.camera.position.set(-62.26, 35.98, 43.28);
    this.cameraAim.set(-0.5, 1.1, 0.4);
    this.camera.fov = 6.15;
    this.camera.lookAt(this.cameraAim);
    const composerSize = this.renderer.getDrawingBufferSize(
      new THREE.Vector2(),
    );
    const composerDepth = new THREE.DepthTexture(
      Math.max(1, composerSize.x),
      Math.max(1, composerSize.y),
    );
    composerDepth.format = THREE.DepthFormat;
    composerDepth.type = THREE.UnsignedIntType;
    const composerTarget = new THREE.WebGLRenderTarget(
      Math.max(1, composerSize.x),
      Math.max(1, composerSize.y),
      {
        type: THREE.HalfFloatType,
        depthTexture: composerDepth,
      },
    );
    this.composer = new EffectComposer(this.renderer, composerTarget);
    const logicalSize = this.renderer.getSize(new THREE.Vector2());
    this.composer.setSize(
      Math.max(1, logicalSize.x),
      Math.max(1, logicalSize.y),
    );
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bokeh = new SharedDepthBokeh(this.scene, this.camera, {
      focus: 25,
      aperture: 0.0018,
      maxblur: 0.011,
    });
    this.composer.addPass(this.bokeh);
    this.smaa.enabled = false;
    this.composer.addPass(this.smaa);
    this.composer.addPass(
      new UnrealBloomPass(
        new THREE.Vector2(initW, initH),
        0.18,
        0.5,
        0.88,
      ),
    );
    this.composer.addPass(new OutputPass());
    this.bindPointer();
  }
  async load(assetUrl = this.resolveAssetUrl("assets/archive-cassette.glb")) {
    // The label mark and the model download share one wait: decoding the tiny
    // SVG before the multi-hundred-KB GLB used to be pure added latency.
    this.labelMark.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(labelMarkSvg)}`;
    const [, gltf] = await Promise.all([
      // A failed decode leaves the mark out of the label; the archive still loads.
      this.labelMark
        .decode()
        .catch((error) => console.warn("[label] mark decode failed", error)),
      loadGltfWithRetry(assetUrl),
    ]);
    if (this.disposed) return;
    gltf.scene.updateMatrixWorld(true);
    const normalized = normalizeArchiveScene(gltf.scene);
    const meshes: THREE.Mesh[] = [];
    gltf.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) meshes.push(o);
    });
    const poolCount = LOOP_COLUMNS * LOOP_ROWS;
    const capacity = this.instanceCapacity;
    for (let index = 0; index < poolCount; index++) {
      const cell = poolCell(index);
      this.cells.push(cell);
    }
    // 新模型把整张卡面印在贴纸上，旧模型把铭牌单独做成一块小板。
    // 有卡面角色时不再叠加独立标签平面，否则两层文字会互相盖住。
    let hasCardSurface = false;
    let cardPlaneZ = -Infinity;
    let glassFrontZ = -Infinity;
    for (const mesh of meshes) {
      const geom = mesh.geometry
        .clone()
        .applyMatrix4(mesh.matrixWorld)
        .translate(
          normalized.offset.x,
          normalized.offset.y,
          normalized.offset.z,
        )
        .scale(1, 1, 1);
      const source = mesh.material as THREE.MeshStandardMaterial;
      const name = surfaceName(source.name);
      const role = surfaceRole(name);
      if (role === "glass") {
        if (!geom.boundingBox) geom.computeBoundingBox();
        if (geom.boundingBox) {
          glassFrontZ = Math.max(glassFrontZ, geom.boundingBox.max.z);
        }
      }
      if (role === "card") {
        geom.computeBoundingBox();
        if (geom.boundingBox)
          cardPlaneZ = Math.max(cardPlaneZ, geom.boundingBox.max.z);
      }
      if (role === "card" && source.map) {
        this.hasBakedCardTexture = true;
      }
      const mat = source.clone() as THREE.MeshPhysicalMaterial;
      if (configureSelectedSurfaceMaterial(mat, name, role)) {
        hasCardSurface = true;
      }
      if (role === "ink") continue;
      const selectedMesh = new THREE.Mesh(geom, mat);
      selectedMesh.userData.surface = name;
      selectedMesh.castShadow =
        role === "diffuser" || role === "shell" || role === "frame";
      selectedMesh.receiveShadow =
        role === "shell" ||
        role === "frame" ||
        role === "card" ||
        role === "seal";
      if (mat.transmission === 0) selectedMesh.renderOrder = -5;
      this.model.add(selectedMesh);
      // Keep the readable shell, frame, optical edge, card, seal and fastener
      // layers in tightly packed rows. Sub-millimetre typography stays selected.
      if (!ARRAY_ROLES.has(role)) {
        this.appearance.register(name, mat);
        continue;
      }
      if (!geom.boundingBox) geom.computeBoundingBox();
      // Stacked overview cards completely occlude background printed card faces and rear shells/frames.
      // Register mat as both high & low so CardAppearance keeps these non-instanced exterior parts opaque.
      if (
        role === "card" ||
        ((role === "shell" || role === "frame") &&
          geom.boundingBox &&
          geom.boundingBox.max.z < 0)
      ) {
        this.appearance.register(name, mat, mat);
        continue;
      }
      const arrayMat = mat.clone();
      configureArraySurfaceMaterial(arrayMat, role, this.lightingLook);
      this.appearance.register(name, mat, arrayMat);
      this.slotLightAttribute ??= new THREE.InstancedBufferAttribute(
        new Float32Array(capacity),
        1,
      ).setUsage(THREE.DynamicDrawUsage);
      this.neighborLightAttribute ??= new THREE.InstancedBufferAttribute(
        new Float32Array(capacity),
        1,
      ).setUsage(THREE.DynamicDrawUsage);
      this.lateralLightAttribute ??= new THREE.InstancedBufferAttribute(
        new Float32Array(capacity),
        1,
      ).setUsage(THREE.DynamicDrawUsage);
      this.topRailLightAttribute ??= new THREE.InstancedBufferAttribute(
        new Float32Array(capacity),
        1,
      ).setUsage(THREE.DynamicDrawUsage);
      geom.setAttribute("archiveSlotLight", this.slotLightAttribute);
      geom.setAttribute("archiveSlotReflection", this.neighborLightAttribute);
      geom.setAttribute("archiveSlotLateral", this.lateralLightAttribute);
      geom.setAttribute("archiveSlotTopRail", this.topRailLightAttribute);
      this.installOverviewUnderlight(arrayMat, role, "neighbor", true);
      const inst = new THREE.InstancedMesh(geom, arrayMat, capacity);
      // All surfaces move rigidly together; share the transform buffer on the GPU.
      inst.instanceMatrix =
        this.instances[0]?.instanceMatrix ??
        inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      inst.castShadow =
        role === "diffuser" || role === "shell" || role === "frame";
      inst.receiveShadow =
        role === "shell" || role === "frame" || role === "seal";
      inst.frustumCulled = false;
      inst.userData.surfaceRole = role;
      inst.renderOrder =
        arrayMat.transmission > 0
          ? 0
          : role === "frame" || role === "seal"
            ? -4
            : role === "shell"
              ? -3
              : -2;
      this.instances.push(inst);
      this.scene.add(inst);
    }
    this.glassFrontZ = Number.isFinite(glassFrontZ) ? glassFrontZ : 0.0505;
    this.cardPlaneZ = Number.isFinite(cardPlaneZ) ? cardPlaneZ : 0.255;
    // 投影来源按角色兜底：旧模型用 diffuser，新模型没有这个件，退到主体或卡面。
    // 旧代码用非空断言取第一个 castShadow 网格，换模型会直接抛错。
    const shadowSource = selectArrayShadowSource(this.instances);
    if (shadowSource) {
      this.shadowCoverage = new ArchiveShadowCoverage(shadowSource);
      this.scene.add(this.shadowCoverage.mesh);
      for (const inst of this.instances) inst.castShadow = false;
    } else {
      console.warn("[archive] asset has no array surface; shadows skipped");
    }
    this.appearance.prepare(this.model);
    this.applyOverviewUnderlight(this.model, "selected");
    this.appearance.apply(this.model, 0);
    // 铭牌画布始终准备好：供无烘焙卡面模型与渲染失效校验使用。
    // 2x the authored layout: the label plane is sampled at roughly a fifth of
    // its texture width in the detail shot, so 1024 px read as a smudge.
    this.labelCanvas.width = LABEL_WIDTH * LABEL_SCALE;
    this.labelCanvas.height = LABEL_HEIGHT * LABEL_SCALE;
    this.labelTexture = new THREE.CanvasTexture(this.labelCanvas);
    this.labelTexture.colorSpace = THREE.SRGBColorSpace;
    this.labelTexture.anisotropy =
      this.renderer.capabilities.getMaxAnisotropy();
    this.overviewBadgeCanvas.width =
      OVERVIEW_BADGE_WIDTH * OVERVIEW_BADGE_SCALE;
    this.overviewBadgeCanvas.height =
      OVERVIEW_BADGE_HEIGHT * OVERVIEW_BADGE_SCALE;
    this.overviewBadgeTexture = new THREE.CanvasTexture(
      this.overviewBadgeCanvas,
    );
    // Hardware sRGB decoding keeps badge filtering in linear light.
    this.overviewBadgeTexture.colorSpace = THREE.SRGBColorSpace;
    this.overviewBadgeTexture.anisotropy =
      this.renderer.capabilities.getMaxAnisotropy();
    this.overviewBadgeUniform.value = this.overviewBadgeTexture;
    const hoverFallbackCanvas = document.createElement("canvas");
    hoverFallbackCanvas.width = 4;
    hoverFallbackCanvas.height = 4;
    const hoverBadge = new THREE.CanvasTexture(hoverFallbackCanvas);
    hoverBadge.colorSpace = THREE.SRGBColorSpace;
    hoverBadge.anisotropy = this.overviewBadgeTexture.anisotropy;
    this.hoverBadgeFallback = hoverBadge;
    this.hoverBadgeUniform.value = hoverBadge;
    if (hasCardSurface) {
      // 总览与离场副本共享 GLB 的烘焙卡面。记录卡面只在打开详情时创建，
      // 避免每次行切换同步分配、重绘并上传 2000 × 1480 画布。
      this.drawLabel(0);
      this.drawFullOverviewBadge(0);
    } else {
      // 旧模型：单独一块铭牌平面，贴在盖板前面。
      const label = new THREE.Mesh(
        new THREE.PlaneGeometry(0.99, 0.46),
        new THREE.MeshBasicMaterial({
          map: this.labelTexture,
          toneMapped: false,
          transparent: true,
          depthWrite: false,
        }),
      );
      label.position.set(-1.36, 3.04, 0.255);
      this.model.add(label);
      this.drawLabel(0);
      this.drawFullOverviewBadge(0);
    }
    this.model.updateMatrixWorld(true);
    this.modelBounds.setFromObject(this.model);
    this.initDetailStickerMesh();
    this.initDetailCoverMesh();
    this.initHoverStickerMesh();
    this.initDetailToggleMesh();
    this.scene.add(this.model);
    this.model.position.copy(this.cellPosition(this.selectedCell));
    await this.prewarmOutgoingPrograms();
    if (this.disposed) return;
    this.loaded = true;
    this.redrawDetailSticker();
    this.flushDetailCover();
  }

  private initDetailStickerMesh() {
    if (this.detailStickerGroup) return;
    const built = buildDetailStickerMesh(
      this.detailStickerCanvas,
      this.renderer.capabilities.getMaxAnisotropy(),
      this.detailStickerShadowPeel,
    );
    this.detailStickerTexture = built.stickerTex;
    this.detailStickerBackTexture = built.backTex;
    this.detailStickerShadowTexture = built.shadowTex;
    this.detailStickerBasePos = built.basePos;
    this.detailStickerGeom = built.stickerGeom;
    this.detailStickerLastPeels = [-1, -1, -1, -1];
    this.detailStickerFrontMat = built.frontMat;
    this.detailStickerBackMat = built.backMat;
    this.detailStickerShadowMat = built.shadowMat;
    this.detailStickerGroup = built.group;
    for (let corner = 0; corner < STICKER_CORNERS.length; corner++) {
      this.detailStickerPeelScratch[corner] =
        this.detailStickerCornerPeel[corner].value;
    }
    this.applyStickerPeel(this.detailStickerPeelScratch);
    this.scene.add(built.group);
  }
  private initDetailCoverMesh() {
    if (this.detailCoverGroup) return;
    const built = buildDetailCoverMesh(
      this.detailCoverCanvas,
      this.detailUnderlayCanvas,
      this.renderer.capabilities.getMaxAnisotropy(),
      this.detailCoverDissolveProgress,
    );
    this.detailCoverTexture = built.coverTex;
    this.detailUnderlayTexture = built.underlayTex;
    this.detailCoverBackTexture = built.backTex;
    this.detailCoverShadowTexture = built.shadowTex;
    this.detailCoverFrontMat = built.frontMat;
    this.detailCoverBackMat = built.backMat;
    this.detailCoverShadowMat = built.shadowMat;
    this.detailCoverGroup = built.group;
    this.scene.add(built.group);
  }
  private resetCoverDissolveToVisible() {
    this.detailCoverDissolveMode = "visible";
    this.detailCoverDissolveProgress.value = 0;
  }
  private updateCoverDissolve(dt: number, immediate: boolean) {
    const showUnderlay =
      this.targetDetail > 0 &&
      this.detailDrawerOpen &&
      !this.usePortraitDetailSheet();
    let progress = this.detailCoverDissolveProgress.value;
    if (immediate || !this.targetDetail) {
      progress = showUnderlay ? 1 : 0;
    } else if (showUnderlay) {
      progress = clamp01(progress + (dt * 1000) / MIST_HIDE_DURATION_MS);
    } else {
      progress = clamp01(progress - (dt * 1000) / MIST_RETURN_DURATION_MS);
    }
    this.detailCoverDissolveProgress.value = progress;
    const nextMode = showUnderlay
      ? progress === 1 ? "hidden" : "hide"
      : progress === 0 ? "visible" : "reveal";
    if (nextMode !== this.detailCoverDissolveMode) {
      this.detailCoverDissolveMode = nextMode;
      if (nextMode === "visible" || nextMode === "hidden") {
        this.detailHoverRefreshPending = true;
      }
    }
  }
  private bindCoverFrontTexture(texture: THREE.CanvasTexture) {
    if (!this.detailCoverFrontMat) return;
    const changed = this.detailCoverFrontMat.map !== texture;
    this.detailCoverFrontMat.map = texture;
    this.detailCoverFrontMat.emissiveMap = texture;
    if (changed) this.detailCoverFrontMat.needsUpdate = true;
  }
  private invalidateOverviewCoverCache(index: number) {
    const cached = this.overviewCoverCache.get(index);
    if (cached) {
      if (this.detailCoverFrontMat?.map === cached.texture) {
        // Keep the currently bound cover visible as a fallback until the next
        // permitted redraw (e.g. after intro finishes) overwrites it in place.
        cached.stale = true;
      } else {
        cached.texture.dispose();
        this.overviewCoverCache.delete(index);
      }
    }
    if (index === this.detailCoverFullIndex) {
      this.detailCoverFullDirty = true;
    }
  }
  private drawFullDetailCover(index: number) {
    if (!this.detailCoverTexture || !this.loaded) return;
    const record = this.data.records[index];
    const cover = this.data.resolveRecordCover(record, index);
    if (cover && !this.cardPhotoSrc.has(index)) {
      this.loadCardPhoto(cover, index, false);
    }
    const painted = paintCoverStickerCanvas({
      canvas: this.detailCoverCanvas,
      record,
      scale: 1,
      photo: this.cardPhotos.get(index),
      overrideStats: this.cardStatsOverrides.get(index),
      surfaceState: this.currentDetailSurfaceState(this.isDetailBadgeActive()),
    });
    if (!painted) return;
    this.lastShowcaseStatRects = painted.statRects;
    this.detailCoverTexture.needsUpdate = true;
    this.bindCoverFrontTexture(this.detailCoverTexture);
    this.detailCoverFullIndex = index;
    this.detailCoverFullDirty = false;
    this.detailCoverBoundIndex = index;
    this.detailCoverDirty = false;
    this.renderState.invalidate();
  }
  private ensureFullDetailCover(index: number) {
    if (
      this.detailCoverFullIndex === index &&
      !this.detailCoverFullDirty &&
      this.detailCoverTexture
    ) {
      this.bindCoverFrontTexture(this.detailCoverTexture);
      this.detailCoverBoundIndex = index;
      this.detailCoverDirty = false;
      return;
    }
    this.drawFullDetailCover(index);
  }
  private bindOverviewCover(index: number) {
    if (!this.detailCoverTexture || !this.loaded) return;
    const record = this.data.records[index];
    const cover = this.data.resolveRecordCover(record, index);
    if (cover && !this.cardPhotoSrc.has(index)) {
      this.loadCardPhoto(cover, index, false);
    }
    const photo = this.cardPhotos.get(index);
    const hasPhoto = Boolean(photo?.naturalWidth && photo.naturalHeight);
    let entry = this.overviewCoverCache.get(index);
    if (entry && !entry.stale && entry.hasPhoto === hasPhoto) {
      this.overviewCoverCache.delete(index);
      this.overviewCoverCache.set(index, entry);
      this.bindCoverFrontTexture(entry.texture);
      this.detailCoverBoundIndex = index;
      this.detailCoverDirty = false;
      this.renderState.invalidate();
      return;
    }
    if (!entry) {
      if (this.overviewCoverCache.size >= MAX_OVERVIEW_COVER_CACHE) {
        const oldestKey = this.overviewCoverCache.keys().next().value;
        if (oldestKey !== undefined) {
          const oldest = this.overviewCoverCache.get(oldestKey);
          this.overviewCoverCache.delete(oldestKey);
          if (oldest) {
            if (this.detailCoverFrontMat?.map === oldest.texture) {
              this.bindCoverFrontTexture(this.detailCoverTexture);
              this.detailCoverBoundIndex = -1;
            }
            entry = oldest;
          }
        }
      }
      if (!entry) {
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(COVER_CANVAS_W * OVERVIEW_COVER_SCALE);
        canvas.height = Math.round(COVER_CANVAS_H * OVERVIEW_COVER_SCALE);
        const texture = createDetailSurfaceTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = this.badgeAnisotropy();
        entry = { canvas, texture, hasPhoto: false, stale: false };
      }
    } else {
      this.overviewCoverCache.delete(index);
    }
    const painted = paintCoverStickerCanvas({
      canvas: entry.canvas,
      record,
      scale: OVERVIEW_COVER_SCALE,
      photo,
      overrideStats: this.cardStatsOverrides.get(index),
      surfaceState: this.currentDetailSurfaceState(false),
    });
    if (!painted) {
      if (this.detailCoverFrontMat?.map === entry.texture) {
        this.bindCoverFrontTexture(this.detailCoverTexture);
        this.detailCoverBoundIndex = -1;
      }
      entry.texture.dispose();
      return;
    }
    entry.hasPhoto = hasPhoto;
    entry.stale = false;
    entry.texture.needsUpdate = true;
    this.overviewCoverCache.set(index, entry);
    this.bindCoverFrontTexture(entry.texture);
    this.detailCoverBoundIndex = index;
    this.detailCoverDirty = false;
    this.renderState.invalidate();
  }
  private flushDetailCover() {
    if (
      !this.loaded ||
      this.intro ||
      (this.rearrange && this.rearrange.swapStage < 3) ||
      !this.detailCoverTexture ||
      !this.detailCoverFrontMat
    ) {
      return;
    }
    if (this.isDetailBadgeActive()) {
      if (
        !this.detailCoverDirty &&
        !this.detailCoverFullDirty &&
        this.detailCoverFullIndex === this.selectedIndex &&
        this.detailCoverFrontMat.map === this.detailCoverTexture
      ) {
        return;
      }
      this.ensureFullDetailCover(this.selectedIndex);
      return;
    }
    const photo = this.cardPhotos.get(this.selectedIndex);
    const hasPhoto = Boolean(photo?.naturalWidth && photo.naturalHeight);
    const cached = this.overviewCoverCache.get(this.selectedIndex);
    if (cached && !cached.stale && cached.hasPhoto === hasPhoto) {
      if (
        this.detailCoverBoundIndex !== this.selectedIndex ||
        this.detailCoverFrontMat.map !== cached.texture ||
        this.detailCoverDirty
      ) {
        this.bindOverviewCover(this.selectedIndex);
      }
      return;
    }
    if (
      !this.holdingArchive &&
      !this.archiveMomentum &&
      this.clock >= this.overviewBadgeFullAfter
    ) {
      this.bindOverviewCover(this.selectedIndex);
    }
  }
  private initHoverStickerMesh() {
    if (this.hoverStickerGroup || !this.detailStickerShadowTexture) return;
    const built = buildHoverStickerMesh(this.detailStickerShadowTexture);
    this.hoverStickerShadowMat = built.shadowMat;
    this.hoverStickerFrontMat = built.frontMat;
    this.hoverStickerGroup = built.group;
    this.scene.add(built.group);
  }
  private bindHoverStickerTexture(index: number) {
    if (!this.hoverStickerFrontMat || index === this.hoverStickerIndex) return;
    let entry = this.hoverStickerCache.get(index);
    if (entry) {
      this.hoverStickerCache.delete(index);
      this.hoverStickerCache.set(index, entry);
      this.hoverStickerFrontMat.map = entry.texture;
      this.hoverStickerFrontMat.emissiveMap = entry.texture;
      this.hoverStickerFrontMat.needsUpdate = true;
      this.hoverStickerIndex = index;
      return;
    }
    if (this.hoverStickerCache.size >= MAX_HOVER_STICKER_CACHE) {
      const oldestKey = this.hoverStickerCache.keys().next().value;
      if (oldestKey !== undefined) {
        const oldest = this.hoverStickerCache.get(oldestKey);
        this.hoverStickerCache.delete(oldestKey);
        if (oldest) entry = oldest;
      }
    }
    if (!entry) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(STICKER_CANVAS_W * HOVER_STICKER_SCALE);
      canvas.height = Math.round(STICKER_CANVAS_H * HOVER_STICKER_SCALE);
      const texture = createDetailSurfaceTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = this.badgeAnisotropy();
      entry = { canvas, texture };
    }
    drawIndustrialDieCutSticker(
      entry.canvas,
      this.data.records[index],
      this.currentDetailSurfaceState(false),
      HOVER_STICKER_SCALE,
    );
    entry.texture.needsUpdate = true;
    this.hoverStickerCache.set(index, entry);
    this.hoverStickerFrontMat.map = entry.texture;
    this.hoverStickerFrontMat.emissiveMap = entry.texture;
    this.hoverStickerFrontMat.needsUpdate = true;
    this.hoverStickerIndex = index;
  }
  private initDetailToggleMesh() {
    if (this.detailToggleGroup) return;
    const built = buildDetailToggleMesh(
      this.detailToggleInCanvas,
      this.detailToggleOutCanvas,
      this.badgeAnisotropy(),
    );
    this.detailToggleInTexture = built.inTexture;
    this.detailToggleOutTexture = built.outTexture;
    this.detailToggleOutMesh = built.outMesh;
    this.detailToggleOutUniforms = built.outUniforms;
    this.detailToggleInMesh = built.inMesh;
    this.detailToggleInUniforms = built.inUniforms;
    this.detailToggleGroup = built.group;
    this.scene.add(built.group);

    this.redrawDetailToggleCanvas(
      this.detailToggleInCanvas,
      this.detailToggleInTexture,
      false,
      false,
    );
  }
  private redrawDetailToggleCanvas(
    canvas: HTMLCanvasElement,
    texture: THREE.CanvasTexture | undefined,
    drawerOpen: boolean,
    hovered: boolean,
  ) {
    drawStandaloneDetailToggle(canvas, { drawerOpen, hovered });
    const targetMesh =
      texture === this.detailToggleOutTexture
        ? this.detailToggleOutMesh
        : this.detailToggleInMesh;
    if (targetMesh?.material instanceof THREE.MeshBasicMaterial) {
      targetMesh.material.color.copy(
        hovered ? DETAIL_TOGGLE_HOVER_COLOR : DETAIL_TOGGLE_INK_COLOR,
      );
    }
    if (texture) {
      texture.needsUpdate = true;
      this.renderState.invalidate();
    }
  }
  private handleDetailToggleOpenChange(prevOpen: boolean, nextOpen: boolean) {
    if (
      this.detailToggleMode !== "visible" &&
      this.detailToggleMode !== "reveal"
    ) {
      return;
    }
    const hovered = this.detailHoveredHotspot === "toggle-detail";
    this.detailToggleLabelOpen = nextOpen;
    if (!this.motion.surfaceTransitions) {
      this.detailToggleSwitchActive = false;
      if (this.detailToggleOutMesh) this.detailToggleOutMesh.visible = false;
      this.redrawDetailToggleCanvas(
        this.detailToggleInCanvas,
        this.detailToggleInTexture,
        nextOpen,
        hovered,
      );
      return;
    }
    this.redrawDetailToggleCanvas(
      this.detailToggleOutCanvas,
      this.detailToggleOutTexture,
      prevOpen,
      false,
    );
    this.redrawDetailToggleCanvas(
      this.detailToggleInCanvas,
      this.detailToggleInTexture,
      nextOpen,
      hovered,
    );
    this.detailToggleSwitchActive = true;
    this.detailToggleSwitchElapsed = 0;
  }
  private applyStickerPeel(peels: ArrayLike<number>) {
    if (!this.detailStickerGeom || !this.detailStickerBasePos) return;
    let changed = false;
    for (let corner = 0; corner < STICKER_CORNERS.length; corner++) {
      const p = THREE.MathUtils.clamp(peels[corner] ?? 0, 0, 1);
      if (Math.abs(p - this.detailStickerLastPeels[corner]) > 0.00001) {
        changed = true;
      }
    }
    if (!changed) return;
    for (let corner = 0; corner < STICKER_CORNERS.length; corner++) {
      this.detailStickerLastPeels[corner] = THREE.MathUtils.clamp(
        peels[corner] ?? 0,
        0,
        1,
      );
    }
    deformStickerGeometry(
      this.detailStickerGeom,
      this.detailStickerBasePos,
      this.detailStickerLastPeels,
    );
    this.renderState.invalidate();
  }
  private redrawDetailSticker() {
    if (!this.detailStickerTexture || !this.loaded) return;
    const record = this.data.records[this.selectedIndex];
    drawIndustrialDieCutSticker(
      this.detailStickerCanvas,
      record,
      this.currentDetailSurfaceState(this.targetDetail > 0),
    );
    this.detailStickerTexture.needsUpdate = true;
    this.renderState.invalidate();
  }
  private currentDetailSurfaceState(interactive: boolean): DetailSurfaceState {
    return {
      hovered: interactive ? this.detailHoveredHotspot : null,
      drawerOpen: interactive && this.detailDrawerOpen,
      copied: interactive && this.detailCopiedRecord !== undefined &&
        this.detailCopiedRecord === this.data.records[this.selectedIndex],
      scrollY: this.detailCardScrollY,
      interactive,
      selection: interactive ? this.detailTextSelection : null,
      selectionCopied: interactive && this.detailSelectionCopied,
    };
  }
  private clearDetailTextSelectionState(redraw = true) {
    this.detailTextSelecting = false;
    this.detailTextDragClient = null;
    this.detailTextAutoScrollSpeed = 0;
    const hadState =
      this.detailTextSelection !== null ||
      this.detailSelectionCopied ||
      this.detailSelectionCopiedTimer !== 0;
    this.detailTextSelection = null;
    this.detailSelectionCopied = false;
    if (this.detailSelectionCopiedTimer) {
      window.clearTimeout(this.detailSelectionCopiedTimer);
      this.detailSelectionCopiedTimer = 0;
    }
    if (
      redraw &&
      hadState &&
      this.isDetailBadgeActive() &&
      (this.detailDrawerOpen || this.detailCoverDissolveMode !== "visible")
    ) {
      this.redrawDetailUnderlayCard();
    }
  }
  private redrawDetailUnderlayCard() {
    if (!this.detailUnderlayTexture || !this.loaded) return;
    const index = this.selectedIndex;
    const record = this.data.records[index];
    const stats: Required<ArchiveCardStats> = {
      sample: "样本不足 · n=1",
      downloads: 30,
      comments: 0,
      ...record?.stats,
      ...this.cardStatsOverrides.get(index),
    };
    this.detailPulloutLayout = drawDetailUnderlayCard(
      this.detailUnderlayCanvas,
      record,
      stats,
      this.currentDetailSurfaceState(this.isDetailBadgeActive()),
    );
    if (this.detailCardScrollY > this.detailPulloutLayout.maxScroll) {
      this.detailCardScrollY = this.detailPulloutLayout.maxScroll;
    }
    this.detailUnderlayTexture.needsUpdate = true;
    this.renderState.invalidate();
  }
  private scrollDetailCard(delta: number) {
    const maxScroll = this.detailPulloutLayout?.maxScroll ?? 0;
    const next = THREE.MathUtils.clamp(this.detailCardScrollY + delta, 0, maxScroll);
    if (next === this.detailCardScrollY) return;
    this.detailCardScrollY = next;
    this.redrawDetailUnderlayCard();
  }
  private setDetailHover(next: DetailHotspot | null) {
    if (next === this.detailHoveredHotspot) return;
    const prev = this.detailHoveredHotspot;
    this.detailHoveredHotspot = next;
    // 指针离开贴纸后立刻忘记所在角，避免下一次进入时沿用旧角。
    if (next !== "note" && next !== "copy-prompt") {
      this.detailStickerHoverCorner = -1;
    }
    if (this.isDetailBadgeActive()) {
      const isStickerHotspot = (h: DetailHotspot | null) =>
        h === "note" || h === "copy-prompt";
      const isToggleHotspot = (h: DetailHotspot | null) =>
        h === "toggle-detail";
      const isFaceStatHotspot = (h: DetailHotspot | null) =>
        h === "cover" ||
        h === "rating" ||
        h === "downloads" ||
        h === "comments";
      const isUnderlayHotspot = (h: DetailHotspot | null) =>
        h === "card-copy-prompt" ||
        h === "card-open-source" ||
        h === "card-copy-selection";
      if (isStickerHotspot(prev) || isStickerHotspot(next)) {
        this.redrawDetailSticker();
      }
      if (isToggleHotspot(prev) || isToggleHotspot(next)) {
        this.redrawDetailToggleCanvas(
          this.detailToggleInCanvas,
          this.detailToggleInTexture,
          this.detailToggleLabelOpen,
          next === "toggle-detail",
        );
      }
      if (isFaceStatHotspot(prev) || isFaceStatHotspot(next)) {
        this.drawFullDetailCover(this.selectedIndex);
      }
      if (isUnderlayHotspot(prev) || isUnderlayHotspot(next)) {
        this.redrawDetailUnderlayCard();
      }
      this.renderState.invalidate();
    }
  }
  public get isDetailCardOpen() {
    return this.detailDrawerOpen;
  }
  public get detailHover() {
    return this.detailHoveredHotspot;
  }
  public setDetailCardOpen(open: boolean) {
    const next = Boolean(open) && Boolean(this.targetDetail);
    if (next === this.detailDrawerOpen) return;
    const prev = this.detailDrawerOpen;
    this.detailDrawerOpen = next;
    this.lastInteraction = this.clock;
    if (next) {
      if (
        this.detailHoveredHotspot === "cover" ||
        this.detailHoveredHotspot === "rating" ||
        this.detailHoveredHotspot === "downloads" ||
        this.detailHoveredHotspot === "comments"
      ) {
        this.setDetailHover(null);
      }
      this.redrawDetailUnderlayCard();
    } else {
      this.clearDetailTextSelectionState(prev);
      if (
        this.detailHoveredHotspot === "card-body" ||
        this.detailHoveredHotspot === "card-copy-prompt" ||
        this.detailHoveredHotspot === "card-open-source" ||
        this.detailHoveredHotspot === "card-copy-selection" ||
        this.detailHoveredHotspot === "card-close"
      ) {
        this.setDetailHover(null);
      }
    }
    this.updateCoverDissolve(0, !this.motion.surfaceTransitions || document.hidden);
    this.handleDetailToggleOpenChange(prev, next);
    if (!this.motion.detailTransition) {
      this.detailDrawer = { value: next ? 1 : 0, velocity: 0 };
    }
    this.renderState.invalidate();
    this.onDetailCardOpenChange?.();
  }
  public async copyDetailPrompt() {
    if (this.disposed || !this.targetDetail) return;
    const record = this.data.records[this.selectedIndex];
    const text = this.data.resolveRecordPrompt(record);
    if (!text || !(await this.onCopyPrompt?.(text))) return;
    if (
      this.disposed ||
      !this.targetDetail ||
      record !== this.data.records[this.selectedIndex]
    ) {
      return;
    }
    const redraw = () => {
      if (!this.isDetailBadgeActive()) return;
      this.redrawDetailSticker();
      if (
        this.detailDrawerOpen ||
        this.detailCoverDissolveMode !== "visible"
      ) {
        this.redrawDetailUnderlayCard();
      }
    };
    this.detailCopiedRecord = record;
    if (this.detailCopiedTimer) window.clearTimeout(this.detailCopiedTimer);
    this.detailCopiedTimer = window.setTimeout(() => {
      this.detailCopiedTimer = 0;
      this.detailCopiedRecord = undefined;
      if (!this.disposed) redraw();
    }, 1800);
    redraw();
  }
  private handleDetailHotspotClick(hit: DetailHotspot | null) {
    if (!hit) return;
    const record = this.data.records[this.selectedIndex];
    if (hit === "toggle-detail") {
      this.setDetailCardOpen(!this.detailDrawerOpen);
      return;
    }
    if (hit === "note") {
      if (!this.detailDrawerOpen) this.setDetailCardOpen(true);
      return;
    }
    if (hit === "card-close") {
      this.setDetailCardOpen(false);
      return;
    }
    if (hit === "copy-prompt" || hit === "card-copy-prompt") {
      void this.copyDetailPrompt();
      return;
    }
    if (hit === "card-copy-selection") {
      void this.copySelectedDetailText();
      return;
    }
    if (hit === "card-open-source" || hit === "cover") {
      const source = sanitizeHttpUrl(record?.source);
      if (source) {
        window.open(source, "_blank", "noopener,noreferrer");
      }
    }
  }
  private pickDetailCardCanvasPoint(
    clientX: number,
    clientY: number,
    clampToPlane = false,
  ): { cx: number; cy: number } | null {
    if (
      !this.loaded ||
      this.modelBounds.isEmpty() ||
      !this.detailCoverGroup ||
      !this.detailCoverGroup.visible ||
      !this.detailDrawerOpen ||
      this.detailCoverDissolveMode !== "hidden" ||
      this.usePortraitDetailSheet() ||
      !this.detailPulloutLayout
    ) {
      return null;
    }
    const r = this.canvasRect();
    if (r.width <= 0 || r.height <= 0) return null;
    this.cursor.set(
      ((clientX - r.left) / r.width) * 2 - 1,
      (-(clientY - r.top) / r.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.cursor, this.camera);
    this.detailCoverGroup.updateMatrixWorld(true);
    if (Math.abs(this.detailCoverGroup.matrixWorld.determinant()) < 1e-12) {
      return null;
    }
    this.pickInvMatrix.copy(this.detailCoverGroup.matrixWorld).invert();
    this.pickLocalRay.copy(this.raycaster.ray).applyMatrix4(this.pickInvMatrix);
    this.detailPickPlane.set(new THREE.Vector3(0, 0, 1), 0);
    if (
      this.pickLocalRay.direction.z >= -0.15 ||
      !this.pickLocalRay.intersectPlane(
        this.detailPickPlane,
        this.detailPickPoint,
      )
    ) {
      return null;
    }
    if (
      !clampToPlane &&
      (Math.abs(this.detailPickPoint.x) > COVER_W / 2 ||
        Math.abs(this.detailPickPoint.y) > COVER_H / 2)
    ) {
      return null;
    }
    return {
      cx:
        ((this.detailPickPoint.x + COVER_W / 2) / COVER_W) * COVER_CANVAS_W,
      cy:
        ((COVER_H / 2 - this.detailPickPoint.y) / COVER_H) * COVER_CANVAS_H,
    };
  }
  private beginDetailTextSelection(
    clientX: number,
    clientY: number,
    options: { shiftKey: boolean; clickCount: number },
  ): boolean {
    const pt = this.pickDetailCardCanvasPoint(clientX, clientY, false);
    const layout = this.detailPulloutLayout;
    if (!pt || !layout || !layout.lines.length) return false;
    const hit = hitTestDetailUnderlayCard(pt.cx, pt.cy, layout);
    if (hit !== "card-body") return false;
    const ctx = this.detailUnderlayCanvas.getContext("2d", {
      willReadFrequently: true,
    });
    if (!ctx) return false;
    const point = hitTestSelectionPoint(
      ctx,
      layout.lines,
      pt.cx,
      pt.cy,
      layout.clampedScroll,
      layout.bodyRect,
    );
    if (!point) return false;

    const hadNonEmpty = hasNonEmptySelection(
      this.detailTextSelection,
      layout.lines,
    );
    this.detailTextSelecting = true;
    this.detailTextDragClient = { x: clientX, y: clientY };
    this.detailTextAutoScrollSpeed = 0;
    this.lastInteraction = this.clock;
    if (this.detailSelectionCopiedTimer) {
      window.clearTimeout(this.detailSelectionCopiedTimer);
      this.detailSelectionCopiedTimer = 0;
    }
    const wasCopied = this.detailSelectionCopied;
    this.detailSelectionCopied = false;

    if (options.clickCount === 2) {
      this.detailTextSelection = expandWordSelection(layout.lines, point) ?? {
        anchor: point,
        focus: point,
      };
      this.redrawDetailUnderlayCard();
      return true;
    }
    if (options.clickCount === 3) {
      this.detailTextSelection = expandParagraphSelection(
        layout.lines,
        point,
      ) ?? {
        anchor: point,
        focus: point,
      };
      this.redrawDetailUnderlayCard();
      return true;
    }
    if (options.shiftKey && this.detailTextSelection) {
      if (
        !selectionPointsEqual(this.detailTextSelection.focus, point) ||
        wasCopied
      ) {
        this.detailTextSelection = {
          anchor: this.detailTextSelection.anchor,
          focus: point,
        };
        this.redrawDetailUnderlayCard();
      }
      return true;
    }

    this.detailTextSelection = { anchor: point, focus: point };
    if (hadNonEmpty || wasCopied) {
      this.redrawDetailUnderlayCard();
    }
    return true;
  }
  private updateDetailTextSelection(clientX: number, clientY: number) {
    if (!this.detailTextSelecting || !this.detailTextSelection) return;
    this.detailTextDragClient = { x: clientX, y: clientY };
    this.lastInteraction = this.clock;
    const raw = this.pickDetailCardCanvasPoint(clientX, clientY, true);
    const layout = this.detailPulloutLayout;
    if (!raw || !layout || !layout.lines.length) {
      this.detailTextAutoScrollSpeed = 0;
      return;
    }
    if (layout.maxScroll > 0) {
      if (raw.cy < layout.bodyRect.y + 18 && this.detailCardScrollY > 0) {
        const over = Math.min(180, layout.bodyRect.y + 18 - raw.cy);
        this.detailTextAutoScrollSpeed = -(260 + over * 5);
      } else if (
        raw.cy > layout.bodyRect.y + layout.bodyRect.h - 18 &&
        this.detailCardScrollY < layout.maxScroll
      ) {
        const over = Math.min(
          180,
          raw.cy - (layout.bodyRect.y + layout.bodyRect.h - 18),
        );
        this.detailTextAutoScrollSpeed = 260 + over * 5;
      } else {
        this.detailTextAutoScrollSpeed = 0;
      }
    } else {
      this.detailTextAutoScrollSpeed = 0;
    }
    const ctx = this.detailUnderlayCanvas.getContext("2d", {
      willReadFrequently: true,
    });
    if (!ctx) return;
    const clampedCx = THREE.MathUtils.clamp(
      raw.cx,
      COVER_PAD,
      COVER_CANVAS_W - COVER_PAD,
    );
    const clampedCy = THREE.MathUtils.clamp(
      raw.cy,
      COVER_PAD,
      COVER_CANVAS_H - COVER_PAD,
    );
    const point = hitTestSelectionPoint(
      ctx,
      layout.lines,
      clampedCx,
      clampedCy,
      layout.clampedScroll,
      layout.bodyRect,
    );
    if (!point) return;
    if (!selectionPointsEqual(this.detailTextSelection.focus, point)) {
      this.detailTextSelection = {
        anchor: this.detailTextSelection.anchor,
        focus: point,
      };
      if (this.detailSelectionCopied) {
        this.detailSelectionCopied = false;
        if (this.detailSelectionCopiedTimer) {
          window.clearTimeout(this.detailSelectionCopiedTimer);
          this.detailSelectionCopiedTimer = 0;
        }
      }
      this.redrawDetailUnderlayCard();
    }
  }
  private finishDetailTextSelection(_moved: boolean) {
    this.detailTextSelecting = false;
    this.detailTextDragClient = null;
    this.detailTextAutoScrollSpeed = 0;
    if (
      this.detailTextSelection &&
      selectionPointsEqual(
        this.detailTextSelection.anchor,
        this.detailTextSelection.focus,
      )
    ) {
      this.detailTextSelection = null;
    }
  }
  public clearDetailTextSelection() {
    this.clearDetailTextSelectionState(true);
  }
  public getSelectedDetailText(): string {
    if (
      !this.detailDrawerOpen ||
      this.detailCoverDissolveMode !== "hidden" ||
      this.usePortraitDetailSheet() ||
      !this.detailPulloutLayout ||
      !this.detailTextSelection
    ) {
      return "";
    }
    return extractSelectedText(
      this.detailPulloutLayout.lines,
      this.detailTextSelection,
    );
  }
  public selectAllDetailText(): boolean {
    if (
      !this.detailDrawerOpen ||
      this.detailCoverDissolveMode !== "hidden" ||
      this.usePortraitDetailSheet() ||
      !this.detailPulloutLayout
    ) {
      return false;
    }
    const next = selectAllSelection(this.detailPulloutLayout.lines);
    if (!next) return false;
    this.detailTextSelection = next;
    this.detailSelectionCopied = false;
    if (this.detailSelectionCopiedTimer) {
      window.clearTimeout(this.detailSelectionCopiedTimer);
      this.detailSelectionCopiedTimer = 0;
    }
    this.lastInteraction = this.clock;
    this.redrawDetailUnderlayCard();
    return true;
  }
  public markDetailSelectionCopied() {
    if (this.disposed || !this.getSelectedDetailText()) return;
    this.detailSelectionCopied = true;
    if (this.detailSelectionCopiedTimer) {
      window.clearTimeout(this.detailSelectionCopiedTimer);
    }
    this.detailSelectionCopiedTimer = window.setTimeout(() => {
      this.detailSelectionCopiedTimer = 0;
      this.detailSelectionCopied = false;
      if (
        !this.disposed &&
        this.isDetailBadgeActive() &&
        (this.detailDrawerOpen || this.detailCoverDissolveMode !== "visible")
      ) {
        this.redrawDetailUnderlayCard();
      }
    }, 1800);
    if (this.isDetailBadgeActive()) {
      this.redrawDetailUnderlayCard();
    }
  }
  public async copySelectedDetailText() {
    if (this.disposed || !this.targetDetail) return;
    const text = this.getSelectedDetailText();
    if (!text || !(await this.onCopySelection?.(text))) return;
    if (this.disposed || !this.targetDetail || !this.detailDrawerOpen) return;
    this.markDetailSelectionCopied();
  }
  private pickDetailHotspot(
    clientX: number,
    clientY: number,
  ): DetailHotspot | null {
    this.detailStickerHoverCorner = -1;
    if (!this.loaded || this.modelBounds.isEmpty()) return null;
    const r = this.canvasRect();
    if (r.width <= 0 || r.height <= 0) return null;
    this.cursor.set(
      ((clientX - r.left) / r.width) * 2 - 1,
      (-(clientY - r.top) / r.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.cursor, this.camera);

    if (this.detailStickerGroup && this.detailStickerGroup.visible) {
      this.detailStickerGroup.updateMatrixWorld(true);
      if (
        Math.abs(this.detailStickerGroup.matrixWorld.determinant()) >= 1e-12
      ) {
        this.pickInvMatrix.copy(this.detailStickerGroup.matrixWorld).invert();
        this.pickLocalRay
          .copy(this.raycaster.ray)
          .applyMatrix4(this.pickInvMatrix);
        this.detailPickPlane.set(new THREE.Vector3(0, 0, 1), 0);
        if (
          this.pickLocalRay.direction.z < -0.15 &&
          this.pickLocalRay.intersectPlane(
            this.detailPickPlane,
            this.detailPickPoint,
          ) &&
          Math.abs(this.detailPickPoint.x) <= STICKER_W / 2 &&
          Math.abs(this.detailPickPoint.y) <= STICKER_H / 2
        ) {
          const sx =
            ((this.detailPickPoint.x + STICKER_W / 2) / STICKER_W) *
            STICKER_CANVAS_W;
          const sy =
            ((STICKER_H / 2 - this.detailPickPoint.y) / STICKER_H) *
            STICKER_CANVAS_H;
          this.detailStickerHoverCorner = stickerCornerAt(
            this.detailPickPoint.x,
            this.detailPickPoint.y,
          );
          return hitTestStickerFace(
            sx,
            sy,
            Boolean(this.data.resolveRecordPrompt(this.data.records[this.selectedIndex])),
          );
        }
      }
    }

    if (this.detailCoverGroup && this.detailCoverGroup.visible) {
      this.detailCoverGroup.updateMatrixWorld(true);
      if (
        Math.abs(this.detailCoverGroup.matrixWorld.determinant()) >= 1e-12
      ) {
        this.pickInvMatrix.copy(this.detailCoverGroup.matrixWorld).invert();
        this.pickLocalRay
          .copy(this.raycaster.ray)
          .applyMatrix4(this.pickInvMatrix);
        this.detailPickPlane.set(new THREE.Vector3(0, 0, 1), 0);
        if (
          this.pickLocalRay.direction.z < -0.15 &&
          this.pickLocalRay.intersectPlane(
            this.detailPickPlane,
            this.detailPickPoint,
          ) &&
          Math.abs(this.detailPickPoint.x) <= COVER_W / 2 &&
          Math.abs(this.detailPickPoint.y) <= COVER_H / 2
        ) {
          const cx =
            ((this.detailPickPoint.x + COVER_W / 2) / COVER_W) *
            COVER_CANVAS_W;
          const cy =
            ((COVER_H / 2 - this.detailPickPoint.y) / COVER_H) *
            COVER_CANVAS_H;
          if (
            this.detailDrawerOpen &&
            this.detailCoverDissolveMode === "hidden" &&
            !this.usePortraitDetailSheet() &&
            this.detailPulloutLayout
          ) {
            return hitTestDetailUnderlayCard(cx, cy, this.detailPulloutLayout);
          }
          if (
            !this.detailDrawerOpen &&
            this.detailCoverDissolveMode === "visible"
          ) {
            const coverHit = hitTestCoverFace(cx, cy, this.lastShowcaseStatRects);
            if (coverHit) return coverHit;
          }
          return null;
        }
      }
    }

    this.model.updateMatrixWorld(true);
    if (Math.abs(this.model.matrixWorld.determinant()) < 1e-12) return null;
    this.pickInvMatrix.copy(this.model.matrixWorld).invert();
    this.pickLocalRay.copy(this.raycaster.ray).applyMatrix4(this.pickInvMatrix);
    this.detailPickPlane.set(new THREE.Vector3(0, 0, 1), -this.glassFrontZ);
    if (
      this.pickLocalRay.direction.z >= -0.15 ||
      !this.pickLocalRay.intersectPlane(
        this.detailPickPlane,
        this.detailPickPoint,
      )
    ) {
      return null;
    }
    const localX = this.detailPickPoint.x;
    const localY = this.detailPickPoint.y;
    if (localX < -2.362 || localX > 2.362 || localY < 0.139 || localY > 3.565) {
      return null;
    }
    const px = ((localX + 2.362) / 4.724) * OVERVIEW_BADGE_WIDTH;
    const py = ((3.565 - localY) / 3.426) * OVERVIEW_BADGE_HEIGHT;
    const hit = hitTestDetailFace(px, py, this.lastShowcaseStatRects);
    if (
      hit === "toggle-detail" &&
      !(
        this.targetDetail > 0 &&
        (this.detailToggleMode === "visible" ||
          (this.detailToggleMode === "reveal" &&
            this.detailToggleVisibility > 0.35))
      )
    ) {
      return null;
    }
    return hit;
  }
  private captureFixedDetailCameraEntry() {
    this.fixedDetailCameraPose = captureFixedDetailCameraPose(
      this.camera,
      this.cameraAim,
      this.lastRenderedFocusDepth,
    );
    this.fixedDetailTargetPose = undefined;
    this.fixedDetailCameraBasis = undefined;
  }

  /** Blend along a monotonic spherical arc from overview to detail framing. */
  private applyFixedDetailCameraMove(orbitAmount: number, aimAmount: number) {
    const entry = this.fixedDetailCameraPose;
    if (!entry) return;
    applyFixedDetailCameraPoseMove(
      this.camera,
      this.cameraAim,
      entry,
      this.fixedDetailTargetPose ?? entry,
      orbitAmount,
      aimAmount,
      this.container.clientWidth / this.container.clientHeight,
    );
  }

  private applyFixedDetailProjection(amount: number) {
    applyFixedDetailCameraProjection(
      this.camera,
      this.fixedDetailCameraPose,
      this.fixedDetailTargetPose,
      amount,
    );
  }

  private overviewVisualLift() {
    const overviewLift = THREE.MathUtils.smoothstep(
      this.lift.value,
      0,
      OVERVIEW_LIFT,
    );
    return OVERVIEW_VISUAL_LIFT * overviewLift;
  }

  private usePortraitDetailSheet(): boolean {
    const stage = this.container.closest<HTMLElement>("[data-layout]");
    return (
      stage?.dataset.orientation === "portrait" &&
      stage?.dataset.touch === "true"
    );
  }

  /** Solve a 3/4-front hero close-up pose at constant telephoto FOV. */
  private solveFixedDetailCameraPose(
    basis: FixedDetailCameraBasis,
  ): FixedDetailCameraPose | undefined {
    return solveFixedDetailCameraPoseForBounds(
      basis,
      this.fixedDetailCameraPose,
      this.modelBounds,
      this.model.scale,
      this.camera.near,
    );
  }

  private fixedDetailCameraBasisChanged(next: FixedDetailCameraBasis) {
    return hasFixedDetailCameraBasisChanged(this.fixedDetailCameraBasis, next);
  }

  setMode(mode: "archive" | "detail") {
    this.cancelPointer();
    this.setHover(null);
    this.consecutiveReusedFrames = 0;
    this.renderer.domElement.setAttribute(
      "aria-label",
      mode === "detail"
        ? DETAIL_CANVAS_ARIA_LABEL
        : ARCHIVE_CANVAS_ARIA_LABEL,
    );
    if (mode === "detail") {
      if (!this.fixedDetailCameraHeld) {
        this.detailCameraMove = { value: 0, velocity: 0 };
        this.detailCameraAimMove = { value: 0, velocity: 0 };
        if (this.overviewCameraReady) {
          this.captureFixedDetailCameraEntry();
        }
      }
      this.fixedDetailLiftTarget = INSPECTION_LIFT;
      this.fixedDetailTargetPose = undefined;
      this.fixedDetailCameraBasis = undefined;
      this.fixedDetailCameraHeld = true;
    } else if (!this.fixedDetailCameraPose) {
      this.fixedDetailCameraHeld = false;
    }
    if (mode === "detail") {
      this.finishIntro(true);
      this.finishRearrange(true);
      this.ensureFullOverviewBadge(this.selectedIndex);
      this.overviewBadgeDirty = false;
    }
    if (mode !== "archive") this.pendingPulse = null;
    this.lastInteraction = this.clock;
    this.targetReveal = 1;
    this.targetDetail = mode === "detail" ? 1 : 0;
    this.redrawDetailSticker();
    if (mode === "detail") {
      this.drawFullDetailCover(this.selectedIndex);
    }
    this.dragging = false;
    this.detailHoverRefreshPending = false;
    if (mode !== "detail") {
      this.clearDetailTextSelectionState(false);
      this.setDetailCardOpen(false);
      this.resetCoverDissolveToVisible();
      this.detailCardScrollY = 0;
      this.setDetailHover(null);
      this.detailToggleSwitchActive = false;
      if (this.detailToggleOutMesh) this.detailToggleOutMesh.visible = false;
      if (
        this.detailToggleMode === "visible" ||
        this.detailToggleMode === "reveal"
      ) {
        if (!this.motion.surfaceTransitions) {
          this.detailToggleMode = "hidden";
          this.detailToggleVisibility = 0;
          this.detailToggleLabelOpen = false;
          if (this.detailToggleGroup) this.detailToggleGroup.visible = false;
        } else {
          this.detailToggleMode = "hide";
          this.detailToggleDuration = MIST_HIDE_DURATION_MS / 1000;
          this.detailToggleElapsed =
            (1 - this.detailToggleVisibility) * this.detailToggleDuration;
        }
      }
      this.targetRotation = 0;
      if (this.rotation !== 0) this.returnY = this.model.position.y;
    } else this.returnY = null;
  }
  // Legacy review pages use the old whole-scene toggle.
  setReduced(value: boolean) {
    this.setMotion(value ? reducedMotion() : fullMotion());
  }
  setMotion(value: MotionPreferences) {
    this.consecutiveReusedFrames = 0;
    if (
      (!value.pointerParallax || !value.dragMomentum) &&
      (this.motion.pointerParallax || this.motion.dragMomentum)
    )
      this.cancelPointer();
    if (!value.dragMomentum) {
      this.archiveMomentum = null;
      this.columnCamera.velocity = 0;
      this.rail.velocity = 0;
    }
    if (!value.pointerParallax) this.pointer.set(0, 0);
    if (!value.selectionWave) {
      this.pulses = [];
      this.frozenPulses = [];
    }
    if (!value.selectionTransition || !value.selectionWave) {
      this.finishIntro(true);
      this.introRelease = null;
      this.finishRearrange(true);
      this.rearrangeRelease = null;
    }
    if (!value.idleWave) this.idleGain = 0;
    if (!value.surfaceTransitions) {
      if (this.detailToggleMode === "reveal") {
        this.detailToggleMode = "visible";
        this.detailToggleVisibility = 1;
      } else if (this.detailToggleMode === "hide") {
        this.detailToggleMode = "hidden";
        this.detailToggleVisibility = 0;
        this.detailToggleLabelOpen = false;
        if (this.detailToggleGroup) this.detailToggleGroup.visible = false;
      }
      if (this.detailToggleSwitchActive) {
        this.detailToggleSwitchActive = false;
        if (this.detailToggleOutMesh) this.detailToggleOutMesh.visible = false;
        this.redrawDetailToggleCanvas(
          this.detailToggleInCanvas,
          this.detailToggleInTexture,
          this.detailToggleLabelOpen,
          this.detailHoveredHotspot === "toggle-detail",
        );
      }
      this.updateCoverDissolve(0, true);
    }
    this.motion = { ...value };
  }
  setQuality(value: RenderQuality | boolean) {
    this.consecutiveReusedFrames = 0;
    const quality =
      typeof value === "boolean"
        ? normalizeQuality(undefined, value)
        : normalizeQuality(value);
    const key = JSON.stringify(quality);
    if (this.appliedQuality === key) return;
    this.appliedQuality = key;
    this.quality = quality;
    this.bokeh.enabled = this.shouldEnableBokeh();
    this.smaa.enabled = quality.antialias === "smaa";
    this.renderer.shadowMap.enabled = quality.shadows > 0;
    const effectiveShadows = this.useCleanEcoBudget ? 1024 : quality.shadows;
    const size = Math.min(
      effectiveShadows || 1024,
      this.renderer.capabilities.maxTextureSize,
    );
    if (this.light.shadow.mapSize.x !== size) {
      this.light.shadow.map?.dispose();
      this.light.shadow.map = null;
      this.light.shadow.mapSize.set(size, size);
    }
    this.light.shadow.needsUpdate = true;
    applyTextureQuality(this.scene, this.renderer, quality);
    const badgeAnisotropy = Math.min(
      quality.anisotropy,
      this.renderer.capabilities.getMaxAnisotropy(),
    );
    for (const tex of [
      this.overviewBadgeTexture,
      this.labelTexture,
      this.hoverBadgeFallback,
      this.detailUnderlayTexture,
      this.detailStickerTexture,
      this.detailStickerBackTexture,
      this.detailStickerShadowTexture,
      this.detailCoverTexture,
      this.detailCoverBackTexture,
      this.detailCoverShadowTexture,
      this.detailToggleInTexture,
      this.detailToggleOutTexture,
    ]) {
      if (tex && tex.anisotropy !== badgeAnisotropy) {
        tex.anisotropy = badgeAnisotropy;
        tex.needsUpdate = true;
      }
    }
    for (const cache of [
      this.overviewHeaderCache,
      this.overviewFullCache,
      this.overviewCoverCache,
      this.hoverBadgeCache,
      this.hoverStickerCache,
    ]) {
      for (const entry of cache.values()) {
        if (entry.texture.anisotropy !== badgeAnisotropy) {
          entry.texture.anisotropy = badgeAnisotropy;
          entry.texture.needsUpdate = true;
        }
      }
    }
    this.resize();
  }
  private cellPosition(cell: ArchiveCell) {
    return new THREE.Vector3(
      (cell.lane - 2) * COLUMN_SPACING,
      -4.6,
      (cell.row - 15.5) * ROW_SPACING,
    );
  }
  private rebaseCoordinates() {
    // Periodically reduce the logical coordinates while preserving every
    // relative position, spring velocity, ripple and idle phase.
    const lanePeriod = Math.max(1, this.data.archiveColumns.length);
    const shift = {
      lane:
        Math.abs(this.selectedCell.lane) > 2048
          ? Math.round((this.selectedCell.lane - 2) / lanePeriod) * lanePeriod
          : 0,
      // Lookups retain the row origin modulo each column's own period.
      row:
        Math.abs(this.selectedCell.row) > 2048 ? this.selectedCell.row - 12 : 0,
    };
    if (!shift.lane && !shift.row) return;
    this.setHover(null);
    this.hoverLifts.clear();
    this.selectedCell.lane -= shift.lane;
    this.selectedCell.row -= shift.row;
    if (this.introRelease) {
      this.introRelease.cell.lane -= shift.lane;
      this.introRelease.cell.row -= shift.row;
    }
    if (this.rearrange) {
      this.rearrange.startSwapOriginRow -= shift.row;
      shiftArchiveField(this.rearrange.prevField, -shift.lane, -shift.row);
    }
    if (this.rearrangeRelease) {
      this.rearrangeRelease.cell.lane -= shift.lane;
      this.rearrangeRelease.cell.row -= shift.row;
      this.rearrangeRelease.startSwapOriginRow -= shift.row;
      shiftArchiveField(this.rearrangeRelease.prevField, -shift.lane, -shift.row);
    }
    this.slotUnderlights.rebase(shift.lane, shift.row);
    this.coordinateOrigin.lane += shift.lane;
    this.coordinateOrigin.row += shift.row;
    if (this.hoverStickerCell) {
      this.hoverStickerCell.lane -= shift.lane;
      this.hoverStickerCell.row -= shift.row;
    }
    this.laneFocus.value -= shift.lane;
    this.shoulder.value -= shift.row;
    this.columnCamera.value -= shift.lane * COLUMN_SPACING;
    this.rail.value += shift.row * ROW_SPACING;
    for (const old of this.outgoing) {
      old.cell.lane -= shift.lane;
      old.cell.row -= shift.row;
    }
    for (const pulse of this.pulses) {
      pulse.lane -= shift.lane;
      pulse.row -= shift.row;
    }
    for (const pulse of this.frozenPulses) {
      pulse.lane -= shift.lane;
      pulse.row -= shift.row;
    }
    if (this.pendingPulse) {
      this.pendingPulse.lane -= shift.lane;
      this.pendingPulse.row -= shift.row;
    }
  }
  private isDetailBadgeActive() {
    return (
      !this.holdingArchive &&
      !this.archiveMomentum &&
      (this.targetDetail > 0 || this.detail > 0.05)
    );
  }
  private badgeAnisotropy() {
    return Math.min(
      this.quality.anisotropy,
      this.renderer.capabilities.getMaxAnisotropy(),
    );
  }
  select(index: number, navigation?: ArchiveNavigation) {
    if (!this.navigatingDrag) this.cancelPointer();
    this.setHover(null);
    this.lastInteraction = this.clock;
    this.consecutiveReusedFrames = 0;
    const indexChanged = index !== this.selectedIndex;
    this.selectedIndex = index;
    const next = this.data.fileLocation(index).slot;
    const previousCell = this.selectedCell;
    const cell = selectionCell(
      index,
      previousCell,
      navigation,
      this.coordinateOrigin.row,
      this.data,
    );
    const changed = !sameCell(cell, previousCell);
    if (changed && this.intro) this.finishIntro(false, true);
    if (this.rearrange) this.finishRearrange(false);
    const sameColumnRowSwitch = changed && cell.lane === previousCell.lane;
    if (
      changed &&
      this.loaded &&
      (Math.abs(this.lift.value) >= MIN_OUTGOING_SPAWN_LIFT ||
        this.rotation !== 0)
    ) {
      while (this.outgoing.length >= MAX_OUTGOING_POOL) {
        let evictIndex = -1;
        let lowestScore = Infinity;
        for (let i = 0; i < this.outgoing.length; i++) {
          const item = this.outgoing[i];
          const score =
            (item.returnY !== null ? 1000 : 0) + Math.abs(item.lift.value);
          if (score < lowestScore) {
            lowestScore = score;
            evictIndex = i;
          }
        }
        if (evictIndex < 0) break;
        const [evicted] = this.outgoing.splice(evictIndex, 1);
        this.releaseOutgoingGroup(evicted.group);
      }
      const group = this.acquireOutgoingGroup();
      this.appearance.apply(
        group,
        this.appearanceInSlot(
          this.lift.value,
          this.slotUnderlights.directFor(previousCell),
        ),
      );
      this.appearance.setClarity(group, 0);
      this.scene.add(group);
      this.outgoing.push({
        group,
        slot: this.selectedSlot,
        cell: { ...this.selectedCell },
        lift: { ...this.lift },
        returnY: group.rotation.y !== 0 ? group.position.y : null,
      });
    }
    this.selectedSlot = next;
    this.selectedCell = cell;
    this.slotUnderlights.select(cell, !this.motion.selectionTransition);
    if (changed) {
      this.lift = { value: 0, velocity: 0 };
      this.rotation = 0;
      this.returnY = null;
      if (this.fixedDetailCameraHeld) {
        this.fixedDetailLiftTarget = INSPECTION_LIFT;
        this.fixedDetailTargetPose = undefined;
        this.fixedDetailCameraBasis = undefined;
      }
    }
    const returning = this.outgoing.findIndex((o) => sameCell(o.cell, cell));
    if (returning >= 0) {
      const o = this.outgoing[returning];
      this.lift = { ...o.lift };
      this.rotation = o.group.rotation.y;
      this.returnY = o.returnY;
      this.outgoing.splice(returning, 1);
      this.releaseOutgoingGroup(o.group);
    }
    if (sameColumnRowSwitch) {
      this.pendingPulse = null;
      this.freezePulses();
    } else if (this.deferSelectionPulse) {
      this.pendingPulse = { ...cell };
    } else this.emitPulse(cell);
    this.targetRotation = 0;
    // The overview keeps the shared baked print. The 2K record print is
    // generated only once the details are opened.
    if (!this.hasBakedCardTexture) this.drawLabel(index);
    if (index !== this.overviewBadgeFullIndex) {
      this.overviewBadgeFullDirty = true;
    }
    if (index !== this.detailCoverFullIndex) {
      this.detailCoverFullDirty = true;
    }
    if (indexChanged) {
      this.clearDetailTextSelectionState(false);
      this.setDetailCardOpen(false);
      this.resetCoverDissolveToVisible();
      this.detailCardScrollY = 0;
      this.detailHoveredHotspot = null;
      this.overviewBadgeFullAfter = this.clock + OVERVIEW_BADGE_SETTLE_SECONDS;
      this.detailCoverDirty = true;
    }
    if (this.isDetailBadgeActive()) {
      this.ensureFullOverviewBadge(index);
      this.overviewBadgeDirty = false;
      this.ensureFullDetailCover(index);
    } else {
      this.overviewBadgeDirty = true;
    }
    if (indexChanged && this.loaded) {
      this.redrawDetailSticker();
    }
  }
  private applyReloadStateAndOverrides(overrides?: RearrangeOverrides) {
    this.cardPhotos.clear();
    this.cardPhotoSrc.clear();
    this.cardPhotoTokens.clear();
    this.cardStatsOverrides.clear();
    this.clearDetailTextSelectionState(false);
    this.detailPulloutLayout = null;
    this.resetCoverDissolveToVisible();
    for (let corner = 0; corner < this.detailStickerCornerPeel.length; corner++) {
      const spring = this.detailStickerCornerPeel[corner];
      spring.value = corner === STICKER_REST_CORNER ? 0.24 : 0;
      spring.velocity = 0;
    }
    this.detailStickerHoverCorner = -1;
    this.overviewBadgeFullIndex = -1;
    this.overviewBadgeFullDirty = true;
    this.overviewBadgeFullAfter = 0;
    this.overviewBadgeDirty = false;
    this.detailCoverFullIndex = -1;
    this.detailCoverFullDirty = true;
    this.detailCoverDirty = true;
    this.detailCoverBoundIndex = -1;
    this.pendingOverviewBadgeRefresh = false;
    this.hoverBadgeInstance.value = -1;
    this.hoverBadgeIndex = -1;
    this.hoverStickerCell = null;
    this.hoverStickerIndex = -1;
    if (this.hoverStickerGroup) this.hoverStickerGroup.visible = false;
    // These writes belong to the new ordering, rather than the outgoing cache.
    if (overrides) {
      for (const [index, src] of overrides.photos) {
        this.loadCardPhoto(src, index, false);
      }
      for (const [index, stats] of overrides.stats) {
        if (stats) this.cardStatsOverrides.set(index, stats);
      }
    }
  }
  private disposeReloadCaches() {
    this.overviewBadgeUniform.value =
      this.hoverBadgeFallback ?? this.overviewBadgeTexture;
    this.overviewBadgeHeightFraction.value = 1;
    for (const entry of this.overviewHeaderCache.values()) {
      entry.texture.dispose();
    }
    this.overviewHeaderCache.clear();
    for (const entry of this.overviewFullCache.values()) {
      entry.texture.dispose();
    }
    this.overviewFullCache.clear();
    this.hoverBadgeUniform.value = this.hoverBadgeFallback;
    for (const entry of this.hoverBadgeCache.values()) {
      entry.texture.dispose();
    }
    this.hoverBadgeCache.clear();
    if (this.hoverStickerFrontMat) {
      this.hoverStickerFrontMat.map = null;
      this.hoverStickerFrontMat.emissiveMap = null;
    }
    for (const entry of this.hoverStickerCache.values()) {
      entry.texture.dispose();
    }
    this.hoverStickerCache.clear();
    if (this.detailCoverFrontMat) {
      this.detailCoverFrontMat.map = this.detailCoverTexture ?? null;
      this.detailCoverFrontMat.emissiveMap = this.detailCoverTexture ?? null;
      this.detailCoverFrontMat.needsUpdate = true;
    }
    for (const entry of this.overviewCoverCache.values()) {
      entry.texture.dispose();
    }
    this.overviewCoverCache.clear();
    this.detailCoverBoundIndex = -1;
  }
  private bindReloadSelectedBadge(target: number) {
    if (!this.loaded) return;
    if (this.isDetailBadgeActive()) {
      this.ensureFullOverviewBadge(target);
      this.ensureFullDetailCover(target);
    } else {
      this.bindOverviewFullBadge(target);
      this.bindOverviewCover(target);
    }
    this.overviewBadgeDirty = false;
    this.redrawDetailSticker();
  }
  private flushReloadCachesAndBindSelected(
    target: number,
    overrides?: RearrangeOverrides,
  ) {
    this.applyReloadStateAndOverrides(overrides);
    this.disposeReloadCaches();
    this.bindReloadSelectedBadge(target);
  }
  public reloadData(
    nextIndex = 0,
    options: { animate?: boolean; rearrange?: boolean } = {},
  ) {
    if (!this.data.records.length) return;
    const target = Math.max(
      0,
      Math.min(this.data.records.length - 1, Math.trunc(nextIndex)),
    );
    const useRearrange =
      Boolean(options.rearrange) &&
      this.loaded &&
      this.motion.selectionTransition &&
      this.motion.selectionWave &&
      this.targetDetail <= 0 &&
      this.detail <= 0.01 &&
      !this.fixedDetailCameraHeld &&
      this.returnY === null &&
      this.rotation === 0;
    const prevSelectedLane = this.selectedCell.lane;
    const prevSelectedRow = this.selectedCell.row;
    const startLift = this.lift.value;
    const startLightGain = this.slotUnderlights.barIntensity;
    const startBarRowOffset =
      this.slotUnderlights.barPosition.row - prevSelectedRow;
    let startTerrace = 1;
    let startSwapElapsed: number | null = null;
    let startSwapOriginRow = prevSelectedRow;
    let startSwapScale = 0;
    let prevField: ArchiveFieldSnapshot | null = null;
    let alreadyFlat = false;
    if (useRearrange) {
      if (this.rearrange) {
        startTerrace = rearrangeField(
          0,
          prevSelectedRow,
          prevSelectedRow,
          this.rearrange.elapsed,
          1,
          this.rearrange.startTerrace,
        ).terrace;
        alreadyFlat =
          this.rearrange.elapsed >= REARRANGE_PRESS_DURATION &&
          this.rearrange.elapsed < REARRANGE_RISE_START &&
          startLift <= 0.001 &&
          startLightGain <= 0.001;
        if (!alreadyFlat) {
          prevField = {
            kind: "rearrange",
            elapsed: this.rearrange.elapsed,
            startTerrace: this.rearrange.startTerrace,
            releaseT: 0,
            cell: { lane: prevSelectedLane, row: prevSelectedRow },
            previous: this.rearrange.prevField,
            previousBlend: ease(
              (this.rearrange.elapsed - this.rearrange.startElapsed) / REARRANGE_FOLD_START,
            ),
          };
        }
        if (
          this.rearrange.elapsed >= REARRANGE_SWAP_START &&
          this.rearrange.elapsed < REARRANGE_SWAP_START + REARRANGE_SWAP_DURATION
        ) {
          startSwapElapsed = this.rearrange.elapsed;
          startSwapOriginRow = prevSelectedRow;
          startSwapScale = 1;
        } else if (
          this.rearrange.elapsed < REARRANGE_SWAP_START &&
          this.rearrange.startSwapElapsed !== null
        ) {
          startSwapElapsed = this.rearrange.startSwapElapsed;
          startSwapOriginRow = this.rearrange.startSwapOriginRow;
          startSwapScale =
            this.rearrange.startSwapScale *
            (1 -
              ease(
                (this.rearrange.elapsed - this.rearrange.startElapsed) /
                  REARRANGE_LIGHT_EXIT_DURATION,
              ));
        }
      } else if (this.intro) {
        startTerrace = introField(0, this.intro.elapsed, 1).terrace;
        prevField = {
          kind: "intro",
          elapsed: this.intro.elapsed,
          startTerrace: 1,
          releaseT: 0,
          cell: { lane: prevSelectedLane, row: prevSelectedRow },
        };
      } else if (this.rearrangeRelease) {
        const base = rearrangeField(
          0,
          this.rearrangeRelease.cell.row,
          this.rearrangeRelease.cell.row,
          this.rearrangeRelease.elapsed,
          1,
          this.rearrangeRelease.startTerrace,
        ).terrace;
        const releaseT = ease(
          this.rearrangeRelease.age / REARRANGE_RELEASE_DURATION,
        );
        startTerrace = THREE.MathUtils.lerp(base, 1, releaseT);
        prevField = {
          kind: "rearrange",
          elapsed: this.rearrangeRelease.elapsed,
          startTerrace: this.rearrangeRelease.startTerrace,
          releaseT,
          cell: { ...this.rearrangeRelease.cell },
          previous: this.rearrangeRelease.prevField,
          previousBlend: this.rearrangeRelease.prevFieldBlend,
        };
        if (
          this.rearrangeRelease.elapsed < REARRANGE_SWAP_START &&
          this.rearrangeRelease.startSwapElapsed !== null
        ) {
          startSwapElapsed = this.rearrangeRelease.startSwapElapsed;
          startSwapOriginRow = this.rearrangeRelease.startSwapOriginRow;
          startSwapScale =
            this.rearrangeRelease.startSwapScale *
            (1 -
              ease(
                (this.rearrangeRelease.elapsed -
                  this.rearrangeRelease.startElapsed) /
                  REARRANGE_LIGHT_EXIT_DURATION,
              )) *
            (1 - releaseT);
        } else if (
          this.rearrangeRelease.elapsed >= REARRANGE_SWAP_START &&
          this.rearrangeRelease.elapsed <
            REARRANGE_SWAP_START + REARRANGE_SWAP_DURATION
        ) {
          startSwapElapsed = this.rearrangeRelease.elapsed;
          startSwapOriginRow = this.rearrangeRelease.cell.row;
          startSwapScale = 1 - releaseT;
        }
      } else if (this.introRelease) {
        const base = introField(0, this.introRelease.elapsed, 1).terrace;
        const releaseT = ease(this.introRelease.age / INTRO_RELEASE_DURATION);
        startTerrace = THREE.MathUtils.lerp(base, 1, releaseT);
        prevField = {
          kind: "intro",
          elapsed: this.introRelease.elapsed,
          startTerrace: 1,
          releaseT,
          cell: { ...this.introRelease.cell },
        };
      }
    }
    if (!this.navigatingDrag) this.cancelPointer();
    this.setHover(null);
    this.hoverLifts.clear();
    this.hoverStickerCell = null;
    if (this.hoverStickerGroup) this.hoverStickerGroup.visible = false;
    this.finishIntro(true, true);
    this.introRelease = null;
    this.finishRearrange(true, true);
    this.rearrangeRelease = null;
    this.archiveMomentum = null;
    for (const { group } of this.outgoing) {
      this.releaseOutgoingGroup(group);
    }
    this.outgoing.length = 0;
    this.pulses = [];
    this.frozenPulses = [];
    this.pendingPulse = null;
    this.setDetailCardOpen(false);
    this.resetCoverDissolveToVisible();
    this.detailDrawer = { value: 0, velocity: 0 };
    this.detailCardScrollY = 0;
    this.detailHoveredHotspot = null;

    const loc = this.data.fileLocation(target);
    this.selectedIndex = target;
    this.selectedSlot = loc.slot;
    this.selectedCell = { lane: loc.lane, row: loc.row };
    this.coordinateOrigin = { lane: 0, row: 0 };
    this.rotation = 0;
    this.targetRotation = 0;
    this.returnY = null;

    if (useRearrange) {
      const rowDelta = loc.row - prevSelectedRow;
      const laneDelta = loc.lane - prevSelectedLane;
      if (startSwapElapsed !== null) {
        startSwapOriginRow += rowDelta;
      }
      shiftArchiveField(prevField, laneDelta, rowDelta);
      const startElapsed = alreadyFlat
        ? startSwapElapsed !== null && startSwapScale > 0
          ? REARRANGE_SWAP_START - REARRANGE_LIGHT_EXIT_DURATION
          : REARRANGE_PRESS_DURATION
        : 0;
      this.cardPhotoTokens.clear();
      this.overviewBadgeDirty = false;
      this.overviewBadgeFullDirty = false;
      this.pendingOverviewBadgeRefresh = false;
      const chosen = this.cellPosition(this.selectedCell);
      this.columnCamera = { value: chosen.x, velocity: 0 };
      this.rail = { value: SELECTED_ROW_ANCHOR_Z - chosen.z, velocity: 0 };
      this.shoulder = { value: this.selectedCell.row, velocity: 0 };
      this.laneFocus = { value: this.selectedCell.lane, velocity: 0 };
      this.slotUnderlights.select(this.selectedCell, true);
      this.slotUnderlights.setBarRow(
        this.selectedCell.row + startBarRowOffset,
      );
      this.slotUnderlights.setIntroGain(startLightGain);
      this.lift = { value: startLift, velocity: 0 };
      this.rearrange = {
        elapsed: startElapsed,
        startElapsed,
        started: false,
        badgeCleared: alreadyFlat,
        swapped: false,
        swapStage: 0,
        fullLiftUnlocked: false,
        startLift,
        startTerrace,
        startLightGain,
        startBarRowOffset,
        startSwapElapsed,
        startSwapOriginRow,
        startSwapScale,
        prevField,
        overrides: { photos: new Map(), stats: new Map() },
      };
      this.idleGain = 0;
      this.lastInteraction = this.clock;
      this.renderState.invalidate();
      return;
    }

    if (this.detailStickerGroup) this.detailStickerGroup.visible = false;
    if (this.detailCoverGroup) this.detailCoverGroup.visible = false;
    this.flushReloadCachesAndBindSelected(target);
    this.slotUnderlights.setIntroGain(1);

    if (this.loaded) {
      const chosen = this.cellPosition(this.selectedCell);
      this.columnCamera = { value: chosen.x, velocity: 0 };
      this.rail = { value: SELECTED_ROW_ANCHOR_Z - chosen.z, velocity: 0 };
      this.shoulder = { value: this.selectedCell.row, velocity: 0 };
      this.laneFocus = { value: this.selectedCell.lane, velocity: 0 };
      this.slotUnderlights.select(this.selectedCell, !options.animate);
      if (options.animate) {
        this.lift = { value: 0, velocity: 0 };
        this.emitPulse(this.selectedCell);
      }
      if (this.fixedDetailCameraHeld) {
        this.fixedDetailLiftTarget = INSPECTION_LIFT;
        this.fixedDetailTargetPose = undefined;
        this.fixedDetailCameraBasis = undefined;
      }
    }
    this.renderState.invalidate();
  }
  private invalidateOverviewFullCache(index: number) {
    const cachedFull = this.overviewFullCache.get(index);
    if (!cachedFull) return;
    if (this.overviewBadgeUniform.value === cachedFull.texture) {
      this.overviewBadgeUniform.value = this.overviewBadgeTexture;
      this.overviewBadgeHeightFraction.value = 1;
    }
    cachedFull.texture.dispose();
    this.overviewFullCache.delete(index);
  }
  public refreshRecord(
    index: number,
    options: { coverChanged?: boolean; statsChanged?: boolean } = {},
  ) {
    if (index < 0 || index >= this.data.records.length) return;
    if (this.rearrange && !this.rearrange.swapped) {
      if (options.coverChanged) this.rearrange.overrides.photos.delete(index);
      if (options.statsChanged) this.rearrange.overrides.stats.delete(index);
      this.pendingOverviewBadgeRefresh = true;
      return;
    }
    const cachedHeader = this.overviewHeaderCache.get(index);
    if (cachedHeader) {
      if (this.overviewBadgeUniform.value === cachedHeader.texture) {
        this.overviewBadgeUniform.value = this.overviewBadgeTexture;
        this.overviewBadgeHeightFraction.value = 1;
      }
      cachedHeader.texture.dispose();
      this.overviewHeaderCache.delete(index);
    }
    this.invalidateOverviewFullCache(index);
    this.invalidateOverviewCoverCache(index);
    if (options.coverChanged) {
      this.cardPhotoTokens.set(index, ++this.cardPhotoSeq);
      this.cardPhotoSrc.delete(index);
      this.cardPhotos.delete(index);
    }
    if (options.statsChanged) {
      this.cardStatsOverrides.delete(index);
    }
    const cachedHover = this.hoverBadgeCache.get(index);
    if (cachedHover) {
      if (this.hoverBadgeUniform.value === cachedHover.texture) {
        this.hoverBadgeUniform.value = this.hoverBadgeFallback;
        this.hoverBadgeInstance.value = -1;
      }
      cachedHover.texture.dispose();
      this.hoverBadgeCache.delete(index);
    }
    if (this.hoverBadgeIndex === index) {
      this.hoverBadgeIndex = -1;
    }
    const cachedSticker = this.hoverStickerCache.get(index);
    if (cachedSticker) {
      cachedSticker.texture.dispose();
      this.hoverStickerCache.delete(index);
    }
    if (this.hoverStickerIndex === index) {
      this.hoverStickerIndex = -1;
    }
    if (index === this.overviewBadgeFullIndex) {
      this.overviewBadgeFullDirty = true;
    }
    if (index === this.selectedIndex && this.loaded) {
      this.overviewBadgeDirty = true;
      this.detailCoverDirty = true;
      if (this.intro) this.pendingOverviewBadgeRefresh = true;
      else {
        this.flushOverviewBadge();
        this.flushDetailCover();
      }
      this.redrawDetailSticker();
      if (
        this.isDetailBadgeActive() &&
        (this.detailDrawerOpen || this.detailCoverDissolveMode !== "visible")
      ) {
        this.clearDetailTextSelectionState(false);
        this.redrawDetailUnderlayCard();
      } else {
        this.clearDetailTextSelectionState(false);
      }
    }
    this.renderState.invalidate();
  }
  private emitPulse(cell: ArchiveCell) {
    this.pulses.push({ ...cell, time: this.pulseClock });
    this.pulses = this.pulses.slice(-6);
  }
  private freezePulses() {
    if (!this.pulses.length) return;
    const stoppedAt = this.pulseClock;
    this.frozenPulses.push(
      ...this.pulses.map((pulse) => ({ ...pulse, stoppedAt })),
    );
    this.frozenPulses = this.frozenPulses.slice(-MAX_FROZEN_SELECTION_PULSES);
    this.pulses = [];
  }
  private createOutgoingGroup() {
    const group = this.model.clone(true);
    if (!this.hasBakedCardTexture) {
      const label = group.children[group.children.length - 1] as THREE.Mesh;
      const canvas = document.createElement("canvas");
      canvas.width = this.labelCanvas.width;
      canvas.height = this.labelCanvas.height;
      canvas.getContext("2d")?.drawImage(this.labelCanvas, 0, 0);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      label.material = new THREE.MeshBasicMaterial({
        map,
        toneMapped: false,
        transparent: true,
        depthWrite: false,
      });
    }
    // Clone carries the selected material by reference. Replace it before
    // installing appearance shaders, so they are not appended to the
    // original material again on every selection.
    this.appearance.prepare(group);
    this.applyOverviewUnderlight(group, "neighbor");
    return group;
  }
  private acquireOutgoingGroup() {
    const pooled = this.hasBakedCardTexture ? this.outgoingPool.pop() : undefined;
    if (pooled) {
      pooled.visible = true;
      pooled.position.copy(this.model.position);
      pooled.rotation.copy(this.model.rotation);
      pooled.scale.copy(this.model.scale);
      return pooled;
    }
    return this.createOutgoingGroup();
  }
  private releaseOutgoingGroup(group: THREE.Group) {
    this.scene.remove(group);
    if (this.hasBakedCardTexture && this.outgoingPool.length < MAX_OUTGOING_POOL) {
      group.visible = false;
      this.outgoingPool.push(group);
      return;
    }
    this.disposeOutgoing(group);
    group.clear();
  }
  private disposeOutgoing(group: THREE.Group) {
    this.appearance.dispose(group);
  }
  private drawLabel(index: number) {
    if (!this.labelTexture) return;
    if (
      paintCassetteLabel(
        this.labelCanvas,
        this.data.records[index],
        index,
        this.labelMark,
      )
    ) {
      this.labelTexture.needsUpdate = true;
    }
  }
  private refreshSelectedBadge(index: number, forceFull = false) {
    if (index === this.overviewBadgeFullIndex) {
      this.overviewBadgeFullDirty = true;
    }
    if (index === this.detailCoverFullIndex) {
      this.detailCoverFullDirty = true;
    }
    if (index !== this.selectedIndex) return;
    if (this.intro || (this.rearrange && this.rearrange.swapStage < 3)) {
      this.pendingOverviewBadgeRefresh = true;
      return;
    }
    if (this.isDetailBadgeActive()) {
      this.drawFullOverviewBadge(index);
      this.drawFullDetailCover(index);
      if (this.detailDrawerOpen || this.detailCoverDissolveMode !== "visible") {
        this.redrawDetailUnderlayCard();
      }
      this.overviewBadgeDirty = false;
      this.renderState.invalidate();
    } else if (forceFull || this.clock >= this.overviewBadgeFullAfter) {
      this.bindOverviewFullBadge(index);
      this.bindOverviewCover(index);
      this.overviewBadgeDirty = false;
      this.renderState.invalidate();
    } else {
      this.detailCoverDirty = true;
    }
  }
  private loadCardPhoto(
    src: string | null,
    index = this.selectedIndex,
    refreshBadge = true,
  ) {
    const target = Math.max(
      0,
      Math.min(this.data.records.length - 1, Math.floor(index)),
    );
    if (!src) {
      const token = ++this.cardPhotoSeq;
      this.cardPhotoTokens.set(target, token);
      // Keep an empty-string sentinel so explicit rhine.setCardPhoto(null) clearing
      // prevents render paths from immediately re-fetching record.cover.
      this.cardPhotoSrc.set(target, "");
      this.cardPhotos.delete(target);
      this.invalidateOverviewFullCache(target);
      this.invalidateOverviewCoverCache(target);
      if (refreshBadge) this.refreshSelectedBadge(target, true);
      return;
    }
    const safeSrc = sanitizeCoverUrl(src);
    if (!safeSrc) return;
    const token = ++this.cardPhotoSeq;
    this.cardPhotoTokens.set(target, token);
    const resolved = isDirectCoverUrl(safeSrc)
      ? safeSrc
      : this.resolveAssetUrl(safeSrc);
    this.cardPhotoSrc.set(target, resolved);
    this.cardPhotos.set(target, null);
    const img = new Image();
    if (isHttpUrl(resolved)) img.crossOrigin = "anonymous";
    img.onload = () => {
      void img
        .decode()
        .catch(() => {})
        .then(() => {
          if (this.disposed || this.cardPhotoTokens.get(target) !== token) {
            return;
          }
          this.cardPhotos.set(target, img);
          this.invalidateOverviewFullCache(target);
          this.invalidateOverviewCoverCache(target);
          this.refreshSelectedBadge(target, refreshBadge);
        });
    };
    img.onerror = () => {
      if (!this.disposed && this.cardPhotoTokens.get(target) === token) {
        this.cardPhotoSrc.delete(target);
      }
    };
    img.src = resolved;
    if (refreshBadge) {
      this.invalidateOverviewFullCache(target);
      this.invalidateOverviewCoverCache(target);
      this.refreshSelectedBadge(target, true);
    }
  }
  public setCardPhoto(src: string | null, index = this.selectedIndex) {
    if (this.rearrange && !this.rearrange.swapped) {
      const target = Math.max(
        0,
        Math.min(this.data.records.length - 1, Math.floor(index)),
      );
      this.rearrange.overrides.photos.set(target, src);
      return;
    }
    this.loadCardPhoto(src, index, true);
  }

  public setCardStats(
    stats: ArchiveCardStats | null,
    index = this.selectedIndex,
  ) {
    const target = Math.max(
      0,
      Math.min(this.data.records.length - 1, Math.floor(index)),
    );
    if (this.rearrange && !this.rearrange.swapped) {
      this.rearrange.overrides.stats.set(
        target,
        stats
          ? {
              ...this.rearrange.overrides.stats.get(target),
              ...stats,
            }
          : null,
      );
      return;
    }
    if (!stats) {
      this.cardStatsOverrides.delete(target);
    } else {
      this.cardStatsOverrides.set(target, {
        ...this.cardStatsOverrides.get(target),
        ...stats,
      });
    }
    this.invalidateOverviewFullCache(target);
    this.invalidateOverviewCoverCache(target);
    this.refreshSelectedBadge(target, true);
  }

  private getModelProviderLogo(model: string) {
    const provider = modelProvider(model);
    if (!provider) return;
    const cached = this.modelProviderImages.get(provider);
    if (cached)
      return cached.complete && cached.naturalWidth > 0 ? cached : undefined;

    const image = new Image();
    this.modelProviderImages.set(provider, image);
    image.onload = () => {
      if (this.disposed) return;
      for (const entry of this.overviewHeaderCache.entries()) {
        if (modelProvider(this.data.records[entry[0]]?.en ?? "") === provider) {
          entry[1].providerLoaded = false;
        }
      }
      for (const entry of this.overviewFullCache.entries()) {
        if (modelProvider(this.data.records[entry[0]]?.en ?? "") === provider) {
          entry[1].providerLoaded = false;
        }
      }
      for (const [hoverIndex, entry] of this.hoverBadgeCache) {
        if (modelProvider(this.data.records[hoverIndex]?.en ?? "") !== provider)
          continue;
        this.hoverBadgeCache.delete(hoverIndex);
        if (this.hoverBadgeUniform.value === entry.texture) {
          this.hoverBadgeUniform.value = this.hoverBadgeFallback;
          this.hoverBadgeInstance.value = -1;
        }
        entry.texture.dispose();
        if (this.hoverBadgeIndex === hoverIndex) this.hoverBadgeIndex = -1;
      }
      if (
        modelProvider(this.data.records[this.selectedIndex]?.en ?? "") !==
        provider
      ) {
        return;
      }
      if (this.selectedIndex === this.overviewBadgeFullIndex) {
        this.overviewBadgeFullDirty = true;
      }
      if (this.intro || (this.rearrange && this.rearrange.swapStage < 3)) {
        this.pendingOverviewBadgeRefresh = true;
      } else if (this.isDetailBadgeActive()) {
        this.drawFullOverviewBadge(this.selectedIndex);
        if (
          this.detailDrawerOpen ||
          this.detailCoverDissolveMode !== "visible"
        ) {
          this.redrawDetailUnderlayCard();
        }
        this.overviewBadgeDirty = false;
        this.renderState.invalidate();
      } else {
        this.overviewBadgeDirty = true;
        this.renderState.invalidate();
      }
    };
    image.src = this.resolveAssetUrl(modelProviderAssetPath(provider));
  }

  private drawOverviewHeading(
    c: CanvasRenderingContext2D,
    index: number,
    showModel: boolean,
  ) {
    return paintOverviewHeading(
      c,
      this.data.records[index],
      showModel,
      (model) => this.getModelProviderLogo(model),
    );
  }

  private drawHoverBadge(index: number) {
    if (index === this.hoverBadgeIndex) return;
    let entry = this.hoverBadgeCache.get(index);
    if (entry) {
      this.hoverBadgeCache.delete(index);
      this.hoverBadgeCache.set(index, entry);
      this.hoverBadgeUniform.value = entry.texture;
      this.hoverBadgeIndex = index;
      return;
    }
    if (this.hoverBadgeCache.size >= MAX_HOVER_BADGE_CACHE) {
      const oldestKey = this.hoverBadgeCache.keys().next().value;
      if (oldestKey !== undefined) {
        const oldest = this.hoverBadgeCache.get(oldestKey);
        this.hoverBadgeCache.delete(oldestKey);
        if (oldest) entry = oldest;
      }
    }
    if (!entry) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(OVERVIEW_BADGE_WIDTH * HOVER_BADGE_SCALE);
      canvas.height = Math.round(HOVER_BADGE_HEIGHT * HOVER_BADGE_SCALE);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = this.badgeAnisotropy();
      entry = { canvas, texture };
    }
    const c = entry.canvas.getContext("2d", { willReadFrequently: true });
    if (!c) {
      if (this.hoverBadgeUniform.value === entry.texture) {
        this.hoverBadgeUniform.value = this.hoverBadgeFallback;
        this.hoverBadgeInstance.value = -1;
      }
      entry.texture.dispose();
      return;
    }
    c.save();
    c.setTransform(HOVER_BADGE_SCALE, 0, 0, HOVER_BADGE_SCALE, 0, 0);
    c.clearRect(0, 0, OVERVIEW_BADGE_WIDTH, HOVER_BADGE_HEIGHT);
    this.drawOverviewHeading(c, index, true);
    c.restore();
    entry.texture.needsUpdate = true;
    this.hoverBadgeCache.set(index, entry);
    this.hoverBadgeUniform.value = entry.texture;
    this.hoverBadgeIndex = index;
  }

  private bindOverviewHeaderBadge(index: number) {
    if (!this.overviewBadgeTexture) return;
    const record = this.data.records[index];
    const cover = this.data.resolveRecordCover(record, index);
    if (cover && !this.cardPhotoSrc.has(index)) {
      this.loadCardPhoto(cover, index, false);
    }
    const provider = modelProvider(record?.en ?? "");
    const providerReady =
      !provider || Boolean(this.getModelProviderLogo(record?.en ?? ""));
    let entry = this.overviewHeaderCache.get(index);
    if (entry && (!provider || entry.providerLoaded || !providerReady)) {
      this.overviewHeaderCache.delete(index);
      this.overviewHeaderCache.set(index, entry);
      this.overviewBadgeUniform.value = entry.texture;
      this.overviewBadgeHeightFraction.value = OVERVIEW_HEADER_FRACTION;
      this.overviewBadgeHeadingEdge.value = entry.headingEdge;
      return;
    }
    if (!entry) {
      if (this.overviewHeaderCache.size >= MAX_OVERVIEW_HEADER_CACHE) {
        const oldestKey = this.overviewHeaderCache.keys().next().value;
        if (oldestKey !== undefined) {
          const oldest = this.overviewHeaderCache.get(oldestKey);
          this.overviewHeaderCache.delete(oldestKey);
          if (oldest) entry = oldest;
        }
      }
      if (!entry) {
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(OVERVIEW_BADGE_WIDTH * OVERVIEW_HEADER_SCALE);
        canvas.height = Math.round(
          OVERVIEW_HEADER_HEIGHT * OVERVIEW_HEADER_SCALE,
        );
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = this.badgeAnisotropy();
        entry = {
          canvas,
          texture,
          headingEdge: 1,
          providerLoaded: false,
        };
      }
    } else {
      this.overviewHeaderCache.delete(index);
    }
    const c = entry.canvas.getContext("2d", { willReadFrequently: true });
    if (!c) {
      if (this.overviewBadgeUniform.value === entry.texture) {
        this.overviewBadgeUniform.value = this.overviewBadgeTexture;
        this.overviewBadgeHeightFraction.value = 1;
      }
      entry.texture.dispose();
      return;
    }
    c.save();
    c.setTransform(OVERVIEW_HEADER_SCALE, 0, 0, OVERVIEW_HEADER_SCALE, 0, 0);
    c.clearRect(0, 0, OVERVIEW_BADGE_WIDTH, OVERVIEW_HEADER_HEIGHT);
    const headingBottom = this.drawOverviewHeading(c, index, true);
    const noteBottom = drawDetailToggleTrigger(
      c,
      this.currentDetailSurfaceState(false),
    );
    c.restore();
    const headingEdge = Math.min(
      OVERVIEW_HEADER_HEIGHT - 2,
      Math.max(headingBottom + 20, noteBottom + 16),
    );
    entry.headingEdge = 1 - headingEdge / OVERVIEW_BADGE_HEIGHT;
    entry.providerLoaded = providerReady;
    entry.texture.needsUpdate = true;
    this.overviewHeaderCache.set(index, entry);
    this.overviewBadgeUniform.value = entry.texture;
    this.overviewBadgeHeightFraction.value = OVERVIEW_HEADER_FRACTION;
    this.overviewBadgeHeadingEdge.value = entry.headingEdge;
  }

  private bindOverviewFullBadge(index: number) {
    if (!this.overviewBadgeTexture) return;
    const record = this.data.records[index];
    const cover = this.data.resolveRecordCover(record, index);
    if (cover && !this.cardPhotoSrc.has(index)) {
      this.loadCardPhoto(cover, index, false);
    }
    const provider = modelProvider(record?.en ?? "");
    const providerReady =
      !provider || Boolean(this.getModelProviderLogo(record?.en ?? ""));
    const photo = this.cardPhotos.get(index);
    const hasPhoto = Boolean(photo?.naturalWidth && photo.naturalHeight);
    let entry = this.overviewFullCache.get(index);
    if (
      entry &&
      entry.hasPhoto === hasPhoto &&
      (!provider || entry.providerLoaded || !providerReady)
    ) {
      this.overviewFullCache.delete(index);
      this.overviewFullCache.set(index, entry);
      this.overviewBadgeUniform.value = entry.texture;
      this.overviewBadgeHeightFraction.value = 1;
      this.overviewBadgeHeadingEdge.value = entry.headingEdge;
      return;
    }
    if (!entry) {
      if (this.overviewFullCache.size >= MAX_OVERVIEW_FULL_CACHE) {
        const oldestKey = this.overviewFullCache.keys().next().value;
        if (oldestKey !== undefined) {
          const oldest = this.overviewFullCache.get(oldestKey);
          this.overviewFullCache.delete(oldestKey);
          if (oldest) entry = oldest;
        }
      }
      if (!entry) {
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(OVERVIEW_BADGE_WIDTH * OVERVIEW_SETTLE_SCALE);
        canvas.height = Math.round(
          OVERVIEW_BADGE_HEIGHT * OVERVIEW_SETTLE_SCALE,
        );
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = this.badgeAnisotropy();
        entry = {
          canvas,
          texture,
          headingEdge: 1,
          providerLoaded: false,
          hasPhoto: false,
        };
      }
    } else {
      this.overviewFullCache.delete(index);
    }
    const headingEdgeNormalized = this.renderFullBadgeCanvas(
      entry.canvas,
      index,
      OVERVIEW_SETTLE_SCALE,
    );
    if (headingEdgeNormalized === null) {
      if (this.overviewBadgeUniform.value === entry.texture) {
        this.overviewBadgeUniform.value = this.overviewBadgeTexture;
        this.overviewBadgeHeightFraction.value = 1;
      }
      entry.texture.dispose();
      return;
    }
    entry.headingEdge = headingEdgeNormalized;
    entry.providerLoaded = providerReady;
    entry.hasPhoto = hasPhoto;
    entry.texture.needsUpdate = true;
    this.overviewFullCache.set(index, entry);
    this.overviewBadgeUniform.value = entry.texture;
    this.overviewBadgeHeightFraction.value = 1;
    this.overviewBadgeHeadingEdge.value = headingEdgeNormalized;
  }

  private ensureFullOverviewBadge(index: number) {
    if (
      this.overviewBadgeFullIndex === index &&
      !this.overviewBadgeFullDirty &&
      this.overviewBadgeTexture
    ) {
      this.overviewBadgeUniform.value = this.overviewBadgeTexture;
      this.overviewBadgeHeightFraction.value = 1;
      this.overviewBadgeHeadingEdge.value = this.overviewBadgeFullHeadingEdge;
      return;
    }
    this.drawFullOverviewBadge(index);
  }

  private flushOverviewBadge() {
    if (
      this.intro ||
      (this.rearrange && this.rearrange.swapStage < 3) ||
      !this.overviewBadgeTexture
    )
      return;
    if (this.isDetailBadgeActive()) {
      if (
        !this.overviewBadgeDirty &&
        !this.overviewBadgeFullDirty &&
        this.overviewBadgeFullIndex === this.selectedIndex &&
        this.overviewBadgeUniform.value === this.overviewBadgeTexture
      )
        return;
      this.overviewBadgeDirty = false;
      this.ensureFullOverviewBadge(this.selectedIndex);
      return;
    }
    // Keep the cached header during a burst/drag and bind the cached settled card once idle.
    if (
      !this.holdingArchive &&
      !this.archiveMomentum &&
      this.clock >= this.overviewBadgeFullAfter
    ) {
      const cachedFull = this.overviewFullCache.get(this.selectedIndex);
      if (
        !this.overviewBadgeDirty &&
        cachedFull &&
        this.overviewBadgeUniform.value === cachedFull.texture
      ) {
        return;
      }
      this.overviewBadgeDirty = false;
      this.bindOverviewFullBadge(this.selectedIndex);
    } else if (this.overviewBadgeDirty) {
      this.overviewBadgeDirty = false;
      this.bindOverviewHeaderBadge(this.selectedIndex);
    }
  }

  private renderFullBadgeCanvas(
    canvas: HTMLCanvasElement,
    index: number,
    scale: number,
  ): number | null {
    const record = this.data.records[index];
    const cover = this.data.resolveRecordCover(record, index);
    if (cover && !this.cardPhotoSrc.has(index)) {
      this.loadCardPhoto(cover, index, false);
    }
    const interactive =
      canvas === this.overviewBadgeCanvas && this.isDetailBadgeActive();
    const painted = paintFullBadgeCanvas({
      canvas,
      record,
      scale,
      surfaceState: this.currentDetailSurfaceState(interactive),
      getProviderLogo: (model) => this.getModelProviderLogo(model),
    });
    if (!painted) return null;
    return painted.headingEdgeNormalized;
  }

  private drawFullOverviewBadge(index: number) {
    if (!this.overviewBadgeTexture) return;
    if (index === this.selectedIndex) this.pendingOverviewBadgeRefresh = false;
    const headingEdgeNormalized = this.renderFullBadgeCanvas(
      this.overviewBadgeCanvas,
      index,
      OVERVIEW_BADGE_SCALE,
    );
    if (headingEdgeNormalized === null) return;
    this.overviewBadgeFullHeadingEdge = headingEdgeNormalized;
    this.overviewBadgeHeadingEdge.value = headingEdgeNormalized;
    this.overviewBadgeFullIndex = index;
    this.overviewBadgeFullDirty = false;
    this.overviewBadgeUniform.value = this.overviewBadgeTexture;
    this.overviewBadgeHeightFraction.value = 1;
    this.overviewBadgeTexture.needsUpdate = true;
  }
  private ensureInstanceCapacity(required: number) {
    if (!this.instances.length || required <= this.instanceCapacity) return;
    const capacity = Math.max(required, this.instanceCapacity * 2);
    const matrix = new THREE.InstancedBufferAttribute(
      new Float32Array(capacity * 16),
      16,
    ).setUsage(THREE.DynamicDrawUsage);
    matrix.array.set(this.instances[0].instanceMatrix.array);
    for (const inst of this.instances) {
      inst.dispose();
      inst.instanceMatrix = matrix;
    }
    const previousSlotLight = this.slotLightAttribute;
    this.slotLightAttribute = new THREE.InstancedBufferAttribute(
      new Float32Array(capacity),
      1,
    ).setUsage(THREE.DynamicDrawUsage);
    if (previousSlotLight)
      this.slotLightAttribute.array.set(previousSlotLight.array);
    const previousNeighborLight = this.neighborLightAttribute;
    this.neighborLightAttribute = new THREE.InstancedBufferAttribute(
      new Float32Array(capacity),
      1,
    ).setUsage(THREE.DynamicDrawUsage);
    if (previousNeighborLight)
      this.neighborLightAttribute.array.set(previousNeighborLight.array);
    const previousLateralLight = this.lateralLightAttribute;
    this.lateralLightAttribute = new THREE.InstancedBufferAttribute(
      new Float32Array(capacity),
      1,
    ).setUsage(THREE.DynamicDrawUsage);
    if (previousLateralLight)
      this.lateralLightAttribute.array.set(previousLateralLight.array);
    const previousTopRailLight = this.topRailLightAttribute;
    this.topRailLightAttribute = new THREE.InstancedBufferAttribute(
      new Float32Array(capacity),
      1,
    ).setUsage(THREE.DynamicDrawUsage);
    if (previousTopRailLight)
      this.topRailLightAttribute.array.set(previousTopRailLight.array);
    for (const inst of this.instances) {
      inst.geometry.setAttribute("archiveSlotLight", this.slotLightAttribute);
      inst.geometry.setAttribute(
        "archiveSlotReflection",
        this.neighborLightAttribute,
      );
      inst.geometry.setAttribute(
        "archiveSlotLateral",
        this.lateralLightAttribute,
      );
      inst.geometry.setAttribute(
        "archiveSlotTopRail",
        this.topRailLightAttribute,
      );
    }
    this.matrixUpdates = new InstanceUpdates(matrix);
    this.slotLightUpdates = new InstanceUpdates(this.slotLightAttribute);
    this.neighborLightUpdates = new InstanceUpdates(
      this.neighborLightAttribute,
    );
    this.lateralLightUpdates = new InstanceUpdates(this.lateralLightAttribute);
    this.topRailLightUpdates = new InstanceUpdates(this.topRailLightAttribute);
    this.instanceCapacity = capacity;
  }
  private get useCleanEcoBudget() {
    return (
      !this.superPerformance && matchingPreset(this.quality) === "original"
    );
  }
  private shouldEnableBokeh() {
    return (
      this.quality.depthOfField > 0 &&
      (this.warmingUp || this.detail > 0.01 || this.targetDetail > 0)
    );
  }
  private get transmissionScale() {
    return Math.min(this.quality.transmission, OVERVIEW_TRANSMISSION_LIMIT);
  }
  private canvasRect() {
    if (
      this.cachedCanvasRect &&
      this.cachedCanvasRect.width > 0 &&
      this.cachedCanvasRect.height > 0
    ) {
      return this.cachedCanvasRect;
    }
    this.cachedCanvasRect = this.renderer.domElement.getBoundingClientRect();
    return this.cachedCanvasRect;
  }
  resize() {
    this.cachedCanvasRect = null;
    this.renderState.invalidate();
    const w = Math.max(1, this.container.clientWidth),
      h = Math.max(1, this.container.clientHeight);
    const pixelBudget = this.superPerformance
      ? 921_600
      : this.useCleanEcoBudget
        ? 2_073_600
        : 8_294_400;
    resizeQuality(
      this.renderer,
      this.composer,
      this.container,
      this.quality,
      this.superPerformance,
      pixelBudget,
    );
    this.bokeh.enabled = this.shouldEnableBokeh();
    const transmission = this.transmissionScale;
    this.renderer.transmissionResolutionScale = transmission;
    this.container.dataset.renderQuality = JSON.stringify({
      ...this.readRenderMetrics(),
      transmission,
      shadows: this.renderer.shadowMap.enabled
        ? this.light.shadow.mapSize.x
        : 0,
      depthOfField: this.bokeh.enabled ? this.quality.depthOfField : 0,
    });
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (!this.fixedDetailCameraHeld) this.overviewCameraReady = false;
    if (
      this.fixedDetailCameraHeld &&
      this.fixedDetailCameraPose &&
      this.targetDetail
    ) {
      this.fixedDetailTargetPose = undefined;
      this.fixedDetailCameraBasis = undefined;
    }
  }
  /** Previous metrics for this container; a corrupt value simply restarts them. */
  private readRenderMetrics(): Record<string, unknown> {
    const raw = this.container.dataset.renderQuality;
    if (!raw) return {};
    try {
      const value: unknown = JSON.parse(raw);
      return value && typeof value === "object" && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  private canBrowse() {
    return (
      !this.targetDetail &&
      this.detail < 0.2 &&
      this.reveal >= 0.8 &&
      this.loaded &&
      !this.container.closest("[inert]")
    );
  }
  private setHover(cell: ArchiveCell | null) {
    if (this.rearrange) cell = null;
    if (
      (!cell && !this.hoverCell) ||
      (cell && this.hoverCell && sameCell(cell, this.hoverCell))
    )
      return;
    // Hover lifts animate; keep the frame governor at full rate while the
    // pointer is moving over the array.
    this.lastInteraction = this.clock;
    this.hoverCell = cell ? { ...cell } : null;
    this.onHover?.(
      cell ? fileAtCell(cell, this.coordinateOrigin.row, this.data) : null,
    );
  }
  private pickCell(x: number, y: number) {
    if (this.modelBounds.isEmpty()) return null;
    const r = this.canvasRect();
    if (r.width <= 0 || r.height <= 0) return null;
    this.cursor.set(
      ((x - r.left) / r.width) * 2 - 1,
      (-(y - r.top) / r.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.cursor, this.camera);
    this.model.updateMatrixWorld();
    const instances = this.instances[0];
    if (instances) instances.updateMatrixWorld();

    let bestDistSq = Infinity;
    let bestCell: ArchiveCell | null = null;
    const testMatrix = (worldMatrix: THREE.Matrix4) => {
      if (Math.abs(worldMatrix.determinant()) < 1e-12) return false;
      this.pickInvMatrix.copy(worldMatrix).invert();
      this.pickLocalRay
        .copy(this.raycaster.ray)
        .applyMatrix4(this.pickInvMatrix);
      if (
        !this.pickLocalRay.intersectBox(this.modelBounds, this.pickHitPoint)
      ) {
        return false;
      }
      this.pickHitPoint.applyMatrix4(worldMatrix);
      const distSq = this.pickHitPoint.distanceToSquared(
        this.raycaster.ray.origin,
      );
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        return true;
      }
      return false;
    };

    if (instances) {
      const worldIsIdentity = instances.matrixWorld.equals(
        this.pickIdentityMatrix,
      );
      for (let i = 0; i < this.drawnCells.length; i++) {
        instances.getMatrixAt(i, this.pickInstMatrix);
        if (!worldIsIdentity) {
          this.pickInstMatrix.premultiply(instances.matrixWorld);
        }
        if (testMatrix(this.pickInstMatrix)) {
          bestCell = this.drawnCells[i];
        }
      }
    }
    if (testMatrix(this.model.matrixWorld)) {
      bestCell = this.selectedCell;
    }
    for (const o of this.outgoing) {
      o.group.updateMatrixWorld();
      if (testMatrix(o.group.matrixWorld)) {
        bestCell = o.cell;
      }
    }
    return bestCell ? { ...bestCell } : null;
  }
  private trackCoordinate(axis: DragAxis, value: number) {
    return axis === "lane"
      ? value / COLUMN_SPACING + 2
      : (-value - SELECTED_ROW_ANCHOR_Z) / ROW_SPACING + 15.5;
  }
  private dragProjection(): DragProjection {
    this.model.updateMatrixWorld(true);
    this.camera.updateMatrixWorld(true);
    const center = this.model.localToWorld(new THREE.Vector3(0, 1.85, 0));
    const rect = this.canvasRect();
    const project = (motion: THREE.Vector3) => {
      const from = center
        .clone()
        .addScaledVector(motion, -0.5)
        .project(this.camera);
      const to = center
        .clone()
        .addScaledVector(motion, 0.5)
        .project(this.camera);
      return {
        x: ((to.x - from.x) * rect.width) / 2,
        y: (-(to.y - from.y) * rect.height) / 2,
      };
    };
    // Positive navigation moves the array along -X for columns and -Z for rows.
    return {
      lane: project(new THREE.Vector3(-COLUMN_SPACING, 0, 0)),
      row: project(new THREE.Vector3(0, 0, -ROW_SPACING)),
    };
  }
  private trackPosition(axis: DragAxis, coordinate: number) {
    return axis === "lane"
      ? (coordinate - 2) * COLUMN_SPACING
      : SELECTED_ROW_ANCHOR_Z - (coordinate - 15.5) * ROW_SPACING;
  }
  private navigatePlane(coordinate: DragPosition) {
    const goal = {
      lane: Math.round(coordinate.lane),
      row: Math.round(coordinate.row),
    };
    if (sameCell(goal, this.selectedCell)) return;
    const from = { ...this.selectedCell };
    const steps = Math.min(
      64,
      Math.max(Math.abs(goal.lane - from.lane), Math.abs(goal.row - from.row)),
    );
    this.navigatingDrag = true;
    try {
      // Select physical cells along the travelled segment in one update per cell.
      // Column memory is updated by onSelect, but never pulls a held plane away.
      for (let i = 1; i <= steps; i++) {
        const cell = {
          lane: Math.round(from.lane + ((goal.lane - from.lane) * i) / steps),
          row: Math.round(from.row + ((goal.row - from.row) * i) / steps),
        };
        if (!sameCell(cell, this.selectedCell))
          this.onSelect?.(
            fileAtCell(cell, this.coordinateOrigin.row, this.data),
            cell,
          );
      }
    } finally {
      this.navigatingDrag = false;
    }
  }
  private stopMomentum() {
    if (this.archiveMomentum) {
      this.columnCamera.velocity = 0;
      this.rail.velocity = 0;
    }
    this.archiveMomentum = null;
  }
  private bindPointer() {
    const controls = bindScenePointerEvents({
      canvas: this.renderer.domElement,
      signal: this.inputEvents.signal,
      data: this.data,
      archiveDrag: this.archiveDrag,
      pointer: this.pointer,
      getColumnCamera: () => this.columnCamera,
      getRail: () => this.rail,
      getCoordinateOrigin: () => this.coordinateOrigin,
      getMotion: () => this.motion,
      getClock: () => this.clock,
      getTargetDetail: () => this.targetDetail,
      getCanInspect: () => this.canInspect,
      getRotation: () => this.rotation,
      getTargetRotation: () => this.targetRotation,
      setTargetRotation: (v) => {
        this.targetRotation = v;
      },
      getDragging: () => this.dragging,
      setDragging: (v) => {
        this.dragging = v;
      },
      setHoldingArchive: (v) => {
        this.holdingArchive = v;
      },
      getDragTrack: () => this.dragTrack,
      setDragTrack: (t) => {
        this.dragTrack = t;
      },
      getArchiveMomentum: () => this.archiveMomentum,
      setArchiveMomentum: (m) => {
        this.archiveMomentum = m;
      },
      getPendingHover: () => this.pendingHover,
      setPendingHover: (s) => {
        this.pendingHover = s;
      },
      setDetailHoverRefreshPending: (v) => {
        this.detailHoverRefreshPending = v;
      },
      setLastInteraction: (t) => {
        this.lastInteraction = t;
      },
      getIsRearranging: () => Boolean(this.rearrange),
      getDetailDrawerOpen: () => this.detailDrawerOpen,
      getDetailPulloutLayout: () => this.detailPulloutLayout,
      isDetailBadgeActive: () => this.isDetailBadgeActive(),
      getLastPress: () => this.lastPress,
      setLastPress: (p) => {
        this.lastPress = p;
      },
      setNavigatingDrag: (v) => {
        this.navigatingDrag = v;
      },
      clearCachedCanvasRect: () => {
        this.cachedCanvasRect = null;
      },
      canBrowse: () => this.canBrowse(),
      canvasRect: () => this.canvasRect(),
      pickCell: (x, y) => this.pickCell(x, y),
      setHover: (cell) => this.setHover(cell),
      pickDetailHotspot: (x, y) => this.pickDetailHotspot(x, y),
      setDetailHover: (hit) => this.setDetailHover(hit),
      handleDetailHotspotClick: (hit) => this.handleDetailHotspotClick(hit),
      scrollDetailCard: (delta) => this.scrollDetailCard(delta),
      beginDetailTextSelection: (x, y, options) =>
        this.beginDetailTextSelection(x, y, options),
      updateDetailTextSelection: (x, y) => this.updateDetailTextSelection(x, y),
      finishDetailTextSelection: (moved) => this.finishDetailTextSelection(moved),
      clearDetailTextSelection: () => this.clearDetailTextSelection(),
      stopMomentum: () => this.stopMomentum(),
      finishIntro: () => this.finishIntro(),
      finishRearrange: () => this.finishRearrange(),
      dragProjection: () => this.dragProjection(),
      trackCoordinate: (axis, value) => this.trackCoordinate(axis, value),
      navigatePlane: (coord) => this.navigatePlane(coord),
      onSelect: (index, cell) => this.onSelect?.(index, cell),
      onOpen: (index) => this.onOpen?.(index),
      onNavigate: (axis, direction) => this.onNavigate?.(axis, direction),
    });
    this.flushHover = controls.flushHover;
    this.refreshDetailHover = controls.refreshDetailHover;
    this.cancelPointer = controls.cancelPointer;
  }
  update(time: number) {
    this.clock = time;
    if (!this.loaded || this.contextLost) return;
    const elapsed = this.last === null ? 0 : Math.max(0, time - this.last);
    const dt = Math.min(elapsed, 0.05);
    this.last = time;
    // Selection waves advance with simulation time, not wall time. A slow
    // compile or upload frame therefore delays the crest instead of skipping it.
    this.pulseClock += dt;
    this.flushHover();
    if (
      this.detailTextSelecting &&
      this.detailTextAutoScrollSpeed !== 0 &&
      this.detailTextDragClient
    ) {
      this.scrollDetailCard(this.detailTextAutoScrollSpeed * dt);
      this.updateDetailTextSelection(
        this.detailTextDragClient.x,
        this.detailTextDragClient.y,
      );
    }
    this.flushOverviewBadge();
    this.flushDetailCover();
    this.slotUnderlights.update(dt, !this.motion.selectionTransition);
    if (this.introRelease) {
      this.introRelease.age += dt;
      if (this.introRelease.age >= INTRO_RELEASE_DURATION)
        this.introRelease = null;
    }
    if (this.rearrangeRelease) {
      this.rearrangeRelease.age += dt;
      if (this.rearrangeRelease.age >= REARRANGE_RELEASE_DURATION)
        this.rearrangeRelease = null;
    }
    if (this.rearrange) {
      if (this.rearrange.started) {
        this.rearrange.elapsed += dt;
      } else {
        this.rearrange.started = true;
      }
      this.lastInteraction = time;
      if (!this.rearrange.swapped) {
        const exitU = Math.max(
          0,
          Math.min(1, this.rearrange.elapsed / REARRANGE_LIGHT_EXIT_DURATION),
        );
        const exitSlide = exitU ** 3;
        const exitFade = ease(
          (this.rearrange.elapsed - REARRANGE_LIGHT_EXIT_FADE_START) /
            REARRANGE_LIGHT_EXIT_FADE_DURATION,
        );
        this.slotUnderlights.setBarRow(
          this.selectedCell.row +
            this.rearrange.startBarRowOffset * (1 - exitSlide) -
            REARRANGE_LIGHT_EXIT_OFFSET * exitSlide,
        );
        this.slotUnderlights.setIntroGain(
          this.rearrange.startLightGain * (1 - exitFade),
        );
        if (
          !this.rearrange.badgeCleared &&
          this.rearrange.elapsed >= REARRANGE_BADGE_CLEAR_TIME
        ) {
          this.rearrange.badgeCleared = true;
          this.overviewBadgeUniform.value =
            this.hoverBadgeFallback ?? this.overviewBadgeTexture;
          this.overviewBadgeHeightFraction.value = 1;
          if (this.detailStickerGroup) this.detailStickerGroup.visible = false;
          if (this.detailCoverGroup) this.detailCoverGroup.visible = false;
        }
        if (this.rearrange.elapsed >= REARRANGE_SWAP_START) {
          this.rearrange.swapped = true;
          this.rearrange.swapStage = 1;
          this.applyReloadStateAndOverrides(this.rearrange.overrides);
          this.slotUnderlights.setIntroGain(0);
          this.slotUnderlights.setBarRow(
            this.selectedCell.row - REARRANGE_BAR_START_OFFSET,
          );
        }
      } else if (this.rearrange.swapStage === 1) {
        this.rearrange.swapStage = 2;
        this.disposeReloadCaches();
      } else if (this.rearrange.swapStage === 2) {
        this.rearrange.swapStage = 3;
        this.bindReloadSelectedBadge(this.selectedIndex);
      }
      if (this.rearrange.swapped) {
        if (this.rearrange.elapsed < REARRANGE_LIGHT_START) {
          this.slotUnderlights.setIntroGain(0);
          this.slotUnderlights.setBarRow(
            this.selectedCell.row - REARRANGE_BAR_START_OFFSET,
          );
        } else {
          const u = Math.max(
            0,
            Math.min(
              1,
              (this.rearrange.elapsed - REARRANGE_LIGHT_START) /
                REARRANGE_LIGHT_DURATION,
            ),
          );
          const remain = (1 - u) ** 3;
          this.slotUnderlights.setIntroGain(
            ease(
              (this.rearrange.elapsed - REARRANGE_LIGHT_START) /
                REARRANGE_LIGHT_FADE_IN,
            ),
          );
          this.slotUnderlights.setBarRow(
            this.selectedCell.row - REARRANGE_BAR_START_OFFSET * remain,
          );
        }
        if (
          !this.rearrange.fullLiftUnlocked &&
          this.slotUnderlights.directFor(this.selectedCell) >=
            INTRO_FULL_LIFT_THRESHOLD
        ) {
          this.rearrange.fullLiftUnlocked = true;
        }
      }
      if (this.rearrange.elapsed >= REARRANGE_TOTAL_DURATION) {
        this.finishRearrange();
      }
    }
    if (this.intro) {
      if (this.intro.started) {
        this.intro.elapsed += dt;
      } else {
        this.intro.started = true;
      }
      this.lastInteraction = time;
      const u = Math.max(
        0,
        Math.min(
          1,
          (this.intro.elapsed - INTRO_LIGHT_START) / INTRO_LIGHT_DURATION,
        ),
      );
      const remain = (1 - u) ** 3;
      this.slotUnderlights.setIntroGain(
        this.intro.elapsed < INTRO_LIGHT_START
          ? 0
          : ease((this.intro.elapsed - INTRO_LIGHT_START) / 0.16),
      );
      this.slotUnderlights.setBarRow(
        this.selectedCell.row - INTRO_BAR_START_OFFSET * remain,
      );
      if (
        !this.intro.fullLiftUnlocked &&
        this.slotUnderlights.directFor(this.selectedCell) >=
          INTRO_FULL_LIFT_THRESHOLD
      ) {
        this.intro.fullLiftUnlocked = true;
      }
      if (this.intro.elapsed >= INTRO_TOTAL_DURATION) {
        this.finishIntro();
      }
    }
    this.syncOverviewSlotLights();
    const blend =
      1 - Math.exp(-dt * (this.motion.selectionTransition ? 2.8 : 35));
    const detailBlend =
      1 - Math.exp(-dt * (this.motion.detailTransition ? 2.8 : 35));
    this.reveal = THREE.MathUtils.lerp(this.reveal, this.targetReveal, blend);
    if (Math.abs(this.reveal - this.targetReveal) < 1e-4) {
      this.reveal = this.targetReveal;
    }
    this.rotation = this.targetDetail
      ? THREE.MathUtils.lerp(this.rotation, this.targetRotation, detailBlend)
      : returnStep(this.rotation, dt, !this.motion.detailTransition);
    if (
      this.targetDetail &&
      Math.abs(this.rotation - this.targetRotation) < 1e-4
    ) {
      this.rotation = this.targetRotation;
    }
    if (!this.canBrowse()) {
      this.setHover(null);
      if (this.holdingArchive || this.archiveMomentum) this.cancelPointer();
    }
    if (!this.holdingArchive && !this.archiveMomentum) this.rebaseCoordinates();
    const momentum = this.archiveMomentum;
    if (momentum) {
      momentum.motion.step(Math.min(Math.max(time - momentum.time, 0), 0.25));
      momentum.time = time;
      this.navigatePlane(momentum.motion.value);
      this.lastInteraction = time;
    }
    const hoverKey = this.hoverCell ? cellKey(this.hoverCell) : null;
    const hoverTarget =
      this.hoverCell && sameCell(this.hoverCell, this.selectedCell)
        ? 0.28
        : HOVER_PREVIEW_LIFT;
    if (hoverKey && !this.hoverLifts.has(hoverKey))
      this.hoverLifts.set(hoverKey, 0);
    for (const [key, value] of this.hoverLifts) {
      const target = key === hoverKey ? hoverTarget : 0;
      const next = !this.motion.selectionTransition
        ? target
        : THREE.MathUtils.lerp(value, target, 1 - Math.exp(-dt * 14));
      if (target === 0 && next < 0.0001) this.hoverLifts.delete(key);
      else if (target > 0 && Math.abs(next - target) < 0.0005)
        this.hoverLifts.set(key, target);
      else this.hoverLifts.set(key, next);
    }
    const hoverLift = (cell: ArchiveCell) =>
      this.hoverLifts.get(cellKey(cell)) ?? 0;
    if (this.canBrowse() && !this.intro && !this.rearrange && this.loaded) {
      if (this.hoverCell && !sameCell(this.hoverCell, this.selectedCell)) {
        this.hoverStickerCell = { ...this.hoverCell };
      } else if (
        this.hoverStickerCell &&
        (sameCell(this.hoverStickerCell, this.selectedCell) ||
          hoverLift(this.hoverStickerCell) <= 0.03)
      ) {
        this.hoverStickerCell = null;
      }
    } else {
      this.hoverStickerCell = null;
    }
    const chosen = this.cellPosition(this.selectedCell);
    const selectedRow = this.selectedCell.row;
    const selectedLane = this.selectedCell.lane;
    if (!this.motion.selectionTransition) {
      this.shoulder = { value: selectedRow, velocity: 0 };
      this.laneFocus = { value: selectedLane, velocity: 0 };
      // A held or freely coasting plane owns both tracks; selection cannot pull it.
      if (!this.holdingArchive && !momentum) {
        this.columnCamera = { value: chosen.x, velocity: 0 };
        this.rail = { value: SELECTED_ROW_ANCHOR_Z - chosen.z, velocity: 0 };
      }
    } else {
      damp(this.shoulder, selectedRow, 5, dt);
      snapSpring(this.shoulder, selectedRow);
      damp(this.laneFocus, selectedLane, 4, dt);
      snapSpring(this.laneFocus, selectedLane);
      // A held or freely coasting plane owns both tracks; selection cannot pull it.
      if (!this.holdingArchive && !momentum) {
        damp(this.columnCamera, chosen.x, 3.7, dt);
        snapSpring(this.columnCamera, chosen.x);
        const railTarget = SELECTED_ROW_ANCHOR_Z - chosen.z;
        damp(this.rail, railTarget, 3.7, dt);
        snapSpring(this.rail, railTarget);
      }
    }
    if (momentum) {
      this.columnCamera.value = this.trackPosition(
        "lane",
        momentum.motion.lane.value,
      );
      this.rail.value = this.trackPosition("row", momentum.motion.row.value);
      this.columnCamera.velocity =
        momentum.motion.lane.velocity * COLUMN_SPACING;
      this.rail.velocity = -momentum.motion.row.velocity * ROW_SPACING;
      if (momentum.motion.phase === "idle") this.archiveMomentum = null;
    }
    if (this.dragTrack) {
      this.columnCamera.value = this.dragTrack.lane;
      this.rail.value = this.dragTrack.row;
      this.columnCamera.velocity = this.rail.velocity = 0;
    }
    // Keep the illuminated set near the origin. Lateral navigation is a track
    // movement of the whole array, just like the existing front/back rail.
    const trackX = this.columnCamera.value;
    this.pulses = this.pulses.filter((p) => this.pulseClock - p.time < 3.2);
    this.frozenPulses = this.frozenPulses.filter(
      (pulse) =>
        this.pulseClock - pulse.stoppedAt < SELECTION_WAVE_STOP_FADE_SECONDS,
    );
    const aligningCopy = this.outgoing.some((o) => o.returnY !== null);
    // Breathing is ambient, not content. Once nobody has touched the terminal
    // for a while it settles completely, which lets the exact-state reuse below
    // skip every draw until the next input. Any pointer, key or wheel wakes it.
    const idleFor = time - this.lastInteraction;
    const focused =
      typeof document.hasFocus !== "function" || document.hasFocus();
    const idle =
      this.motion.idleWave &&
      this.targetReveal > 0 &&
      !this.targetDetail &&
      this.detail < 0.01 &&
      this.returnY === null &&
      !aligningCopy &&
      idleFor > 2.5 &&
      idleFor < 7.5 &&
      focused;
    this.idleGain = THREE.MathUtils.lerp(
      this.idleGain,
      idle ? 1 : 0,
      1 - Math.exp(-dt * (idle ? 0.8 : focused ? 5 : 8)),
    );
    // Snap, or the exponential tail would keep the matrices changing forever.
    if (!idle && this.idleGain < 5e-4) this.idleGain = 0;
    this.idleNow = idle;
    const pulseTarget =
      this.targetDetail || this.returnY !== null || aligningCopy ? 0 : 1;
    this.pulseGain = THREE.MathUtils.lerp(
      this.pulseGain,
      pulseTarget,
      1 - Math.exp(-dt * 8),
    );
    if (Math.abs(this.pulseGain - pulseTarget) < 1e-4) {
      this.pulseGain = pulseTarget;
    }
    // Fixed Web detail frames keep the overview field while logical detail
    // advances independently for application state.
    const fieldCache = new Map<number, Map<number, number>>();
    const introFieldState = this.intro ?? this.introRelease;
    const introOrigin = this.introRelease?.cell ?? this.selectedCell;
    const introRelease = this.introRelease
      ? ease(this.introRelease.age / INTRO_RELEASE_DURATION)
      : 0;
    const rearrangeFieldState = this.rearrange ?? this.rearrangeRelease;
    const rearrangeOrigin = this.rearrangeRelease?.cell ?? this.selectedCell;
    const rearrangeReleaseT = this.rearrangeRelease
      ? ease(this.rearrangeRelease.age / REARRANGE_RELEASE_DURATION)
      : 0;
    const calculateField = (row: number, lane: number) => {
      const breathing =
        idleWave(
          row + this.coordinateOrigin.row,
          lane + this.coordinateOrigin.lane,
          time,
        ) * this.idleGain;
      let pulseHeight = 0;
      if (this.motion.selectionWave) {
        const useColumnSwitchWave =
          this.selectionPulse === baselineSelectionWave &&
          !this.deferSelectionPulse;
        let ripple = 0;
        for (const p of this.pulses) {
          const age = this.pulseClock - p.time;
          if (useColumnSwitchWave) {
            ripple += columnSwitchWave(row, lane, p.row, p.lane, age);
          } else {
            const distance = Math.hypot(
              (row - p.row) * (ROW_SPACING / REFERENCE_ROW_SPACING),
              (lane - p.lane) * 2.2,
            );
            ripple +=
              this.selectionPulse(distance, age) *
              (this.deferSelectionPulse ? rippleEnvelope(distance, age) : 1);
          }
        }
        for (const p of this.frozenPulses) {
          const age = p.stoppedAt - p.time;
          const fade =
            1 -
            ease(
              (this.pulseClock - p.stoppedAt) /
                SELECTION_WAVE_STOP_FADE_SECONDS,
            );
          if (useColumnSwitchWave) {
            ripple += columnSwitchWave(row, lane, p.row, p.lane, age) * fade;
          } else {
            const distance = Math.hypot(
              (row - p.row) * (ROW_SPACING / REFERENCE_ROW_SPACING),
              (lane - p.lane) * 2.2,
            );
            ripple +=
              this.selectionPulse(distance, age) *
              (this.deferSelectionPulse ? rippleEnvelope(distance, age) : 1) *
              fade;
          }
        }
        pulseHeight =
          THREE.MathUtils.clamp(
            ripple,
            -0.6,
            useColumnSwitchWave ? 0.82 : 0.6,
          ) * this.pulseGain;
      }
      const distance = row - this.shoulder.value;
      const columnWave = THREE.MathUtils.lerp(
        columnStrength(lane, this.laneFocus.value),
        1,
        0.18,
      );
      const settling = settlingWave(
        distance * (ROW_SPACING / REFERENCE_ROW_SPACING),
        26.56,
      );
      // Lift the static rear trough back to the slot plane with a soft edge.
      const planeTransition = THREE.MathUtils.smoothstep(settling, 0, 0.16);
      const overviewSettling = Math.max(0, settling) * planeTransition;
      if (introFieldState) {
        const rightOffset =
          (lane - introOrigin.lane) * COLUMN_SPACING * OVERVIEW_RIGHT_X +
          (row - introOrigin.row) * ROW_SPACING * OVERVIEW_RIGHT_Z;
        const terraceTarget = overviewSettling * columnWave;
        const { crest, terrace } = introField(
          rightOffset,
          introFieldState.elapsed,
          terraceTarget,
        );
        const terraceWeight = THREE.MathUtils.lerp(terrace, 1, introRelease);
        return (
          terraceTarget * terraceWeight +
          breathing * planeTransition * terraceWeight +
          crest * (1 - introRelease) +
          pulseHeight
        );
      } else if (rearrangeFieldState) {
        const rightOffset =
          (lane - rearrangeOrigin.lane) * COLUMN_SPACING * OVERVIEW_RIGHT_X +
          (row - rearrangeOrigin.row) * ROW_SPACING * OVERVIEW_RIGHT_Z;
        const terraceTarget = overviewSettling * columnWave;
        let { crest, terrace } = rearrangeField(
          rightOffset,
          row,
          rearrangeOrigin.row,
          rearrangeFieldState.elapsed,
          terraceTarget,
          rearrangeFieldState.startTerrace,
        );
        const prevField = rearrangeFieldState.prevField;
        const blend = this.rearrange
          ? ease((this.rearrange.elapsed - this.rearrange.startElapsed) / REARRANGE_FOLD_START)
          : this.rearrangeRelease!.prevFieldBlend;
        if (prevField && blend < 1) {
          const prevSample = sampleArchiveField(prevField, row, lane, terraceTarget);
          terrace = THREE.MathUtils.lerp(prevSample.terrace, terrace, blend);
          crest = THREE.MathUtils.lerp(prevSample.crest, crest, blend);
        }
        const terraceWeight = THREE.MathUtils.lerp(
          terrace,
          1,
          rearrangeReleaseT,
        );
        return (
          terraceTarget * terraceWeight +
          breathing * planeTransition * terraceWeight +
          crest * (1 - rearrangeReleaseT) +
          pulseHeight
        );
      }
      return (
        overviewSettling * columnWave +
        breathing * planeTransition +
        pulseHeight
      );
    };
    const field = (row: number, lane: number): number => {
      let values = fieldCache.get(lane);
      if (!values) {
        values = new Map();
        fieldCache.set(lane, values);
      }
      const previous = values.get(row);
      if (previous !== undefined) return previous;
      const value = calculateField(row, lane);
      values.set(row, value);
      return value;
    };
    const selectedBase = chosen.y + field(selectedRow, selectedLane);
    const introLiftScale =
      (!this.intro || this.intro.fullLiftUnlocked) &&
      (!this.rearrange || this.rearrange.fullLiftUnlocked)
        ? 1
        : 0;
    if (this.returnY !== null && this.rotation !== 0) {
      this.lift.value = this.returnY - selectedBase;
      this.lift.velocity = 0;
    } else if (
      this.rearrange &&
      !this.rearrange.swapped &&
      !this.targetDetail
    ) {
      this.returnY = null;
      this.lift.value =
        this.rearrange.startLift *
        (1 -
          ease(
            (this.rearrange.elapsed - REARRANGE_LIFT_RETURN_START) /
              REARRANGE_LIFT_RETURN_DURATION,
          ));
      this.lift.velocity = 0;
    } else {
      this.returnY = null;
      const detailLift = this.fixedDetailLiftTarget ?? INSPECTION_LIFT;
      const liftTarget = this.targetDetail
        ? detailLift
        : this.outgoing.some(
              (o) =>
                o.returnY !== null &&
                o.cell.lane === selectedLane &&
                Math.abs(o.cell.row - selectedRow) < 5,
            )
          ? 0
          : OVERVIEW_LIFT * this.targetReveal * introLiftScale;
      if (!this.motion.detailTransition) {
        this.lift = { value: liftTarget, velocity: 0 };
      } else {
        damp(
          this.lift,
          liftTarget,
          this.targetDetail
            ? DETAIL_LIFT_OPEN_RATE
            : this.deferSelectionPulse &&
                !this.targetDetail &&
                this.lift.value < OVERVIEW_LIFT
              ? 7.6
              : 4.2,
          dt,
        );
        snapSpring(this.lift, liftTarget);
      }
    }
    const cameraTarget = this.targetDetail;
    this.detail = THREE.MathUtils.lerp(this.detail, cameraTarget, detailBlend);
    if (Math.abs(this.detail - cameraTarget) < 0.001) {
      this.detail = cameraTarget;
    }
    const drawerTarget = this.targetDetail && this.detailDrawerOpen ? 1 : 0;
    if (!this.motion.detailTransition) {
      this.detailDrawer = { value: drawerTarget, velocity: 0 };
    } else {
      damp(this.detailDrawer, drawerTarget, 6.5, dt);
      snapSpring(this.detailDrawer, drawerTarget);
    }
    const stickerHovering =
      this.isDetailBadgeActive() &&
      (this.detailHoveredHotspot === "note" ||
        this.detailHoveredHotspot === "copy-prompt");
    // 只有右下角在静置态保留轻卷；指针停在贴纸上时，离指针最近的角掀起。
    const restPeel = this.detail > 0.5 ? 0.24 : 0.1;
    const hoveredCorner =
      stickerHovering && this.detailStickerHoverCorner >= 0
        ? this.detailStickerHoverCorner
        : -1;
    // 换角时先让上一个角基本落回静置，再抬新角，保证同一时刻只掀一个角。
    // 门限用真实抬升幅度（满幅 0.092）：旧角残余抬升降到约 13% 以内才放行新角。
    let otherLift = 0;
    for (let corner = 0; corner < this.detailStickerCornerPeel.length; corner++) {
      if (corner === hoveredCorner) continue;
      const rest = corner === STICKER_REST_CORNER ? restPeel : 0;
      otherLift = Math.max(
        otherLift,
        stickerPeelLift(this.detailStickerCornerPeel[corner].value) -
          stickerPeelLift(rest),
      );
    }
    const handover = 1 - THREE.MathUtils.smoothstep(otherLift, 0.004, 0.012);
    for (let corner = 0; corner < this.detailStickerCornerPeel.length; corner++) {
      const spring = this.detailStickerCornerPeel[corner];
      // 悬停角用「静置基线 + 增量」：右下角在放行前保持 0.24，不会被压平。
      const base = corner === STICKER_REST_CORNER ? restPeel : 0;
      const target =
        corner === hoveredCorner
          ? base + (STICKER_HOVER_PEEL - base) * handover
          : base;
      if (!this.motion.detailTransition) {
        spring.value = target;
        spring.velocity = 0;
      } else {
        damp(spring, target, 10, dt);
        snapSpring(spring, target);
      }
      this.detailStickerPeelScratch[corner] = spring.value;
    }
    if (this.detailDrawerOpen && !this.detailPulloutLayout) {
      this.redrawDetailUnderlayCard();
    }
    const detail = this.detail;
    const selectedVisualLift = this.overviewVisualLift();
    const selectedDirectLight = this.slotUnderlights.directFor(
      this.selectedCell,
    );
    this.appearance.apply(
      this.model,
      this.appearanceInSlot(this.lift.value, selectedDirectLight),
    );
    this.appearance.setClarity(this.model, 0);
    this.setGroupSlotLight(
      this.model,
      selectedDirectLight,
      this.slotUnderlights.reflectionFor(this.selectedCell),
      this.slotUnderlights.lateralFor(this.selectedCell),
      this.slotUnderlights.topRailFor(this.selectedCell),
    );
    // The array travels forward from behind the camera as the archive opens.
    const entryZ = -28 * (1 - this.reveal);
    // Clear the backlog of older return animations without moving a card abruptly.
    const fastReturnCount = this.outgoing.length - OUTGOING_NORMAL_RETURN_COUNT;
    for (let i = this.outgoing.length - 1; i >= 0; i--) {
      const o = this.outgoing[i];
      const p = this.cellPosition(o.cell);
      const baseY = p.y + field(o.cell.row, o.cell.lane);
      o.group.rotation.y = returnStep(
        o.group.rotation.y,
        dt,
        !this.motion.detailTransition,
      );
      if (o.returnY !== null) {
        o.lift.value = o.returnY - baseY;
        o.lift.velocity = 0;
        if (o.group.rotation.y === 0) o.returnY = null;
      } else {
        const rate = this.motion.detailTransition
          ? i < fastReturnCount
            ? OUTGOING_CATCH_UP_RATE
            : 4.5
          : 35;
        damp(o.lift, 0, rate, dt);
      }
      o.group.position.set(
        p.x - trackX + this.currentRearrangeShiftX(o.cell.row),
        baseY +
          o.lift.value +
          OVERVIEW_VISUAL_LIFT *
            THREE.MathUtils.smoothstep(o.lift.value, 0, OVERVIEW_LIFT) +
          hoverLift(o.cell),
        p.z + entryZ + this.rail.value,
      );
      const quality = ease(o.lift.value / OVERVIEW_LIFT);
      const directLight = this.slotUnderlights.directFor(o.cell);
      this.appearance.apply(
        o.group,
        this.appearanceInSlot(o.lift.value, directLight),
      );
      this.appearance.setClarity(o.group, 0);
      this.setGroupSlotLight(
        o.group,
        directLight,
        this.slotUnderlights.reflectionFor(o.cell),
        this.slotUnderlights.lateralFor(o.cell),
        this.slotUnderlights.topRailFor(o.cell),
      );
      const { row, lane } = o.cell;
      o.group.rotation.x =
        (field(row + 0.5, lane) - field(row - 0.5, lane)) *
        0.024 *
        (1 - quality);
      if (
        Math.abs(o.lift.value) < OUTGOING_FINISH_LIFT &&
        Math.abs(o.group.rotation.y) < 0.001
      ) {
        this.outgoing.splice(i, 1);
        this.releaseOutgoingGroup(o.group);
      }
    }
    if (this.pendingPulse && !this.targetDetail && this.targetReveal) {
      const selectedY = selectedBase + this.lift.value;
      const oldCardsLower = this.outgoing.every(
        (old) =>
          old.cell.lane !== selectedLane ||
          Math.abs(old.cell.row - selectedRow) > 4 ||
          old.group.position.y + 0.015 < selectedY,
      );
      // The new file causes the wave: finish most of its rise and let nearby
      // outgoing files get below it before starting the outward pulse.
      if (
        this.lift.value >= OVERVIEW_LIFT * 0.87 &&
        this.returnY === null &&
        oldCardsLower
      ) {
        if (this.motion.selectionWave) this.emitPulse(this.pendingPulse);
        this.pendingPulse = null;
      }
    }
    const selectedShiftX = this.currentRearrangeShiftX(selectedRow);
    this.model.position.set(
      chosen.x - trackX + selectedShiftX,
      chosen.y +
        field(selectedRow, selectedLane) +
        this.lift.value +
        selectedVisualLift +
        hoverLift(this.selectedCell),
      chosen.z + entryZ + this.rail.value,
    );
    // Extraction only changes elevation. Reframing belongs to the camera.
    this.model.rotation.set(
      (field(selectedRow + 0.5, selectedLane) -
        field(selectedRow - 0.5, selectedLane)) *
        0.024 *
        (1 - ease(this.lift.value / OVERVIEW_LIFT)),
      this.rotation,
      0,
    );
    this.updateCoverDissolve(dt, !this.motion.surfaceTransitions || document.hidden);
    if (this.detailStickerGroup) {
      const showSticker =
        this.loaded &&
        this.reveal > 0.5 &&
        (this.targetDetail > 0 || this.lift.value > 0.12);
      if (!showSticker) {
        this.detailStickerGroup.visible = false;
      } else {
        this.model.updateMatrixWorld();
        this.detailStickerGroup.visible = true;
        this.detailStickerGroup.position
          .set(STICKER_LOCAL_X, STICKER_LOCAL_Y, this.glassFrontZ + STICKER_PLATE_LIFT)
          .applyMatrix4(this.model.matrixWorld);
        this.detailStickerGroup.quaternion.copy(this.model.quaternion);
        this.detailStickerGroup.rotateZ(STICKER_TILT_Z);
        this.applyStickerPeel(this.detailStickerPeelScratch);
        this.detailStickerShadowPeel.value.set(
          this.detailStickerPeelScratch[0],
          this.detailStickerPeelScratch[1],
          this.detailStickerPeelScratch[2],
          this.detailStickerPeelScratch[3],
        );
        const slotLight = THREE.MathUtils.clamp(
          selectedDirectLight * this.overviewSlotLightGain.value,
          0,
          1,
        );
        const stickerLight = THREE.MathUtils.clamp(
          Math.max(detail, slotLight),
          0,
          1,
        );
        const liftAlpha =
          this.targetDetail > 0 || detail > 0.05
            ? 1
            : THREE.MathUtils.smoothstep(
                this.lift.value,
                0.12,
                OVERVIEW_LIFT * 0.72,
              );
        if (this.detailStickerFrontMat) {
          this.detailStickerFrontMat.color
            .copy(HOVER_STICKER_SHADED_COLOR)
            .lerp(HOVER_STICKER_LIT_COLOR, stickerLight);
          this.detailStickerFrontMat.emissive
            .copy(HOVER_STICKER_SHADED_EMISSIVE)
            .lerp(HOVER_STICKER_LIT_EMISSIVE, stickerLight);
          this.detailStickerFrontMat.emissiveIntensity = THREE.MathUtils.lerp(
            0.1,
            0.46,
            stickerLight,
          );
          this.detailStickerFrontMat.opacity = liftAlpha;
        }
        if (this.detailStickerBackMat) {
          this.detailStickerBackMat.emissiveIntensity = THREE.MathUtils.lerp(
            0.1,
            0.48,
            stickerLight,
          );
          this.detailStickerBackMat.opacity = liftAlpha;
        }
        if (this.detailStickerShadowMat) {
          let peelMax = 0;
          for (let corner = 0; corner < this.detailStickerPeelScratch.length; corner++) {
            peelMax = Math.max(peelMax, this.detailStickerPeelScratch[corner]);
          }
          const shadowOpacity = THREE.MathUtils.lerp(
            0.82,
            1.0,
            THREE.MathUtils.clamp((peelMax - 0.1) / 0.68, 0, 1),
          );
          this.detailStickerShadowMat.opacity =
            shadowOpacity *
            liftAlpha *
            THREE.MathUtils.lerp(0.55, 1, stickerLight);
        }
      }
    }
    if (this.detailCoverGroup) {
      const coverMatchesSlot =
        this.rearrange && !this.rearrange.swapped
          ? !this.rearrange.badgeCleared && this.detailCoverBoundIndex >= 0
          : this.detailCoverBoundIndex === this.selectedIndex;
      const showCover =
        this.loaded &&
        this.reveal > 0.5 &&
        (this.targetDetail > 0 || this.lift.value > 0.12) &&
        coverMatchesSlot;
      if (!showCover) {
        this.detailCoverGroup.visible = false;
      } else {
        this.model.updateMatrixWorld();
        this.detailCoverGroup.visible = true;
        this.detailCoverGroup.position
          .set(COVER_LOCAL_X, COVER_LOCAL_Y, this.glassFrontZ + STICKER_PLATE_LIFT)
          .applyMatrix4(this.model.matrixWorld);
        this.detailCoverGroup.quaternion.copy(this.model.quaternion);

        if (
          this.targetDetail > 0 &&
          !this.usePortraitDetailSheet() &&
          (this.detailDrawerOpen || this.detailCoverDissolveMode !== "visible") &&
          !this.detailPulloutLayout
        ) {
          this.redrawDetailUnderlayCard();
        }

        const slotLight = THREE.MathUtils.clamp(
          selectedDirectLight * this.overviewSlotLightGain.value,
          0,
          1,
        );
        const coverLight = THREE.MathUtils.clamp(
          Math.max(detail, slotLight),
          0,
          1,
        );
        const liftAlpha =
          this.targetDetail > 0 || detail > 0.05
            ? 1
            : THREE.MathUtils.smoothstep(
                this.lift.value,
                0.12,
                OVERVIEW_LIFT * 0.72,
              );
        if (this.detailCoverFrontMat) {
          this.detailCoverFrontMat.color
            .copy(HOVER_STICKER_SHADED_COLOR)
            .lerp(COVER_LIT_COLOR, coverLight);
          this.detailCoverFrontMat.emissive
            .copy(HOVER_STICKER_SHADED_EMISSIVE)
            .lerp(COVER_LIT_EMISSIVE, coverLight);
          this.detailCoverFrontMat.emissiveIntensity = THREE.MathUtils.lerp(
            0.1,
            0.48,
            coverLight,
          );
          this.detailCoverFrontMat.opacity = liftAlpha;
        }
        if (this.detailCoverBackMat) {
          this.detailCoverBackMat.emissiveIntensity = THREE.MathUtils.lerp(
            0.1,
            0.48,
            coverLight,
          );
          this.detailCoverBackMat.opacity = liftAlpha;
        }
        if (this.detailCoverShadowMat) {
          this.detailCoverShadowMat.opacity =
            0.84 * liftAlpha * THREE.MathUtils.lerp(0.55, 1, coverLight);
        }
      }
    }
    if (
      this.detailToggleGroup &&
      this.detailToggleInMesh &&
      this.detailToggleOutMesh &&
      this.detailToggleInUniforms &&
      this.detailToggleOutUniforms
    ) {
      if (this.loaded && this.targetDetail > 0 && detail >= 0.45) {
        if (
          this.detailToggleMode === "hidden" ||
          this.detailToggleMode === "hide"
        ) {
          this.detailToggleLabelOpen = this.detailDrawerOpen;
          this.detailToggleSwitchActive = false;
          this.detailToggleOutMesh.visible = false;
          this.redrawDetailToggleCanvas(
            this.detailToggleInCanvas,
            this.detailToggleInTexture,
            this.detailToggleLabelOpen,
            this.detailHoveredHotspot === "toggle-detail",
          );
          if (!this.motion.surfaceTransitions) {
            this.detailToggleMode = "visible";
            this.detailToggleVisibility = 1;
          } else {
            this.detailToggleMode = "reveal";
            this.detailToggleDuration = MIST_RETURN_DURATION_MS / 1000;
            this.detailToggleElapsed =
              this.detailToggleVisibility * this.detailToggleDuration;
          }
        }
      }

      if (this.detailToggleMode === "reveal") {
        this.detailToggleElapsed += dt;
        const raw = clamp01(
          this.detailToggleElapsed / this.detailToggleDuration,
        );
        this.detailToggleVisibility = easeMistReveal(raw);
        if (raw >= 1) {
          this.detailToggleMode = "visible";
          this.detailToggleVisibility = 1;
        }
      } else if (this.detailToggleMode === "hide") {
        this.detailToggleElapsed += dt;
        const raw = clamp01(
          this.detailToggleElapsed / this.detailToggleDuration,
        );
        this.detailToggleVisibility = 1 - easeOutQuad(raw);
        if (raw >= 1) {
          this.detailToggleMode = "hidden";
          this.detailToggleVisibility = 0;
          if (this.detailToggleLabelOpen) {
            this.detailToggleLabelOpen = false;
            this.redrawDetailToggleCanvas(
              this.detailToggleInCanvas,
              this.detailToggleInTexture,
              false,
              false,
            );
          }
        }
      }

      const showToggle =
        this.loaded && this.reveal > 0.5 && this.detailToggleMode !== "hidden";
      if (!showToggle) {
        this.detailToggleGroup.visible = false;
        this.detailToggleInMesh.visible = false;
        this.detailToggleOutMesh.visible = false;
      } else {
        this.model.updateMatrixWorld();
        this.detailToggleGroup.visible = true;
        this.detailToggleGroup.position
          .set(TOGGLE_LOCAL_X, TOGGLE_LOCAL_Y, this.glassFrontZ + 0.0025)
          .applyMatrix4(this.model.matrixWorld);
        this.detailToggleGroup.quaternion.copy(this.model.quaternion);

        const worldPerBadgePx = 3.426 / 1485;
        const applyStateMotion = (
          mesh: THREE.Mesh,
          uniforms: MistDissolveShaderUniforms,
          localT: number,
          hiding: boolean,
          isSwitch: boolean,
        ) => {
          const motionT = hiding ? easeOutQuad(localT) : easeOutCubic(localT);
          const dyMag = isSwitch ? 6.5 : hiding ? 11 : 12;
          const scaleDelta = isSwitch ? 0.028 : 0.045;
          const dyPx = hiding ? -motionT * dyMag : (1 - motionT) * dyMag;
          const scale = hiding
            ? 1 - scaleDelta * motionT
            : 1 - scaleDelta + scaleDelta * motionT;
          mesh.visible = true;
          mesh.position.set(
            0,
            -dyPx * worldPerBadgePx,
            mesh === this.detailToggleOutMesh ? -0.0003 : 0,
          );
          mesh.scale.set(scale, scale, 1);
          uniforms.uActive.value = 1;
          uniforms.uHiding.value = hiding ? 1 : 0;
          uniforms.uModeSwitch.value = isSwitch ? 1 : 0;
          uniforms.uProgress.value = localT;
        };

        if (
          this.detailToggleSwitchActive &&
          (this.detailToggleMode === "visible" ||
            this.detailToggleMode === "reveal")
        ) {
          this.detailToggleSwitchElapsed += dt;
          const outDur = (MIST_SWITCH_DURATION_MS * 0.62) / 1000;
          const inDelay = (MIST_SWITCH_DURATION_MS * 0.14) / 1000;
          const inDur =
            (MIST_SWITCH_DURATION_MS - MIST_SWITCH_DURATION_MS * 0.14) / 1000;

          if (this.detailToggleSwitchElapsed < outDur) {
            const outT = easeOutQuad(
              clamp01(this.detailToggleSwitchElapsed / outDur),
            );
            applyStateMotion(
              this.detailToggleOutMesh,
              this.detailToggleOutUniforms,
              outT,
              true,
              true,
            );
          } else {
            this.detailToggleOutMesh.visible = false;
            this.detailToggleOutUniforms.uActive.value = 0;
          }

          if (this.detailToggleSwitchElapsed <= inDelay) {
            this.detailToggleInMesh.visible = false;
            this.detailToggleInUniforms.uActive.value = 1;
            this.detailToggleInUniforms.uProgress.value = 0;
          } else {
            const inT = easeMistReveal(
              clamp01((this.detailToggleSwitchElapsed - inDelay) / inDur),
            );
            applyStateMotion(
              this.detailToggleInMesh,
              this.detailToggleInUniforms,
              inT,
              false,
              true,
            );
          }

          if (
            this.detailToggleSwitchElapsed >= inDelay + inDur &&
            this.detailToggleSwitchElapsed >= outDur
          ) {
            this.detailToggleSwitchActive = false;
            this.detailToggleOutMesh.visible = false;
            this.detailToggleOutUniforms.uActive.value = 0;
            this.detailToggleInUniforms.uActive.value = 0;
            this.detailToggleInUniforms.uProgress.value = 1;
            this.detailToggleInMesh.position.set(0, 0, 0);
            this.detailToggleInMesh.scale.set(1, 1, 1);
          }
        } else {
          this.detailToggleOutMesh.visible = false;
          this.detailToggleOutUniforms.uActive.value = 0;
          if (this.detailToggleMode === "visible") {
            this.detailToggleInMesh.visible = true;
            this.detailToggleInMesh.position.set(0, 0, 0);
            this.detailToggleInMesh.scale.set(1, 1, 1);
            this.detailToggleInUniforms.uActive.value = 0;
            this.detailToggleInUniforms.uHiding.value = 0;
            this.detailToggleInUniforms.uModeSwitch.value = 0;
            this.detailToggleInUniforms.uProgress.value = 1;
          } else if (this.detailToggleMode === "reveal") {
            const raw = clamp01(
              this.detailToggleElapsed / this.detailToggleDuration,
            );
            applyStateMotion(
              this.detailToggleInMesh,
              this.detailToggleInUniforms,
              easeMistReveal(raw),
              false,
              false,
            );
          } else if (this.detailToggleMode === "hide") {
            const raw = clamp01(
              this.detailToggleElapsed / this.detailToggleDuration,
            );
            applyStateMotion(
              this.detailToggleInMesh,
              this.detailToggleInUniforms,
              easeOutQuad(raw),
              true,
              false,
            );
          }
        }
      }
    }
    const fixedDetailBasis: FixedDetailCameraBasis | undefined = this
      .fixedDetailCameraHeld
      ? {
          index: this.selectedIndex,
          x: this.model.position.x,
          // Measure from the rendered pose with only this frame's extraction
          // and transient lifts removed. The slot field, shoulder wave, rail
          // and reveal offset are already represented in this baseline.
          y:
            this.model.position.y -
            this.lift.value -
            selectedVisualLift -
            hoverLift(this.selectedCell),
          z: this.model.position.z,
          aspect: this.container.clientWidth / this.container.clientHeight,
          height: this.container.clientHeight,
          drawer: this.usePortraitDetailSheet()
            ? Math.round(this.detailDrawer.value * 1000) / 1000
            : 0,
          portraitSheet: this.usePortraitDetailSheet(),
        }
      : undefined;
    if (
      this.fixedDetailCameraHeld &&
      this.fixedDetailCameraPose &&
      fixedDetailBasis &&
      (this.fixedDetailTargetPose === undefined ||
        this.fixedDetailCameraBasisChanged(fixedDetailBasis))
    ) {
      const nextTarget = this.solveFixedDetailCameraPose(fixedDetailBasis);
      if (nextTarget) {
        this.fixedDetailTargetPose = nextTarget;
        this.fixedDetailCameraBasis = { ...fixedDetailBasis };
      }
    }
    // The long lens keeps the case edges parallel as the selected file rises.
    const fixedPose = this.fixedDetailCameraHeld
      ? this.fixedDetailCameraPose
      : undefined;
    if (fixedPose) {
      if (!this.motion.detailTransition) {
        this.detailCameraMove.value = this.targetDetail;
        this.detailCameraMove.velocity = 0;
        this.detailCameraAimMove.value = this.targetDetail;
        this.detailCameraAimMove.velocity = 0;
      } else if (this.targetDetail) {
        const lead = THREE.MathUtils.smoothstep(
          this.lift.value,
          DETAIL_CAMERA_LEAD_START,
          DETAIL_CAMERA_LEAD_END,
        );
        damp(this.detailCameraAimMove, 1, DETAIL_CAMERA_AIM_OPEN_RATE, dt);
        snapSpring(this.detailCameraAimMove, 1);
        damp(this.detailCameraMove, lead, DETAIL_CAMERA_ORBIT_OPEN_RATE, dt);
        snapSpring(this.detailCameraMove, lead);
      } else if (this.returnY === null) {
        damp(this.detailCameraAimMove, 0, DETAIL_CAMERA_CLOSE_RATE, dt);
        snapSpring(this.detailCameraAimMove, 0);
        damp(this.detailCameraMove, 0, DETAIL_CAMERA_CLOSE_RATE, dt);
        snapSpring(this.detailCameraMove, 0);
      }
    }
    const cameraMove = fixedPose
      ? THREE.MathUtils.clamp(this.detailCameraMove.value, 0, 1)
      : 0;
    const cameraAimMove = fixedPose
      ? THREE.MathUtils.clamp(this.detailCameraAimMove.value, 0, 1)
      : 0;
    if (fixedPose) {
      this.applyFixedDetailCameraMove(cameraMove, cameraAimMove);
      this.cameraInitialized = true;
    } else {
      // A direct detail URL has no overview frame yet. Seed and capture the
      // ordinary overview pose here rather than duplicating its construction.
      const span = 6.3;
      const distance = 55;
      const cameraAim = new THREE.Vector3(-0.62, -0.13, 0.43);
      const viewDirection = new THREE.Vector3(
        -Math.sin(OVERVIEW_AZIMUTH) * Math.cos(OVERVIEW_ELEVATION),
        Math.sin(OVERVIEW_ELEVATION),
        Math.cos(OVERVIEW_AZIMUTH) * Math.cos(OVERVIEW_ELEVATION),
      ).normalize();
      const framing = archiveFraming(
        this.container.clientWidth,
        this.container.clientHeight,
        span,
      );
      const right = new THREE.Vector3()
        .crossVectors(new THREE.Vector3(0, 1, 0), viewDirection)
        .normalize();
      const up = new THREE.Vector3()
        .crossVectors(viewDirection, right)
        .normalize();
      const width = this.container.clientWidth,
        height = this.container.clientHeight;
      const pixelScale = height / framing.span;
      if (framing.portrait) {
        // Keep the preview camera independent of the live lift, wave and rail.
        // Following model.position here would visually cancel those motions.
        const previewAim = new THREE.Vector3(
          0,
          -4.6 + settlingWave(0, 26.56) + OVERVIEW_LIFT + 1.85,
          SELECTED_ROW_ANCHOR_Z,
        );
        previewAim.addScaledVector(
          up,
          ((framing.previewY - 0.5) * height) / pixelScale,
        );
        cameraAim.copy(previewAim);
      } else {
        cameraAim.addScaledVector(
          right,
          -Math.min((0.024 * width) / pixelScale, 0.48),
        );
        cameraAim.addScaledVector(up, 0.037 * framing.span);
      }
      const cameraPosition = cameraAim
        .clone()
        .addScaledVector(viewDirection, distance);
      if (this.motion.pointerParallax) {
        cameraPosition.x += this.pointer.x * 0.12;
        cameraPosition.y -= this.pointer.y * 0.12;
      }
      const cameraTransition =
        this.targetDetail || this.detail > 0.01
          ? this.motion.detailTransition
          : this.motion.selectionTransition;
      const cameraBlend =
        !this.cameraInitialized || this.fixedDetailCameraHeld
          ? 1
          : cameraTransition
            ? 1 - Math.exp(-dt * 5)
            : 1;
      this.camera.position.lerp(cameraPosition, cameraBlend);
      if (this.camera.position.distanceToSquared(cameraPosition) < 1e-6) {
        this.camera.position.copy(cameraPosition);
      }
      this.cameraAim.lerp(cameraAim, cameraBlend);
      if (this.cameraAim.distanceToSquared(cameraAim) < 1e-6) {
        this.cameraAim.copy(cameraAim);
      }
      this.camera.lookAt(this.cameraAim);
      this.camera.rotateZ(LIGHT_OVERVIEW_ROLL);
      const targetFov = THREE.MathUtils.radToDeg(
        2 * Math.atan(framing.span / (2 * distance)),
      );
      this.camera.fov = THREE.MathUtils.lerp(
        this.camera.fov,
        targetFov,
        cameraBlend,
      );
      if (Math.abs(this.camera.fov - targetFov) < 1e-4) {
        this.camera.fov = targetFov;
      }
      this.cameraInitialized = true;
    }
    const fog = this.scene.fog as THREE.Fog;
    // The camera position is damped after its target distance changes. Anchor
    // fog to the rendered camera, or entry puts the array behind the far plane
    // until the camera catches up (a brief white wash that exit never showed).
    const renderedDistance = this.camera.position.distanceTo(this.cameraAim);
    fog.near = renderedDistance + 3;
    fog.far = renderedDistance + 25;
    fog.color.copy(OVERVIEW_MIST);
    (this.scene.background as THREE.Color).copy(OVERVIEW_MIST);
    // Unified studio rig across overview and detail: soft warm key (with real
    // soft shadows) + sky/bounce hemisphere + front-right fill + warm slot strip.
    this.scene.environmentIntensity = 0.18;
    this.studioSkyLight.intensity = 0.22;
    this.fillLight.color.copy(LIGHT_OVERVIEW_FILL_COLOR);
    this.fillLight.intensity = 0.07;
    this.fillLight.position.copy(LIGHT_OVERVIEW_FILL_POSITION);
    this.overviewTrackOffset.value.set(trackX, this.rail.value + entryZ);
    const bar = this.slotUnderlights.barPosition;
    const stripX = (bar.lane - 2) * COLUMN_SPACING - trackX;
    const stripZ =
      (bar.row - 15.5) * ROW_SPACING +
      entryZ +
      this.rail.value +
      OVERVIEW_RECT_LIGHT_Z_OFFSET;
    const stripGain =
      this.slotUnderlights.barIntensity * this.overviewSlotLightGain.value;
    this.overviewAreaLight.position.set(stripX, OVERVIEW_RECT_LIGHT_Y, stripZ);
    this.overviewAreaLight.intensity =
      OVERVIEW_RECT_LIGHT_INTENSITY * stripGain * (1 - detail);
    const extractedFromSlot = THREE.MathUtils.smoothstep(
      this.lift.value,
      OVERVIEW_LIFT + 0.15,
      OVERVIEW_LIFT + 1.85,
    );
    this.overviewSelectedSlotProximity.value =
      1 - Math.max(extractedFromSlot, detail);
    this.overviewLightStrip.position.set(stripX, -4.52, stripZ);
    this.overviewLightStripMaterial.opacity = Math.min(1, 0.95 * stripGain);
    this.overviewLightStrip.visible = stripGain > 0.005;
    this.light.color.copy(LIGHT_OVERVIEW_KEY_COLOR);
    this.light.castShadow = true;
    this.light.shadow.radius = 4;
    this.light.angle = 0.56;
    this.light.penumbra = 0.96;
    this.light.decay = 1.62;
    this.light.position.copy(LIGHT_OVERVIEW_KEY_POSITION);
    this.light.target.position.copy(LIGHT_OVERVIEW_KEY_TARGET);
    this.light.intensity = 205;
    this.overviewBottomLight.value = 1;

    if (this.fixedDetailCameraHeld && this.fixedDetailCameraPose) {
      this.applyFixedDetailProjection(cameraMove);
    } else {
      this.camera.updateProjectionMatrix();
      // Keep the light-overview calibration in the projection matrix so camera
      // picking, coverage and WebGL rendering share one optical transform.
      this.camera.projectionMatrix.elements[0] *=
        LIGHT_OVERVIEW_HORIZONTAL_SCALE;
      this.camera.projectionMatrix.elements[5] *= LIGHT_OVERVIEW_VERTICAL_SCALE;
      this.camera.projectionMatrixInverse
        .copy(this.camera.projectionMatrix)
        .invert();
      this.camera.updateMatrixWorld();
      this.overviewCameraReady = true;
      if (this.fixedDetailCameraHeld && !this.fixedDetailCameraPose) {
        this.captureFixedDetailCameraEntry();
      }
    }
    // Build and compact the instance set only after the actual damped camera
    // is final for this frame. Picking uses the same packed index-to-cell map.
    this.cells = this.visibility.update(
      this.camera,
      fog.far,
      trackX,
      entryZ + this.rail.value,
      Boolean(this.rearrange || this.rearrangeRelease),
    );
    this.hiddenCellKeys.clear();
    for (const o of this.outgoing) this.hiddenCellKeys.add(cellKey(o.cell));
    this.hiddenCellKeys.add(cellKey(this.selectedCell));
    this.drawnCells.length = 0;
    this.hoverBadgeInstance.value = -1;
    this.drawCoverage.update(this.camera, fog.far + 1.5);
    this.shadowCoverage?.begin();
    const primaryInstance = this.instances[0];
    if (primaryInstance) {
      this.matrixUpdates ??= new InstanceUpdates(
        primaryInstance.instanceMatrix,
      );
    }
    if (this.slotLightAttribute) {
      this.slotLightUpdates ??= new InstanceUpdates(this.slotLightAttribute);
    }
    if (this.neighborLightAttribute) {
      this.neighborLightUpdates ??= new InstanceUpdates(
        this.neighborLightAttribute,
      );
    }
    if (this.lateralLightAttribute) {
      this.lateralLightUpdates ??= new InstanceUpdates(
        this.lateralLightAttribute,
      );
    }
    if (this.topRailLightAttribute) {
      this.topRailLightUpdates ??= new InstanceUpdates(
        this.topRailLightAttribute,
      );
    }
    let hoverStickerFound = false;
    const useRearrangeOffsets = Boolean(this.rearrange || this.rearrangeRelease);
    if (useRearrangeOffsets) this.rearrangeRowOffsets.clear();
    for (const cell of this.cells) {
      const { row, lane } = cell;
      if (this.hiddenCellKeys.has(cellKey(cell))) continue;
      let shiftX = 0;
      if (useRearrangeOffsets) {
        let cached = this.rearrangeRowOffsets.get(row);
        if (cached === undefined) {
          cached = this.currentRearrangeShiftX(row);
          this.rearrangeRowOffsets.set(row, cached);
        }
        shiftX = cached;
      }
      const x = (lane - 2) * COLUMN_SPACING - trackX + shiftX;
      const y = -4.6 + field(row, lane) + hoverLift(cell);
      const z = (row - 15.5) * ROW_SPACING + entryZ + this.rail.value;
      if (!this.visibility.intersects(x, y, z)) continue;

      const slope = field(row + 0.5, lane) - field(row - 0.5, lane);
      this.dummy.position.set(x, y, z);
      this.dummy.rotation.set(slope * 0.024, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.shadowCoverage?.add(this.dummy.matrix);
      if (!this.drawCoverage.contains(x, y, z)) continue;
      const i = this.drawnCells.length;
      if (primaryInstance) this.ensureInstanceCapacity(i + 1);
      this.drawnCells.push(cell);
      if (this.hoverCell && sameCell(cell, this.hoverCell)) {
        this.hoverBadgeInstance.value = i;
        this.drawHoverBadge(
          fileAtCell(cell, this.coordinateOrigin.row, this.data),
        );
      }
      if (this.hoverStickerCell && sameCell(cell, this.hoverStickerCell)) {
        hoverStickerFound = true;
        this.hoverStickerMatrix.copy(this.dummy.matrix);
      }
      this.slotLightUpdates?.scalar(i, this.slotUnderlights.directFor(cell));
      this.neighborLightUpdates?.scalar(
        i,
        this.slotUnderlights.reflectionFor(cell),
      );
      this.lateralLightUpdates?.scalar(
        i,
        this.slotUnderlights.lateralFor(cell),
      );
      this.topRailLightUpdates?.scalar(
        i,
        this.slotUnderlights.topRailFor(cell),
      );
      this.matrixUpdates?.set(i * 16, this.dummy.matrix.elements);
    }
    const countChanged = primaryInstance
      ? primaryInstance.count !== this.drawnCells.length
      : false;
    const visibleMatricesChanged = this.matrixUpdates?.commit() ?? false;
    const shadowMatricesChanged = this.shadowCoverage?.commit() ?? false;
    const slotLightsChanged = this.slotLightUpdates?.commit() ?? false;
    const neighborLightsChanged = this.neighborLightUpdates?.commit() ?? false;
    const lateralLightsChanged = this.lateralLightUpdates?.commit() ?? false;
    const topRailLightsChanged = this.topRailLightUpdates?.commit() ?? false;
    const geometryChanged = visibleMatricesChanged || shadowMatricesChanged;
    const matricesChanged =
      geometryChanged ||
      slotLightsChanged ||
      neighborLightsChanged ||
      lateralLightsChanged ||
      topRailLightsChanged;
    for (const inst of this.instances) {
      inst.count = this.drawnCells.length;
    }
    if (
      this.hoverStickerGroup &&
      this.hoverStickerFrontMat &&
      this.hoverStickerShadowMat
    ) {
      if (this.hoverStickerCell && hoverStickerFound) {
        const hoverFile = fileAtCell(
          this.hoverStickerCell,
          this.coordinateOrigin.row,
          this.data,
        );
        this.bindHoverStickerTexture(hoverFile);
        const direct = THREE.MathUtils.clamp(
          this.slotUnderlights.directFor(this.hoverStickerCell) *
            this.overviewSlotLightGain.value,
          0,
          1,
        );
        const liftBlend = THREE.MathUtils.smoothstep(
          hoverLift(this.hoverStickerCell),
          0.03,
          HOVER_PREVIEW_LIFT * 0.75,
        );
        this.hoverStickerMatrix.decompose(
          this.hoverStickerPos,
          this.hoverStickerQuat,
          this.hoverStickerScale,
        );
        this.hoverStickerGroup.position
          .set(STICKER_LOCAL_X, STICKER_LOCAL_Y, this.glassFrontZ + STICKER_PLATE_LIFT)
          .applyMatrix4(this.hoverStickerMatrix);
        this.hoverStickerGroup.quaternion.copy(this.hoverStickerQuat);
        this.hoverStickerGroup.rotateZ(STICKER_TILT_Z);
        this.hoverStickerFrontMat.color
          .copy(HOVER_STICKER_SHADED_COLOR)
          .lerp(HOVER_STICKER_LIT_COLOR, direct);
        this.hoverStickerFrontMat.emissive
          .copy(HOVER_STICKER_SHADED_EMISSIVE)
          .lerp(HOVER_STICKER_LIT_EMISSIVE, direct);
        this.hoverStickerFrontMat.emissiveIntensity = THREE.MathUtils.lerp(
          0.1,
          0.5,
          direct,
        );
        this.hoverStickerFrontMat.opacity = liftBlend;
        this.hoverStickerShadowMat.opacity =
          0.52 * liftBlend * THREE.MathUtils.lerp(0.55, 1, direct);
        this.hoverStickerGroup.visible = liftBlend > 0.01;
      } else {
        this.hoverStickerGroup.visible = false;
      }
    }
    // Picking uses only the first instanced surface. The other batches disable
    // renderer culling and do not need an O(n) bound recomputation each frame.
    if (
      primaryInstance &&
      (geometryChanged || countChanged || !primaryInstance.boundingSphere)
    ) {
      primaryInstance.computeBoundingSphere();
    }
    let neighborTop = -Infinity;
    const lane = selectedLane,
      row = selectedRow;
    for (let r = row - 5; r <= row + 5; r++) {
      if (r !== row)
        neighborTop = Math.max(neighborTop, -4.6 + field(r, lane) + 3.76);
    }
    for (const o of this.outgoing) {
      if (o.cell.lane === lane && Math.abs(o.cell.row - row) <= 5) {
        neighborTop = Math.max(neighborTop, o.group.position.y + 3.76);
      }
    }
    this.clearance = this.model.position.y - selectedVisualLift - neighborTop;
    const detailSettled =
      Boolean(this.targetDetail) && detail > 0.9 && this.pulseGain < 0.01;
    const wasInspectable = this.canInspect;
    this.canInspect = detailSettled && this.clearance > 0.3;
    // 入场过渡期间的指针样本同样会被跳过；可检视的那一刻补算一次。
    if (this.canInspect && !wasInspectable && this.targetDetail > 0) {
      this.detailHoverRefreshPending = true;
    }
    // 旋转收敛后补算一次悬停：手势结束到落定之间的指针样本不会再被吞掉。
    if (
      this.detailHoverRefreshPending &&
      this.canInspect &&
      !this.dragging &&
      Math.abs(this.rotation - this.targetRotation) <= 0.004
    ) {
      this.detailHoverRefreshPending = false;
      this.refreshDetailHover();
    }
    const fixedDetailRaised =
      detailSettled &&
      this.fixedDetailLiftTarget !== undefined &&
      this.lift.value >= this.fixedDetailLiftTarget - 0.04;
    const inspectionReady = fixedDetailRaised && this.canInspect;
    let inspectionState = "preview";
    if (this.returnY !== null) inspectionState = "aligning";
    else if (inspectionReady) inspectionState = "ready";
    else if (fixedDetailRaised) inspectionState = "raised";
    else if (this.targetDetail) inspectionState = "lifting";
    if (inspectionState !== this.lastInspectionState) {
      this.lastInspectionState = inspectionState;
      this.container.dataset.inspection = inspectionState;
    }
    if (
      this.fixedDetailCameraHeld &&
      !this.targetDetail &&
      detail < 0.01 &&
      this.returnY === null &&
      this.detailCameraMove.value < 0.001 &&
      Math.abs(this.detailCameraMove.velocity) < 0.002 &&
      this.detailCameraAimMove.value < 0.001 &&
      Math.abs(this.detailCameraAimMove.velocity) < 0.002 &&
      Math.abs(this.lift.value - OVERVIEW_LIFT) < 0.02
    ) {
      this.fixedDetailCameraHeld = false;
      this.fixedDetailCameraPose = undefined;
      this.fixedDetailTargetPose = undefined;
      this.fixedDetailLiftTarget = undefined;
      this.fixedDetailCameraBasis = undefined;
      this.detailCameraMove.value = 0;
      this.detailCameraMove.velocity = 0;
      this.detailCameraAimMove.value = 0;
      this.detailCameraAimMove.velocity = 0;
    }
    const bokehUniforms = this.bokeh.uniforms as Record<
      string,
      { value: number }
    >;
    if (fixedPose) {
      bokehUniforms.focus.value = THREE.MathUtils.lerp(
        fixedPose.focusDepth,
        this.fixedDetailTargetPose?.focusDepth ?? fixedPose.focusDepth,
        cameraMove,
      );
    } else {
      const focalPoint = this.focalPointScratch
        .copy(this.model.position)
        .setY(this.model.position.y + LIGHT_OVERVIEW_FOCUS_HEIGHT)
        .applyMatrix4(this.camera.matrixWorldInverse);
      bokehUniforms.focus.value = -focalPoint.z;
    }
    this.lastRenderedFocusDepth = bokehUniforms.focus.value;
    const nextBokehEnabled = this.shouldEnableBokeh();
    if (this.bokeh.enabled !== nextBokehEnabled) {
      this.bokeh.enabled = nextBokehEnabled;
      this.container.dataset.renderQuality = JSON.stringify({
        ...this.readRenderMetrics(),
        depthOfField: nextBokehEnabled ? this.quality.depthOfField : 0,
      });
      this.renderState.invalidate();
    }
    bokehUniforms.aperture.value =
      ((OVERVIEW_APERTURE - LIGHT_OVERVIEW_APERTURE_DELTA) *
        this.quality.depthOfField) /
      100;
    const transmission = this.transmissionScale;
    if (this.renderer.transmissionResolutionScale !== transmission) {
      this.renderer.transmissionResolutionScale = transmission;
      this.container.dataset.renderQuality = JSON.stringify({
        ...this.readRenderMetrics(),
        transmission,
      });
      this.renderState.invalidate();
    }
    const renderResult = executeSceneRenderPass({
      scene: this.scene,
      camera: this.camera,
      renderer: this.renderer,
      composer: this.composer,
      superPerformance: this.superPerformance,
      fog,
      studioSkyLight: this.studioSkyLight,
      overviewTrackOffset: this.overviewTrackOffset,
      overviewSlotLightGain: this.overviewSlotLightGain,
      overviewSelectedSlotProximity: this.overviewSelectedSlotProximity,
      overviewAreaLight: this.overviewAreaLight,
      overviewSlotLightsUniform: this.overviewSlotLightsUniform,
      overviewBadgeUniform: this.overviewBadgeUniform,
      overviewBadgeHeightFraction: this.overviewBadgeHeightFraction,
      overviewBadgeHeadingEdge: this.overviewBadgeHeadingEdge,
      hoverBadgeInstance: this.hoverBadgeInstance,
      hoverBadgeUniform: this.hoverBadgeUniform,
      light: this.light,
      fillLight: this.fillLight,
      bokehEnabled: this.bokeh.enabled,
      bokehFocus: bokehUniforms.focus.value,
      bokehAperture: bokehUniforms.aperture.value,
      introElapsed: this.intro?.elapsed ?? -1,
      rearrangeElapsed: this.rearrange?.elapsed ?? -1,
      rearrangeReleaseAge: this.rearrangeRelease?.age ?? -1,
      slotLightAttribute: this.slotLightAttribute,
      neighborLightAttribute: this.neighborLightAttribute,
      lateralLightAttribute: this.lateralLightAttribute,
      topRailLightAttribute: this.topRailLightAttribute,
      renderState: this.renderState,
      shadowState: this.shadowState,
      shadowStale: this.shadowStale,
      shadowTick: this.shadowTick,
      matricesChanged,
      throttleShadow:
        idle ||
        this.holdingArchive ||
        this.archiveMomentum !== null ||
        this.outgoing.length > 0,
    });
    this.shadowStale = renderResult.shadowStale;
    this.shadowTick = renderResult.shadowTick;
    if (!renderResult.rendered) {
      this.reusedFrames++;
      this.consecutiveReusedFrames++;
      return;
    }
    this.consecutiveReusedFrames = 0;
    this.renderedFrames++;
  }
  /** 0 while the array is driven by input, approaches 1 once it only breathes. */
  get idleAmount() {
    return this.idleGain;
  }
  /** True while the array is in its settled breathing state. */
  get isIdle() {
    return this.idleNow;
  }
  /** True once consecutive frames reuse exact state with zero WebGL draws, or while WebGL context is lost. */
  get isSettled() {
    if (
      !this.contextLost &&
      this.detailTextSelecting &&
      this.detailTextAutoScrollSpeed !== 0
    ) {
      return false;
    }
    return (
      this.contextLost ||
      (this.consecutiveReusedFrames >= 2 && !this.renderState.isDirty)
    );
  }
  /** Cheap wake signal for the frame governor and the idle settle timer. */
  wake() {
    this.lastInteraction = this.clock;
    this.consecutiveReusedFrames = 0;
  }
  private setContextLostNotice(visible: boolean) {
    if (!visible) {
      this.contextLostNotice?.remove();
      this.contextLostNotice = null;
      return;
    }
    if (this.contextLostNotice || typeof document === "undefined") return;
    const notice = document.createElement("div");
    notice.className = "webgl-context-notice";
    notice.setAttribute("role", "alert");
    const text = document.createElement("p");
    text.textContent = "图形上下文已中断，正在尝试恢复；如画面未恢复，请刷新页面。";
    const action = document.createElement("button");
    action.type = "button";
    action.textContent = "刷新页面 →";
    action.addEventListener("click", () => location.reload());
    notice.append(text, action);
    this.container.appendChild(notice);
    this.contextLostNotice = notice;
  }
  get detailVisibility() {
    return ease((this.detail - 0.25) / 0.55);
  }
  getStats() {
    this.model.updateMatrixWorld(true);
    const activeSlotLights = this.slotUnderlights.activeLights();
    const project = (x: number, y: number, z: number) => {
      const p = this.model
        .localToWorld(new THREE.Vector3(x, y, z))
        .project(this.camera);
      return [
        Math.round(((p.x + 1) * this.container.clientWidth) / 2),
        Math.round(((1 - p.y) * this.container.clientHeight) / 2),
      ];
    };
    const { min, max } = this.modelBounds;
    const detailCassetteBottom = this.targetDetail && !this.modelBounds.isEmpty()
      ? Math.max(
          project(min.x, min.y, min.z)[1],
          project(min.x, min.y, max.z)[1],
          project(max.x, min.y, min.z)[1],
          project(max.x, min.y, max.z)[1],
        )
      : null;
    return {
      cardPlaneZ: this.cardPlaneZ,
      topLeft: project(-2.5, 3.7, 0),
      topRight: project(2.5, 3.7, 0),
      detailCassetteBottom,
      labelTopLeft: project(-1.855, 3.27, 0.255),
      labelBottomLeft: project(-1.855, 2.81, 0.255),
      stickerCenter: project(
        STICKER_LOCAL_X,
        STICKER_LOCAL_Y,
        this.glassFrontZ + STICKER_PLATE_LIFT,
      ),
      modelPosition: this.model.position
        .toArray()
        .map((v) => Math.round(v * 10000) / 10000),
      cameraPosition: this.camera.position
        .toArray()
        .map((v) => Math.round(v * 10000) / 10000),
      fieldOfView: this.camera.fov,
      loaded: this.loaded,
      contextLost: this.contextLost,
      drawCalls: this.renderer.info.render.calls,
      renderedFrames: this.renderedFrames,
      reusedFrames: this.reusedFrames,
      superPerformance: this.superPerformance,
      triangles: this.renderer.info.render.triangles,
      archiveCount: this.drawnCells.length,
      archiveCandidates: this.cells.length,
      archiveCulled: this.cells.length - this.drawnCells.length,
      archiveCapacity: this.instanceCapacity,
      returningFiles: this.outgoing.length,
      selectionPhase: this.pendingPulse
        ? "lifting"
        : this.pulses.length || this.frozenPulses.length
          ? "wave"
          : "settled",
      pendingPulse: this.pendingPulse ? { ...this.pendingPulse } : null,
      pulses: this.pulses.map((pulse) => ({ ...pulse })),
      frozenPulses: this.frozenPulses.map((pulse) => ({ ...pulse })),
      selectedSlot: this.selectedSlot,
      selectedLane: this.data.fileLocation(this.selectedIndex).lane,
      selectedCell: { ...this.selectedCell },
      hoverCell: this.hoverCell ? { ...this.hoverCell } : null,
      hoverLifts: Object.fromEntries(this.hoverLifts),
      dragTrack: this.dragTrack ? { ...this.dragTrack } : null,
      archiveMomentum: this.archiveMomentum
        ? {
            phase: this.archiveMomentum.motion.phase,
            value: this.archiveMomentum.motion.value,
            velocity: this.archiveMomentum.motion.velocity,
          }
        : null,
      holdingArchive: this.holdingArchive,
      dragProjection: this.dragProjection(),
      dragMapping: this.archiveDrag.active ? "free" : null,
      coordinateOrigin: { ...this.coordinateOrigin },
      poolBounds: {
        minLane: Math.min(...this.cells.map((c) => c.lane)),
        maxLane: Math.max(...this.cells.map((c) => c.lane)),
        minRow: Math.min(...this.cells.map((c) => c.row)),
        maxRow: Math.max(...this.cells.map((c) => c.row)),
      },
      laneFocus: this.laneFocus.value,
      columnCamera: this.columnCamera.value,
      rotation: this.rotation,
      clearance: this.clearance,
      canInspect: this.canInspect,
      detailCardOpen: this.detailDrawerOpen,
      detailDrawer: Math.round(this.detailDrawer.value * 1000) / 1000,
      detailHover: this.detailHoveredHotspot,
      detailSelection: (() => {
        const selectedText = this.getSelectedDetailText();
        return {
          active: selectedText.length > 0,
          length: selectedText.length,
        };
      })(),
      detailToggle: {
        state: this.detailToggleMode,
        visibility: Math.round(this.detailToggleVisibility * 1000) / 1000,
        switching: this.detailToggleSwitchActive,
      },
      coverDissolve: {
        state: this.detailCoverDissolveMode,
        visibility:
          Math.round((1 - easeOutQuad(this.detailCoverDissolveProgress.value)) * 1000) /
          1000,
      },
      returnPhase: this.returnY !== null ? "aligning" : "lowering",
      extraction: Math.round(this.lift.value * 1000) / 1000,
      appearance:
        Math.round(ease(this.lift.value / OVERVIEW_LIFT) * 1000) / 1000,
      cameraDetail: Math.round(this.detail * 1000) / 1000,
      idleGain: this.idleGain,
      cameraDistance: this.camera.position.distanceTo(this.cameraAim),
      cameraNear: this.camera.near,
      cameraFar: this.camera.far,
      fogNear: (this.scene.fog as THREE.Fog).near,
      fogFar: (this.scene.fog as THREE.Fog).far,
      overviewSlotLights: {
        activeGain: this.overviewSlotLightGain.value,
        baseline: "constant" as const,
        maximum: MAX_OVERVIEW_SLOT_LIGHTS,
        bar: { ...this.slotUnderlights.barPosition },
        selected: {
          cell: { ...this.selectedCell },
          intensity: this.slotUnderlights.selectedIntensity,
        },
        active: activeSlotLights.map((light) => ({
          cell: light.cell,
          intensity: light.intensity,
          position: [
            (light.cell.lane - 2) * COLUMN_SPACING -
              this.overviewTrackOffset.value.x,
            OVERVIEW_RECT_LIGHT_Y,
            (light.cell.row - 15.5) * ROW_SPACING +
              this.overviewTrackOffset.value.y,
          ],
        })),
        sameLane: Array.from({ length: 7 }, (_, index) => {
          const offset = index - 3;
          const cell = {
            lane: this.selectedCell.lane,
            row: this.selectedCell.row + offset,
          };
          return {
            offset,
            direct:
              Math.round(this.slotUnderlights.directFor(cell) * 10000) / 10000,
            reflection:
              Math.round(this.slotUnderlights.reflectionFor(cell) * 10000) /
              10000,
          };
        }),
        lateralNeighbors: Array.from({ length: 10 }, (_, index) => {
          const laneOffset = index % 2 === 0 ? -1 : 1;
          const rowOffset = Math.floor(index / 2) - 2;
          const cell = {
            lane: this.selectedCell.lane + laneOffset,
            row: this.selectedCell.row + rowOffset,
          };
          return {
            laneOffset,
            rowOffset,
            reflection:
              Math.round(this.slotUnderlights.reflectionFor(cell) * 10000) /
              10000,
            lateral:
              Math.round(this.slotUnderlights.lateralFor(cell) * 10000) / 10000,
            topRail:
              Math.round(this.slotUnderlights.topRailFor(cell) * 10000) / 10000,
          };
        }),
      },
      overviewAreaLight: {
        slot: this.selectedSlot,
        selectedCell: { ...this.selectedCell },
        selectedIntensity: this.slotUnderlights.selectedIntensity,
        position: this.overviewAreaLight.position
          .toArray()
          .map((value) => Math.round(value * 10000) / 10000),
        intensity: Math.round(this.overviewAreaLight.intensity * 10000) / 10000,
        width: this.overviewAreaLight.width,
        height: this.overviewAreaLight.height,
      },
      returningAppearance: this.outgoing.map((o) => ({
        slot: o.slot,
        clarity: o.group.children.find(
          (child) =>
            surfaceRole(child.userData.surface as string) === REVEAL_ROLE,
        )?.userData.glassClarity?.value,
        cell: { ...o.cell },
        lift: o.lift.value,
        quality: ease(o.lift.value / OVERVIEW_LIFT),
        rotation: o.group.rotation.y,
        worldY: o.group.position.y,
        phase: o.returnY !== null ? "aligning" : "lowering",
      })),
      rail: Math.round(this.rail.value * 1000) / 1000,
      intro: this.intro
        ? {
            elapsed: Math.round(this.intro.elapsed * 1000) / 1000,
            fullLiftUnlocked: this.intro.fullLiftUnlocked,
          }
        : null,
      rearrange: this.rearrange
        ? {
            elapsed: Math.round(this.rearrange.elapsed * 1000) / 1000,
            phase:
              this.rearrange.elapsed < REARRANGE_SWAP_START
                ? ("press" as const)
                : this.rearrange.elapsed <
                    REARRANGE_SWAP_START + REARRANGE_SWAP_DURATION
                  ? ("swap" as const)
                  : this.rearrange.elapsed < REARRANGE_LIGHT_START
                    ? ("rise" as const)
                    : ("light" as const),
            swapped: this.rearrange.swapped,
            fullLiftUnlocked: this.rearrange.fullLiftUnlocked,
            swapShiftX:
              Math.round(
                this.currentRearrangeShiftX(this.selectedCell.row) * 1000,
              ) / 1000,
          }
        : null,
    };
  }
}
