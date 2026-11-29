import assert from "node:assert/strict";
import { viewportLayout, archiveFraming } from "../src/viewport-layout.ts";
import { renderDimensions, qualityPresets } from "../src/render-quality.ts";

for (const [w, h, touch] of [
  [1920, 1080, false],
  [2560, 1080, false],
  [1280, 1024, false],
  [667, 375, true],
  [844, 390, true],
  [932, 430, true],
  [390, 844, true],
  [320, 568, true],
  [768, 1024, true],
  [820, 1180, true],
  [1024, 1366, true],
  [1024, 768, true],
  [1180, 820, true],
  [1366, 1024, true],
]) {
  const layout = viewportLayout(w, h, touch);
  assert.ok(Math.abs(layout.width * layout.scale - w) < 1e-8);
  assert.ok(Math.abs(layout.height * layout.scale - h) < 1e-8);
  assert.equal(layout.orientation, w / h < 1.05 ? "portrait" : "landscape");
  const shot = archiveFraming(layout.width, layout.height, 7.33);
  assert.ok(shot.span >= 7.33 && shot.previewY > 0 && shot.previewY < 1);
  const render = renderDimensions(
    qualityPresets.original,
    layout.width,
    layout.height,
    layout.scale,
    3,
    16384,
  );
  assert.ok(
    render.width >= w,
    "CSS-sized phones and tablets must not retain the old 1920px scale factor",
  );
  assert.ok(render.width * render.height <= 8294400 + 5000);
}
assert.deepEqual(viewportLayout(1920, 1080, false), {
  width: 1920,
  height: 1080,
  scale: 1,
  kind: "desktop",
  orientation: "landscape",
});
assert.equal(viewportLayout(390, 844, true).kind, "phone");
assert.equal(viewportLayout(844, 390, true).kind, "phone");
assert.equal(viewportLayout(768, 1024, true).kind, "tablet");
assert.equal(viewportLayout(1024, 768, true).kind, "tablet");
assert.equal(viewportLayout(1180, 820, true).kind, "tablet");
assert.equal(archiveFraming(1920, 1080, 7.33).span, 7.33);
assert.equal(archiveFraming(1920, 1080, 7.33).previewY, 0.5);
console.log("Viewport, reference framing and render resolution checks passed.");
