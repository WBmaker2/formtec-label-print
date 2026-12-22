/**
 * 폼텍 3114(A4 8칸) 규격 상수.
 * 화면 미리보기와 인쇄가 모두 이 값만 사용한다.
 * 출처: 폼텍 카탈로그(99.1 × 67.7mm, 8칸), 호환 규격 자료(여백·간격 교차 확인).
 */
export const SHEET_GEOMETRY = {
  widthMm: 210,
  heightMm: 297,
  cols: 2,
  rows: 4,
  labelWidthMm: 99.1,
  labelHeightMm: 67.7,
  marginLeftMm: 4.7,
  marginTopMm: 13,
  pitchXMm: 101.6,
  pitchYMm: 67.7,
} as const;

export const SLOT_COUNT = 8;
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

export function assertSlotIndex(index: number): void {
  if (!Number.isInteger(index) || index < 0 || index >= SLOT_COUNT) {
    throw new RangeError(`라벨 번호가 올바르지 않습니다: ${index}`);
  }
}

/** 행 우선(row-major) 번호: 1 2 / 3 4 / 5 6 / 7 8 */
export function slotIndexToRowCol(index: number): RowCol {
  assertSlotIndex(index);
  return { row: Math.floor(index / SHEET_GEOMETRY.cols), col: index % SHEET_GEOMETRY.cols };
}

const roundMm = (value: number) => Math.round(value * 1000) / 1000;

export function slotRectMm(index: number, offset: { x: number; y: number } = { x: 0, y: 0 }): RectMm {
  const { row, col } = slotIndexToRowCol(index);
  return {
    xMm: roundMm(SHEET_GEOMETRY.marginLeftMm + col * SHEET_GEOMETRY.pitchXMm + offset.x),
    yMm: roundMm(SHEET_GEOMETRY.marginTopMm + row * SHEET_GEOMETRY.pitchYMm + offset.y),
    widthMm: SHEET_GEOMETRY.labelWidthMm,
    heightMm: SHEET_GEOMETRY.labelHeightMm,
  };
}

export function slotAriaLabel(index: number): string {
  const { row, col } = slotIndexToRowCol(index);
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
