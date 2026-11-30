import { mkdir, readFile, writeFile, readdir, rm, stat } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";

// Package the full dist/ output minus an explicit blacklist so newly built
// same-origin assets are never silently dropped when PWA precaching is tiered.
const source = resolve("dist");
const metadata = JSON.parse(
  await readFile(resolve(source, "pwa-build.json"), "utf8"),
);
if (!/^[a-f0-9]{16}$/.test(metadata.version)) {
  throw Error("Invalid PWA release version.");
}

function isBlacklisted(path) {
  return (
    path === "assets/archive-cassette.glb" ||
    /^fonts\/misans-webfont-4\.3\.1\/[^/]+\/upstream\.css\.txt$/.test(path) ||
    path === "fonts/misans-webfont-4.3.1/source.json" ||
    path === "fonts/misans-webfont-4.3.1/UPSTREAM-README.md"
  );
}

const rawEntries = await readdir(source, { recursive: true });
const distFiles = [];
for (const entry of rawEntries) {
  const normalized = entry.replaceAll("\\", "/");
  if ((await stat(resolve(source, entry))).isFile()) {
    distFiles.push(normalized);
  }
}
distFiles.sort();

const files = distFiles.filter((path) => !isBlacklisted(path));
const excluded = distFiles.filter((path) => isBlacklisted(path));

// Strict subset & diff invariant: packaged ⊂ dist and dist − packaged === blacklist.
const packagedSet = new Set(files);
const diff = distFiles.filter((path) => !packagedSet.has(path));
if (
  diff.length !== excluded.length ||
  diff.some((path, index) => path !== excluded[index])
) {
  throw Error(`Unexpected Cloudflare package diff: ${diff.join(", ")}`);
}
for (const required of [
  ...metadata.files,
  "sw.js",
  "pwa-build.json",
  "update.html",
  "update.js",
]) {
  if (!packagedSet.has(required)) {
    throw Error(`Missing required release file in dist/: ${required}`);
  }
}

// Pages Git builds need a stable output path; clear it so repeated runs never leave stale hashed files.
const isCfPages = process.env.CF_PAGES === "1";
const output = resolve(
  "release/cloudflare",
  isCfPages ? "site" : metadata.version,
);
if (isCfPages) await rm(output, { recursive: true, force: true });

const entries = [];
for (const path of files) {
  const from = resolve(source, path);
  if (!from.startsWith(source + sep)) {
    throw Error(`Invalid release path: ${path}`);
  }
  const bytes = await readFile(from);
  if (bytes.length > 25 * 1024 * 1024) {
    throw Error(`Cloudflare file exceeds 25 MiB: ${path}`);
  }
  entries.push({ path, bytes });
}
if (files.length + 2 > 20000) {
  throw Error("Cloudflare free plan file count exceeded.");
}
await mkdir(output, { recursive: true });
const allowed = new Set([...files, "_headers", "404.html"]);
for (const path of await readdir(output, { recursive: true })) {
  if (
    (await stat(resolve(output, path))).isFile() &&
    !allowed.has(path.replaceAll("\\", "/"))
  ) {
    throw Error(`Unexpected existing file in package: ${path}`);
  }
}
for (const { path, bytes } of entries) {
  const target = resolve(output, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, bytes);
}
const immutable = files.filter(
  (path) =>
    /^assets\/archive-cassette\.[a-f0-9]{16}\.glb$/.test(path) ||
    /^assets\/.+-[a-zA-Z0-9_-]{8}\.(js|css)$/.test(path),
);
const headers = [
  "/fonts/misans-webfont-4.3.1/*\n  Cache-Control: public, max-age=31536000, immutable",
  ...immutable.map(
    (path) => `/${path}\n  Cache-Control: public, max-age=31536000, immutable`,
  ),
  ...["/", "/index.html", "/update*", "/sw.js"].map(
    (path) => `${path}\n  Cache-Control: no-cache, no-store, must-revalidate`,
  ),
  ...["/manifest.webmanifest", "/pwa-build.json"].map(
    (path) => `${path}\n  Cache-Control: no-cache, must-revalidate`,
  ),
];
await writeFile(resolve(output, "_headers"), headers.join("\n\n") + "\n");
// Missing assets must return 404 instead of being mistaken for successful HTML.
await writeFile(
  resolve(output, "404.html"),
  '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>页面不存在 · DEEPDEMOS</title><h1>页面不存在</h1><p><a href="/">返回首页</a></p></html>',
);
await writeFile(
  "release/cloudflare/latest.json",
  JSON.stringify(
    {
      version: metadata.version,
      directory: output,
      files: files.length + 2,
      excluded,
      releaseFiles: files,
      bytes: entries.reduce((total, entry) => total + entry.bytes.length, 0),
      largestFileBytes: Math.max(...entries.map((entry) => entry.bytes.length)),
    },
    null,
    2,
  ),
);
console.log(
  `Cloudflare package ready: ${output}\n${files.length + 2} files (excluded ${excluded.length} blacklisted dist files).`,
);
