import content from "../content/archives.json" with { type: "json" };
import {
  modelProvider,
  modelProvidersOf,
  type ModelProvider,
} from "./model-provider.ts";
import type { ModelVotePayload } from "./model-votes-data.ts";
import { sanitizeCoverUrl, sanitizeHttpUrl } from "./url.ts";

export interface ArchiveModelSortTarget {
  id: string;
  name: string;
  provider?: ModelProvider;
}

export interface ArchiveCardStats {
  sample?: string;
  downloads?: number;
  comments?: number;
}

export interface ArchiveRecord {
  id: string;
  title: string;
  en: string;
  department: string;
  category: string;
  date: string;
  lead: string;
  clearance: string;
  abstract: string;
  prompt?: string;
  findings: string[];
  source: string;
  cover?: string;
  stats?: ArchiveCardStats;
}

export interface ArchiveRecordInput {
  id?: string;
  title: string;
  en?: string;
  department?: string;
  category?: string;
  date?: string;
  lead?: string;
  clearance?: string;
  abstract?: string;
  prompt?: string | null;
  findings?: string[];
  source?: string;
  cover?: string | null;
  stats?: ArchiveCardStats | null;
}

export type ArchiveCoverResolver = (
  cover: string,
  record: ArchiveRecord,
  index: number,
) => string | null;

export interface ArchiveDatasetInput {
  records: ArchiveRecordInput[];
  columns?: string[];
  categories?: string[];
  coverResolver?: ArchiveCoverResolver | null;
  /** Reserved for a future bookmark UI: namespaces persisted record IDs. */
  bookmarkScope?: string;
  modelVotes?: ModelVotePayload;
}

export interface ArchiveDataAdapter {
  load(
    signal?: AbortSignal,
  ):
    | Promise<ArchiveDatasetInput | ArchiveRecordInput[]>
    | ArchiveDatasetInput
    | ArchiveRecordInput[];
}

export interface ArchiveDatasetSnapshot {
  version: number;
  records: ArchiveRecord[];
  columns: string[];
  categories: string[];
}

export type ArchiveDataChangeEvent = { version: number; datasetVersion: number } & (
  | { kind: "replace" | "cover-resolver" | "reorder" }
  | {
      kind: "update";
      updatedIndex: number;
      previousRecord: ArchiveRecord;
      /** Reserved for bookmark migration when a record is renumbered. */
      previousStableId: boolean;
      layoutChanged: boolean;
      statsChanged: boolean;
    }
);

type ArchiveDataListener = (event: ArchiveDataChangeEvent) => void;

/** Read-only view consumed by rendering and loop modules (decoupled from singletons). */
export interface ArchiveDataSource {
  readonly records: readonly ArchiveRecord[];
  readonly categories: readonly string[];
  readonly archiveColumns: readonly string[];
  columnFiles(lane: number): readonly number[];
  fileLocation(index: number): { lane: number; row: number; slot: number };
  fileAtSlot(slot: number): number;
  resolveRecordCover(record: ArchiveRecord | undefined, index: number): string | null;
  resolveRecordPrompt(record: ArchiveRecord | undefined): string;
}

export interface ArchiveStore extends ArchiveDataSource {
  readonly records: ArchiveRecord[];
  readonly categories: string[];
  readonly archiveColumns: string[];
  setArchiveDataset(
    input: ArchiveDatasetInput | ArchiveRecordInput[],
  ): ArchiveDatasetSnapshot;
  getActiveModelSortId(): string | null;
  sortArchiveByModel(target: ArchiveModelSortTarget | null): {
    activeId: string | null;
    matchCount: number;
    changed: boolean;
  };
  updateArchiveRecord(
    idOrIndex: string | number,
    patch: Partial<ArchiveRecordInput>,
  ): ArchiveDataChangeEvent | null;
  setCoverResolver(resolver: ArchiveCoverResolver | null): void;
  getArchiveDataVersion(): number;
  getArchiveDatasetVersion(): number;
  getArchiveBookmarkScope(): string | null;
  hasStableArchiveId(id: string): boolean;
  getArchiveDatasetSnapshot(): ArchiveDatasetSnapshot;
  subscribeArchiveData(listener: ArchiveDataListener): () => void;
}

const ALL_CATEGORY_LABEL = "全部作品";
const DEFAULT_CATEGORY = "默认分类";
const DEFAULT_FINDING = "外部数据输入记录";

const defaultDataset: ArchiveDatasetInput = {
  columns: [...content.columns],
  categories: [...content.categories],
  records: content.records as ArchiveRecordInput[],
};

function cleanText(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : fallback;
}

function sanitizeStats(value: unknown): ArchiveCardStats | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const raw = value as Record<string, unknown>;
  const stats: ArchiveCardStats = {};
  if (typeof raw.sample === "string" && raw.sample.trim()) {
    stats.sample = raw.sample.trim();
  }
  if (typeof raw.downloads === "number" && Number.isFinite(raw.downloads)) {
    stats.downloads = Math.max(0, Math.round(raw.downloads));
  }
  if (typeof raw.comments === "number" && Number.isFinite(raw.comments)) {
    stats.comments = Math.max(0, Math.round(raw.comments));
  }
  return Object.keys(stats).length > 0 ? stats : undefined;
}

function normalizeRecord(
  input: ArchiveRecordInput,
  index: number,
  usedIds: Set<string>,
  fallbackCategory: string,
  declaredIds?: ReadonlyMap<string, number>,
): ArchiveRecord {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error(`records[${index}] 必须是对象。`);
  }
  const declaredId = cleanText(input.id);
  const baseId = declaredId || `D-${String(index + 1).padStart(3, "0")}`;
  let id = baseId;
  let suffix = 2;
  while (usedIds.has(id) || (id !== declaredId && declaredIds?.has(id))) {
    id = `${baseId}-${suffix++}`;
  }
  usedIds.add(id);

  const findings = Array.isArray(input.findings)
    ? input.findings
        .map((item) => cleanText(item))
        .filter((item) => item.length > 0)
    : [];
  const en = cleanText(input.en, "未标注");
  if (findings.length === 0) {
    findings.push(en !== "未标注" ? `生成模型：${en}` : DEFAULT_FINDING);
  }
  const rawCategory = cleanText(input.category, fallbackCategory);
  const category =
    rawCategory === ALL_CATEGORY_LABEL ? fallbackCategory : rawCategory;

  const prompt = cleanText(input.prompt);

  return {
    id,
    title: cleanText(input.title, "未命名作品"),
    en,
    department: cleanText(input.department, "未标注"),
    category,
    date: cleanText(input.date, "0000-00-00"),
    lead: cleanText(input.lead, "anonymous"),
    clearance: cleanText(input.clearance, "WEB"),
    abstract: cleanText(input.abstract, "暂无作品简介。"),
    ...(prompt ? { prompt } : {}),
    findings,
    source: sanitizeHttpUrl(input.source),
    cover: sanitizeCoverUrl(input.cover),
    stats: sanitizeStats(input.stats),
  };
}

export function normalizeArchiveDataset(
  input: ArchiveDatasetInput | ArchiveRecordInput[],
): {
  records: ArchiveRecord[];
  columns: string[];
  categories: string[];
  coverResolver?: ArchiveCoverResolver | null;
  bookmarkScope: string;
  stableIds: Set<string>;
} {
  if (!input || typeof input !== "object") {
    throw new Error("档案数据集必须是数组或对象。");
  }
  const rawRecords = Array.isArray(input) ? input : input.records;
  if (!Array.isArray(rawRecords) || rawRecords.length === 0) {
    throw new Error("档案数据集必须包含至少一条记录。");
  }

  const rawColumns =
    !Array.isArray(input) && Array.isArray(input.columns)
      ? input.columns
      : undefined;
  const rawCategories =
    !Array.isArray(input) && Array.isArray(input.categories)
      ? input.categories
      : undefined;
  const isValidColName = (c: unknown): c is string => {
    const t = cleanText(c);
    return t.length > 0 && t !== ALL_CATEGORY_LABEL;
  };
  const fallbackCategory =
    rawColumns?.find(isValidColName)?.trim() ??
    rawCategories?.find(isValidColName)?.trim() ??
    DEFAULT_CATEGORY;

  const declaredIds = new Map<string, number>();
  for (const item of rawRecords) {
    const id = cleanText(item?.id);
    if (id) declaredIds.set(id, (declaredIds.get(id) ?? 0) + 1);
  }
  const usedIds = new Set<string>();
  const stableIds = new Set<string>();
  const normalizedRecords = Array.from(rawRecords, (item, index) => {
    const record = normalizeRecord(item, index, usedIds, fallbackCategory, declaredIds);
    if (declaredIds.get(record.id) === 1) stableIds.add(record.id);
    return record;
  });

  const recordCategories = new Set(normalizedRecords.map((r) => r.category));
  const explicitColumns = (rawColumns ?? [])
    .map((name) => cleanText(name))
    .filter(
      (name) =>
        name.length > 0 &&
        name !== ALL_CATEGORY_LABEL &&
        recordCategories.has(name),
    );
  const columns: string[] = [];
  for (const name of explicitColumns) {
    if (!columns.includes(name)) columns.push(name);
  }
  for (const r of normalizedRecords) {
    if (!columns.includes(r.category)) columns.push(r.category);
  }

  const columnSet = new Set(columns);
  const explicitCategories = (rawCategories ?? [])
    .map((name) => cleanText(name))
    .filter(
      (name) =>
        name.length > 0 &&
        name !== ALL_CATEGORY_LABEL &&
        columnSet.has(name),
    );
  const categories: string[] = [];
  for (const name of explicitCategories) {
    if (!categories.includes(name)) categories.push(name);
  }
  for (const name of columns) {
    if (!categories.includes(name)) categories.push(name);
  }

  const resolver = Array.isArray(input) ? undefined : input.coverResolver;
  return {
    records: normalizedRecords,
    columns,
    categories,
    coverResolver: typeof resolver === "function" || resolver === null ? resolver : undefined,
    bookmarkScope: Array.isArray(input) ? "" : cleanText(input.bookmarkScope),
    stableIds,
  };
}

function normalizeModelKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function splitModelSegments(value: string): string[] {
  return value
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean);
}

function canonicalModelText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/^deep[\s._-]*seek(?=$|[\s._-]|v?\d)/, "ds-")
    .replace(/\bds[\s._-]*(?=v\d)/g, "ds-")
    .replace(/^hun[\s._-]*yuan(?=$|[\s._-]|\d)/, "hy")
    .replace(/(?<=\d)\.(?=\d)/g, "\u0000")
    .replace(/[\s._]+/g, "-")
    // eslint-disable-next-line no-control-regex
    .replace(/\u0000/g, ".");
}

function canonicalModelKey(value: string): string {
  return normalizeModelKey(canonicalModelText(value));
}

function tokenizeModel(value: string): string[] {
  return canonicalModelText(value).match(/[a-z]+|\d+(?:\.\d+)?/g) ?? [];
}

function hasTokenPrefix(segTokens: string[], targetTokens: string[]): boolean {
  if (segTokens.length <= targetTokens.length) return false;
  for (let i = 0; i < targetTokens.length; i++) {
    if (segTokens[i] !== targetTokens[i]) return false;
  }
  return true;
}

function containsAllTokens(segTokens: string[], targetTokens: string[]): boolean {
  if (targetTokens.length < 2) return false;
  return targetTokens.every((tok) => segTokens.includes(tok));
}

interface ModelSortMatcher {
  exactKeys: Set<string>;
  tokenTargets: Array<{ tokens: string[]; minSingleLen: number }>;
  resolvedProvider: ModelProvider | undefined;
}

function resolveSortProvider(target: ArchiveModelSortTarget): ModelProvider | undefined {
  if (target.provider !== undefined) {
    const raw = String(target.provider).trim().toLowerCase();
    if (raw) {
      return modelProvider(raw) ?? (raw as ModelProvider);
    }
  }
  return modelProvider(target.name);
}

function addExactModelKeys(exactKeys: Set<string>, value: string) {
  const rawKey = normalizeModelKey(value);
  const canonKey = canonicalModelKey(value);
  if (rawKey) exactKeys.add(rawKey);
  if (canonKey) exactKeys.add(canonKey);
}

function buildModelSortMatcher(target: ArchiveModelSortTarget): ModelSortMatcher {
  const exactKeys = new Set<string>();
  const tokenTargets: Array<{ tokens: string[]; minSingleLen: number }> = [];
  const seenTokenSpecs = new Set<string>();
  for (const seg of splitModelSegments(target.name)) {
    addExactModelKeys(exactKeys, seg);
    const canonKey = canonicalModelKey(seg);
    const tokens = tokenizeModel(seg);
    if (tokens.length > 0) {
      const specKey = tokens.join("\0");
      if (!seenTokenSpecs.has(specKey)) {
        seenTokenSpecs.add(specKey);
        tokenTargets.push({ tokens, minSingleLen: canonKey.length });
      }
    }
  }
  const trimmedId = target.id.trim();
  const idSegments = splitModelSegments(trimmedId);
  const resolvedProvider = resolveSortProvider(target);
  const idLooksLikeBareProvider =
    Boolean(resolvedProvider) &&
    normalizeModelKey(trimmedId) === normalizeModelKey(resolvedProvider ?? "");
  if (
    trimmedId &&
    !/^model-\d+$/i.test(trimmedId) &&
    idSegments.length === 1 &&
    !idLooksLikeBareProvider
  ) {
    addExactModelKeys(exactKeys, trimmedId);
  }
  return {
    exactKeys,
    tokenTargets,
    resolvedProvider,
  };
}

function modelMatchTier(
  record: ArchiveRecord,
  matcher: ModelSortMatcher,
): 0 | 1 | 2 | 3 {
  const segments = splitModelSegments(record.en);
  for (const seg of segments) {
    const rawKey = normalizeModelKey(seg);
    const canonKey = canonicalModelKey(seg);
    if (
      (rawKey && matcher.exactKeys.has(rawKey)) ||
      (canonKey && matcher.exactKeys.has(canonKey))
    ) {
      return 0;
    }
  }
  for (const seg of segments) {
    const segTokens = tokenizeModel(seg);
    if (segTokens.length === 0) continue;
    for (const { tokens, minSingleLen } of matcher.tokenTargets) {
      if (tokens.length === 1 && minSingleLen < 3) continue;
      if (
        hasTokenPrefix(segTokens, tokens) ||
        containsAllTokens(segTokens, tokens)
      ) {
        return 1;
      }
    }
  }
  if (
    matcher.resolvedProvider &&
    modelProvidersOf(record.en).includes(matcher.resolvedProvider)
  ) {
    return 2;
  }
  return 3;
}

interface SortScoredItem {
  record: ArchiveRecord;
  index: number;
  tier: 0 | 1 | 2 | 3;
}

function splitGroupIntoLanes<T>(items: T[], laneCount: number): T[][] {
  const result: T[][] = [];
  const base = Math.floor(items.length / laneCount);
  const extra = items.length % laneCount;
  let offset = 0;
  for (let i = 0; i < laneCount; i++) {
    const size = base + (i < extra ? 1 : 0);
    result.push(items.slice(offset, offset + size));
    offset += size;
  }
  return result;
}

function buildSortedLanePlan(
  scored: SortScoredItem[],
  targetName: string,
  targetLaneCount: number,
): {
  orderedRecords: ArchiveRecord[];
  laneGroups: number[][];
  columnLabels: string[];
} {
  const laneCount = Math.min(Math.max(1, targetLaneCount), scored.length);
  const primary = scored.filter((item) => item.tier <= 1);
  const provider = scored.filter((item) => item.tier === 2);
  const other = scored.filter((item) => item.tier === 3);

  const nonEmpty: Array<{ label: string; items: SortScoredItem[]; lanes: number }> = [];
  if (primary.length > 0) {
    nonEmpty.push({ label: targetName, items: primary, lanes: 1 });
  }
  if (provider.length > 0) {
    nonEmpty.push({ label: "同厂商", items: provider, lanes: 1 });
  }
  if (other.length > 0) {
    nonEmpty.push({ label: "其他作品", items: other, lanes: 1 });
  }

  let allocatedGroups = nonEmpty;
  if (laneCount === 1 && allocatedGroups.length > 1) {
    allocatedGroups = [
      {
        label: allocatedGroups[0].label,
        items: allocatedGroups.flatMap((g) => g.items),
        lanes: 1,
      },
    ];
  } else if (laneCount === 2 && allocatedGroups.length === 3) {
    allocatedGroups = [
      {
        label: targetName,
        items: [...primary, ...provider],
        lanes: 1,
      },
      {
        label: "其他作品",
        items: other,
        lanes: 1,
      },
    ];
  } else if (laneCount > allocatedGroups.length) {
    let remaining = laneCount - allocatedGroups.length;
    while (remaining > 0) {
      let best: { label: string; items: SortScoredItem[]; lanes: number } | null =
        null;
      let bestRatio = -1;
      for (const group of allocatedGroups) {
        if (group.lanes >= group.items.length) continue;
        const ratio = group.items.length / group.lanes;
        if (ratio > bestRatio) {
          bestRatio = ratio;
          best = group;
        }
      }
      if (!best) break;
      best.lanes++;
      remaining--;
    }
  }

  const orderedRecords: ArchiveRecord[] = [];
  const laneGroups: number[][] = [];
  const columnLabels: string[] = [];
  for (const group of allocatedGroups) {
    const slices = splitGroupIntoLanes(group.items, group.lanes);
    slices.forEach((slice, sliceIndex) => {
      const start = orderedRecords.length;
      const laneIndices: number[] = [];
      for (let i = 0; i < slice.length; i++) {
        orderedRecords.push(slice[i].record);
        laneIndices.push(start + i);
      }
      laneGroups.push(laneIndices);
      columnLabels.push(
        group.lanes > 1 ? `${group.label} · ${sliceIndex + 1}` : group.label,
      );
    });
  }

  return { orderedRecords, laneGroups, columnLabels };
}

export function resolveRecordPrompt(record: ArchiveRecord | undefined): string {
  return record?.prompt?.trim() ?? "";
}

/**
 * Create an isolated archive data store instance.
 * Useful for multi-instance rendering, isolated unit tests, or custom host wiring.
 */
export function createArchiveStore(
  initialDataset: ArchiveDatasetInput | ArchiveRecordInput[] = defaultDataset,
  options: { builtin?: boolean } = {},
): ArchiveStore {
  const records: ArchiveRecord[] = [];
  const categories: string[] = [];
  const archiveColumns: string[] = [];

  let dataVersion = 0;
  let datasetVersion = 0;
  let slotStride = 32;
  let laneFilesCache: number[][] = [];
  let locationCache: Array<{ lane: number; row: number; slot: number }> = [];
  let baseRecordsOrder: ArchiveRecord[] = [];
  let baseColumnsOrder: string[] = [];
  let sortedLaneGroups: number[][] | null = null;
  let activeModelSortId: string | null = null;
  let globalCoverResolver: ArchiveCoverResolver | null = null;
  let datasetCoverResolver: ArchiveCoverResolver | null | undefined;
  /** Reserved bookmark namespace: `"builtin"`, `"external:<scope>"` or `null`. */
  let bookmarkScope: string | null = null;
  let stableRecordIds = new Set<string>();
  const listeners = new Set<ArchiveDataListener>();

  function syncCategoriesFromRecords() {
    const present = new Set<string>();
    for (const record of records) {
      present.add(record.category);
    }
    const ordered: string[] = [];
    for (const cat of categories.slice(1)) {
      if (present.has(cat) && !ordered.includes(cat)) ordered.push(cat);
    }
    for (const col of baseColumnsOrder) {
      if (present.has(col) && !ordered.includes(col)) ordered.push(col);
    }
    for (const record of records) {
      if (!ordered.includes(record.category)) ordered.push(record.category);
    }
    categories.splice(0, categories.length, ALL_CATEGORY_LABEL, ...ordered);
  }

  function rebuildIndexCaches() {
    if (sortedLaneGroups !== null) {
      syncCategoriesFromRecords();
      laneFilesCache = sortedLaneGroups.map((files) => [...files]);
    } else {
      const laneBuckets = new Map<string, number[]>();
      for (const col of archiveColumns) {
        laneBuckets.set(col, []);
      }
      records.forEach((record, index) => {
        let bucket = laneBuckets.get(record.category);
        if (!bucket) {
          bucket = [];
          laneBuckets.set(record.category, bucket);
          archiveColumns.push(record.category);
        }
        bucket.push(index);
      });
      const nonEmptyColumns = archiveColumns.filter(
        (col) => (laneBuckets.get(col)?.length ?? 0) > 0,
      );
      archiveColumns.splice(0, archiveColumns.length, ...nonEmptyColumns);
      const activeSet = new Set(archiveColumns);
      const nonEmptyCategories = categories
        .slice(1)
        .filter((cat) => activeSet.has(cat));
      for (const col of archiveColumns) {
        if (!nonEmptyCategories.includes(col)) nonEmptyCategories.push(col);
      }
      categories.splice(
        0,
        categories.length,
        ALL_CATEGORY_LABEL,
        ...nonEmptyCategories,
      );

      laneFilesCache = archiveColumns.map((col) => laneBuckets.get(col) ?? []);
    }
    const maxLaneLength = laneFilesCache.reduce(
      (max, files) => Math.max(max, files.length),
      0,
    );
    slotStride = Math.max(32, 12 + maxLaneLength);
    locationCache = new Array(records.length);
    laneFilesCache.forEach((files, lane) => {
      files.forEach((recordIndex, pos) => {
        const row = 12 + pos;
        locationCache[recordIndex] = { lane, row, slot: lane * slotStride + row };
      });
    });
  }

  function emitDataChange(event: ArchiveDataChangeEvent) {
    for (const listener of [...listeners]) {
      if (event.version !== dataVersion) break;
      try {
        listener(event);
      } catch (error) {
        console.error("[archive] 数据变更监听器执行失败。", error);
      }
    }
  }

  function getArchiveDatasetSnapshot(): ArchiveDatasetSnapshot {
    const trueCategories = categories.slice(1);
    let snapshotColumns: string[];
    if (sortedLaneGroups !== null) {
      const present = new Set(trueCategories);
      snapshotColumns = baseColumnsOrder.filter((col) => present.has(col));
      for (const cat of trueCategories) {
        if (!snapshotColumns.includes(cat)) snapshotColumns.push(cat);
      }
    } else {
      snapshotColumns = [...archiveColumns];
    }
    return {
      version: dataVersion,
      records: records.map((record) => ({
        ...record,
        findings: [...record.findings],
        stats: record.stats ? { ...record.stats } : undefined,
      })),
      columns: snapshotColumns,
      categories: trueCategories,
    };
  }

  function setArchiveDataset(
    input: ArchiveDatasetInput | ArchiveRecordInput[],
  ): ArchiveDatasetSnapshot {
    const normalized = normalizeArchiveDataset(input);
    sortedLaneGroups = null;
    records.splice(0, records.length, ...normalized.records);
    archiveColumns.splice(0, archiveColumns.length, ...normalized.columns);
    categories.splice(
      0,
      categories.length,
      ALL_CATEGORY_LABEL,
      ...normalized.categories,
    );
    datasetCoverResolver = normalized.coverResolver;
    bookmarkScope = normalized.bookmarkScope
      ? `external:${normalized.bookmarkScope}`
      : null;
    stableRecordIds = normalized.stableIds;
    baseColumnsOrder = [];
    rebuildIndexCaches();
    baseRecordsOrder = [...records];
    baseColumnsOrder = [...archiveColumns];
    activeModelSortId = null;
    datasetVersion = ++dataVersion;
    emitDataChange({ kind: "replace", version: dataVersion, datasetVersion });
    return getArchiveDatasetSnapshot();
  }

  function sortArchiveByModel(target: ArchiveModelSortTarget | null): {
    activeId: string | null;
    matchCount: number;
    changed: boolean;
  } {
    if (target === null) {
      if (activeModelSortId === null) {
        return { activeId: null, matchCount: 0, changed: false };
      }
      sortedLaneGroups = null;
      records.splice(0, records.length, ...baseRecordsOrder);
      archiveColumns.splice(0, archiveColumns.length, ...baseColumnsOrder);
      activeModelSortId = null;
      rebuildIndexCaches();
      dataVersion++;
      emitDataChange({ kind: "reorder", version: dataVersion, datasetVersion });
      return { activeId: null, matchCount: records.length, changed: true };
    }

    if (baseRecordsOrder.length === 0) {
      return { activeId: activeModelSortId, matchCount: 0, changed: false };
    }

    const matcher = buildModelSortMatcher(target);
    const scored: SortScoredItem[] = baseRecordsOrder.map((record, index) => ({
      record,
      index,
      tier: modelMatchTier(record, matcher),
    }));
    const matchCount = scored.reduce(
      (sum, item) => sum + (item.tier < 3 ? 1 : 0),
      0,
    );
    if (matchCount === 0) {
      return { activeId: activeModelSortId, matchCount: 0, changed: false };
    }

    scored.sort((a, b) => {
      if (a.tier !== b.tier) return a.tier - b.tier;
      return a.index - b.index;
    });

    const { orderedRecords, laneGroups, columnLabels } = buildSortedLanePlan(
      scored,
      target.name,
      baseColumnsOrder.length,
    );

    sortedLaneGroups = laneGroups;
    records.splice(0, records.length, ...orderedRecords);
    archiveColumns.splice(0, archiveColumns.length, ...columnLabels);
    activeModelSortId = target.id;
    rebuildIndexCaches();
    dataVersion++;
    emitDataChange({ kind: "reorder", version: dataVersion, datasetVersion });
    return { activeId: activeModelSortId, matchCount, changed: true };
  }

  function updateArchiveRecord(
    idOrIndex: string | number,
    patch: Partial<ArchiveRecordInput>,
  ): ArchiveDataChangeEvent | null {
    if (typeof idOrIndex === "number" && !Number.isFinite(idOrIndex)) {
      return null;
    }
    const index =
      typeof idOrIndex === "number"
        ? Math.trunc(idOrIndex)
        : records.findIndex((r) => r.id === idOrIndex);
    if (index < 0 || index >= records.length) return null;

    const current = records[index];
    const previousStableId = stableRecordIds.has(current.id);
    const mergedInput: ArchiveRecordInput = {
      ...current,
      ...patch,
      id: cleanText(patch.id, current.id),
      cover: patch.cover === null ? undefined : (patch.cover ?? current.cover),
      stats: patch.stats === null ? undefined : (patch.stats ?? current.stats),
    };
    const usedIds = new Set(
      records.filter((_, i) => i !== index).map((r) => r.id),
    );
    const next = normalizeRecord(mergedInput, index, usedIds, current.category);
    const categoryChanged = next.category !== current.category;
    records[index] = next;
    const baseIdx = baseRecordsOrder.findIndex((item) => item.id === current.id);
    if (baseIdx >= 0) {
      baseRecordsOrder[baseIdx] = next;
    }
    if (next.id !== current.id) {
      stableRecordIds.delete(current.id);
      if (next.id === cleanText(patch.id)) stableRecordIds.add(next.id);
    }

    dataVersion++;
    const effectiveLayoutChanged = categoryChanged && sortedLaneGroups === null;
    if (categoryChanged) {
      if (sortedLaneGroups === null && !archiveColumns.includes(next.category)) {
        archiveColumns.push(next.category);
      }
      if (!baseColumnsOrder.includes(next.category)) {
        baseColumnsOrder.push(next.category);
      }
      const presentBaseCategories = new Set(
        baseRecordsOrder.map((item) => item.category),
      );
      baseColumnsOrder = baseColumnsOrder.filter((col) =>
        presentBaseCategories.has(col),
      );
      if (!categories.includes(next.category)) {
        categories.push(next.category);
      }
      const nextCategories = categories
        .slice(1)
        .filter((cat) => presentBaseCategories.has(cat));
      categories.splice(0, categories.length, ALL_CATEGORY_LABEL, ...nextCategories);
      rebuildIndexCaches();
    }

    const event: ArchiveDataChangeEvent = {
      kind: "update",
      version: dataVersion,
      datasetVersion,
      updatedIndex: index,
      previousRecord: current,
      previousStableId,
      layoutChanged: effectiveLayoutChanged,
      statsChanged: Object.hasOwn(patch, "stats"),
    };
    emitDataChange(event);
    return event;
  }

  function setCoverResolver(resolver: ArchiveCoverResolver | null) {
    globalCoverResolver = resolver;
    datasetCoverResolver = undefined;
    dataVersion++;
    emitDataChange({ kind: "cover-resolver", version: dataVersion, datasetVersion });
  }

  function resolveRecordCover(
    record: ArchiveRecord | undefined,
    index: number,
  ): string | null {
    if (!record?.cover) return null;
    const activeCoverResolver =
      datasetCoverResolver === undefined
        ? globalCoverResolver
        : datasetCoverResolver;
    if (!activeCoverResolver) return record.cover;
    try {
      return (
        sanitizeCoverUrl(activeCoverResolver(record.cover, record, index)) ?? null
      );
    } catch (error) {
      console.warn("[archive] coverResolver 执行失败，回退原始封面地址。", error);
      return record.cover;
    }
  }

  function columnFiles(lane: number) {
    return laneFilesCache[lane] ?? [];
  }

  function fileLocation(index: number) {
    return locationCache[index] ?? { lane: 0, row: 12, slot: 12 };
  }

  function fileAtSlot(slot: number) {
    const files = columnFiles(Math.floor(slot / slotStride));
    if (!files.length) return 0;
    return files[
      Math.max(0, Math.min(files.length - 1, (slot % slotStride) - 12))
    ];
  }

  const isEmptyDataset =
    initialDataset != null &&
    typeof initialDataset === "object" &&
    !Array.isArray(initialDataset) &&
    Array.isArray(initialDataset.records) &&
    initialDataset.records.length === 0;
  if (isEmptyDataset) {
    if (
      (Array.isArray(initialDataset.columns) &&
        initialDataset.columns.length > 0) ||
      (Array.isArray(initialDataset.categories) &&
        initialDataset.categories.length > 0)
    ) {
      throw new Error("空档案数据集不能声明非空分类或列配置。");
    }
    if (initialDataset.coverResolver !== undefined) {
      datasetCoverResolver = initialDataset.coverResolver;
    }
    rebuildIndexCaches();
  } else {
    setArchiveDataset(initialDataset);
  }
  if (options.builtin) {
    bookmarkScope = "builtin";
    dataVersion = 0;
    datasetVersion = 0;
  }

  return {
    records,
    categories,
    archiveColumns,
    setArchiveDataset,
    getActiveModelSortId: () => activeModelSortId,
    sortArchiveByModel,
    updateArchiveRecord,
    setCoverResolver,
    resolveRecordCover,
    resolveRecordPrompt,
    getArchiveDataVersion: () => dataVersion,
    getArchiveDatasetVersion: () => datasetVersion,
    getArchiveBookmarkScope: () => bookmarkScope,
    hasStableArchiveId: (id: string) => stableRecordIds.has(id),
    getArchiveDatasetSnapshot,
    subscribeArchiveData: (listener: ArchiveDataListener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    columnFiles,
    fileLocation,
    fileAtSlot,
  };
}

// The repository ships an empty store. Data is supplied by the host at runtime.
export const defaultArchiveStore = createArchiveStore(defaultDataset, {
  builtin: true,
});

export const records: ArchiveRecord[] = defaultArchiveStore.records;
export const categories: string[] = defaultArchiveStore.categories;
export const archiveColumns: string[] = defaultArchiveStore.archiveColumns;

export const setArchiveDataset = defaultArchiveStore.setArchiveDataset;
export const getActiveModelSortId = defaultArchiveStore.getActiveModelSortId;
export const sortArchiveByModel = defaultArchiveStore.sortArchiveByModel;
export const updateArchiveRecord = defaultArchiveStore.updateArchiveRecord;
export const setCoverResolver = defaultArchiveStore.setCoverResolver;
export const resolveRecordCover = defaultArchiveStore.resolveRecordCover;
export const getArchiveDataVersion = defaultArchiveStore.getArchiveDataVersion;
export const getArchiveDatasetVersion = defaultArchiveStore.getArchiveDatasetVersion;
export const getArchiveBookmarkScope = defaultArchiveStore.getArchiveBookmarkScope;
export const hasStableArchiveId = defaultArchiveStore.hasStableArchiveId;
export const getArchiveDatasetSnapshot = defaultArchiveStore.getArchiveDatasetSnapshot;
export const subscribeArchiveData = defaultArchiveStore.subscribeArchiveData;
export const columnFiles = defaultArchiveStore.columnFiles;
export const fileLocation = defaultArchiveStore.fileLocation;
export const fileAtSlot = defaultArchiveStore.fileAtSlot;
