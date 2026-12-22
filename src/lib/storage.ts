import { MAX_BLOCKS, MAX_OFFSET_MM, MAX_PAGES, SLOT_COUNT, clampOffsetMm } from './geometry';
import { createId } from './ids';
import { INK, isAlign } from './templates';
import type {
  Align,
  BarcodeBlock,
  DividerBlock,
  LabelBlock,
  LabelData,
  PrinterProfile,
  ProfileState,
  Project,
  QrBlock,
  Sheet,
  TextBlock,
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

function normalizeBlock(raw: unknown, seenIds: Set<string>): LabelBlock {
  if (!isRecord(raw)) throw new Error('라벨 블록 형식이 올바르지 않습니다.');
  const kind = raw.kind;
  if (kind !== 'text' && kind !== 'qr' && kind !== 'barcode' && kind !== 'divider') {
    throw new Error('알 수 없는 라벨 블록 종류입니다.');
  }
  let id = asString(raw.id) || createId('blk');
  if (seenIds.has(id)) id = createId('blk');
  seenIds.add(id);
  const visible = raw.visible !== false;
  const label = asString(raw.label, '항목');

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
      sizeMm: asNumber(raw.sizeMm, 22, 8, 60),
      align: asAlign(raw.align),
      errorCorrection: ec === 'L' || ec === 'Q' || ec === 'H' ? ec : 'M',
      visible,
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
    };
    return block;
  }
  const block: DividerBlock = {
    id,
    kind: 'divider',
    label,
    thicknessMm: asNumber(raw.thicknessMm, 0.25, 0.1, 3),
    color: asColor(raw.color, '#c9c4b8'),
    visible,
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
    paddingMm: asNumber(raw.paddingMm, 4.5, 0, 15),
    gapMm: asNumber(raw.gapMm, 2, 0, 10),
    background: asColor(raw.background, '#ffffff'),
    frame: {
      enabled: frameRaw.enabled === true,
      color: asColor(frameRaw.color, INK),
    },
    autoFit: raw.autoFit !== false,
  };
}

export function parseSheet(raw: unknown): Sheet {
  if (!isRecord(raw)) throw new Error('시트 형식이 올바르지 않습니다.');
  if (!Array.isArray(raw.slots) || raw.slots.length !== SLOT_COUNT) {
    throw new Error(`시트는 정확히 ${SLOT_COUNT}칸이어야 합니다.`);
  }
  return {
    id: asString(raw.id) || createId('sheet'),
    slots: raw.slots.map((slot) => parseLabelData(slot)),
  };
}

export function parseProject(raw: unknown): Project {
  if (!isRecord(raw)) throw new Error('작업 파일 형식이 올바르지 않습니다.');
  if (raw.version !== 1) throw new Error('지원하지 않는 작업 파일 버전입니다.');
  if (!Array.isArray(raw.pages) || raw.pages.length < 1) {
    throw new Error('작업 파일에 시트가 없습니다.');
  }
  if (raw.pages.length > MAX_PAGES) {
    throw new Error(`시트는 최대 ${MAX_PAGES}장까지 지원합니다.`);
  }
  const now = new Date().toISOString();
  return {
    version: 1,
    id: asString(raw.id) || createId('prj'),
    createdAt: asString(raw.createdAt, now),
    updatedAt: asString(raw.updatedAt, now),
    pages: raw.pages.map((page) => parseSheet(page)),
  };
}

export function parseProjectFile(raw: unknown): Project {
  if (!isRecord(raw)) throw new Error('작업 파일 형식이 올바르지 않습니다.');
  if (isRecord(raw.project)) return parseProject(raw.project);
  return parseProject(raw);
}

export function buildExportPayload(project: Project): string {
  return JSON.stringify(
    {
      app: EXPORT_APP_ID,
      version: 1,
      exportedAt: new Date().toISOString(),
      project,
    },
    null,
    2,
  );
}

export function parseImportedProjectJson(text: string): Project {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('JSON 파일을 읽을 수 없습니다.');
  }
  return parseProjectFile(raw);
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

export function loadSavedProject(): Project | null {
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
  return {
    id,
    name: name.slice(0, 40),
    offsetXmm: clampOffsetMm(asNumber(raw.offsetXmm, 0, -MAX_OFFSET_MM, MAX_OFFSET_MM)),
    offsetYmm: clampOffsetMm(asNumber(raw.offsetYmm, 0, -MAX_OFFSET_MM, MAX_OFFSET_MM)),
  };
}

export function loadProfiles(): ProfileState {
  const raw = readJson(STORAGE_KEYS.profiles);
  if (!isRecord(raw) || !Array.isArray(raw.profiles)) return defaultProfileState();
  const profiles = raw.profiles
    .map(normalizeProfile)
    .filter((profile): profile is PrinterProfile => profile !== null)
    .slice(0, 20);
  if (profiles.length === 0) return defaultProfileState();
  const activeId = asString(raw.activeProfileId);
  const activeProfileId = profiles.some((profile) => profile.id === activeId) ? activeId : profiles[0].id;
  return { profiles, activeProfileId };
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

export function loadPresets(): UserTemplate[] {
  const raw = readJson(STORAGE_KEYS.presets);
  if (!Array.isArray(raw)) return [];
  return raw
    .map(parseUserTemplate)
    .filter((preset): preset is UserTemplate => preset !== null)
    .slice(0, 30);
}

export function savePresets(presets: UserTemplate[]): boolean {
  return writeJson(STORAGE_KEYS.presets, presets);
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
