import { describe, expect, it } from 'vitest';
import {
  MAX_OFFSET_MM,
  SHEET_GEOMETRY,
  SLOT_COUNT,
  clampOffsetMm,
  slotIndexToRowCol,
  slotRectMm,
} from '../lib/geometry';

describe('3114 규격 좌표', () => {
  it('8칸 전체가 A4 안에 정확히 배치된다', () => {
    expect(SLOT_COUNT).toBe(8);
    expect(slotRectMm(0)).toEqual({ xMm: 4.7, yMm: 13, widthMm: 99.1, heightMm: 67.7 });
    expect(slotRectMm(1)).toEqual({ xMm: 106.3, yMm: 13, widthMm: 99.1, heightMm: 67.7 });
    expect(slotRectMm(2)).toEqual({ xMm: 4.7, yMm: 80.7, widthMm: 99.1, heightMm: 67.7 });
    expect(slotRectMm(7)).toEqual({ xMm: 106.3, yMm: 216.1, widthMm: 99.1, heightMm: 67.7 });

    for (let index = 0; index < SLOT_COUNT; index += 1) {
      const rect = slotRectMm(index);
      expect(rect.xMm).toBeGreaterThanOrEqual(0);
      expect(rect.yMm).toBeGreaterThanOrEqual(0);
      expect(rect.xMm + rect.widthMm).toBeLessThanOrEqual(SHEET_GEOMETRY.widthMm);
      expect(rect.yMm + rect.heightMm).toBeLessThanOrEqual(SHEET_GEOMETRY.heightMm);
    }
    // 오른쪽·아래 여백 (약 4.6mm / 13.2mm)
    const last = slotRectMm(7);
    expect(Number((SHEET_GEOMETRY.widthMm - (last.xMm + last.widthMm)).toFixed(1))).toBe(4.6);
    expect(Number((SHEET_GEOMETRY.heightMm - (last.yMm + last.heightMm)).toFixed(1))).toBe(13.2);
  });

  it('행 우선 순서로 번호가 매겨진다', () => {
    expect(slotIndexToRowCol(0)).toEqual({ row: 0, col: 0 });
    expect(slotIndexToRowCol(1)).toEqual({ row: 0, col: 1 });
    expect(slotIndexToRowCol(2)).toEqual({ row: 1, col: 0 });
    expect(slotIndexToRowCol(7)).toEqual({ row: 3, col: 1 });
  });

  it('보정 오프셋을 모든 칸에 더한다', () => {
    expect(slotRectMm(1, { x: 1.2, y: -0.8 })).toMatchObject({ xMm: 107.5, yMm: 12.2 });
  });

  it('잘못된 라벨 번호는 거부한다', () => {
    expect(() => slotRectMm(8)).toThrow(RangeError);
    expect(() => slotRectMm(-1)).toThrow(RangeError);
    expect(() => slotRectMm(1.5)).toThrow(RangeError);
  });

  it('보정값은 -10~10mm, 0.1mm 단위로 제한한다', () => {
    expect(clampOffsetMm(20)).toBe(MAX_OFFSET_MM);
    expect(clampOffsetMm(-20)).toBe(-MAX_OFFSET_MM);
    expect(clampOffsetMm(1.234)).toBe(1.2);
    expect(clampOffsetMm(Number.NaN)).toBe(0);
  });
});
