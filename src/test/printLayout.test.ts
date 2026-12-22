import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUILTIN_PRESETS, getBuiltinPreset, slotCount } from '../lib/presets';
import { slotRectMm } from '../lib/geometry';

describe('인쇄 레이아웃 회귀 검사', () => {
  it('3114 인쇄 좌표가 정확하다 (보정 0 기준)', () => {
    const preset = getBuiltinPreset('3114');
    expect(slotRectMm(preset, 0)).toEqual({ xMm: 4.7, yMm: 13, widthMm: 99.1, heightMm: 67.7 });
    expect(slotRectMm(preset, 7)).toEqual({ xMm: 106.3, yMm: 216.1, widthMm: 99.1, heightMm: 67.7 });
  });

  it('3108·3112 등 다른 규격도 A4 안에 들어온다', () => {
    for (const preset of BUILTIN_PRESETS) {
      const count = slotCount(preset);
      const last = slotRectMm(preset, count - 1);
      expect(last.xMm + last.widthMm, preset.code).toBeLessThanOrEqual(210.05);
      expect(last.yMm + last.heightMm, preset.code).toBeLessThanOrEqual(297.05);
    }
    expect(slotRectMm(getBuiltinPreset('3108'), 13)).toMatchObject({ xMm: 106.3, yMm: 242.4 });
    expect(slotRectMm(getBuiltinPreset('3112'), 11)).toMatchObject({ xMm: 139, yMm: 217.9 });
  });

  it('인쇄 CSS가 A4 여백 0·실제 크기 원칙을 유지한다', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/styles/print.css'), 'utf8');
    expect(css).toContain('@page');
    expect(css).toMatch(/size:\s*A4 portrait/);
    expect(css).toMatch(/margin:\s*0/);
    expect(css).toContain('#root');
    expect(css).toContain('display: none !important');
    expect(css).toContain('#print-root');
    expect(css).toContain('display: block !important');
    expect(css).toContain('break-after: page');
    expect(css).toContain('210mm');
    expect(css).toContain('297mm');
    expect(css).toContain('.preflight-scanner');
  });
});
