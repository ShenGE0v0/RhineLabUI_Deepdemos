import {
  getArchiveDatasetSnapshot,
  normalizeArchiveDataset,
  records,
  setArchiveDataset,
  updateArchiveRecord,
  setCoverResolver,
  type ArchiveCoverResolver,
  type ArchiveRecordInput,
} from "./data";
import {
  createFetchAdapter,
  resolveBootstrapDataset,
  resolveBootstrapModelVotes,
  type ArchiveDataPayload,
  type FetchAdapterOptions,
} from "./data-source";
import {
  getModelVotes,
  setModelVotes,
  type ModelVotePayload,
} from "./model-votes-data";
import { initPwa } from "./pwa";
import { showStartupError } from "./startup";

const loadingElement = document.getElementById("loading");
if (!loadingElement) {
  throw new Error("Missing #loading root element.");
}
const loading: HTMLElement = loadingElement;
const originalMarkup = loading.innerHTML;
const originalRole = loading.getAttribute("role");
const originalAriaModal = loading.getAttribute("aria-modal");
const originalAriaLabel = loading.getAttribute("aria-label");

let mounting: Promise<void> | undefined;
let request: AbortController | undefined;
let mountError: unknown;

function restoreLoadingAttributes() {
  if (originalRole !== null) loading.setAttribute("role", originalRole);
  else loading.removeAttribute("role");
  if (originalAriaModal !== null) {
    loading.setAttribute("aria-modal", originalAriaModal);
  } else {
    loading.removeAttribute("aria-modal");
  }
  if (originalAriaLabel !== null) {
    loading.setAttribute("aria-label", originalAriaLabel);
  } else {
    loading.removeAttribute("aria-label");
  }
  loading.removeAttribute("aria-labelledby");
  loading.removeAttribute("aria-describedby");
}

async function mount(payload: ArchiveDataPayload, applyPayloadVotes = true) {
  if (mountError) throw new Error("请点击 RECONNECT 重新连接后重试数据接入。");
  // Populate the shared store before main.ts reads its initial selected record.
  setArchiveDataset(payload);
  if (
    applyPayloadVotes &&
    payload &&
    !Array.isArray(payload) &&
    payload.modelVotes !== undefined
  ) {
    try {
      setModelVotes(payload.modelVotes);
    } catch (error) {
      console.warn("[model-votes] 启动模型票数数据无效，保持当前榜单。", error);
    }
  }
  if (mounting) return mounting;
  if (loading.dataset.entry === "empty") {
    loading.innerHTML = originalMarkup;
    loading.dataset.entry = "loading";
    restoreLoadingAttributes();
  }
  mounting = import("./main")
    .then(() => {
      request?.abort();
      request = undefined;
    })
    .catch((error) => {
      console.error(error);
      mountError = error;
      showStartupError(loading, error);
      throw error;
    });
  return mounting;
}

function showEmpty() {
  const state = document.createElement("div");
  state.className = "empty-state";
  state.setAttribute("role", "status");
  const title = document.createElement("h1");
  title.id = "empty-archive-title";
  title.textContent = "暂无档案";
  const description = document.createElement("p");
  description.textContent = "当前没有可浏览的作品。";
  state.append(title, description);
  loading.replaceChildren(state);
  loading.dataset.entry = "empty";
  loading.removeAttribute("role");
  loading.removeAttribute("aria-modal");
  loading.removeAttribute("aria-label");
  loading.setAttribute("aria-labelledby", title.id);
  loading.removeAttribute("aria-describedby");
  void initPwa();

  const ensureEmptyApiActive = () => {
    if (!Object.is(window.rhine, emptyApi)) {
      throw new DOMException("Entry API has been replaced", "AbortError");
    }
    if (mountError) {
      throw new Error("请点击 RECONNECT 重新连接后重试数据接入。");
    }
  };

  const emptyApi = {
    getData: getArchiveDatasetSnapshot,
    getModelVotes,
    setModelVotes: (list: ModelVotePayload | null) => {
      ensureEmptyApiActive();
      const next = setModelVotes(list);
      window.dispatchEvent(
        new CustomEvent("rhine:model-votes-change", { detail: next }),
      );
      return next;
    },
    setData: (payload: ArchiveDataPayload) => {
      try {
        ensureEmptyApiActive();
        normalizeArchiveDataset(payload);
      } catch (error) {
        return Promise.reject(error);
      }
      request?.abort();
      request = undefined;
      return mount(payload, true).then(getArchiveDatasetSnapshot);
    },
    loadData: async (url: string, options?: FetchAdapterOptions) => {
      ensureEmptyApiActive();
      request?.abort();
      const current = new AbortController();
      request = current;
      try {
        const payload = await createFetchAdapter(url, options).load(
          current.signal,
        );
        if (current.signal.aborted) throw current.signal.reason;
        ensureEmptyApiActive();
        await mount(payload, true);
        return getArchiveDatasetSnapshot();
      } finally {
        if (request === current) request = undefined;
      }
    },
    updateRecord: (
      idOrIndex: string | number,
      patch: Partial<ArchiveRecordInput>,
    ) => {
      ensureEmptyApiActive();
      return updateArchiveRecord(idOrIndex, patch);
    },
    setCoverResolver: (resolver: ArchiveCoverResolver | null) => {
      ensureEmptyApiActive();
      setCoverResolver(resolver);
    },
    stats: () => ({
      ready: !mountError && !mounting,
      mode: "empty",
      startup: mountError ? "error" : mounting ? "loading" : "empty",
      empty: true,
      selected: "",
      modelVotes: { count: getModelVotes().length },
    }),
  };
  Object.assign(window, { rhine: emptyApi });
}

const [bootstrap, bootstrapVotes] = await Promise.all([
  resolveBootstrapDataset(new URLSearchParams(location.search)),
  resolveBootstrapModelVotes(),
]);
if (bootstrapVotes !== null) {
  try {
    setModelVotes(bootstrapVotes);
  } catch (error) {
    console.warn("[model-votes] 启动模型票数注入失败，保持空榜单。", error);
  }
}
if (bootstrap) {
  await mount(bootstrap, bootstrapVotes === null).catch(() => {});
} else if (records.length) {
  await mount(getArchiveDatasetSnapshot(), false).catch(() => {});
} else {
  showEmpty();
}
