import { MAX_BLOCKS, MAX_OFFSET_MM, MAX_PAGES, clampOffsetMm } from './geometry';
import { createId } from './ids';
import { getPresetById, isPresetLike, slotCount } from './presets';
import { INK, isAlign } from './templates';
import type {
  Align,
  AssetRecord,
  BarcodeBlock,
  ColumnsBlock,
  DividerBlock,
  ImageBlock,
  LabelBlock,
  LabelData,
  MappingPreset,
  PrinterProfile,
  PrintHistoryEntry,
  ProfileState,
  Project,
  QrBlock,
  Sheet,
  SheetPreset,
  TableBlock,
  TextBlock,
  UiPrefs,
  UserTemplate,
} from './types';

export const STORAGE_KEYS = {
  project: 'labelprint3114.project.v1',
  profiles: 'labelprint3114.profiles.v1',
  presets: 'labelprint3114.presets.v1',
} as const;

export const EXPORT_APP_ID = 'formtec-3114-label-print';

type Dict = Record<string, unknown>;

function isRecord(value: unknown): value is Dict {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback: number, min: number, max: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function asColor(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toLowerCase() : fallback;
}

function asAlign(value: unknown, fallback: Align = 'left'): Align {
  return isAlign(value) ? value : fallback;
}

function asWeight(value: unknown): TextBlock['fontWeight'] {
  const allowed: TextBlock['fontWeight'][] = [400, 500, 600, 700, 800];
  return allowed.includes(value as TextBlock['fontWeight']) ? (value as TextBlock['fontWeight']) : 500;
}

function parseFree(raw: unknown): LabelBlock['free'] | undefined {
  if (!isRecord(raw)) return undefined;
  const xMm = asNumber(raw.xMm, 0, 0, 210);
  const yMm = asNumber(raw.yMm, 0, 0, 297);
  const widthMm = asNumber(raw.widthMm, 30, 5, 210);
  return { xMm, yMm, widthMm };
}

function normalizeBlock(raw: unknown, seenIds: Set<string>): LabelBlock {
  if (!isRecord(raw)) throw new Error('라벨 블록 형식이 올바르지 않습니다.');
  const kind = raw.kind;
  if (
    kind !== 'text' &&
    kind !== 'qr' &&
    kind !== 'barcode' &&
    kind !== 'divider' &&
    kind !== 'image' &&
    kind !== 'columns' &&
    kind !== 'table'
  ) {
    throw new Error('알 수 없는 라벨 블록 종류입니다.');
  }
  let id = asString(raw.id) || createId('blk');
  if (seenIds.has(id)) id = createId('blk');
  seenIds.add(id);
  const visible = raw.visible !== false;
  const label = asString(raw.label, '항목');
  const free = parseFree(raw.free);

  if (kind === 'text') {
    const block: TextBlock = {
      id,
      kind: 'text',
      label,
      value: asString(raw.value),
      placeholder: asString(raw.placeholder, label),
      fontSizePt: asNumber(raw.fontSizePt, 12, 5, 96),
      fontWeight: asWeight(raw.fontWeight),
      align: asAlign(raw.align),
      lineHeight: asNumber(raw.lineHeight, 1.4, 0.8, 2.5),
      color: asColor(raw.color, INK),
      visible,
      ...(free ? { free } : {}),
    };
    return block;
  }
  if (kind === 'qr') {
    const ec = raw.errorCorrection;
    const block: QrBlock = {
      id,
      kind: 'qr',
      label,
      value: asString(raw.value),
      sizeMm: asNumber(raw.sizeMm, 22, 8, 80),
      align: asAlign(raw.align),
      errorCorrection: ec === 'L' || ec === 'Q' || ec === 'H' ? ec : 'M',
      visible,
      ...(free ? { free } : {}),
    };
    return block;
  }
  if (kind === 'barcode') {
    const block: BarcodeBlock = {
      id,
      kind: 'barcode',
      label,
      value: asString(raw.value),
      heightMm: asNumber(raw.heightMm, 10, 6, 20),
      align: asAlign(raw.align),
      showText: raw.showText !== false,
      visible,
      ...(free ? { free } : {}),
    };
    return block;
  }
  if (kind === 'divider') {
    const block: DividerBlock = {
      id,
      kind: 'divider',
      label,
      thicknessMm: asNumber(raw.thicknessMm, 0.25, 0.1, 3),
      color: asColor(raw.color, '#c9c4b8'),
      visible,
      ...(free ? { free } : {}),
    };
    return block;
  }
  if (kind === 'image') {
    const block: ImageBlock = {
      id,
      kind: 'image',
      label,
      assetId: asString(raw.assetId),
      widthMm: asNumber(raw.widthMm, 28, 5, 210),
      align: asAlign(raw.align),
      opacity: asNumber(raw.opacity, 1, 0.1, 1),
      grayscale: raw.grayscale === true,
      visible,
      ...(free ? { free } : {}),
    };
    return block;
  }
  if (kind === 'columns') {
    const block: ColumnsBlock = {
      id,
      kind: 'columns',
      label,
      left: asString(raw.left),
      right: asString(raw.right),
      fontSizePt: asNumber(raw.fontSizePt, 11, 5, 72),
      fontWeight: asWeight(raw.fontWeight),
      lineHeight: asNumber(raw.lineHeight, 1.4, 0.8, 2.5),
      color: asColor(raw.color, INK),
      leftAlign: asAlign(raw.leftAlign),
      rightAlign: asAlign(raw.rightAlign),
      gapMm: asNumber(raw.gapMm, 4, 0, 30),
      divider: raw.divider !== false,
      dividerColor: asColor(raw.dividerColor, '#c9c4b8'),
      visible,
      ...(free ? { free } : {}),
    };
    return block;
  }
  // table
  const rawColumns = Array.isArray(raw.columns)
    ? raw.columns.slice(0, 8).map((cell) => asString(cell))
    : [];
  const columns = rawColumns.length >= 1 ? rawColumns : ['항목', '내용'];
  const rawRows = Array.isArray(raw.rows) ? raw.rows.slice(0, 20) : [];
  const rows = rawRows.map((row) => {
    const cells = Array.isArray(row) ? row.slice(0, columns.length).map((cell) => asString(cell)) : [];
    while (cells.length < columns.length) cells.push('');
    return cells;
  });
  const block: TableBlock = {
    id,
    kind: 'table',
    label,
    columns,
    rows: rows.length > 0 ? rows : [columns.map(() => '')],
    headerRow: raw.headerRow !== false,
    fontSizePt: asNumber(raw.fontSizePt, 10, 5, 48),
    color: asColor(raw.color, INK),
    borderColor: asColor(raw.borderColor, '#c9c4b8'),
    borderThicknessMm: asNumber(raw.borderThicknessMm, 0.2, 0.05, 2),
    cellPaddingMm: asNumber(raw.cellPaddingMm, 1.2, 0, 5),
    align: asAlign(raw.align),
    visible,
    ...(free ? { free } : {}),
  };
  return block;
}

export function parseLabelData(raw: unknown): LabelData {
  if (!isRecord(raw)) throw new Error('라벨 형식이 올바르지 않습니다.');
  if (!Array.isArray(raw.blocks)) throw new Error('라벨 블록 목록이 없습니다.');
  if (raw.blocks.length > MAX_BLOCKS) {
    throw new Error(`라벨 블록은 최대 ${MAX_BLOCKS}개까지 지원합니다.`);
  }
  const seenIds = new Set<string>();
  const blocks = raw.blocks.map((block) => normalizeBlock(block, seenIds));
  const frameRaw = isRecord(raw.frame) ? raw.frame : {};
  return {
    id: asString(raw.id) || createId('lbl'),
    templateId: asString(raw.templateId, 'free'),
    templateName: asString(raw.templateName, '라벨'),
    blocks,
    paddingMm: asNumber(raw.paddingMm, 4.5, 0, 20),
    gapMm: asNumber(raw.gapMm, 2, 0, 15),
    background: asColor(raw.background, '#ffffff'),
    frame: {
      enabled: frameRaw.enabled === true,
      color: asColor(frameRaw.color, INK),
    },
    autoFit: raw.autoFit !== false,
    layoutMode: raw.layoutMode === 'free' ? 'free' : 'flow',
  };
}

export function parseSheet(raw: unknown, expectedSlots?: number): Sheet {
  if (!isRecord(raw)) throw new Error('시트 형식이 올바르지 않습니다.');
  if (!Array.isArray(raw.slots)) throw new Error('시트 칸 목록이 없습니다.');
  if (expectedSlots !== undefined && raw.slots.length !== expectedSlots) {
    throw new Error(`이 규격의 시트는 정확히 ${expectedSlots}칸이어야 합니다.`);
  }
  return {
    id: asString(raw.id) || createId('sheet'),
    slots: raw.slots.map((slot) => parseLabelData(slot)),
  };
}

function parseCustomPreset(raw: unknown): SheetPreset | undefined {
  if (!isPresetLike(raw)) return undefined;
  const preset: SheetPreset = {
    ...raw,
    isCustom: true,
    pageWidthMm: 210,
    pageHeightMm: 297,
  };
  return preset;
}

/** v1(3114 전용, 8칸) 프로젝트도 이 함수에서 v2로 변환한다. */
export function parseProject(raw: unknown): Project {
  if (!isRecord(raw)) throw new Error('작업 파일 형식이 올바르지 않습니다.');
  const now = new Date().toISOString();
  const version = raw.version;
  if (version !== 1 && version !== 2) throw new Error('지원하지 않는 작업 파일 버전입니다.');
  if (!Array.isArray(raw.pages) || raw.pages.length < 1) throw new Error('작업 파일에 시트가 없습니다.');
  if (raw.pages.length > MAX_PAGES) throw new Error(`시트는 최대 ${MAX_PAGES}장까지 지원합니다.`);

  if (version === 1) {
    const pages = raw.pages.map((page) => parseSheet(page, 8));
    return {
      version: 2,
      id: asString(raw.id) || createId('prj'),
      name: '내 라벨',
      presetId: '3114',
      createdAt: asString(raw.createdAt, now),
      updatedAt: asString(raw.updatedAt, now),
      pages,
    };
  }

  const customPreset = parseCustomPreset(raw.customPreset);
  const presetId = asString(raw.presetId, '3114');
  const preset = getPresetById(presetId, customPreset);
  const expected = slotCount(preset);
  const pages = raw.pages.map((page) => parseSheet(page, expected));
  const project: Project = {
    version: 2,
    id: asString(raw.id) || createId('prj'),
    name: asString(raw.name, '내 라벨').trim() || '내 라벨',
    presetId: preset.id,
    createdAt: asString(raw.createdAt, now),
    updatedAt: asString(raw.updatedAt, now),
    pages,
  };
  if (preset.isCustom) project.customPreset = { ...preset };
  return project;
}

export function parseProjectFile(raw: unknown): Project {
  if (!isRecord(raw)) throw new Error('작업 파일 형식이 올바르지 않습니다.');
  if (isRecord(raw.project)) return parseProject(raw.project);
  return parseProject(raw);
}

function collectReferencedAssetIds(project: Project): Set<string> {
  const ids = new Set<string>();
  for (const page of project.pages) {
    for (const label of page.slots) {
      for (const block of label.blocks) {
        if (block.kind === 'image' && block.assetId) ids.add(block.assetId);
      }
    }
  }
  return ids;
}

export function buildExportPayload(project: Project, assets: Record<string, AssetRecord> = {}): string {
  const used = collectReferencedAssetIds(project);
  const includedAssets = [...used]
    .map((id) => assets[id])
    .filter((asset): asset is AssetRecord => Boolean(asset));
  return JSON.stringify(
    {
      app: EXPORT_APP_ID,
      version: 2,
      exportedAt: new Date().toISOString(),
      project,
      assets: includedAssets,
    },
    null,
    2,
  );
}

export function parseAssetRecord(raw: unknown): AssetRecord | null {
  if (!isRecord(raw)) return null;
  const id = asString(raw.id);
  const dataUrl = asString(raw.dataUrl);
  const mime = asString(raw.mime);
  if (!id || !/^data:image\/(png|jpeg|webp);base64,/.test(dataUrl)) return null;
  if (mime !== 'image/png' && mime !== 'image/jpeg' && mime !== 'image/webp') return null;
  if (dataUrl.length > 6_000_000) return null;
  return {
    id,
    name: asString(raw.name, '이미지').slice(0, 80),
    mime,
    dataUrl,
    width: asNumber(raw.width, 1, 1, 20000),
    height: asNumber(raw.height, 1, 1, 20000),
    size: asNumber(raw.size, 0, 0, 10_000_000),
    createdAt: asString(raw.createdAt, new Date().toISOString()),
  };
}

export function parseImportedProjectJson(text: string): { project: Project; assets: AssetRecord[] } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('JSON 파일을 읽을 수 없습니다.');
  }
  if (!isRecord(raw)) throw new Error('작업 파일 형식이 올바르지 않습니다.');
  const project = isRecord(raw.project) ? parseProject(raw.project) : parseProject(raw);
  const rawAssets = Array.isArray(raw.assets) ? raw.assets : [];
  const assets = rawAssets
    .map(parseAssetRecord)
    .filter((asset): asset is AssetRecord => asset !== null);
  return { project, assets };
}

function getStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function readJson(key: string): unknown {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const text = storage.getItem(key);
    if (!text) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** v1 localStorage에 남아 있는 작업(마이그레이션용) */
export function loadLegacyProject(): Project | null {
  const raw = readJson(STORAGE_KEYS.project);
  if (!raw) return null;
  try {
    return parseProject(raw);
  } catch {
    return null;
  }
}

export function saveProject(project: Project): boolean {
  return writeJson(STORAGE_KEYS.project, project);
}

export function loadSavedProject(): Project | null {
  return loadLegacyProject();
}

export function createDefaultProfile(): PrinterProfile {
  return { id: 'profile_default', name: '기본 프린터', offsetXmm: 0, offsetYmm: 0 };
}

export function defaultProfileState(): ProfileState {
  const profile = createDefaultProfile();
  return { profiles: [profile], activeProfileId: profile.id };
}

function normalizeProfile(raw: unknown): PrinterProfile | null {
  if (!isRecord(raw)) return null;
  const id = asString(raw.id);
  const name = asString(raw.name).trim();
  if (!id || !name) return null;
  const profile: PrinterProfile = {
    id,
    name: name.slice(0, 40),
    offsetXmm: clampOffsetMm(asNumber(raw.offsetXmm, 0, -MAX_OFFSET_MM, MAX_OFFSET_MM)),
    offsetYmm: clampOffsetMm(asNumber(raw.offsetYmm, 0, -MAX_OFFSET_MM, MAX_OFFSET_MM)),
  };
  if (typeof raw.model === 'string' && raw.model.trim()) profile.model = raw.model.trim().slice(0, 60);
  if (typeof raw.note === 'string' && raw.note.trim()) profile.note = raw.note.trim().slice(0, 200);
  if (typeof raw.calibratedAt === 'string') profile.calibratedAt = raw.calibratedAt;
  if (typeof raw.lastTestAt === 'string') profile.lastTestAt = raw.lastTestAt;
  return profile;
}

export function parseProfilesState(raw: unknown): ProfileState | null {
  if (!isRecord(raw) || !Array.isArray(raw.profiles)) return null;
  const profiles = raw.profiles
    .map(normalizeProfile)
    .filter((profile): profile is PrinterProfile => profile !== null)
    .slice(0, 30);
  if (profiles.length === 0) return null;
  const activeId = asString(raw.activeProfileId);
  const activeProfileId = profiles.some((profile) => profile.id === activeId) ? activeId : profiles[0].id;
  return { profiles, activeProfileId };
}

export function loadProfiles(): ProfileState {
  return parseProfilesState(readJson(STORAGE_KEYS.profiles)) ?? defaultProfileState();
}

export function saveProfiles(state: ProfileState): boolean {
  return writeJson(STORAGE_KEYS.profiles, state);
}

export function parseUserTemplate(raw: unknown): UserTemplate | null {
  if (!isRecord(raw)) return null;
  const id = asString(raw.id);
  const name = asString(raw.name).trim();
  if (!id || !name) return null;
  try {
    const label = parseLabelData(raw.label);
    return {
      id,
      name: name.slice(0, 40),
      createdAt: asString(raw.createdAt, new Date().toISOString()),
      label: { ...label, templateId: `user_${id}`, templateName: name.slice(0, 40) },
    };
  } catch {
    return null;
  }
}

export function parsePresetsList(raw: unknown): UserTemplate[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(parseUserTemplate)
    .filter((preset): preset is UserTemplate => preset !== null)
    .slice(0, 50);
}

export function loadPresets(): UserTemplate[] {
  return parsePresetsList(readJson(STORAGE_KEYS.presets));
}

export function savePresets(presets: UserTemplate[]): boolean {
  return writeJson(STORAGE_KEYS.presets, presets);
}

export function parseMappingPresets(raw: unknown): MappingPreset[] {
  if (!Array.isArray(raw)) return [];
  const result: MappingPreset[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const id = asString(item.id);
    const name = asString(item.name).trim();
    const fieldSignature = asString(item.fieldSignature);
    if (!id || !name || !fieldSignature || !Array.isArray(item.assignments)) continue;
    const assignments = item.assignments
      .filter(isRecord)
      .map((entry) => ({
        fieldKey: asString(entry.fieldKey),
        header: typeof entry.header === 'string' ? entry.header : null,
        colIndex: asNumber(entry.colIndex, 0, 0, 200),
      }))
      .filter((entry) => entry.fieldKey);
    if (assignments.length === 0) continue;
    result.push({
      id,
      name: name.slice(0, 40),
      fieldSignature,
      assignments,
      createdAt: asString(item.createdAt, new Date().toISOString()),
    });
  }
  return result.slice(0, 50);
}

export function parsePrintHistory(raw: unknown): PrintHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const result: PrintHistoryEntry[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const kind = item.kind === 'test' ? 'test' : 'labels';
    result.push({
      id: asString(item.id) || createId('hist'),
      timestamp: asString(item.timestamp, new Date().toISOString()),
      projectId: typeof item.projectId === 'string' ? item.projectId : undefined,
      projectName: asString(item.projectName, '작업'),
      presetCode: asString(item.presetCode, '3114'),
      presetName: asString(item.presetName, '폼텍 3114'),
      kind,
      pageIndices: Array.isArray(item.pageIndices)
        ? item.pageIndices.filter((n): n is number => typeof n === 'number' && Number.isInteger(n))
        : [],
      labelCount: asNumber(item.labelCount, 0, 0, 10000),
      profileId: typeof item.profileId === 'string' ? item.profileId : undefined,
      profileName: asString(item.profileName, '기본 프린터'),
      offsetXmm: clampOffsetMm(asNumber(item.offsetXmm, 0, -MAX_OFFSET_MM, MAX_OFFSET_MM)),
      offsetYmm: clampOffsetMm(asNumber(item.offsetYmm, 0, -MAX_OFFSET_MM, MAX_OFFSET_MM)),
    });
  }
  return result.slice(0, 40);
}

export function parseUiPrefs(raw: unknown): UiPrefs {
  if (!isRecord(raw)) return { onboardingDismissed: false };
  return { onboardingDismissed: raw.onboardingDismissed === true };
}

export function downloadTextFile(filename: string, content: string, mime = 'application/json'): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportFilename(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `3114-label-${y}${m}${d}.json`;
}

export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('파일을 읽지 못했습니다.'));
    reader.readAsText(file, 'utf-8');
  });
}
