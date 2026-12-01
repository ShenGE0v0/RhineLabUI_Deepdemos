import {
  resolveRecordPrompt,
  type ArchiveCardStats,
  type ArchiveRecord,
} from "./data";
import {
  HIGHLIGHTER_YELLOW,
  computeLineHighlightRect,
  normalizeTextSelection,
  type DetailTextSelection,
  type SelectableTextLine,
  type SelectableTextRun,
} from "./detail-card-selection";

export type DetailFaceHotspot =
  | "note"
  | "copy-prompt"
  | "toggle-detail"
  | "cover"
  | "rating"
  | "downloads"
  | "comments";

export type PulloutCardHotspot =
  | "card-close"
  | "card-copy-prompt"
  | "card-open-source"
  | "card-copy-selection"
  | "card-body";

export type DetailHotspot = DetailFaceHotspot | PulloutCardHotspot;

export interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ShowcaseStatRects {
  rating?: RectBox;
  downloads?: RectBox;
  comments?: RectBox;
}

export interface DetailSurfaceState {
  hovered: DetailHotspot | null;
  drawerOpen: boolean;
  copied: boolean;
  scrollY: number;
  interactive: boolean;
  selection?: DetailTextSelection | null;
  selectionCopied?: boolean;
}

export interface PulloutCardLayout {
  maxScroll: number;
  closeRect: RectBox | null;
  copyPromptRect: RectBox | null;
  openSourceRect: RectBox | null;
  copySelectionRect: RectBox | null;
  bodyRect: RectBox;
  lines: SelectableTextLine[];
  clampedScroll: number;
}

export const FACE_NOTE_RECT: RectBox = { x: 1116, y: 18, w: 880, h: 282 };
export const FACE_TOGGLE_BTN_RECT: RectBox = { x: 1708, y: 312, w: 288, h: 56 };
export const FACE_COVER_RECT: RectBox = { x: 48, y: 386, w: 1952, h: 1032 };

export const COVER_CANVAS_W = FACE_COVER_RECT.w;
export const COVER_CANVAS_H = FACE_COVER_RECT.h;
export const COVER_W = (FACE_COVER_RECT.w / 2048) * 4.724;
export const COVER_H = (FACE_COVER_RECT.h / 1485) * 3.426;
export const COVER_SHADOW_PAD = 0.15;
export const COVER_SHADOW_W = COVER_W + COVER_SHADOW_PAD * 2;
export const COVER_SHADOW_H = COVER_H + COVER_SHADOW_PAD * 2;
export const COVER_LOCAL_X =
  -2.362 + ((FACE_COVER_RECT.x + FACE_COVER_RECT.w / 2) / 2048) * 4.724;
export const COVER_LOCAL_Y =
  3.565 - ((FACE_COVER_RECT.y + FACE_COVER_RECT.h / 2) / 1485) * 3.426;
export const COVER_DIE_CUT_INSET = 3;
export const COVER_OUTER_RADIUS = 19;
export const COVER_PAD = 18;
export const COVER_INNER_RADIUS = 8;

export const TOGGLE_BADGE_X = 1524;
export const TOGGLE_BADGE_Y = 276;
export const TOGGLE_BADGE_W = 512;
export const TOGGLE_BADGE_H = 128;
export const TOGGLE_CANVAS_SCALE = 2;
export const TOGGLE_CANVAS_W = TOGGLE_BADGE_W * TOGGLE_CANVAS_SCALE;
export const TOGGLE_CANVAS_H = TOGGLE_BADGE_H * TOGGLE_CANVAS_SCALE;
export const TOGGLE_PLANE_W = (TOGGLE_BADGE_W / 2048) * 4.724;
export const TOGGLE_PLANE_H = (TOGGLE_BADGE_H / 1485) * 3.426;
export const TOGGLE_LOCAL_X =
  -2.362 + ((TOGGLE_BADGE_X + TOGGLE_BADGE_W / 2) / 2048) * 4.724;
export const TOGGLE_LOCAL_Y =
  3.565 - ((TOGGLE_BADGE_Y + TOGGLE_BADGE_H / 2) / 1485) * 3.426;

export const STICKER_CANVAS_W = 1120;
export const STICKER_CANVAS_H = 364;
export const STICKER_W = 2.04;
export const STICKER_H = 0.66;
export const STICKER_SHADOW_PAD = 0.16;
export const STICKER_SHADOW_W = STICKER_W + STICKER_SHADOW_PAD * 2;
export const STICKER_SHADOW_H = STICKER_H + STICKER_SHADOW_PAD * 2;
export const STICKER_LOCAL_X = 1.23;
export const STICKER_LOCAL_Y = 3.22;
export const STICKER_TILT_Z = -0.007;

const STICKER_PAD = 16;
const STICKER_CONTENT_INSET = 26;
const STICKER_TEXT_X = STICKER_PAD + STICKER_CONTENT_INSET;
const STICKER_TEXT_RIGHT =
  STICKER_CANVAS_W - STICKER_PAD - STICKER_CONTENT_INSET;
const STICKER_TEXT_W = STICKER_TEXT_RIGHT - STICKER_TEXT_X;
const STICKER_HEADER_H = 46;
/** Micro label introducing the classification stamp. */
const STICKER_CATEGORY_MICRO = "分类";
const STICKER_CATEGORY_GAP = 8;
/**
 * Shared ink language of the classification stamp across every paper surface.
 * Kept deliberately dark: the 3D sticker is lit and minified to ~0.3×, where a
 * mid-tone amber turns into a smudge on the cream plate.
 */
const STICKER_CATEGORY_MICRO_INK = "rgba(58, 48, 38, 0.86)";
const STICKER_CATEGORY_VALUE_INK = "#4e3416";
/**
 * Label footer stamp typography. The classification sits on the footer row beside
 * the copy trigger — the only stretch of the sticker that stays legible at the
 * ~0.3× scale the 3D sticker is actually viewed at.
 */
const STICKER_STAMP_VALUE_SIZE = 44;
const STICKER_STAMP_MICRO_FONT = "600 26px MiSans, sans-serif";
const STICKER_STAMP_VALUE_FONT = `700 ${STICKER_STAMP_VALUE_SIZE}px MiSans, sans-serif`;
/** Warm cotton-paper detail card meta row stamp typography. */
const CARD_META_MICRO_FONT = "600 20px MiSans, sans-serif";
const CARD_META_VALUE_FONT = "700 27px MiSans, sans-serif";
/** Keeps the card's category stamp from crowding out date / author. */
const CARD_META_CATEGORY_MAX_W = 420;
/**
 * 「描述」sits `106 px` down so its tall CJK glyph box clears the index band's
 * hairline (band bottom `62`) by ~12 px even after the 3D sticker is minified.
 */
const STICKER_DESC_TITLE_Y = 106;
const STICKER_DESC_BODY_Y = 168;
const STICKER_BODY_LINE_H = 80;
const STICKER_DIVIDER_Y = 286;
const STICKER_FOOTER_Y = 331;
const STICKER_COPY_BTN_W = 264;
const STICKER_COPY_HIT_TOP = 289;
export const STICKER_COPY_UNDERLINE_Y = STICKER_FOOTER_Y + 5;
export const STICKER_COPY_UNDERLINE_H = 2.5;
const STICKER_COPY_HIT_BOTTOM =
  STICKER_COPY_UNDERLINE_Y + STICKER_COPY_UNDERLINE_H + 5;
export const STICKER_COPY_BTN_RECT: RectBox = {
  x: STICKER_TEXT_RIGHT - STICKER_COPY_BTN_W,
  y: STICKER_COPY_HIT_TOP,
  w: STICKER_COPY_BTN_W,
  h: STICKER_COPY_HIT_BOTTOM - STICKER_COPY_HIT_TOP,
};
/** Gap kept between the footer classification run and the copy trigger. */
const STICKER_CATEGORY_RIGHT_RESERVE = 40;
/** The label reads as an index entry, never as a heading. */
const STICKER_CATEGORY_MAX_CHARS = 8;
/**
 * Derived from both the hierarchy cap above and the real space left of the copy
 * trigger, so widening the trigger or the type size can never let the category
 * run underneath it.
 */
const STICKER_CATEGORY_MAX_W = Math.min(
  STICKER_STAMP_VALUE_SIZE * STICKER_CATEGORY_MAX_CHARS,
  STICKER_COPY_BTN_RECT.x - STICKER_TEXT_X - STICKER_CATEGORY_RIGHT_RESERVE,
);

function inRect(
  x: number,
  y: number,
  r: RectBox | null | undefined,
  pad = 0,
): boolean {
  if (!r) return false;
  return (
    x >= r.x - pad &&
    x <= r.x + r.w + pad &&
    y >= r.y - pad &&
    y <= r.y + r.h + pad
  );
}

/** Break opportunities: Latin/number runs stay whole so words are never split. */
const WRAP_TOKEN = /[A-Za-z0-9]+(?:[.:'’/+×·-][A-Za-z0-9]+)*|\s+|[\s\S]/gu;

interface WrappedLineDetail {
  text: string;
  joinAfter: "" | " " | "\n";
  paragraphOffset: number;
}

/** Pulls trailing tokens onto the final line so a block never ends with a widow. */
function computeWidowAdjustment(
  prevLine: string,
  lastLine: string,
  c: CanvasRenderingContext2D,
  maxWidth: number,
): { prev: string; merged: string; hadSpaceBetween: boolean } | null {
  const lastText = lastLine.trim();
  if (!lastText || lastText.length > 3) return null;
  const tokens = prevLine.match(WRAP_TOKEN);
  if (!tokens || tokens.length < 2) return null;
  let moved = "";
  while (tokens.length > 1 && (moved + lastText).length <= 3) {
    moved = String(tokens.pop()) + moved;
  }
  if (!moved) return null;
  if (/[A-Za-z0-9]$/.test(moved) && /^[A-Za-z0-9]/.test(lastText)) return null;
  const rawPrev = tokens.join("");
  const hadSpaceBetween = /\s$/.test(rawPrev) || /^\s/.test(moved);
  const prev = rawPrev.trimEnd();
  const merged = (moved.trimStart() + lastText).trim();
  if (!prev || c.measureText(prev).width > maxWidth) return null;
  if (c.measureText(merged).width > maxWidth) return null;
  return { prev, merged, hadSpaceBetween };
}

function avoidWidowLine(
  lines: string[],
  start: number,
  c: CanvasRenderingContext2D,
  maxWidth: number,
) {
  if (lines.length - start < 2) return;
  const lastIdx = lines.length - 1;
  const adj = computeWidowAdjustment(
    lines[lastIdx - 1],
    lines[lastIdx],
    c,
    maxWidth,
  );
  if (!adj) return;
  lines[lastIdx - 1] = adj.prev;
  lines[lastIdx] = adj.merged;
}

function avoidWidowLineDetailed(
  lines: WrappedLineDetail[],
  start: number,
  c: CanvasRenderingContext2D,
  maxWidth: number,
) {
  if (lines.length - start < 2) return;
  const lastIdx = lines.length - 1;
  const adj = computeWidowAdjustment(
    lines[lastIdx - 1].text,
    lines[lastIdx].text,
    c,
    maxWidth,
  );
  if (!adj) return;
  const hadSpace =
    adj.hadSpaceBetween || lines[lastIdx - 1].joinAfter === " ";
  lines[lastIdx - 1].text = adj.prev;
  lines[lastIdx - 1].joinAfter = hadSpace ? " " : "";
  lines[lastIdx].text = adj.merged;
}

function wrapTextLinesDetailed(
  c: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): WrappedLineDetail[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: WrappedLineDetail[] = [];
  for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
    const para = paragraphs[pIdx];
    const paraStart = lines.length;
    if (!para.length) {
      lines.push({ text: "", joinAfter: "\n", paragraphOffset: pIdx });
      continue;
    }
    let current = "";
    for (const token of para.match(WRAP_TOKEN) ?? []) {
      const candidate = current + token;
      if (current && c.measureText(candidate).width > maxWidth) {
        const trimmedToken = token.trimStart();
        const droppedLeadingSpace =
          trimmedToken.length < token.length && !/\s$/.test(current);
        lines.push({
          text: current,
          joinAfter: droppedLeadingSpace ? " " : "",
          paragraphOffset: pIdx,
        });
        current = trimmedToken;
      } else {
        current = candidate;
      }
      while (current && c.measureText(current).width > maxWidth) {
        const [head, tail] = splitTextToken(c, current, maxWidth, 1);
        lines.push({ text: head, joinAfter: "", paragraphOffset: pIdx });
        current = tail;
      }
    }
    if (current) {
      lines.push({ text: current, joinAfter: "\n", paragraphOffset: pIdx });
    } else if (lines.length > paraStart) {
      lines[lines.length - 1].joinAfter = "\n";
    }
    avoidWidowLineDetailed(lines, paraStart, c, maxWidth);
  }
  if (!lines.length) {
    lines.push({ text: "", joinAfter: "\n", paragraphOffset: 0 });
  }
  return lines;
}

function splitTextToken(
  c: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  minimumCodePoints = 0,
): [head: string, tail: string] {
  const characters = Array.from(text);
  let low = 0;
  let high = characters.length - 1;
  let fittingCount = 0;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const candidate = characters.slice(0, middle).join("");
    if (c.measureText(candidate).width <= maxWidth) {
      fittingCount = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  fittingCount = Math.max(minimumCodePoints, fittingCount);
  return [
    characters.slice(0, fittingCount).join(""),
    characters.slice(fittingCount).join(""),
  ];
}

function ellipsizeStickerLine(
  c: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  const normalized = text.trimEnd();
  if (c.measureText(`${normalized}…`).width <= maxWidth) {
    return `${normalized}…`;
  }
  const characters = Array.from(normalized);
  let low = 0;
  let high = characters.length - 1;
  let fittingCount = 0;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const candidate = `${characters.slice(0, middle).join("").trimEnd()}…`;
    if (c.measureText(candidate).width <= maxWidth) {
      fittingCount = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return `${characters.slice(0, fittingCount).join("").trimEnd()}…`;
}

/** Normalizes a record category into a single-line, whitespace-collapsed run. */
function resolveStickerCategory(record: ArchiveRecord | undefined): string {
  return (record?.category ?? "").replace(/\s+/gu, " ").trim();
}

interface StickerCategoryStamp {
  /** Classification name already trimmed to the row's width budget. */
  value: string;
  /** Measured width of the micro "分类" label. */
  microW: number;
}

/**
 * Measures the label's classification stamp. The category is trimmed to the
 * stamp's width budget so a long or hostile name never eats the footer row.
 * Returns null when the record carries no category, leaving the row untouched.
 */
function measureStickerCategoryStamp(
  c: CanvasRenderingContext2D,
  category: string,
): StickerCategoryStamp | null {
  if (!category) return null;
  const savedFont = c.font;
  c.font = STICKER_STAMP_MICRO_FONT;
  const microW = c.measureText(STICKER_CATEGORY_MICRO).width;
  c.font = STICKER_STAMP_VALUE_FONT;
  let value = category;
  if (c.measureText(value).width > STICKER_CATEGORY_MAX_W) {
    value = ellipsizeStickerLine(c, value, STICKER_CATEGORY_MAX_W);
  }
  c.font = savedFont;
  return { value, microW };
}

/**
 * Paints the label's classification stamp from `leftX` on an alphabetic baseline:
 * muted micro "分类" followed by the deep amber value. Ink only — zero fill, zero
 * frame, zero accent bar, matching the label's borderless language.
 */
function drawStickerCategoryStamp(
  c: CanvasRenderingContext2D,
  stamp: StickerCategoryStamp,
  leftX: number,
  baselineY: number,
) {
  c.save();
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  c.font = STICKER_STAMP_MICRO_FONT;
  c.fillStyle = STICKER_CATEGORY_MICRO_INK;
  c.fillText(STICKER_CATEGORY_MICRO, leftX, baselineY);
  c.font = STICKER_STAMP_VALUE_FONT;
  c.fillStyle = STICKER_CATEGORY_VALUE_INK;
  c.fillText(stamp.value, leftX + stamp.microW + STICKER_CATEGORY_GAP, baselineY);
  c.restore();
}

/**
 * Sticker-only two-line wrapper. Long tokens are split by measured width
 * instead of being stretched by fillText(), and an ellipsis is added only
 * when content beyond the two visible lines is discarded.
 */
function wrapStickerTextLines(
  c: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2,
): string[] {
  const paragraphs = text.trim().split(/\r?\n/);
  const lines: string[] = [];
  let truncated = false;

  outer: for (const paragraph of paragraphs) {
    if (lines.length >= maxLines) {
      truncated = true;
      break;
    }
    if (!paragraph.length) {
      lines.push("");
      continue;
    }

    const paragraphStart = lines.length;
    const tokens = paragraph.match(WRAP_TOKEN) ?? [];
    let tokenIndex = 0;
    while (tokenIndex < tokens.length) {
      if (lines.length >= maxLines) {
        truncated = true;
        break outer;
      }

      let line = "";
      while (tokenIndex < tokens.length) {
        let token = tokens[tokenIndex];
        if (!line) token = token.trimStart();
        if (!token) {
          tokenIndex += 1;
          continue;
        }

        const candidate = line + token;
        if (c.measureText(candidate).width <= maxWidth) {
          line = candidate;
          tokenIndex += 1;
          continue;
        }

        if (c.measureText(token).width > maxWidth) {
          const availableWidth = maxWidth - c.measureText(line).width;
          const [head, tail] = splitTextToken(c, token, availableWidth);
          if (head) {
            line += head;
            tokens[tokenIndex] = tail.trimStart();
            if (!tokens[tokenIndex]) tokenIndex += 1;
            break;
          }
        }
        if (line) break;

        const characters = Array.from(token);
        line = characters[0] ?? "";
        tokens[tokenIndex] = characters.slice(1).join("").trimStart();
        if (!tokens[tokenIndex]) tokenIndex += 1;
        break;
      }

      if (line) lines.push(line.trimEnd());
    }

    if (lines.length - paragraphStart === maxLines) {
      avoidWidowLine(lines, paragraphStart, c, maxWidth);
    }
  }

  if (truncated && lines.length) {
    const lastIndex = Math.min(lines.length, maxLines) - 1;
    lines[lastIndex] = ellipsizeStickerLine(c, lines[lastIndex], maxWidth);
  }
  return lines.length ? lines : [""];
}

let cachedGrainCanvas: HTMLCanvasElement | null = null;

export function getPaperGrainCanvas(): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  if (cachedGrainCanvas) return cachedGrainCanvas;
  const tile = document.createElement("canvas");
  tile.width = 96;
  tile.height = 96;
  const tc = tile.getContext("2d");
  if (!tc) return null;
  const img = tc.createImageData(96, 96);
  const d = img.data;
  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < d.length; i += 4) {
    const v = nextRand();
    if (v > 0.78) {
      d[i] = 128;
      d[i + 1] = 114;
      d[i + 2] = 94;
      d[i + 3] = Math.round((v - 0.78) * 48);
    } else if (v < 0.14) {
      d[i] = 255;
      d[i + 1] = 250;
      d[i + 2] = 240;
      d[i + 3] = Math.round((0.14 - v) * 52);
    }
  }
  tc.putImageData(img, 0, 0);
  cachedGrainCanvas = tile;
  return tile;
}

export function roundedRectPath(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + rad, y);
  c.lineTo(x + w - rad, y);
  c.quadraticCurveTo(x + w, y, x + w, y + rad);
  c.lineTo(x + w, y + h - rad);
  c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  c.lineTo(x + rad, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - rad);
  c.lineTo(x, y + rad);
  c.quadraticCurveTo(x, y, x + rad, y);
  c.closePath();
}

/**
 * Reserves the frosted glass plate region beneath the 3D top-right sticker for
 * the standalone 3D "查看详情 →" / "收起详情 ↗" toggle mesh (detail mode only).
 */
export function drawDetailToggleTrigger(
  _c: CanvasRenderingContext2D,
  state: DetailSurfaceState,
): number {
  if (!state.interactive) {
    return FACE_NOTE_RECT.y + FACE_NOTE_RECT.h;
  }
  return FACE_TOGGLE_BTN_RECT.y + FACE_TOGGLE_BTN_RECT.h;
}

/**
 * Renders the borderless "查看详情 →" / "收起详情 ↗" trigger onto its dedicated
 * HiDPI transparent canvas so entrance, exit, and switch mist dissolves animate
 * independently without redrawing the full cassette face canvas.
 */
export function drawStandaloneDetailToggle(
  canvas: HTMLCanvasElement,
  options: { drawerOpen: boolean; hovered: boolean },
) {
  if (canvas.width !== TOGGLE_CANVAS_W) canvas.width = TOGGLE_CANVAS_W;
  if (canvas.height !== TOGGLE_CANVAS_H) canvas.height = TOGGLE_CANVAS_H;
  const c = canvas.getContext("2d");
  if (!c) return;

  const hoveredToggle = options.hovered;
  const toggleLabel = options.drawerOpen ? "收起详情 ↗" : "查看详情 →";
  const toggleShift = hoveredToggle ? (options.drawerOpen ? -6 : 6) : 0;
  const toggleRight =
    FACE_NOTE_RECT.x + FACE_NOTE_RECT.w - TOGGLE_BADGE_X + toggleShift;
  const toggleBaselineY = FACE_TOGGLE_BTN_RECT.y + 40 - TOGGLE_BADGE_Y;

  c.save();
  c.setTransform(TOGGLE_CANVAS_SCALE, 0, 0, TOGGLE_CANVAS_SCALE, 0, 0);
  c.clearRect(0, 0, TOGGLE_BADGE_W, TOGGLE_BADGE_H);
  c.textAlign = "right";
  c.textBaseline = "alphabetic";
  c.fillStyle = "#ffffff";
  c.font = hoveredToggle
    ? "700 41px MiSans, sans-serif"
    : "600 40px MiSans, sans-serif";
  c.fillText(toggleLabel, toggleRight, toggleBaselineY);
  if (hoveredToggle) {
    const tw = c.measureText(toggleLabel).width;
    c.fillRect(toggleRight - tw, toggleBaselineY + 8, tw, 2.5);
  }
  c.restore();
}

/**
 * Draws the Plan B 3D industrial die-cut archive sticker (white die-cut rim,
 * rounded corners, subtle matte alabaster paper grain, industrial index strip,
 * Abstract + First-Turn Prompt with borderless Copy trigger).
 */
export function drawIndustrialDieCutSticker(
  canvas: HTMLCanvasElement,
  record: ArchiveRecord | undefined,
  state: DetailSurfaceState,
  scale = 1,
) {
  const c = canvas.getContext("2d", { willReadFrequently: true });
  if (!c) return;

  const w = STICKER_CANVAS_W;
  const h = STICKER_CANVAS_H;
  const hoveredNote = state.interactive && state.hovered === "note";
  const hoveredCopy = state.interactive && state.hovered === "copy-prompt";
  const lifted = hoveredNote || hoveredCopy;

  c.save();
  c.setTransform(scale, 0, 0, scale, 0, 0);
  // Pre-fill entire canvas with bright die-cut base color before applying
  // destination-in mask so anti-aliased transparent edge pixels carry ivory
  // RGB rather than transparent black (eliminates dark bilinear edge fringes).
  c.fillStyle = lifted ? "#ffffff" : "#fcfaf5";
  c.fillRect(0, 0, w, h);

  // Subtle die-cut edge hairline & inner bevel catchlight aligned to mask
  roundedRectPath(c, 5, 5, w - 10, h - 10, 21);
  c.strokeStyle = lifted ? "rgba(43, 40, 35, 0.36)" : "rgba(88, 76, 62, 0.28)";
  c.lineWidth = 2;
  c.stroke();

  roundedRectPath(c, 7, 7, w - 14, h - 14, 19);
  c.strokeStyle = "rgba(255, 255, 255, 0.92)";
  c.lineWidth = 1.5;
  c.stroke();

  // Inner printed label plate (16px white die-cut margin for clear vinyl framing)
  const pad = STICKER_PAD;
  const innerW = w - pad * 2;
  const innerH = h - pad * 2;
  roundedRectPath(c, pad, pad, innerW, innerH, 10);
  c.fillStyle = lifted ? "#f4efe5" : "#efe9dd";
  c.fill();

  // Subtle paper-tooth texture clipped inside the inner plate
  const grain = getPaperGrainCanvas();
  if (grain) {
    const pattern = c.createPattern(grain, "repeat");
    if (pattern) {
      c.save();
      roundedRectPath(c, pad, pad, innerW, innerH, 10);
      c.clip();
      c.fillStyle = pattern;
      c.fillRect(pad, pad, innerW, innerH);
      c.restore();
    }
  }

  c.strokeStyle = "rgba(82, 68, 52, 0.22)";
  c.lineWidth = 1.5;
  roundedRectPath(c, pad, pad, innerW, innerH, 10);
  c.stroke();

  // Industrial archival header strip (clipped to top corners of inner plate)
  c.save();
  roundedRectPath(c, pad, pad, innerW, innerH, 10);
  c.clip();
  const stripH = STICKER_HEADER_H;
  c.fillStyle = "#e4dccd";
  c.fillRect(pad, pad, innerW, stripH);

  // Short charcoal-amber index bar at far left
  c.fillStyle = "#8c6d46";
  c.fillRect(pad, pad, 8, stripH);

  // Micro monospace label tag
  c.textAlign = "left";
  c.textBaseline = "middle";
  c.fillStyle = "#5a4e41";
  c.font = "600 26px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  c.fillText(
    `ARCHIVE LABEL  ·  ${record?.id || "X-000"}`,
    STICKER_TEXT_X,
    pad + stripH / 2 + 1,
  );

  // Fine technical registration cross on right of strip
  const rx = STICKER_TEXT_RIGHT;
  const ry = pad + stripH / 2;
  c.strokeStyle = "rgba(90, 78, 65, 0.52)";
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(rx - 6, ry);
  c.lineTo(rx + 6, ry);
  c.moveTo(rx, ry - 6);
  c.lineTo(rx, ry + 6);
  c.stroke();

  // Bottom border of header strip
  c.strokeStyle = "rgba(82, 68, 52, 0.18)";
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(pad, pad + stripH);
  c.lineTo(w - pad, pad + stripH);
  c.stroke();
  c.restore();

  const textX = STICKER_TEXT_X;
  const textW = STICKER_TEXT_W;

  // Section 1: description preview
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  c.fillStyle = "#4a4038";
  c.font = "600 36px MiSans, sans-serif";
  c.fillText("描述", textX, STICKER_DESC_TITLE_Y);

  c.fillStyle = "#171410";
  c.font = "600 58px MiSans, sans-serif";
  const abstractText = record?.abstract?.trim() || "暂无作品简介。";
  const abstractLines = wrapStickerTextLines(c, abstractText, textW, 2);
  abstractLines.forEach((line, idx) => {
    c.fillText(line, textX, STICKER_DESC_BODY_Y + idx * STICKER_BODY_LINE_H);
  });

  // Fine dashed industrial divider
  c.save();
  c.setLineDash([6, 4]);
  c.strokeStyle = "rgba(82, 68, 52, 0.24)";
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(textX, STICKER_DIVIDER_Y);
  c.lineTo(STICKER_TEXT_RIGHT, STICKER_DIVIDER_Y);
  c.stroke();
  c.restore();

  // Footer row: classification stamp on the left, copy trigger on the right.
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  const stamp = measureStickerCategoryStamp(c, resolveStickerCategory(record));
  if (stamp) {
    drawStickerCategoryStamp(c, stamp, textX, STICKER_FOOTER_Y);
  }

  if (state.interactive && resolveRecordPrompt(record)) {
    const copyLabel = state.copied ? "已复制 ✓" : "复制提示词";
    c.textAlign = "right";
    c.fillStyle = state.copied
      ? "#2f523c"
      : hoveredCopy
        ? "#171410"
        : "#3d352c";
    c.font =
      hoveredCopy || state.copied
        ? "700 43px MiSans, sans-serif"
        : "600 42px MiSans, sans-serif";
    const copyRight = STICKER_TEXT_RIGHT;
    c.fillText(copyLabel, copyRight, STICKER_FOOTER_Y);
    if (hoveredCopy && !state.copied) {
      const cw = c.measureText(copyLabel).width;
      c.fillRect(
        copyRight - cw,
        STICKER_COPY_UNDERLINE_Y,
        cw,
        STICKER_COPY_UNDERLINE_H,
      );
    }
  }

  // Smooth anti-aliased rounded die-cut silhouette mask (preserves warm ivory RGB)
  c.save();
  c.globalCompositeOperation = "destination-in";
  roundedRectPath(c, 4, 4, w - 8, h - 8, 22);
  c.fillStyle = "#000000";
  c.fill();
  c.restore();

  c.restore();
}

/**
 * Renders the solid matte off-white adhesive paper backing matching the exact
 * die-cut rounded silhouette (prevents mirrored text bleeding on BackSide).
 */
export function drawStickerBackMask(canvas: HTMLCanvasElement) {
  canvas.width = 560;
  canvas.height = 182;
  const c = canvas.getContext("2d");
  if (!c) return;
  const w = canvas.width;
  const h = canvas.height;
  c.fillStyle = "#ece7dc";
  c.fillRect(0, 0, w, h);
  c.save();
  c.globalCompositeOperation = "destination-in";
  roundedRectPath(c, 2, 2, w - 4, h - 4, 11);
  c.fillStyle = "#000000";
  c.fill();
  c.restore();
}

/**
 * Renders the independent soft perimeter contact shadow beneath the 3D sticker
 * plane on an isotropic 1:1 world-pixel canvas, using pure off-canvas Gaussian
 * shadow casting so zero hard edges or aspect-ratio seams appear around any
 * corner. The dynamic peeling-corner shadow wedge is composited analytically
 * in the sticker shadow shader driven by live peel deformation.
 */
export function drawStickerContactShadow(canvas: HTMLCanvasElement) {
  const pxPerUnit = 320;
  const w = Math.round(STICKER_SHADOW_W * pxPerUnit);
  const h = Math.round(STICKER_SHADOW_H * pxPerUnit);
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d");
  if (!c) return;
  c.clearRect(0, 0, w, h);

  const insetX = (4 / STICKER_CANVAS_W) * STICKER_W;
  const insetY = (4 / STICKER_CANVAS_H) * STICKER_H;
  const sx = (STICKER_SHADOW_PAD + insetX) * pxPerUnit;
  const sy = (STICKER_SHADOW_PAD + insetY) * pxPerUnit;
  const sw = (STICKER_W - insetX * 2) * pxPerUnit;
  const sh = (STICKER_H - insetY * 2) * pxPerUnit;
  const sr = (22 / STICKER_CANVAS_W) * STICKER_W * pxPerUnit;

  const offscreen = w + 256;

  // 1. Tight perimeter contact shadow hugging all four die-cut edges & corners
  c.save();
  c.translate(-offscreen, 0);
  c.shadowColor = "rgba(26, 20, 14, 0.18)";
  c.shadowBlur = 4.5;
  c.shadowOffsetX = offscreen + 0.8;
  c.shadowOffsetY = 2.0;
  c.fillStyle = "#000000";
  roundedRectPath(c, sx + 1, sy + 1, sw - 2, sh - 2, Math.max(2, sr - 1));
  c.fill();
  c.restore();

  // 2. Soft ambient elevation shadow
  c.save();
  c.translate(-offscreen, 0);
  c.shadowColor = "rgba(26, 20, 14, 0.10)";
  c.shadowBlur = 13;
  c.shadowOffsetX = offscreen + 1.6;
  c.shadowOffsetY = 5.0;
  c.fillStyle = "#000000";
  roundedRectPath(c, sx + 1.5, sy + 1.5, sw - 3, sh - 3, Math.max(2, sr - 1.5));
  c.fill();
  c.restore();
}

/**
 * Renders the solid matte off-white adhesive paper backing for the flat
 * die-cut showcase photo print (matches exact outer rounded silhouette).
 */
export function drawCoverBackMask(canvas: HTMLCanvasElement) {
  canvas.width = 488;
  canvas.height = 258;
  const c = canvas.getContext("2d");
  if (!c) return;
  const w = canvas.width;
  const h = canvas.height;
  const scale = w / COVER_CANVAS_W;
  const inset = COVER_DIE_CUT_INSET * scale;
  const radius = COVER_OUTER_RADIUS * scale;
  c.fillStyle = "#ece7dc";
  c.fillRect(0, 0, w, h);
  c.save();
  c.globalCompositeOperation = "destination-in";
  roundedRectPath(c, inset, inset, w - inset * 2, h - inset * 2, radius);
  c.fillStyle = "#000000";
  c.fill();
  c.restore();
}

/**
 * Renders the soft perimeter contact shadow beneath the flat 3D die-cut
 * showcase photo print on an isotropic 1:1 world-pixel canvas, matching the
 * shadow language of the top-right archival sticker.
 */
export function drawCoverContactShadow(canvas: HTMLCanvasElement) {
  const pxPerUnit = 240;
  const w = Math.round(COVER_SHADOW_W * pxPerUnit);
  const h = Math.round(COVER_SHADOW_H * pxPerUnit);
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d");
  if (!c) return;
  c.clearRect(0, 0, w, h);

  const insetX = (COVER_DIE_CUT_INSET / COVER_CANVAS_W) * COVER_W;
  const insetY = (COVER_DIE_CUT_INSET / COVER_CANVAS_H) * COVER_H;
  const sx = (COVER_SHADOW_PAD + insetX) * pxPerUnit;
  const sy = (COVER_SHADOW_PAD + insetY) * pxPerUnit;
  const sw = (COVER_W - insetX * 2) * pxPerUnit;
  const sh = (COVER_H - insetY * 2) * pxPerUnit;
  const sr = (COVER_OUTER_RADIUS / COVER_CANVAS_W) * COVER_W * pxPerUnit;

  const offscreen = w + 256;

  // 1. Tight perimeter contact shadow hugging all four die-cut edges & corners
  c.save();
  c.translate(-offscreen, 0);
  c.shadowColor = "rgba(26, 20, 14, 0.24)";
  c.shadowBlur = 4.2;
  c.shadowOffsetX = offscreen + 1.0;
  c.shadowOffsetY = 2.4;
  c.fillStyle = "#000000";
  roundedRectPath(c, sx + 1, sy + 1, sw - 2, sh - 2, Math.max(2, sr - 1));
  c.fill();
  c.restore();

  // 2. Soft ambient elevation shadow
  c.save();
  c.translate(-offscreen, 0);
  c.shadowColor = "rgba(26, 20, 14, 0.13)";
  c.shadowBlur = 12.5;
  c.shadowOffsetX = offscreen + 1.8;
  c.shadowOffsetY = 5.2;
  c.fillStyle = "#000000";
  roundedRectPath(c, sx + 1.5, sy + 1.5, sw - 3, sh - 3, Math.max(2, sr - 1.5));
  c.fill();
  c.restore();
}

export function hitTestCoverFace(
  cx: number,
  cy: number,
  statsRects: ShowcaseStatRects,
): DetailFaceHotspot | null {
  if (
    cx < COVER_DIE_CUT_INSET ||
    cx > COVER_CANVAS_W - COVER_DIE_CUT_INSET ||
    cy < COVER_DIE_CUT_INSET ||
    cy > COVER_CANVAS_H - COVER_DIE_CUT_INSET
  ) {
    return null;
  }
  if (inRect(cx, cy, statsRects.rating, 14)) return "rating";
  if (inRect(cx, cy, statsRects.downloads, 14)) return "downloads";
  if (inRect(cx, cy, statsRects.comments, 14)) return "comments";
  return "cover";
}

export function hitTestStickerFace(
  sx: number,
  sy: number,
  hasPrompt: boolean,
): DetailFaceHotspot | null {
  if (sx < 0 || sx > STICKER_CANVAS_W || sy < 0 || sy > STICKER_CANVAS_H) {
    return null;
  }
  if (hasPrompt && inRect(sx, sy, STICKER_COPY_BTN_RECT)) return "copy-prompt";
  return "note";
}

/**
 * Draws subtle borderless hover feedback across interactive elements on the
 * cassette front plate during detail inspection.
 */
export function drawFaceHoverAccents(
  c: CanvasRenderingContext2D,
  state: DetailSurfaceState,
  coverRect: RectBox,
  statsRects: ShowcaseStatRects,
  hasPhoto: boolean,
) {
  if (!state.interactive || !state.hovered) return;
  c.save();

  if (state.hovered === "cover") {
    const label = "打开原作品 ↗";
    c.font = "600 26px MiSans, sans-serif";
    c.textAlign = "right";
    c.textBaseline = "middle";
    const lx = coverRect.x + coverRect.w - 44;
    const ly = coverRect.y + coverRect.h - 48;
    if (hasPhoto) {
      c.lineWidth = 4;
      c.strokeStyle = "rgba(23, 16, 10, 0.82)";
      c.strokeText(label, lx, ly);
      c.fillStyle = "#ebe3d6";
    } else {
      c.fillStyle = "#2b2823";
    }
    c.fillText(label, lx, ly);
  } else if (
    state.hovered === "rating" ||
    state.hovered === "downloads" ||
    state.hovered === "comments"
  ) {
    const r = statsRects[state.hovered];
    if (r) {
      c.fillStyle = hasPhoto ? "#ebe3d6" : "#2b2823";
      c.fillRect(r.x, r.y + r.h + 4, r.w, 2.5);
    }
  }

  c.restore();
}

export function hitTestDetailFace(
  px: number,
  py: number,
  _statsRects?: ShowcaseStatRects,
): DetailFaceHotspot | null {
  if (inRect(px, py, FACE_TOGGLE_BTN_RECT, 8)) return "toggle-detail";
  return null;
}

/**
 * Renders the warm archival cotton-paper detail card seated directly beneath
 * the lower showcase photo sticker (`COVER_CANVAS_W × COVER_CANVAS_H`).
 * Revealed when the photo sticker dissolves away via mist-etch animation.
 */
export function drawDetailUnderlayCard(
  canvas: HTMLCanvasElement,
  record: ArchiveRecord | undefined,
  stats: Required<ArchiveCardStats>,
  state: DetailSurfaceState,
): PulloutCardLayout {
  const c = canvas.getContext("2d", { willReadFrequently: true });
  const w = COVER_CANVAS_W;
  const h = COVER_CANVAS_H;
  const innerX = COVER_PAD;
  const innerY = COVER_PAD;
  const innerW = w - COVER_PAD * 2;
  const innerH = h - COVER_PAD * 2;
  const padX = COVER_PAD + 54;
  const headerBottomY = COVER_PAD + 90;
  const footerTopY = h - COVER_PAD - 56;
  const contentW = w - padX * 2;
  const bodyRect: RectBox = {
    x: padX,
    y: headerBottomY + 18,
    w: contentW,
    h: footerTopY - (headerBottomY + 18) - 12,
  };
  const fallback: PulloutCardLayout = {
    maxScroll: 0,
    closeRect: null,
    copyPromptRect: null,
    openSourceRect: null,
    copySelectionRect: null,
    bodyRect,
    lines: [],
    clampedScroll: 0,
  };
  if (!c) return fallback;

  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);

  // Outer warm ivory die-cut border matching paintCoverStickerCanvas pixel-for-pixel
  c.fillStyle = "#fcfaf5";
  c.fillRect(0, 0, w, h);

  const grain = getPaperGrainCanvas();
  const grainPattern = grain ? c.createPattern(grain, "repeat") : null;
  if (grainPattern) {
    c.save();
    c.globalAlpha = 0.72;
    c.fillStyle = grainPattern;
    c.fillRect(0, 0, w, h);
    c.restore();
  }

  // Die-cut outer hairline & inner bevel catchlight aligned to the sticker mask
  const edge = COVER_DIE_CUT_INSET + 1;
  roundedRectPath(
    c,
    edge,
    edge,
    w - edge * 2,
    h - edge * 2,
    COVER_OUTER_RADIUS - 1,
  );
  c.strokeStyle = "rgba(88, 76, 62, 0.28)";
  c.lineWidth = 1.6;
  c.stroke();

  roundedRectPath(
    c,
    edge + 1.5,
    edge + 1.5,
    w - (edge + 1.5) * 2,
    h - (edge + 1.5) * 2,
    COVER_OUTER_RADIUS - 2.5,
  );
  c.strokeStyle = "rgba(255, 255, 255, 0.90)";
  c.lineWidth = 1.25;
  c.stroke();

  // Inner warm cotton-paper well aligned with the photo print inner frame
  c.save();
  roundedRectPath(c, innerX, innerY, innerW, innerH, COVER_INNER_RADIUS);
  c.clip();
  c.fillStyle = "#fbf8f1";
  c.fillRect(innerX, innerY, innerW, innerH);
  if (grainPattern) {
    c.save();
    c.globalAlpha = 0.85;
    c.fillStyle = grainPattern;
    c.fillRect(innerX, innerY, innerW, innerH);
    c.restore();
  }

  // Top metadata strip (no duplicated big title — cassette header already shows it)
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  const metaBaselineY = COVER_PAD + 58;
  const openLabel = "打开原作品 ↗";
  // Reserve the right-hand source link before the meta run starts painting.
  c.font = "600 29px MiSans, sans-serif";
  const openReserve = record?.source ? c.measureText(openLabel).width + 44 : 0;
  const metaLimitX = w - padX - openReserve;
  const metaSep = "   ·   ";
  const metaFont = "600 27px MiSans, sans-serif";
  const metaSepInk = "rgba(92, 78, 62, 0.45)";
  const metaInk = "#5c5246";
  interface MetaRun {
    text: string;
    font: string;
    color: string;
    x: number;
    width: number;
    gapAfter?: number;
  }
  const metaRuns: MetaRun[] = [];
  let metaX = padX;
  /**
   * Queues one whole entry (separator + its runs) only when it fully fits, so a
   * hostile or over-long field never leaves a dangling separator or a lone
   * ellipsis before the reserved source link.
   */
  const collectMetaGroup = (
    runs: Array<{ text: string; font: string; color: string; gapAfter?: number }>,
  ) => {
    let total = 0;
    const measured: MetaRun[] = [];
    for (const run of runs) {
      c.font = run.font;
      const width = c.measureText(run.text).width;
      measured.push({ ...run, x: metaX + total, width });
      total += width + (run.gapAfter ?? 0);
    }
    if (metaX + total > metaLimitX) return;
    metaRuns.push(...measured);
    metaX += total;
  };
  collectMetaGroup([{ text: record?.id || "X-000", font: metaFont, color: metaInk }]);
  const categoryText = resolveStickerCategory(record);
  if (categoryText) {
    c.font = CARD_META_VALUE_FONT;
    const trimmedCategory =
      c.measureText(categoryText).width > CARD_META_CATEGORY_MAX_W
        ? ellipsizeStickerLine(c, categoryText, CARD_META_CATEGORY_MAX_W)
        : categoryText;
    collectMetaGroup([
      { text: metaSep, font: metaFont, color: metaSepInk },
      // Same classification stamp language as the 3D label: muted micro prefix,
      // deep amber value, zero fill and zero frame.
      {
        text: STICKER_CATEGORY_MICRO,
        font: CARD_META_MICRO_FONT,
        color: STICKER_CATEGORY_MICRO_INK,
        gapAfter: STICKER_CATEGORY_GAP,
      },
      {
        text: trimmedCategory,
        font: CARD_META_VALUE_FONT,
        color: STICKER_CATEGORY_VALUE_INK,
      },
    ]);
  }
  collectMetaGroup([
    { text: metaSep, font: metaFont, color: metaSepInk },
    { text: record?.date || "0000-00-00", font: metaFont, color: metaInk },
  ]);
  if (record?.department && record.department !== "未标注") {
    collectMetaGroup([
      { text: metaSep, font: metaFont, color: metaSepInk },
      { text: record.department, font: metaFont, color: metaInk },
    ]);
  }
  if (record?.lead) {
    collectMetaGroup([
      { text: metaSep, font: metaFont, color: metaSepInk },
      { text: `作者：${record.lead}`, font: metaFont, color: metaInk },
    ]);
  }

  // Measure body sections for exact scroll bounds, hit testing, and text selection
  const descTitleFont = "700 27px MiSans, sans-serif";
  const descBodyFont = "500 35px MiSans, sans-serif";
  const promptTitleFont = "700 27px MiSans, sans-serif";
  const promptBodyFont = "500 31px MiSans, sans-serif";
  const findingsTitleFont = "700 27px MiSans, sans-serif";
  const findingsBodyFont = "500 29px MiSans, sans-serif";
  const hostFont =
    "500 22px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

  c.font = descBodyFont;
  const descText = record?.abstract?.trim() || "暂无作品简介。";
  const descLines = wrapTextLinesDetailed(c, descText, contentW);

  c.font = promptBodyFont;
  const promptText = resolveRecordPrompt(record);
  const promptLines = wrapTextLinesDetailed(
    c,
    promptText || "暂无首轮提示词。",
    contentW - 48,
  );

  const findingsList =
    record?.findings && record.findings.length ? [...record.findings] : [];
  const statsLine = `评分 ${stats.sample}   ·   下载 ${stats.downloads}   ·   评论 ${stats.comments}`;

  const descTitleH = 44;
  const descBodyH = descLines.length * 50;
  const gap1 = 32;
  const promptTitleH = 44;
  const promptBoxPad = 22;
  const promptBoxH = promptBoxPad * 2 + promptLines.length * 44;
  const gap2 = 34;
  const findingsTitleH = 42;
  c.font = findingsBodyFont;
  const findingsEntries: WrappedLineDetail[][] = [];
  let findingsCount = 0;
  for (const item of findingsList) {
    const wrapped = wrapTextLinesDetailed(c, `•  ${item}`, contentW);
    findingsEntries.push(wrapped);
    findingsCount += wrapped.length;
  }
  const statsWrapped = wrapTextLinesDetailed(c, `•  ${statsLine}`, contentW);
  findingsEntries.push(statsWrapped);
  findingsCount += statsWrapped.length;
  const findingsBodyH = findingsCount * 44;

  const totalContentH =
    18 +
    descTitleH +
    descBodyH +
    gap1 +
    promptTitleH +
    promptBoxH +
    gap2 +
    findingsTitleH +
    findingsBodyH +
    20;

  const maxScroll = Math.max(0, totalContentH - bodyRect.h);
  const clampedScroll = Math.max(0, Math.min(maxScroll, state.scrollY));

  let hostText = "DEEPDEMOS ARCHIVE RECORD";
  if (record?.source) {
    try {
      hostText = new URL(record.source).hostname;
    } catch {
      hostText = record.source;
    }
  }

  // Build ordered SelectableTextLine table matching visual layout pixel-for-pixel
  const lines: SelectableTextLine[] = [];
  let paragraphSeq = 0;

  const metaSelectableRuns: SelectableTextRun[] = [];
  let metaConcat = "";
  for (const run of metaRuns) {
    const start = metaConcat.length;
    metaConcat += run.text;
    const end = metaConcat.length;
    metaSelectableRuns.push({
      start,
      end,
      font: run.font,
      x: run.x,
      width: run.width,
    });
  }
  const metaLineIdx = lines.length;
  lines.push({
    text: metaConcat,
    joinAfter: "\n",
    font: metaFont,
    x: padX,
    baselineY: metaBaselineY,
    ascent: 27,
    descent: 8,
    width: Math.max(0, metaX - padX),
    scrollable: false,
    paragraphId: paragraphSeq++,
    runs: metaSelectableRuns,
  });

  let layoutY = bodyRect.y + 34;
  const descTitleLineIdx = lines.length;
  lines.push({
    text: "描述",
    joinAfter: "\n",
    font: descTitleFont,
    x: padX,
    baselineY: layoutY,
    ascent: 27,
    descent: 8,
    width: (() => {
      c.font = descTitleFont;
      return c.measureText("描述").width;
    })(),
    scrollable: true,
    paragraphId: paragraphSeq++,
  });
  layoutY += descTitleH;

  const descParaBase = paragraphSeq;
  const descLineIndices: number[] = [];
  c.font = descBodyFont;
  for (const dl of descLines) {
    const idx = lines.length;
    descLineIndices.push(idx);
    lines.push({
      text: dl.text,
      joinAfter: dl.joinAfter,
      font: descBodyFont,
      x: padX,
      baselineY: layoutY,
      ascent: 35,
      descent: 11,
      width: c.measureText(dl.text).width,
      scrollable: true,
      paragraphId: descParaBase + dl.paragraphOffset,
    });
    layoutY += 50;
  }
  paragraphSeq =
    descParaBase + (descLines[descLines.length - 1]?.paragraphOffset ?? 0) + 1;
  layoutY += gap1;

  const promptTitleLineIdx = lines.length;
  lines.push({
    text: "第一轮提示词",
    joinAfter: "\n",
    font: promptTitleFont,
    x: padX,
    baselineY: layoutY,
    ascent: 27,
    descent: 8,
    width: (() => {
      c.font = promptTitleFont;
      return c.measureText("第一轮提示词").width;
    })(),
    scrollable: true,
    paragraphId: paragraphSeq++,
  });
  layoutY += promptTitleH - 12;

  const promptParaBase = paragraphSeq;
  const promptLineIndices: number[] = [];
  let promptLayoutY = layoutY + promptBoxPad + 27;
  c.font = promptBodyFont;
  for (const pl of promptLines) {
    const idx = lines.length;
    promptLineIndices.push(idx);
    lines.push({
      text: pl.text,
      joinAfter: pl.joinAfter,
      font: promptBodyFont,
      x: padX + 24,
      baselineY: promptLayoutY,
      ascent: 31,
      descent: 10,
      width: c.measureText(pl.text).width,
      scrollable: true,
      paragraphId: promptParaBase + pl.paragraphOffset,
    });
    promptLayoutY += 44;
  }
  paragraphSeq =
    promptParaBase +
    (promptLines[promptLines.length - 1]?.paragraphOffset ?? 0) +
    1;
  layoutY += promptBoxH + gap2;

  const findingsTitleLineIdx = lines.length;
  lines.push({
    text: "档案记录",
    joinAfter: "\n",
    font: findingsTitleFont,
    x: padX,
    baselineY: layoutY,
    ascent: 27,
    descent: 8,
    width: (() => {
      c.font = findingsTitleFont;
      return c.measureText("档案记录").width;
    })(),
    scrollable: true,
    paragraphId: paragraphSeq++,
  });
  layoutY += findingsTitleH;

  const findingsLineIndices: number[] = [];
  c.font = findingsBodyFont;
  for (const entryLines of findingsEntries) {
    const entryParaBase = paragraphSeq;
    for (const fl of entryLines) {
      const idx = lines.length;
      findingsLineIndices.push(idx);
      lines.push({
        text: fl.text,
        joinAfter: fl.joinAfter,
        font: findingsBodyFont,
        x: padX,
        baselineY: layoutY,
        ascent: 29,
        descent: 10,
        width: c.measureText(fl.text).width,
        scrollable: true,
        paragraphId: entryParaBase + fl.paragraphOffset,
      });
      layoutY += 44;
    }
    paragraphSeq =
      entryParaBase +
      (entryLines[entryLines.length - 1]?.paragraphOffset ?? 0) +
      1;
  }

  const hostLineIdx = lines.length;
  const hostBaselineY = h - COVER_PAD - 20;
  c.font = hostFont;
  lines.push({
    text: hostText,
    joinAfter: "",
    font: hostFont,
    x: padX,
    baselineY: hostBaselineY,
    ascent: 22,
    descent: 7,
    width: c.measureText(hostText).width,
    scrollable: false,
    paragraphId: paragraphSeq++,
  });

  const normSelection = normalizeTextSelection(state.selection, lines);
  const paintLineHighlight = (lineIndex: number) => {
    if (!normSelection) return;
    const rect = computeLineHighlightRect(
      c,
      lines[lineIndex],
      lineIndex,
      normSelection,
      clampedScroll,
    );
    if (!rect) return;
    c.save();
    roundedRectPath(c, rect.x - 3, rect.y, rect.w + 6, rect.h, 4);
    c.fillStyle = HIGHLIGHTER_YELLOW;
    c.fill();
    c.restore();
  };

  // Paint metadata highlight then metadata ink
  paintLineHighlight(metaLineIdx);
  for (const run of metaRuns) {
    c.font = run.font;
    c.fillStyle = run.color;
    c.fillText(run.text, run.x, metaBaselineY);
  }

  let openSourceRect: RectBox | null = null;
  if (record?.source) {
    const hoverOpen = state.hovered === "card-open-source";
    c.textAlign = "right";
    c.fillStyle = hoverOpen ? "#171410" : "#3d352c";
    c.font = hoverOpen
      ? "700 29px MiSans, sans-serif"
      : "600 29px MiSans, sans-serif";
    const ow = c.measureText(openLabel).width;
    c.fillText(openLabel, w - padX, metaBaselineY);
    if (hoverOpen) {
      c.fillRect(w - padX - ow, COVER_PAD + 65, ow, 2.5);
    }
    openSourceRect = {
      x: w - padX - ow - 14,
      y: COVER_PAD + 24,
      w: ow + 28,
      h: 48,
    };
  }

  // Hairline divider under top metadata bar
  c.strokeStyle = "rgba(92, 78, 62, 0.20)";
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(padX, headerBottomY);
  c.lineTo(w - padX, headerBottomY);
  c.stroke();

  let copyPromptRect: RectBox | null = null;

  c.save();
  c.beginPath();
  c.rect(padX - 4, bodyRect.y, contentW + 8, bodyRect.h);
  c.clip();

  let cursorY = bodyRect.y + 34 - clampedScroll;

  // Section 1: 描述
  c.textAlign = "left";
  paintLineHighlight(descTitleLineIdx);
  c.fillStyle = "#5a4e41";
  c.font = descTitleFont;
  c.fillText("描述", padX, cursorY);
  cursorY += descTitleH;

  for (const idx of descLineIndices) {
    paintLineHighlight(idx);
    c.fillStyle = "#171410";
    c.font = descBodyFont;
    c.fillText(lines[idx].text, padX, cursorY);
    cursorY += 50;
  }
  cursorY += gap1;

  // Section 2: 第一轮提示词
  paintLineHighlight(promptTitleLineIdx);
  c.fillStyle = "#5a4e41";
  c.font = promptTitleFont;
  c.fillText("第一轮提示词", padX, cursorY);

  const hoverCardCopy =
    Boolean(promptText) && state.hovered === "card-copy-prompt";
  if (promptText) {
    const cardCopyLabel = state.copied ? "已复制 ✓" : "复制提示词";
    c.textAlign = "right";
    c.fillStyle = state.copied
      ? "#2f523c"
      : hoverCardCopy
        ? "#171410"
        : "#3d352c";
    c.font =
      hoverCardCopy || state.copied
        ? "700 27px MiSans, sans-serif"
        : "600 27px MiSans, sans-serif";
    const cwText = c.measureText(cardCopyLabel).width;
    c.fillText(cardCopyLabel, w - padX, cursorY);
    if (hoverCardCopy && !state.copied) {
      c.fillRect(w - padX - cwText, cursorY + 6, cwText, 2.5);
    }
    const buttonTop = Math.max(cursorY - 32, bodyRect.y);
    const buttonBottom = Math.min(cursorY + 12, bodyRect.y + bodyRect.h);
    if (buttonTop < buttonBottom) {
      copyPromptRect = {
        x: w - padX - cwText - 14,
        y: buttonTop,
        w: cwText + 28,
        h: buttonBottom - buttonTop,
      };
    }
  }

  cursorY += promptTitleH - 12;

  // Subtle recessed warm-paper prompt container
  c.textAlign = "left";
  roundedRectPath(c, padX, cursorY, contentW, promptBoxH, 8);
  c.fillStyle = hoverCardCopy ? "#fffaf0" : "#f3ede1";
  c.fill();
  c.strokeStyle = hoverCardCopy
    ? "rgba(23, 20, 16, 0.42)"
    : "rgba(92, 78, 62, 0.22)";
  c.lineWidth = 1.6;
  c.stroke();

  let pyLine = cursorY + promptBoxPad + 27;
  for (const idx of promptLineIndices) {
    paintLineHighlight(idx);
    c.fillStyle = "#171410";
    c.font = promptBodyFont;
    c.fillText(lines[idx].text, padX + 24, pyLine);
    pyLine += 44;
  }
  cursorY += promptBoxH + gap2;

  // Section 3: 档案记录
  paintLineHighlight(findingsTitleLineIdx);
  c.fillStyle = "#5a4e41";
  c.font = findingsTitleFont;
  c.fillText("档案记录", padX, cursorY);
  cursorY += findingsTitleH;

  for (const idx of findingsLineIndices) {
    paintLineHighlight(idx);
    c.fillStyle = "#2b2823";
    c.font = findingsBodyFont;
    c.fillText(lines[idx].text, padX, cursorY);
    cursorY += 44;
  }

  c.restore();

  // Minimalist scrollbar thumb if scrollable
  if (maxScroll > 0) {
    const trackX = w - padX + 24;
    const trackH = bodyRect.h;
    const thumbH = Math.max(48, (bodyRect.h / totalContentH) * trackH);
    const thumbY =
      bodyRect.y + (clampedScroll / maxScroll) * (trackH - thumbH);
    c.fillStyle = "rgba(92, 78, 62, 0.16)";
    c.fillRect(trackX, bodyRect.y, 4, trackH);
    c.fillStyle = "rgba(43, 40, 35, 0.5)";
    c.fillRect(trackX, thumbY, 4, thumbH);
  }

  // Quiet bottom hairline & source host stamp
  c.strokeStyle = "rgba(92, 78, 62, 0.16)";
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(padX, footerTopY);
  c.lineTo(w - padX, footerTopY);
  c.stroke();

  c.textAlign = "left";
  paintLineHighlight(hostLineIdx);
  c.fillStyle = "rgba(92, 82, 70, 0.78)";
  c.font = hostFont;
  c.fillText(hostText, padX, hostBaselineY);

  let copySelectionRect: RectBox | null = null;
  if (normSelection || state.selectionCopied) {
    const hoverCopySelection = state.hovered === "card-copy-selection";
    const selectionLabel = state.selectionCopied
      ? "已复制 ✓"
      : "复制选中  Ctrl+C";
    c.textAlign = "right";
    c.fillStyle = state.selectionCopied
      ? "#2f523c"
      : hoverCopySelection
        ? "#171410"
        : "#3d352c";
    c.font =
      hoverCopySelection || state.selectionCopied
        ? "700 24px MiSans, sans-serif"
        : "600 24px MiSans, sans-serif";
    const sw = c.measureText(selectionLabel).width;
    c.fillText(selectionLabel, w - padX, hostBaselineY);
    if (hoverCopySelection && !state.selectionCopied) {
      c.fillRect(w - padX - sw, hostBaselineY + 6, sw, 2.5);
    }
    copySelectionRect = {
      x: w - padX - sw - 14,
      y: footerTopY + 4,
      w: sw + 28,
      h: h - COVER_PAD - footerTopY - 4,
    };
  }
  c.restore();

  // Hairline ink-well border matching photo print inner frame
  roundedRectPath(c, innerX, innerY, innerW, innerH, COVER_INNER_RADIUS);
  c.strokeStyle = "rgba(82, 68, 52, 0.22)";
  c.lineWidth = 1.5;
  c.stroke();

  // Smooth anti-aliased rounded die-cut silhouette mask matching photo print
  c.save();
  c.globalCompositeOperation = "destination-in";
  roundedRectPath(
    c,
    COVER_DIE_CUT_INSET,
    COVER_DIE_CUT_INSET,
    w - COVER_DIE_CUT_INSET * 2,
    h - COVER_DIE_CUT_INSET * 2,
    COVER_OUTER_RADIUS,
  );
  c.fillStyle = "#000000";
  c.fill();
  c.restore();

  c.restore();
  return {
    maxScroll,
    closeRect: null,
    copyPromptRect,
    openSourceRect,
    copySelectionRect,
    bodyRect,
    lines,
    clampedScroll,
  };
}

export function hitTestDetailUnderlayCard(
  cx: number,
  cy: number,
  layout: PulloutCardLayout,
): PulloutCardHotspot | null {
  if (
    cx < COVER_DIE_CUT_INSET ||
    cx > COVER_CANVAS_W - COVER_DIE_CUT_INSET ||
    cy < COVER_DIE_CUT_INSET ||
    cy > COVER_CANVAS_H - COVER_DIE_CUT_INSET
  ) {
    return null;
  }
  if (inRect(cx, cy, layout.copyPromptRect)) return "card-copy-prompt";
  if (inRect(cx, cy, layout.openSourceRect, 6)) return "card-open-source";
  if (inRect(cx, cy, layout.copySelectionRect)) return "card-copy-selection";
  if (
    cx >= COVER_PAD &&
    cx <= COVER_CANVAS_W - COVER_PAD &&
    cy >= COVER_PAD &&
    cy <= COVER_CANVAS_H - COVER_PAD
  ) {
    return "card-body";
  }
  return null;
}
