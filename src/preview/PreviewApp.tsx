import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArchiveShowcase, type ArchiveShowcaseHandle } from "@/components/archive-showcase";
import { ArchiveStartupOverlay } from "@/components/archive-showcase/ArchiveStartupOverlay";
import {
  normalizeArchiveDataset,
  type ArchiveCoverResolver,
  type ArchiveRecordInput,
} from "@/data";
import {
  createFetchAdapter,
  resolveBootstrapDataset,
  resolveBootstrapModelVotes,
  type ArchiveDataPayload,
  type FetchAdapterOptions,
} from "@/data-source";
import {
  normalizeModelVotes,
  type ModelVotePayload,
} from "@/model-votes-data";

interface PreviewDatasetState {
  records: readonly ArchiveRecordInput[];
  columns?: readonly string[];
  categories?: readonly string[];
  coverResolver?: ArchiveCoverResolver | null;
}

function payloadToState(payload: ArchiveDataPayload): PreviewDatasetState {
  if (Array.isArray(payload)) {
    return { records: payload };
  }
  return {
    records: payload.records,
    columns: payload.columns,
    categories: payload.categories,
    coverResolver: payload.coverResolver,
  };
}

export function PreviewApp() {
  const showcaseRef = useRef<ArchiveShowcaseHandle | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const [bootstrapped, setBootstrapped] = useState(false);
  const [dataset, setDataset] = useState<PreviewDatasetState>({ records: [] });
  const [votes, setVotes] = useState<ModelVotePayload | null>(null);

  const searchParams = useMemo(
    () => new URLSearchParams(window.location.search),
    [],
  );
  const sceneParam = searchParams.get("scene");
  const hasSceneParam = searchParams.has("scene");
  const initialMode = sceneParam === "detail" ? "detail" : "archive";
  const portalTarget = useMemo(
    () =>
      typeof document !== "undefined"
        ? document.getElementById("loading")
        : null,
    [],
  );

  useEffect(() => {
    (window as unknown as { __RHINE_BOOTED__?: boolean }).__RHINE_BOOTED__ =
      true;
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      resolveBootstrapDataset(searchParams, controller.signal),
      resolveBootstrapModelVotes(controller.signal),
    ]).then(([bootData, bootVotes]) => {
      if (controller.signal.aborted) return;
      if (bootData) {
        setDataset(payloadToState(bootData));
        if (
          bootVotes === null &&
          !Array.isArray(bootData) &&
          bootData.modelVotes !== undefined
        ) {
          setVotes(bootData.modelVotes);
        }
      }
      if (bootVotes !== null) {
        setVotes(bootVotes);
      }
      setBootstrapped(true);
    });
    return () => controller.abort();
  }, [searchParams]);

  const loadData = useCallback(
    async (url: string, options?: FetchAdapterOptions) => {
      requestRef.current?.abort();
      const controller = new AbortController();
      requestRef.current = controller;
      try {
        const payload = await createFetchAdapter(url, options).load(
          controller.signal,
        );
        if (controller.signal.aborted) throw controller.signal.reason;
        normalizeArchiveDataset(payload);
        setDataset(payloadToState(payload));
        if (!Array.isArray(payload) && payload.modelVotes !== undefined) {
          setVotes(payload.modelVotes);
        }
        return normalizeArchiveDataset(payload);
      } finally {
        if (requestRef.current === controller) requestRef.current = null;
      }
    },
    [],
  );

  // Mount preview window.rhine when empty; ArchiveShowcase owns window.rhine once loaded.
  useEffect(() => {
    if (!bootstrapped || dataset.records.length > 0) return;
    const emptyApi = {
      getData: () => ({ version: 0, records: [], columns: [], categories: [] }),
      getModelVotes: () => (votes ? normalizeModelVotes(votes) : []),
      setModelVotes: (next: ModelVotePayload | null) => {
        const normalized = next ? normalizeModelVotes(next) : [];
        setVotes(next);
        window.dispatchEvent(
          new CustomEvent("rhine:model-votes-change", { detail: normalized }),
        );
        return normalized;
      },
      setData: (payload: ArchiveDataPayload) => {
        normalizeArchiveDataset(payload);
        setDataset(payloadToState(payload));
        if (!Array.isArray(payload) && payload.modelVotes !== undefined) {
          setVotes(payload.modelVotes);
        }
        window.dispatchEvent(
          new CustomEvent("rhine:data-change", {
            detail: { kind: "replace", ...normalizeArchiveDataset(payload) },
          }),
        );
        return Promise.resolve(normalizeArchiveDataset(payload));
      },
      loadData,
      stats: () => ({
        ready: true,
        mode: "empty",
        startup: "empty",
        empty: true,
        selected: "",
        modelVotes: { count: votes ? normalizeModelVotes(votes).length : 0 },
      }),
    };
    Object.assign(window, { rhine: emptyApi });
    return () => {
      if ((window as unknown as { rhine?: unknown }).rhine === emptyApi) {
        delete (window as unknown as { rhine?: unknown }).rhine;
      }
    };
  }, [bootstrapped, dataset.records.length, loadData, votes]);

  if (!bootstrapped) {
    return (
      <ArchiveStartupOverlay
        phase="loading"
        visible
        fading={false}
        hideControls={hasSceneParam}
        reducedMotion={
          typeof matchMedia === "function"
            ? matchMedia("(prefers-reduced-motion: reduce)").matches
            : false
        }
        onEnter={() => {}}
        portalTarget={portalTarget}
      />
    );
  }

  return (
    <ArchiveShowcase
      ref={showcaseRef}
      records={dataset.records}
      columns={dataset.columns}
      categories={dataset.categories}
      coverResolver={dataset.coverResolver}
      modelVotes={votes}
      defaultMode={initialMode}
      skipStartupGate={hasSceneParam}
      exposeWindowDebugApi={dataset.records.length > 0}
      startupPortalTarget={portalTarget}
    />
  );
}
