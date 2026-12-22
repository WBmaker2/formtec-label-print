import { slotCount } from './presets';
import type { SheetPreset } from './types';

export const MAX_PAGES = 30;
export const MAX_BLOCKS = 12;
export const MAX_OFFSET_MM = 10;
export const MIN_FIT_SCALE = 0.6;

/** CSS 1mm에 해당하는 96dpi 픽셀 수 */
export const MM_TO_PX = 96 / 25.4;

export interface RowCol {
  row: number;
  col: number;
}

export interface RectMm {
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
}

export function assertSlotIndex(preset: SheetPreset, index: number): void {
  if (!Number.isInteger(index) || index < 0 || index >= slotCount(preset)) {
    throw new RangeError(`라벨 번호가 올바르지 않습니다: ${index}`);
  }
}

/** 행 우선(row-major) 번호: 예) 2열이면 1 2 / 3 4 / 5 6 / 7 8 */
export function slotIndexToRowCol(preset: SheetPreset, index: number): RowCol {
  assertSlotIndex(preset, index);
  return { row: Math.floor(index / preset.cols), col: index % preset.cols };
}

const roundMm = (value: number) => Math.round(value * 1000) / 1000;

export function slotRectMm(
  preset: SheetPreset,
  index: number,
  offset: { x: number; y: number } = { x: 0, y: 0 },
): RectMm {
  const { row, col } = slotIndexToRowCol(preset, index);
  return {
    xMm: roundMm(preset.marginLeftMm + col * preset.pitchXMm + offset.x),
    yMm: roundMm(preset.marginTopMm + row * preset.pitchYMm + offset.y),
    widthMm: preset.labelWidthMm,
    heightMm: preset.labelHeightMm,
  };
}

export function slotAriaLabel(preset: SheetPreset, index: number): string {
  const { row, col } = slotIndexToRowCol(preset, index);
  return `${index + 1}번 라벨 (${row + 1}행 ${col + 1}열)`;
}

export function clampOffsetMm(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const clamped = Math.min(MAX_OFFSET_MM, Math.max(-MAX_OFFSET_MM, value));
  return Math.round(clamped * 10) / 10;
}

/** mm 값을 소수 둘째 자리 문자열로 (인라인 스타일용) */
export function mm(value: number): string {
  return `${Math.round(value * 100) / 100}mm`;
}
