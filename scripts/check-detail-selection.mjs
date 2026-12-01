import assert from "node:assert/strict";
import test from "node:test";
import {
  HIGHLIGHTER_YELLOW,
  computeLineHighlightRect,
  expandParagraphSelection,
  expandWordSelection,
  extractSelectedText,
  hitTestSelectionPoint,
  normalizeTextSelection,
  selectAllSelection,
} from "../src/detail-card-selection.ts";

function createStubMeasurer(charWidth = 10) {
  return {
    font: "500 30px MiSans, sans-serif",
    measureText(text) {
      return { width: Array.from(text).length * charWidth };
    },
  };
}

function makeSampleLines() {
  return [
    {
      text: "X-001   ·   分类 艺术生成",
      joinAfter: "\n",
      font: "600 27px MiSans, sans-serif",
      x: 72,
      baselineY: 76,
      ascent: 27,
      descent: 8,
      width: 170,
      scrollable: false,
      paragraphId: 0,
      runs: [
        { start: 0, end: 12, font: "600 27px MiSans, sans-serif", x: 72, width: 120 },
        { start: 12, end: 14, font: "600 20px MiSans, sans-serif", x: 192, width: 20 },
        { start: 14, end: 19, font: "700 27px MiSans, sans-serif", x: 218, width: 50 },
      ],
    },
    {
      text: "你好世界",
      joinAfter: "",
      font: "500 35px MiSans, sans-serif",
      x: 72,
      baselineY: 160,
      ascent: 35,
      descent: 11,
      width: 40,
      scrollable: true,
      paragraphId: 1,
    },
    {
      text: "微型景观",
      joinAfter: "\n",
      font: "500 35px MiSans, sans-serif",
      x: 72,
      baselineY: 210,
      ascent: 35,
      descent: 11,
      width: 40,
      scrollable: true,
      paragraphId: 1,
    },
    {
      text: "Hello",
      joinAfter: " ",
      font: "500 31px MiSans, sans-serif",
      x: 96,
      baselineY: 280,
      ascent: 31,
      descent: 10,
      width: 50,
      scrollable: true,
      paragraphId: 2,
    },
    {
      text: "three.js world 😀!",
      joinAfter: "\n",
      font: "500 31px MiSans, sans-serif",
      x: 96,
      baselineY: 324,
      ascent: 31,
      descent: 10,
      width: 170,
      scrollable: true,
      paragraphId: 2,
    },
    {
      text: "deepdemos.top",
      joinAfter: "",
      font: "500 22px monospace",
      x: 72,
      baselineY: 994,
      ascent: 22,
      descent: 7,
      width: 130,
      scrollable: false,
      paragraphId: 3,
    },
  ];
}

const BODY_RECT = { x: 72, y: 126, w: 1808, h: 820 };

test("normalizes forward, backward, and collapsed selections safely", () => {
  const lines = makeSampleLines();
  assert.equal(HIGHLIGHTER_YELLOW, "rgba(255, 218, 42, 0.84)");

  assert.equal(
    normalizeTextSelection(
      { anchor: { lineIndex: 1, charIndex: 2 }, focus: { lineIndex: 1, charIndex: 2 } },
      lines,
    ),
    null,
  );

  const backward = normalizeTextSelection(
    { anchor: { lineIndex: 4, charIndex: 5 }, focus: { lineIndex: 1, charIndex: 1 } },
    lines,
  );
  assert.deepEqual(backward, {
    start: { lineIndex: 1, charIndex: 1 },
    end: { lineIndex: 4, charIndex: 5 },
  });

  const clamped = normalizeTextSelection(
    { anchor: { lineIndex: -3, charIndex: -5 }, focus: { lineIndex: 99, charIndex: 999 } },
    lines,
  );
  assert.deepEqual(clamped, {
    start: { lineIndex: 0, charIndex: 0 },
    end: { lineIndex: lines.length - 1, charIndex: lines[lines.length - 1].text.length },
  });
});

test("extractSelectedText preserves soft CJK joins, English soft spaces, and paragraph breaks", () => {
  const lines = makeSampleLines();

  // CJK soft wrap joins without injecting a newline or space
  assert.equal(
    extractSelectedText(lines, {
      anchor: { lineIndex: 1, charIndex: 2 },
      focus: { lineIndex: 2, charIndex: 2 },
    }),
    "世界微型",
  );

  // English soft wrap restores the dropped space between wrapped lines
  assert.equal(
    extractSelectedText(lines, {
      anchor: { lineIndex: 3, charIndex: 0 },
      focus: { lineIndex: 4, charIndex: 8 },
    }),
    "Hello three.js",
  );

  // Cross-paragraph selection keeps real newline breaks
  assert.equal(
    extractSelectedText(lines, {
      anchor: { lineIndex: 2, charIndex: 2 },
      focus: { lineIndex: 3, charIndex: 5 },
    }),
    "景观\nHello",
  );

  // Zero-character trailing/leading boundaries must not inject dangling spaces/newlines
  assert.equal(
    extractSelectedText(lines, {
      anchor: { lineIndex: 3, charIndex: 0 },
      focus: { lineIndex: 4, charIndex: 0 },
    }),
    "Hello",
  );
  assert.equal(
    extractSelectedText(lines, {
      anchor: { lineIndex: 3, charIndex: 5 },
      focus: { lineIndex: 4, charIndex: 8 },
    }),
    "three.js",
  );
  assert.equal(
    extractSelectedText(lines, {
      anchor: { lineIndex: 3, charIndex: 5 },
      focus: { lineIndex: 4, charIndex: 0 },
    }),
    "",
  );
});

test("hitTestSelectionPoint resolves multi-run metadata, scrolled lines, clamping, and surrogate pairs", () => {
  const ctx = createStubMeasurer(10);
  const lines = makeSampleLines();

  // Metadata multi-run hit inside "分类 艺术生成" (starts at x=218)
  const metaHit = hitTestSelectionPoint(ctx, lines, 238, 70, 0, BODY_RECT);
  assert.deepEqual(metaHit, { lineIndex: 0, charIndex: 16 });

  // Scrolled body hit: line 4 baselineY=324, with scrollY=100 -> screen baseline=224
  const scrolledHit = hitTestSelectionPoint(ctx, lines, 96 + 160, 210, 100, BODY_RECT);
  assert.equal(scrolledHit?.lineIndex, 4);
  // Surrogate pair "😀" at indices 15..17 must never land on index 16
  assert.notEqual(scrolledHit?.charIndex, 16);

  // Footer hit below bodyRect
  const footerHit = hitTestSelectionPoint(ctx, lines, 72 + 40, 990, 0, BODY_RECT);
  assert.deepEqual(footerHit, { lineIndex: 5, charIndex: 4 });
});

test("expandWordSelection, expandParagraphSelection, and selectAllSelection select expected ranges", () => {
  const lines = makeSampleLines();

  const wordSel = expandWordSelection(lines, { lineIndex: 4, charIndex: 10 });
  assert.equal(extractSelectedText(lines, wordSel), "world");

  const paraSel = expandParagraphSelection(lines, { lineIndex: 2, charIndex: 1 });
  assert.deepEqual(paraSel, {
    anchor: { lineIndex: 1, charIndex: 0 },
    focus: { lineIndex: 2, charIndex: 4 },
  });
  assert.equal(extractSelectedText(lines, paraSel), "你好世界微型景观");

  const allSel = selectAllSelection(lines);
  assert.equal(
    extractSelectedText(lines, allSel),
    "X-001   ·   分类 艺术生成\n你好世界微型景观\nHello three.js world 😀!\ndeepdemos.top",
  );
});

test("computeLineHighlightRect tracks scroll offsets and skips trailing zero-char lines", () => {
  const ctx = createStubMeasurer(10);
  const lines = makeSampleLines();
  const norm = normalizeTextSelection(
    {
      anchor: { lineIndex: 1, charIndex: 1 },
      focus: { lineIndex: 3, charIndex: 0 },
    },
    lines,
  );

  const r1 = computeLineHighlightRect(ctx, lines[1], 1, norm, 40);
  assert.deepEqual(r1, {
    x: 82,
    y: 160 - 40 - 35,
    w: 30,
    h: 46,
  });

  const r2 = computeLineHighlightRect(ctx, lines[2], 2, norm, 40);
  assert.deepEqual(r2, {
    x: 72,
    y: 210 - 40 - 35,
    w: 40,
    h: 46,
  });

  // Trailing line at charIndex 0 should not paint a stray box
  assert.equal(computeLineHighlightRect(ctx, lines[3], 3, norm, 40), null);
});
