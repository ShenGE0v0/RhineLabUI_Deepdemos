import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import {
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  readdir,
  rm,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join, sep } from "node:path";
import test from "node:test";
import { trimBuild } from "./trim-build.mjs";

const fontRoot = "fonts/misans-webfont-4.3.1/";
const model = "assets/archive-cassette.0123456789abcdef.glb";
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "rhine-build-size-"));
  t.after(async () => {
    if (!resolve(root).startsWith(resolve(tmpdir()) + sep))
      throw new Error("Unexpected fixture directory");
    await rm(root, { recursive: true, force: true });
  });
  const put = async (path, value) => {
    const file = join(root, path);
    await mkdir(resolve(file, ".."), { recursive: true });
    await writeFile(file, value);
  };
  await put(model, "versioned model");
  await put("assets/archive-cassette.glb", "duplicate model");
  await put(
    "assets/app.css",
    `@font-face{src:url('/${fontRoot}regular/0.woff2')}`,
  );
  await put(`${fontRoot}regular/0.woff2`, "referenced font");
  await put(`${fontRoot}light/0.woff2`, "unused font");
  await put(`${fontRoot}regular/upstream.css.txt`, "source metadata");
  await put("fonts/NOTICE.txt", "attribution");
  await put("fonts/MiSans-license.pdf", "license");
  await put("assets/new-feature.svg", "unrelated future asset");
  return { root, put };
}

test("trimming keeps referenced font/model bytes, notices and unrelated assets and is repeatable", async (t) => {
  const { root } = await fixture(t);
  const result = await trimBuild(root);
  assert.equal(result.removedFiles, 3);
  assert.equal(result.fontShards, 1);
  assert.equal(
    await readFile(join(root, `${fontRoot}regular/0.woff2`), "utf8"),
    "referenced font",
  );
  assert.equal(await readFile(join(root, model), "utf8"), "versioned model");
  assert.equal(
    await readFile(join(root, "fonts/NOTICE.txt"), "utf8"),
    "attribution",
  );
  assert.equal(
    await readFile(join(root, "fonts/MiSans-license.pdf"), "utf8"),
    "license",
  );
  assert.equal(
    await readFile(join(root, "assets/new-feature.svg"), "utf8"),
    "unrelated future asset",
  );
  assert.equal((await trimBuild(root)).removedFiles, 0);
});

test("a missing font aborts trimming before any generated file is removed", async (t) => {
  const { root, put } = await fixture(t);
  await put(
    "assets/lazy.css",
    `@font-face{src:url(/${fontRoot}bold/99.woff2)}`,
  );
  const before = (await readdir(root, { recursive: true })).sort();
  await assert.rejects(trimBuild(root), /Missing referenced font/);
  assert.deepEqual((await readdir(root, { recursive: true })).sort(), before);
});

test("relative, uppercase, version-query and subpath font URLs are retained", async (t) => {
  const { root, put } = await fixture(t);
  await put(`${fontRoot}bold/2.woff2`, "relative font");
  await put(`${fontRoot}demibold/3.woff2`, "uppercase font");
  await put(`${fontRoot}regular/4.woff2`, "subpath font");
  await put(`${fontRoot}bold/5.woff2`, "nested subpath font");
  await put(
    "assets/lazy.css",
    `@font-face{src:url("../${fontRoot}bold/2.woff2?v=1#font")} @font-face{src:URL('/${fontRoot}demibold/3.woff2')} @font-face{src:url('/deepdemos/${fontRoot}regular/4.woff2')} @font-face{src:url('/static/v2/${fontRoot}bold/5.woff2')}`,
  );
  assert.equal((await trimBuild(root)).fontShards, 5);
  assert.equal(
    await readFile(join(root, `${fontRoot}bold/2.woff2`), "utf8"),
    "relative font",
  );
  assert.equal(
    await readFile(join(root, `${fontRoot}demibold/3.woff2`), "utf8"),
    "uppercase font",
  );
  assert.equal(
    await readFile(join(root, `${fontRoot}regular/4.woff2`), "utf8"),
    "subpath font",
  );
  assert.equal(
    await readFile(join(root, `${fontRoot}bold/5.woff2`), "utf8"),
    "nested subpath font",
  );
});

test("malformed MiSans font URLs abort instead of being ignored", async (t) => {
  for (const bad of [
    `/deepdemos/${fontRoot}regular/sub/1.woff2`,
    "/deepdemos/misans-webfont-4.3.1/regular/1.woff2",
  ]) {
    const { root, put } = await fixture(t);
    await put("assets/bad.css", `@font-face{src:url('${bad}')}`);
    const before = (await readdir(root, { recursive: true })).sort();
    await assert.rejects(trimBuild(root), /Unexpected font URL/);
    assert.deepEqual((await readdir(root, { recursive: true })).sort(), before);
  }
});

test("ambiguous CSS URL escapes abort pruning", async (t) => {
  const { root, put } = await fixture(t);
  await put(
    "assets/lazy.css",
    String.raw`@font-face{src:url('/fonts/misans-webfont-4.3.1/regular/\32 .woff2')}`,
  );
  await assert.rejects(trimBuild(root), /Unsupported CSS URL escape/);
  assert.equal(
    await readFile(join(root, "assets/archive-cassette.glb"), "utf8"),
    "duplicate model",
  );
});

test("escaped URL function names abort before any deletion", async (t) => {
  const { root, put } = await fixture(t);
  await put(`${fontRoot}regular/2.woff2`, "escaped reference");
  await put(
    "assets/lazy.css",
    String.raw`@font-face{src:u\72l('/fonts/misans-webfont-4.3.1/regular/2.woff2')}`,
  );
  const before = (await readdir(root, { recursive: true })).sort();
  await assert.rejects(trimBuild(root), /Unsupported escaped CSS function/);
  assert.deepEqual((await readdir(root, { recursive: true })).sort(), before);
});

function codepoints(css) {
  const result = new Set();
  for (const [, range] of css.matchAll(/unicode-range:([^;}]+)/gi)) {
    for (const token of range.split(",")) {
      const [start, end = start] = token
        .trim()
        .replace(/^U\+/i, "")
        .split("-")
        .map((hex) => parseInt(hex, 16));
      for (let point = start; point <= end; point++) result.add(point);
    }
  }
  return result;
}

test("all used MiSans weights retain their complete upstream character coverage", async () => {
  const css = await readFile(
    new URL("../src/fonts.css", import.meta.url),
    "utf8",
  );
  for (const [weight, name] of [
    [400, "regular"],
    [600, "demibold"],
    [700, "bold"],
  ]) {
    const blocks = [...css.matchAll(/@font-face\s*\{[^}]+\}/g)]
      .map(([block]) => block)
      .filter((block) => block.includes(`font-weight:${weight};`));
    const upstream = await readFile(
      new URL(`../public/${fontRoot}${name}/upstream.css.txt`, import.meta.url),
      "utf8",
    );
    assert.deepEqual(codepoints(blocks.join("\n")), codepoints(upstream));
  }
  assert.equal(css.includes("font-weight:300;"), false);
  assert.equal(
    existsSync(new URL(`../public/${fontRoot}light`, import.meta.url)),
    false,
  );
  assert.match(
    await readFile(
      new URL(
        "../src/components/archive-showcase/SearchModal.module.css",
        import.meta.url,
      ),
      "utf8",
    ),
    /\.empty-results > span\s*\)\s*\{[^}]*font-weight: 300;/,
  );
  assert.match(
    await readFile(
      new URL(
        "../src/components/archive-showcase/SearchModal.tsx",
        import.meta.url,
      ),
      "utf8",
    ),
    /className="empty-results">\s*<span>∅<\/span>/,
  );
});
