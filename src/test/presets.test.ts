import { describe, expect, it } from 'vitest';
import {
  BUILTIN_PRESETS,
  getPresetById,
  slotCount,
  validateCustomPreset,
  type CustomPresetInput,
} from '../lib/presets';

const baseCustom: CustomPresetInput = {
  name: '내 라벨',
  cols: 2,
  rows: 4,
  labelWidthMm: 99.1,
  labelHeightMm: 67.7,
  marginLeftMm: 4.7,
  marginTopMm: 13,
  pitchXMm: 101.6,
  pitchYMm: 67.7,
};

describe('기본 규격 프리셋', () => {
  it('3114를 포함한 8개 폼텍 규격이 있다', () => {
    expect(BUILTIN_PRESETS).toHaveLength(8);
    expect(BUILTIN_PRESETS[0].id).toBe('3114');
    expect(BUILTIN_PRESETS.map((preset) => preset.code)).toEqual([
      '3114',
      '3108',
      '3107',
      '3112',
      '3116',
      '3118',
      '3120',
      '3203',
    ]);
  });

  it('각 규격의 배열·칸 수·라벨 크기가 맞다', () => {
    const expected: Record<string, [number, number, number, number]> = {
      '3114': [2, 4, 99.1, 67.7],
      '3108': [2, 7, 99.1, 38.1],
      '3107': [2, 8, 99.1, 33.9],
      '3112': [3, 4, 63.5, 70],
      '3116': [2, 3, 99.1, 93.1],
      '3118': [2, 2, 99.1, 140],
      '3120': [1, 2, 200, 140],
      '3203': [1, 3, 200, 93],
    };
    for (const preset of BUILTIN_PRESETS) {
      const [cols, rows, width, height] = expected[preset.id];
      expect([preset.cols, preset.rows, preset.labelWidthMm, preset.labelHeightMm]).toEqual([
        cols,
        rows,
        width,
        height,
      ]);
      expect(slotCount(preset)).toBe(cols * rows);
    }
  });

  it('알 수 없는 규격 id는 3114로 대체한다', () => {
    expect(getPresetById('nope').id).toBe('3114');
  });
});

describe('사용자 지정 규격 검증', () => {
  it('올바른 입력은 A4 사용자 지정 프리셋이 된다', () => {
    const result = validateCustomPreset({ ...baseCustom, name: '  내 박스 규격  ', cols: 2, rows: 2 });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.preset.isCustom).toBe(true);
      expect(result.preset.name).toBe('내 박스 규격');
      expect(slotCount(result.preset)).toBe(4);
      expect(result.preset.pageWidthMm).toBe(210);
    }
  });

  it('이름이 비면 오류를 낸다', () => {
    const result = validateCustomPreset({ ...baseCustom, name: '   ' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.name).toBeTruthy();
  });

  it('A4 오른쪽·아래를 넘으면 오류를 낸다', () => {
    const right = validateCustomPreset({ ...baseCustom, cols: 3 });
    expect(right.ok).toBe(false);
    if (!right.ok) expect(right.errors.pitchXMm).toBeTruthy();

    const bottom = validateCustomPreset({ ...baseCustom, rows: 5 });
    expect(bottom.ok).toBe(false);
    if (!bottom.ok) expect(bottom.errors.pitchYMm).toBeTruthy();
  });

  it('간격이 라벨 크기보다 작거나 칸 수가 너무 많으면 오류를 낸다', () => {
    const gap = validateCustomPreset({ ...baseCustom, pitchXMm: 80 });
    expect(gap.ok).toBe(false);
    if (!gap.ok) expect(gap.errors.pitchXMm).toBeTruthy();

    const many = validateCustomPreset({ ...baseCustom, cols: 5, rows: 9, pitchXMm: 40, pitchYMm: 30, labelWidthMm: 30, labelHeightMm: 25 });
    expect(many.ok).toBe(false);
  });
});
