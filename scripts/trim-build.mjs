import { readdir, readFile, lstat, unlink } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const FONT_ROOT = "fonts/misans-webfont-4.3.1/";
const fontPath = /^fonts\/misans-webfont-4\.3\.1\/[a-z]+\/\d+\.woff2$/;
const metadataPath =
  /^fonts\/misans-webfont-4\.3\.1\/(?:[a-z]+\/upstream\.css\.txt|source\.json|UPSTREAM-README\.md)$/;

/** Trim generated output only; the pinned source fonts and Blender asset stay intact. */
export async function trimBuild(directory) {
  const root = resolve(directory);
  const paths = (await readdir(root, { recursive: true })).map((entry) =>
    entry.replaceAll("\\", "/"),
  );
  const requiredFonts = new Set();
  const modelFiles = paths.filter((file) =>
    /^assets\/archive-cassette\.[a-f0-9]{16}\.glb$/.test(file),
  );
  if (modelFiles.length !== 1)
    throw new Error("Expected one versioned cassette model before trimming");
  // Resolve every built stylesheet, including any future dynamically imported font sheet.
  for (const file of paths.filter((path) => path.endsWith(".css"))) {
    const css = await readFile(resolve(root, file), "utf8");
    const identifier = String.raw`(?:[-_a-zA-Z0-9]|\\(?:[0-9a-fA-F]{1,6}[ \t\r\n\f]?|[^\r\n\f0-9a-fA-F]))+`;
    for (const [, name] of css.matchAll(
      new RegExp(`(${identifier})\\(`, "g"),
    )) {
      if (name.includes("\\"))
        throw new Error("Unsupported escaped CSS function; refusing to prune");
    }
    for (const match of css.matchAll(
      /url\(\s*(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|([^)]*))\s*\)/gi,
    )) {
      const raw = (match[1] ?? match[2] ?? match[3]).trim();
      if (/^(data|blob):/i.test(raw)) continue;
      // Do not guess at escaped CSS URLs: fail closed rather than removing
      // a referenced font whose path we cannot reliably interpret.
      if (raw.includes("\\"))
        throw new Error(`Unsupported CSS URL escape: ${raw}`);
      const url = new URL(raw, `https://build.invalid/${file}`);
      if (url.origin !== "https://build.invalid") continue;
      const path = decodeURIComponent(url.pathname).slice(1);
      // Static hosting may mount the build under a base prefix (for example
      // /deepdemos/); the emitted font files still live at the dist root.
      if (!path.includes("misans-webfont-4.3.1/")) continue;
      const font =
        /(?:^|\/)(fonts\/misans-webfont-4\.3\.1\/[^/]+\/[^/]+)$/.exec(
          path,
        )?.[1];
      if (!font || !fontPath.test(font))
        throw new Error(`Unexpected font URL: ${raw}`);
      requiredFonts.add(font);
    }
  }
  if (!requiredFonts.size)
    throw new Error(
      "No pinned MiSans font references found; refusing to prune",
    );
  const allPaths = new Set(paths);
  for (const font of requiredFonts) {
    if (!allPaths.has(font) || !(await lstat(resolve(root, font))).isFile())
      throw new Error(`Missing referenced font: ${font}`);
  }
  const removals = paths.filter(
    (path) =>
      path === "assets/archive-cassette.glb" ||
      metadataPath.test(path) ||
      (path.startsWith(FONT_ROOT) &&
        fontPath.test(path) &&
        !requiredFonts.has(path)),
  );
  let bytes = 0;
  for (const path of removals) {
    const file = resolve(root, path);
    if (!file.startsWith(root + sep))
      throw new Error(`Invalid build path: ${path}`);
    const stat = await lstat(file);
    if (!stat.isFile())
      throw new Error(`Expected generated regular file: ${path}`);
    bytes += stat.size;
  }
  // Validate all references and candidates before removing any generated files.
  for (const path of removals) await unlink(resolve(root, path));
  return {
    removedFiles: removals.length,
    removedBytes: bytes,
    fontShards: requiredFonts.size,
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const result = await trimBuild("dist");
  console.log(
    `Trimmed ${result.removedFiles} generated files / ${(result.removedBytes / 1048576).toFixed(2)} MiB; kept ${result.fontShards} referenced MiSans shards.`,
  );
}
