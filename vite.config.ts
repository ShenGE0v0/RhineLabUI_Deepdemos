import { defineConfig } from "vite";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { localTestDataPlugin } from "./scripts/local-test-data-plugin.mjs";

const cassette = "assets/archive-cassette.glb";

export default defineConfig(({ command }) => {
  // The document preload and runtime loader use the same versioned URL.
  const models = command === "build"
    ? [cassette].map((key) => {
        const source = readFileSync(`public/${key}`);
        const hash = createHash("sha256").update(source).digest("hex").slice(0, 16);
        const fileName = key.replace(/\.glb$/, `.${hash}.glb`);
        return { key, fileName, source };
      })
    : [];
  const versioned = Object.fromEntries(models.map(({ key, fileName }) => [key, fileName]));
  let base = "/";
  let indexFile = "";

  return {
    base: "/",
    optimizeDeps: { entries: ["index.html"] },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes("/node_modules/three/") || id.includes("\\node_modules\\three\\")) {
              return "three";
            }
            return undefined;
          },
        },
      },
    },
    define: { __RHINE_MODELS__: JSON.stringify(versioned) },
    plugins: [localTestDataPlugin(), {
      name: "versioned-model-assets",
      configResolved(config) {
        base = config.base;
        indexFile = resolve(config.root, "index.html");
      },
      buildStart() {
        for (const { fileName, source } of models) {
          this.emitFile({ type: "asset", fileName, source });
        }
      },
      transformIndexHtml: {
        order: "post",
        handler(html, { filename, bundle }) {
          if (resolve(filename) !== indexFile) return;
          const basePrefix = base.endsWith("/") ? base : `${base}/`;
          let nextHtml = html;
          const entryChunk = bundle
            ? Object.values(bundle).find(
                (item): item is { type: "chunk"; isEntry: boolean; fileName: string } =>
                  item.type === "chunk" && item.isEntry,
              )
            : undefined;
          if (entryChunk) {
            const entrySrc = `${basePrefix}${entryChunk.fileName}`;
            const escaped = entrySrc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            nextHtml = nextHtml.replace(
              new RegExp(`(<script\\b(?![^>]*\\bdata-startup-entry\\b)[^>]*\\bsrc=["']${escaped}["'][^>]*)(>)`),
              "$1 data-startup-entry$2",
            );
          }
          return {
            html: nextHtml,
            tags: [{
              tag: "link",
              attrs: {
                rel: "preload",
                as: "fetch",
                href: `${basePrefix}${versioned[cassette] ?? cassette}`,
                crossorigin: "anonymous",
              },
              injectTo: "head",
            }],
          };
        },
      },
    }],
  };
});
