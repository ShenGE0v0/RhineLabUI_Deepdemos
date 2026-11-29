import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// The REF cassette has no old optical-core / optical-lenses subassembly. Its
// "internal" stack is the printed card sandwiched between the acrylic tube,
// the front glass and the mint frame. Keep that contract explicit so a future
// export cannot silently drop the glass again.
globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({
  width: 1,
  height: 1,
  close() {},
});

const bytes = await readFile(
  new URL("../public/assets/archive-cassette.glb", import.meta.url),
);
const scene = (
  await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    "",
  )
).scene;
scene.updateMatrixWorld(true);

const layers = [];
const surfaces = new Set();
scene.traverse((mesh) => {
  if (!mesh.isMesh) return;
  const name = mesh.material.name.replace(/\.\d+$/, "");
  surfaces.add(name);
  if (["REF_Acrylic", "REF_CardPrint", "REF_Glass", "REF_FrameMint"].includes(name))
    layers.push({ name, box: new THREE.Box3().setFromObject(mesh) });
});

assert.ok(surfaces.has("REF_Glass"));
assert.ok(surfaces.has("REF_CardPrint"));
assert.ok(surfaces.has("REF_FrameMint"));
assert.ok(surfaces.has("REF_Acrylic"));
assert.ok(!surfaces.has("optical-core"));
assert.ok(!surfaces.has("optical-lenses"));
assert.ok(!surfaces.has("REF_shadow_catcher"));

const unionLayer = (name) => {
  const list = layers.filter((layer) => layer.name === name);
  assert.ok(list.length >= 1, `Missing REF layer: ${name}`);
  const box = list[0].box.clone();
  for (let i = 1; i < list.length; i++) box.union(list[i].box);
  return { count: list.length, box };
};
const acrylic = unionLayer("REF_Acrylic");
const card = unionLayer("REF_CardPrint");
const glass = unionLayer("REF_Glass");
const frame = unionLayer("REF_FrameMint");
assert.equal(acrylic.count, 1);
assert.equal(card.count, 2);
assert.equal(glass.count, 1);
assert.equal(frame.count, 2);

const cardBox = card.box;
const glassBox = glass.box;
const acrylicBox = acrylic.box;
const frameBox = frame.box;
assert.ok(cardBox.min.z > acrylicBox.min.z);
assert.ok(glassBox.min.z > cardBox.max.z);
assert.ok(
  Math.abs(glassBox.min.z - 0.049) < 1e-3 &&
    Math.abs(glassBox.max.z - 0.0505) < 1e-3,
  "REF_Glass keeps its thin front-panel depth",
);
assert.ok(
  Math.abs(cardBox.min.z + 0.03) < 1e-3 &&
    Math.abs(cardBox.max.z - 0.048) < 1e-3,
  "REF_CardPrint spans both the front and back printed faces",
);
assert.ok(
  frameBox.max.z > glassBox.max.z && frameBox.min.z < cardBox.min.z,
  "Mint frame wraps both the front glass and the rear card",
);

console.log(
  JSON.stringify(
    {
      passed: true,
      surfaces: [...surfaces].sort(),
      cardDepth: [cardBox.min.z, cardBox.max.z],
      glassDepth: [glassBox.min.z, glassBox.max.z],
      acrylicDepth: [acrylicBox.min.z, acrylicBox.max.z],
      retiredParts: ["optical-core", "optical-lenses"],
    },
    null,
    2,
  ),
);
