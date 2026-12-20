import {
  cp,
  mkdir,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { existsSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { validateContent } from "./archive-content.mjs";

const MARKER_OPEN = "<!-- demo-data-boot -->";
const MARKER_CLOSE = "<!-- /demo-data-boot -->";
const REPO_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const DEFAULT_DIST_ROOT = resolve(REPO_ROOT, "dist");

function isSameOrInside(parent, child) {
  const rel = relative(parent, child);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

export function normalizeBase(value) {
  const trimmed = value.trim();
  if (
    !/^\/(?!\/)/.test(trimmed) ||
    // eslint-disable-next-line no-control-regex
    /[\\?#\x00-\x1f]/.test(trimmed) ||
    trimmed.split("/").some((segment) => segment === "." || segment === "..")
  )
    throw new Error(`Invalid base path: ${value}`);
  return trimmed.endsWith("/") ? trimmed : `${trimmed}/`;
}

function bootBlock(base) {
  const dataUrl = `${base}data/archives.json`;
  const dataUrlLiteral = JSON.stringify(dataUrl).replace(/</g, "\\u003c");
  return `${MARKER_OPEN}
    <script>
      (() => {
        const params = new URLSearchParams(location.search);
        if (params.has("data")) return;
        if (
          window.__DEEPDEMOS_DATA__ !== undefined ||
          window.__RHINE_DATA__ !== undefined
        )
          return;
        window.__DEEPDEMOS_DATA__ = {
          load(signal) {
            // A host that injects __RHINE_DATA__ after this script wins.
            const host = window.__RHINE_DATA__;
            if (host !== undefined) {
              if (typeof host === "function") return host();
              if (host && typeof host.load === "function")
                return host.load(signal);
              return host;
            }
            return fetch(new URL(${dataUrlLiteral}, location.origin), {
              cache: "no-cache",
              signal,
            }).then((response) => {
              if (!response.ok)
                throw new Error("档案数据请求失败: HTTP " + response.status);
              return response.json();
            });
          },
        };
      })();
    </script>
    ${MARKER_CLOSE}`;
}

export function parseArgs(argv) {
  const options = {
    dist: "dist",
    source: ".local-test-data/deepdemos",
    base: "/",
    allowLocalData: false,
  };
  for (const arg of argv) {
    if (arg === "--allow-local-data") {
      options.allowLocalData = true;
      continue;
    }
    const match = /^--(dist|source|base)=(.+)$/.exec(arg);
    if (!match) throw new Error(`Unknown or invalid argument: ${arg}`);
    options[match[1]] = match[2];
  }
  return options;
}

function isLocalOnlyProvenance(provenance) {
  return (
    provenance?.doNotCommit === true || provenance?.usage === "local-test-only"
  );
}

function isInsideLocalTestData(sourceRoot) {
  return sourceRoot
    .split(/[\\/]/)
    .some((segment) => segment.toLowerCase() === ".local-test-data");
}

function requirePublishableProvenance({
  dataset,
  sourceRoot,
  allowLocalData,
  label,
}) {
  const isArray = Array.isArray(dataset);
  const provenance = isArray ? undefined : dataset?.provenance;
  if (
    !allowLocalData &&
    (isArray ||
      !provenance ||
      isLocalOnlyProvenance(provenance) ||
      isInsideLocalTestData(sourceRoot))
  )
    throw new Error(
      `${label} has no publishable provenance; pass --allow-local-data to embed local demo data into a build.`,
    );
}

function validateDemoDataset(dataset, records) {
  if (Array.isArray(dataset)) {
    const categories = [
      ...new Set(
        records
          .map((record) => record?.category)
          .filter((value) => typeof value === "string" && value.trim()),
      ),
    ];
    validateContent({ records, categories, columns: categories });
  } else {
    validateContent(dataset);
  }
}

/** Copy local-only demo data into a finished build and boot it from index.html. */
export async function embedDemoData({
  dist,
  source,
  base = "/",
  allowLocalData = false,
}) {
  const distRoot = resolve(dist);
  const sourceRoot = resolve(source);
  const isDefaultDist =
    isSameOrInside(DEFAULT_DIST_ROOT, distRoot) &&
    isSameOrInside(distRoot, DEFAULT_DIST_ROOT);
  if (
    (isSameOrInside(REPO_ROOT, distRoot) && !isDefaultDist) ||
    isSameOrInside(distRoot, sourceRoot) ||
    isSameOrInside(sourceRoot, distRoot)
  )
    throw new Error(
      "Refusing to embed demo data outside the ignored dist directory or into overlapping paths.",
    );
  const archivesFile = resolve(sourceRoot, "archives.json");
  const coversDir = resolve(sourceRoot, "covers");
  const catalogueFile = resolve(sourceRoot, "catalogue.json");
  const indexFile = resolve(distRoot, "index.html");

  if (!existsSync(indexFile))
    throw new Error(`Missing build output: ${indexFile}`);
  if (!existsSync(archivesFile))
    throw new Error(`Missing local demo data: ${archivesFile}`);

  const raw = await readFile(archivesFile);
  let dataset;
  try {
    dataset = JSON.parse(raw.toString("utf8"));
  } catch (error) {
    throw new Error(`Invalid JSON in archives.json: ${error.message}`, {
      cause: error,
    });
  }
  const records = Array.isArray(dataset) ? dataset : dataset?.records;
  if (!Array.isArray(records) || records.length === 0)
    throw new Error("Local demo data has no records; refusing to embed.");
  requirePublishableProvenance({
    dataset,
    sourceRoot,
    allowLocalData,
    label: "archives.json",
  });
  validateDemoDataset(dataset, records);

  let catalogueRaw = null;
  if (existsSync(catalogueFile)) {
    catalogueRaw = await readFile(catalogueFile);
    let catalogue;
    try {
      catalogue = JSON.parse(catalogueRaw.toString("utf8"));
    } catch (error) {
      throw new Error(`Invalid JSON in catalogue.json: ${error.message}`, {
        cause: error,
      });
    }
    requirePublishableProvenance({
      dataset: catalogue,
      sourceRoot,
      allowLocalData,
      label: "catalogue.json",
    });
    const catalogueRecords = Array.isArray(catalogue)
      ? catalogue
      : catalogue?.records;
    if (!Array.isArray(catalogueRecords) || catalogueRecords.length === 0)
      throw new Error("catalogue.json has no records; refusing to embed.");
    validateDemoDataset(catalogue, catalogueRecords);
  }

  const html = await readFile(indexFile, "utf8");
  const block = new RegExp(`${MARKER_OPEN}[\\s\\S]*?${MARKER_CLOSE}`, "m");
  const hasBlock = block.test(html);
  if (!hasBlock && (html.includes(MARKER_OPEN) || html.includes(MARKER_CLOSE)))
    throw new Error("Malformed demo data boot marker in index.html");
  const injection = bootBlock(normalizeBase(base));
  let next;
  if (hasBlock) next = html.replace(block, () => injection);
  else if (html.includes("</head>"))
    next = html.replace("</head>", () => `  ${injection}\n  </head>`);
  else
    throw new Error("Unable to inject demo data boot script into index.html");

  const dataDir = resolve(distRoot, "data");
  await mkdir(dataDir, { recursive: true });
  await writeFile(resolve(dataDir, "archives.json"), raw);

  const coversTarget = resolve(distRoot, "assets", "covers");
  let covers = 0;
  await rm(coversTarget, { recursive: true, force: true });
  if (existsSync(coversDir)) {
    const entries = await readdir(coversDir, { withFileTypes: true });
    const files = entries.filter((entry) => entry.isFile());
    if (files.length) {
      await mkdir(coversTarget, { recursive: true });
      for (const file of files)
        await cp(
          resolve(coversDir, file.name),
          resolve(coversTarget, file.name),
        );
      covers = files.length;
    }
  }

  if (catalogueRaw)
    await writeFile(resolve(dataDir, "catalogue.json"), catalogueRaw);
  else await rm(resolve(dataDir, "catalogue.json"), { force: true });

  await writeFile(indexFile, next);
  const bytes = (await stat(resolve(dataDir, "archives.json"))).size;
  return {
    records: records.length,
    covers,
    bytes,
    catalogue: Boolean(catalogueRaw),
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const options = parseArgs(process.argv.slice(2));
  const result = await embedDemoData(options);
  console.log(
    `Embedded demo data: ${result.records} records, ${result.covers} covers, ` +
      `${(result.bytes / 1024).toFixed(1)} KiB archives.json` +
      (result.catalogue ? ", catalogue.json included" : "") +
      " (local-only preview build; do not commit or publish dist)",
  );
}
