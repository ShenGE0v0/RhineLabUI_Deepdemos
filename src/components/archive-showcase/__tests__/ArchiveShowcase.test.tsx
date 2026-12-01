import { StrictMode } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ArchiveShowcase } from "@/components/archive-showcase";
import type { ArchiveRecordInput } from "@/data";
import type { ModelVotePayload } from "@/model-votes-data";

const sceneInstances: Array<{
  dispose: ReturnType<typeof vi.fn>;
  select: ReturnType<typeof vi.fn>;
  setMode: ReturnType<typeof vi.fn>;
  setDetailCardOpen: ReturnType<typeof vi.fn>;
  reloadData: ReturnType<typeof vi.fn>;
  isDetailCardOpen: boolean;
}> = [];

vi.mock("@/scene", () => {
  class MockArchiveScene {
    onSelect?: (index: number) => void;
    onOpen?: (index: number) => void;
    onHover?: (index: number | null) => void;
    onNavigate?: (axis: "row" | "lane", direction: number) => void;
    onIntroChange?: (active: boolean) => void;
    onDetailCardOpenChange?: () => void;
    onCopyPrompt?: (text: string) => Promise<boolean>;
    onCopySelection?: (text: string) => Promise<boolean>;

    isIdle = true;
    isSettled = true;
    isIntroActive = false;
    isDetailCardOpen = false;
    detailVisibility = 1;

    load = vi.fn(async () => {});
    warmUpOverview = vi.fn(async () => {});
    setMotion = vi.fn();
    setSuperPerformance = vi.fn();
    setQuality = vi.fn();
    setMode = vi.fn();
    revealImmediately = vi.fn();
    playIntro = vi.fn();
    resize = vi.fn();
    update = vi.fn();
    wake = vi.fn();
    select = vi.fn();
    reloadData = vi.fn();
    refreshRecord = vi.fn();
    setCardPhoto = vi.fn();
    setCardStats = vi.fn();
    setOverviewSlotLightGain = vi.fn();
    setDetailCardOpen = vi.fn((open: boolean) => {
      this.isDetailCardOpen = open;
      this.onDetailCardOpenChange?.();
    });
    copyDetailPrompt = vi.fn(async () => true);
    selectAllDetailText = vi.fn(() => false);
    getSelectedDetailText = vi.fn(() => "");
    markDetailSelectionCopied = vi.fn();
    copySelectedDetailText = vi.fn(async () => true);
    getStats = vi.fn(() => ({
      mode: "archive",
      extraction: 0.4,
      cameraDetail: 0,
      renderedFrames: 1,
      reusedFrames: 0,
    }));
    dispose = vi.fn();

    constructor() {
      sceneInstances.push(this);
    }
  }

  return { ArchiveScene: MockArchiveScene };
});

const SAMPLE_RECORDS: ArchiveRecordInput[] = [
  {
    id: "X-001",
    title: "空间星图",
    en: "DEEPSEEK-V4",
    category: "空间场景",
    department: "WebGL",
    date: "2026-11-28",
    abstract: "交互式星图示例。",
    prompt: "生成一个星图网页",
  },
  {
    id: "X-002",
    title: "物理流体",
    en: "CLAUDE-SONNET-5.5",
    category: "物理模拟",
    department: "Canvas",
    date: "2026-11-29",
    abstract: "二维流体粒子实验。",
  },
];

const SAMPLE_VOTES: ModelVotePayload = [
  { id: "deepseek-v4", name: "DEEPSEEK-V4", provider: "deepseek", score: 4.82, votes: 63 },
  { id: "claude-sonnet-5.5", name: "CLAUDE-SONNET-5.5", provider: "anthropic", score: 4.71, votes: 42 },
];

describe("ArchiveShowcase", () => {
  beforeEach(() => {
    sceneInstances.length = 0;
  });

  it("renders empty state without creating a 3D scene when records is empty", () => {
    render(<ArchiveShowcase records={[]} />);
    expect(screen.getByRole("heading", { name: "暂无档案" })).toBeInTheDocument();
    expect(sceneInstances).toHaveLength(0);
  });

  it("renders title, model votes, search modal, and handles keyboard filter & reset", async () => {
    const onModeChange = vi.fn();
    const onSelectRecord = vi.fn();

    render(
      <ArchiveShowcase
        records={SAMPLE_RECORDS}
        modelVotes={SAMPLE_VOTES}
        skipStartupGate
        reducedMotion
        onModeChange={onModeChange}
        onSelectRecord={onSelectRecord}
      />,
    );

    await waitFor(() => expect(sceneInstances.length).toBeGreaterThan(0));
    await waitFor(() =>
      expect(document.getElementById("clean-title-text")).toHaveTextContent("空间星图"),
    );

    expect(screen.getByRole("complementary", { name: "模型票数排行" })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "/" });
    const dialog = await screen.findByRole("dialog", { name: "档案检索" });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText("02 RECORDS FOUND")).toBeInTheDocument();

    const searchInput = screen.getByRole("searchbox", { name: "检索档案" });
    fireEvent.change(searchInput, { target: { value: "不存在的关键字" } });
    expect(screen.getByText("没有匹配的作品")).toBeInTheDocument();
    expect(screen.getByText("∅")).toBeInTheDocument();
    expect(screen.getByText("00 RECORDS FOUND")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "重置检索 →" }));
    expect(screen.getByText("02 RECORDS FOUND")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "物理模拟" }));
    expect(screen.getByText("01 RECORDS FOUND")).toBeInTheDocument();

    const resultBtn = dialog.querySelector<HTMLButtonElement>("[data-result]")!;
    fireEvent.click(resultBtn);
    await waitFor(() => expect(onSelectRecord).toHaveBeenCalled());
    await waitFor(() => expect(onModeChange).toHaveBeenCalledWith("detail"));
  });

  it("cleans up ArchiveScene cleanly under React 18 StrictMode", async () => {
    const { unmount } = render(
      <StrictMode>
        <ArchiveShowcase
          records={SAMPLE_RECORDS}
          skipStartupGate
          reducedMotion
        />
      </StrictMode>,
    );

    await waitFor(() => expect(sceneInstances.length).toBeGreaterThanOrEqual(2));
    unmount();

    await act(async () => {});
    for (const inst of sceneInstances) {
      expect(inst.dispose).toHaveBeenCalled();
    }
  });

  it("handles controlled mode without recreating scene and handles async records & emptying", async () => {
    const { rerender } = render(
      <ArchiveShowcase
        records={[]}
        mode="detail"
        selectedId="X-002"
        detailOpen
        skipStartupGate
        reducedMotion
      />,
    );

    expect(screen.getByRole("heading", { name: "暂无档案" })).toBeInTheDocument();
    expect(sceneInstances).toHaveLength(0);

    rerender(
      <ArchiveShowcase
        records={SAMPLE_RECORDS}
        mode="detail"
        selectedId="X-002"
        detailOpen
        skipStartupGate
        reducedMotion
      />,
    );

    await waitFor(() => expect(sceneInstances).toHaveLength(1));
    await waitFor(() => expect(sceneInstances[0].setMode).toHaveBeenCalledWith("detail"));
    await waitFor(() => expect(sceneInstances[0].select).toHaveBeenCalledWith(1));
    await waitFor(() =>
      expect(sceneInstances[0].setDetailCardOpen).toHaveBeenCalledWith(true),
    );

    rerender(
      <ArchiveShowcase
        records={SAMPLE_RECORDS}
        mode="archive"
        selectedId="X-002"
        detailOpen={false}
        skipStartupGate
        reducedMotion
      />,
    );

    await waitFor(() => expect(sceneInstances[0].setMode).toHaveBeenCalledWith("archive"));
    expect(sceneInstances).toHaveLength(1);
    expect(sceneInstances[0].dispose).not.toHaveBeenCalled();

    rerender(
      <ArchiveShowcase
        records={[]}
        mode="archive"
        skipStartupGate
        reducedMotion
      />,
    );

    expect(await screen.findByRole("heading", { name: "暂无档案" })).toBeInTheDocument();
    expect(sceneInstances[0].dispose).toHaveBeenCalledTimes(1);
  });

  it("dispatches window.rhine custom events and cleans up global handle on unmount", async () => {
    const dataEvents: CustomEvent[] = [];
    const voteEvents: CustomEvent[] = [];
    const onData = (e: Event) => dataEvents.push(e as CustomEvent);
    const onVotes = (e: Event) => voteEvents.push(e as CustomEvent);
    window.addEventListener("rhine:data-change", onData);
    window.addEventListener("rhine:model-votes-change", onVotes);

    const { unmount } = render(
      <ArchiveShowcase
        records={SAMPLE_RECORDS}
        modelVotes={SAMPLE_VOTES}
        skipStartupGate
        reducedMotion
        exposeWindowDebugApi
      />,
    );

    await waitFor(() =>
      expect((window as unknown as { rhine?: Record<string, unknown> }).rhine).toBeDefined(),
    );
    const rhine = (window as unknown as {
      rhine: {
        setModelVotes: (v: ModelVotePayload | null) => unknown[];
        setData: (records: ArchiveRecordInput[]) => unknown;
      };
    }).rhine;

    act(() => {
      rhine.setModelVotes(null);
      rhine.setData([SAMPLE_RECORDS[1]]);
    });

    expect(voteEvents.length).toBeGreaterThanOrEqual(1);
    expect(dataEvents.length).toBeGreaterThanOrEqual(1);

    unmount();
    expect((window as unknown as { rhine?: unknown }).rhine).toBeUndefined();
    window.removeEventListener("rhine:data-change", onData);
    window.removeEventListener("rhine:model-votes-change", onVotes);
  });

  it("preserves startup portal content inside startupPortalTarget under React 18 StrictMode", async () => {
    const portalHost = document.createElement("div");
    portalHost.id = "loading";
    document.body.appendChild(portalHost);

    try {
      const { unmount } = render(
        <StrictMode>
          <ArchiveShowcase
            records={SAMPLE_RECORDS}
            skipStartupGate={false}
            reducedMotion
            startupPortalTarget={portalHost}
          />
        </StrictMode>,
      );

      await waitFor(() => {
        expect(portalHost.textContent).toContain("DEEPDEMOS");
        expect(portalHost.querySelector(".entry-start")).toBeTruthy();
      });

      unmount();
    } finally {
      portalHost.remove();
    }
  });
});
