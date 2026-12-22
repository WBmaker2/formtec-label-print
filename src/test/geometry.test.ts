import { describe, expect, it } from 'vitest';
import {
  MAX_OFFSET_MM,
  clampOffsetMm,
  slotIndexToRowCol,
  slotRectMm,
} from '../lib/geometry';
import { BUILTIN_PRESETS, getBuiltinPreset, slotCount } from '../lib/presets';

const p3114 = getBuiltinPreset('3114');

describe('규격 좌표', () => {
  it('3114 8칸 전체가 A4 안에 정확히 배치된다', () => {
    expect(slotCount(p3114)).toBe(8);
    expect(slotRectMm(p3114, 0)).toEqual({ xMm: 4.7, yMm: 13, widthMm: 99.1, heightMm: 67.7 });
    expect(slotRectMm(p3114, 1)).toEqual({ xMm: 106.3, yMm: 13, widthMm: 99.1, heightMm: 67.7 });
    expect(slotRectMm(p3114, 2)).toEqual({ xMm: 4.7, yMm: 80.7, widthMm: 99.1, heightMm: 67.7 });
    expect(slotRectMm(p3114, 7)).toEqual({ xMm: 106.3, yMm: 216.1, widthMm: 99.1, heightMm: 67.7 });

    const last = slotRectMm(p3114, 7);
    expect(Number((210 - (last.xMm + last.widthMm)).toFixed(1))).toBe(4.6);
    expect(Number((297 - (last.yMm + last.heightMm)).toFixed(1))).toBe(13.2);
  });

  it('행 우선 순서로 번호가 매겨진다', () => {
    expect(slotIndexToRowCol(p3114, 0)).toEqual({ row: 0, col: 0 });
    expect(slotIndexToRowCol(p3114, 1)).toEqual({ row: 0, col: 1 });
    expect(slotIndexToRowCol(p3114, 2)).toEqual({ row: 1, col: 0 });
    expect(slotIndexToRowCol(p3114, 7)).toEqual({ row: 3, col: 1 });
  });

  it('모든 기본 규격의 마지막 칸이 A4 안에 들어온다', () => {
    for (const preset of BUILTIN_PRESETS) {
      const count = slotCount(preset);
      for (let index = 0; index < count; index += 1) {
        const rect = slotRectMm(preset, index);
        expect(rect.xMm, `${preset.code} #${index + 1} left`).toBeGreaterThanOrEqual(0);
        expect(rect.yMm, `${preset.code} #${index + 1} top`).toBeGreaterThanOrEqual(0);
        expect(rect.xMm + rect.widthMm, `${preset.code} #${index + 1} right`).toBeLessThanOrEqual(210.05);
        expect(rect.yMm + rect.heightMm, `${preset.code} #${index + 1} bottom`).toBeLessThanOrEqual(297.05);
      }
    }
  });

  it('보정 오프셋을 모든 칸에 더한다', () => {
    expect(slotRectMm(p3114, 1, { x: 1.2, y: -0.8 })).toMatchObject({ xMm: 107.5, yMm: 12.2 });
  });

  it('잘못된 라벨 번호는 거부한다', () => {
    expect(() => slotRectMm(p3114, 8)).toThrow(RangeError);
    expect(() => slotRectMm(p3114, -1)).toThrow(RangeError);
    expect(() => slotRectMm(p3114, 1.5)).toThrow(RangeError);
  });

  it('보정값은 -10~10mm, 0.1mm 단위로 제한한다', () => {
    expect(clampOffsetMm(20)).toBe(MAX_OFFSET_MM);
    expect(clampOffsetMm(-20)).toBe(-MAX_OFFSET_MM);
    expect(clampOffsetMm(1.234)).toBe(1.2);
    expect(clampOffsetMm(Number.NaN)).toBe(0);
  });
});
