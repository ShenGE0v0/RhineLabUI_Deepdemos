import { existsSync, readFileSync, readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";

const local = new URL("../.local-test-data/deepdemos/", import.meta.url);
const routes = new Map([
  ["/__local-test-data/archives.json", new URL("archives.json", local)],
  ["/__local-test-data/catalogue.json", new URL("catalogue.json", local)],
]);

export function localTestDataPlugin() {
  let dev = false;
  let build = false;
  return {
    name: "local-only-test-data",
    configResolved(config) {
      dev = config.command === "serve" && !config.isPreview;
      build = config.command === "build";
    },
    buildStart() {
      if (build) {
        const contentFile = new URL(
          "../content/archives.json",
          import.meta.url,
        );
        if (existsSync(contentFile)) {
          const content = JSON.parse(readFileSync(contentFile, "utf8"));
          if (
            content.records?.length ||
            content.columns?.length ||
            content.categories?.length
          )
            throw new Error("Repository content must be empty.");
        }
        for (const dir of ["../public/archives/", "../public/assets/covers/"]) {
          const target = new URL(dir, import.meta.url);
          if (existsSync(target) && readdirSync(target).length)
            throw new Error(
              "Business archive files must stay in .local-test-data/.",
            );
        }
      }
      if (
        build &&
        existsSync(new URL("../public/data/deepdemos.json", import.meta.url))
      ) {
        throw new Error(
          "Local test data must stay in .local-test-data/: remove public/data/deepdemos.json before building.",
        );
      }
    },
    // This middleware is never installed in vite preview or production builds.
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = new URL(req.url || "/", "http://localhost").pathname;
        const cover = /^\/assets\/covers\/(X-\d{3}\.(webp|svg))$/.exec(path);
        const file =
          routes.get(path) ||
          (cover ? new URL(`covers/${cover[1]}`, local) : undefined);
        if (!file) return next();
        if (req.method !== "GET" && req.method !== "HEAD") {
          res.statusCode = 405;
          res.end();
          return;
        }
        res.setHeader("Cache-Control", "no-store");
        try {
          const bytes = await readFile(file);
          res.setHeader(
            "Content-Type",
            cover
              ? cover[2] === "svg"
                ? "image/svg+xml"
                : "image/webp"
              : "application/json; charset=utf-8",
          );
          res.end(req.method === "HEAD" ? undefined : bytes);
        } catch (error) {
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.statusCode = error.code === "ENOENT" ? 404 : 500;
          res.end(JSON.stringify({ error: "Local test data is unavailable" }));
        }
      });
    },
    transformIndexHtml() {
      const hasArchives = existsSync(new URL("archives.json", local));
      if (
        !dev ||
        (!hasArchives && !existsSync(new URL("catalogue.json", local)))
      )
        return;
      return [
        {
          tag: "script",
          injectTo: "head-prepend",
          children: `
        (() => {
          const params = new URLSearchParams(location.search);
          const localData = params.get("data")?.startsWith("/__local-test-data/");
          let localAdapter;
          if (${hasArchives} && !params.has("data") && window.__DEEPDEMOS_DATA__ === undefined && window.__RHINE_DATA__ === undefined) {
            localAdapter = { load: (signal) => {
              const host = window.__RHINE_DATA__;
              if (host !== undefined) {
                if (typeof host === "function") return host();
                if (host && typeof host.load === "function") return host.load(signal);
                return host;
              }
              return fetch("/__local-test-data/archives.json", { cache: "no-store", signal }).then(response => {
                if (!response.ok) throw new Error("Local test data unavailable");
                return response.json();
              });
            } };
            window.__DEEPDEMOS_DATA__ = localAdapter;
          }
          document.addEventListener("DOMContentLoaded", () => {
            const host = window.__RHINE_DATA__;
            const source = window.__DEEPDEMOS_DATA__;
            if ((localData && source === undefined && host === undefined) ||
                (localAdapter && source === localAdapter && host === undefined)) {
              document.title += " · 本地测试数据";
            }
          }, { once: true });
        })();
      `,
        },
      ];
    },
  };
}
