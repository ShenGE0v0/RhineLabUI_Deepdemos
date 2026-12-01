import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { loadContent, localCoverPath } from "./archive-content.mjs";

const root = resolve("dist");
const content = await loadContent();
const covers = new Set(
  content.records.map(({ cover }) => localCoverPath(cover)).filter(Boolean),
);
const rawEntries = await readdir(root, { recursive: true });
const allFiles = [];
for (const entry of rawEntries) {
  const normalized = entry.replaceAll("\\", "/");
  if ((await stat(resolve(root, entry))).isFile()) {
    allFiles.push(normalized);
  }
}

// Stratified PWA precache: only core shell, JS/CSS bundles, versioned GLB,
// provider SVGs, icons and license notices are precached on
// install (<= 120 files). Font shards (.woff2) and covers are cached on demand
// at runtime by sw.js when provided externally; this data-free build has no covers.
// Initial offline installation never downloads unused
// unicode-range font shards.
const files = allFiles
  .filter(
    (path) =>
      path === "index.html" ||
      path === "manifest.webmanifest" ||
      path === "favicon.svg" ||
      /^(assets|icons|archives|licenses)\/[^/]+\.[^/]+$/.test(path) ||
      /^assets\/model-providers\/[a-z\d-]+\.svg$/.test(path) ||
      path === "fonts/NOTICE.txt" ||
      path === "fonts/MiSans-license.pdf",
  )
  .filter((path) => !/^assets\/archive-cassette\.glb$/.test(path))
  .sort();

if (!files.some((path) => /^assets\/index-.*\.js$/.test(path))) {
  throw Error("Build the application before generating the offline cache.");
}
const allSet = new Set(allFiles);
for (const cover of covers) {
  if (!allSet.has(cover)) throw Error(`Missing built cover: ${cover}`);
}
const runtimeFontShards = allFiles
  .filter((path) => /^fonts\/misans-webfont-4\.3\.1\/[^/]+\/\d+\.woff2$/.test(path))
  .sort();
const runtimeCovers = [...covers].sort();

const worker = await readFile("scripts/pwa-worker.js", "utf8");
const hash = createHash("sha256").update(worker);
let bytes = 0;
for (const file of files) {
  const data = await readFile(resolve(root, file));
  hash.update(file).update(data);
  bytes += data.length;
}
// Fold unhashed runtime cover contents into the release version hash so
// replacing a cover invalidates the cache without increasing precache size.
for (const cover of runtimeCovers) {
  const data = await readFile(resolve(root, cover));
  hash.update(cover).update(data);
}
const version = hash.digest("hex").slice(0, 16);
await writeFile(
  resolve(root, "sw.js"),
  worker
    .replace("__CACHE_VERSION__", JSON.stringify(version))
    .replace("__PRECACHE_FILES__", JSON.stringify(files)),
);
await writeFile(
  resolve(root, "pwa-build.json"),
  JSON.stringify(
    {
      version,
      bytes,
      files,
      runtimeCache: {
        fontShards: runtimeFontShards.length,
        covers: runtimeCovers.length,
      },
    },
    null,
    2,
  ),
);
console.log(
  `Offline precache ${version}: ${files.length} files, ${(bytes / 1024 / 1024).toFixed(1)} MiB (runtime on-demand: ${runtimeFontShards.length} font shards, ${runtimeCovers.length} covers).`,
);
