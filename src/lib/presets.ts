import builtinData from '../data/builtinPresets.json';
import type { Project, SheetPreset } from './types';

export const DEFAULT_PRESET_ID = '3114';
export const MAX_SLOTS_PER_SHEET = 40;
export const MIN_LABEL_MM = 20;

/** A4 기준 폼텍 규격 프리셋 (좌표는 칸 시작점 기준 mm) */
export const BUILTIN_PRESETS: SheetPreset[] = builtinData as SheetPreset[];

export function getBuiltinPreset(id: string): SheetPreset {
  return BUILTIN_PRESETS.find((preset) => preset.id === id) ?? BUILTIN_PRESETS[0];
}

export function getPresetById(id: string, customPreset?: SheetPreset): SheetPreset {
  if (customPreset && customPreset.id === id) return customPreset;
  return getBuiltinPreset(id);
}

export function getProjectPreset(project: Pick<Project, 'presetId' | 'customPreset'>): SheetPreset {
  return getPresetById(project.presetId, project.customPreset);
}

export function slotCount(preset: SheetPreset): number {
  return Math.max(1, preset.cols * preset.rows);
}

export function presetTitle(preset: SheetPreset): string {
  return preset.isCustom ? preset.name : `폼텍 ${preset.code}`;
}

export function presetSpecLabel(preset: SheetPreset): string {
  return `A4 · ${preset.cols}×${preset.rows} ${slotCount(preset)}칸 · ${preset.labelWidthMm}×${preset.labelHeightMm}mm`;
}

export type CustomPresetInput = {
  name: string;
  cols: number;
  rows: number;
  labelWidthMm: number;
  labelHeightMm: number;
  marginLeftMm: number;
  marginTopMm: number;
  pitchXMm: number;
  pitchYMm: number;
};

export type CustomPresetResult =
  | { ok: true; preset: SheetPreset }
  | { ok: false; errors: Record<string, string> };

const round3 = (value: number) => Math.round(value * 1000) / 1000;

export function validateCustomPreset(input: CustomPresetInput): CustomPresetResult {
  const errors: Record<string, string> = {};
  const name = input.name.trim();
  if (!name) errors.name = '규격 이름을 입력해 주세요.';

  const cols = Math.round(input.cols);
  const rows = Math.round(input.rows);
  if (!Number.isFinite(cols) || cols < 1 || cols > 10) errors.cols = '열 수는 1~10 사이여야 합니다.';
  if (!Number.isFinite(rows) || rows < 1 || rows > 20) errors.rows = '행 수는 1~20 사이여야 합니다.';
  if (!errors.cols && !errors.rows && cols * rows > MAX_SLOTS_PER_SHEET) {
    errors.rows = `한 장의 칸 수는 최대 ${MAX_SLOTS_PER_SHEET}칸까지 지원합니다.`;
  }

  const numeric: Array<[keyof CustomPresetInput, string, number, number]> = [
    ['labelWidthMm', '라벨 가로', MIN_LABEL_MM, 210],
    ['labelHeightMm', '라벨 세로', MIN_LABEL_MM, 297],
    ['marginLeftMm', '왼쪽 여백', 0, 50],
    ['marginTopMm', '위 여백', 0, 50],
    ['pitchXMm', '가로 간격', MIN_LABEL_MM, 210],
    ['pitchYMm', '세로 간격', MIN_LABEL_MM, 297],
  ];
  for (const [key, label, min, max] of numeric) {
    const value = input[key] as number;
    if (!Number.isFinite(value) || value < min || value > max) {
      errors[key] = `${label}은(는) ${min}~${max}mm 사이여야 합니다.`;
    }
  }

  if (Object.keys(errors).length === 0) {
    const labelWidthMm = round3(input.labelWidthMm);
    const labelHeightMm = round3(input.labelHeightMm);
    const pitchXMm = round3(input.pitchXMm);
    const pitchYMm = round3(input.pitchYMm);
    if (pitchXMm + 0.01 < labelWidthMm) errors.pitchXMm = '가로 간격은 라벨 가로 길이보다 작을 수 없습니다.';
    if (pitchYMm + 0.01 < labelHeightMm) errors.pitchYMm = '세로 간격은 라벨 세로 길이보다 작을 수 없습니다.';
    const lastRight = input.marginLeftMm + (cols - 1) * pitchXMm + labelWidthMm;
    const lastBottom = input.marginTopMm + (rows - 1) * pitchYMm + labelHeightMm;
    if (lastRight > 210.05) errors.pitchXMm = `오른쪽 끝이 A4 너비를 넘습니다 (${round3(lastRight)}mm > 210mm).`;
    if (lastBottom > 297.05) errors.pitchYMm = `아래쪽 끝이 A4 높이를 넘습니다 (${round3(lastBottom)}mm > 297mm).`;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const code = name.replace(/\s+/g, '-').slice(0, 24);
  return {
    ok: true,
    preset: {
      id: `custom:${code || 'preset'}`,
      code: code || 'CUSTOM',
      name,
      shortName: name.slice(0, 14),
      description: '사용자 지정 규격',
      cols,
      rows,
      labelWidthMm: round3(input.labelWidthMm),
      labelHeightMm: round3(input.labelHeightMm),
      marginLeftMm: round3(input.marginLeftMm),
      marginTopMm: round3(input.marginTopMm),
      pitchXMm: round3(input.pitchXMm),
      pitchYMm: round3(input.pitchYMm),
      pageWidthMm: 210,
      pageHeightMm: 297,
      isCustom: true,
    },
  };
}

export function isPresetLike(raw: unknown): raw is SheetPreset {
  if (!raw || typeof raw !== 'object') return false;
  const p = raw as Record<string, unknown>;
  const numericKeys = [
    'cols',
    'rows',
    'labelWidthMm',
    'labelHeightMm',
    'marginLeftMm',
    'marginTopMm',
    'pitchXMm',
    'pitchYMm',
    'pageWidthMm',
    'pageHeightMm',
  ];
  return (
    typeof p.id === 'string' &&
    typeof p.name === 'string' &&
    numericKeys.every((key) => typeof p[key] === 'number' && Number.isFinite(p[key] as number)) &&
    Number(p.cols) >= 1 &&
    Number(p.rows) >= 1 &&
    Number(p.cols) * Number(p.rows) <= MAX_SLOTS_PER_SHEET
  );
}

export const isValidPreset = isPresetLike;
