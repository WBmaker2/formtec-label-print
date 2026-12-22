import { describe, expect, it } from 'vitest';
import { decodeProfileShareCode, encodeProfileShareCode, parseProfilesImportJson } from '../lib/profileShare';
import { decodeTemplateShareCode, encodeTemplateShareCode, parseSharedTemplateJson } from '../lib/templateShare';
import {
  applyMappingPreset,
  createMappingPreset,
  fieldSignature,
  formatSequenceValue,
  generateSequenceRows,
  validateCellValue,
} from '../lib/mappingPresets';
import { BUILTIN_TEMPLATES, makeLabelFromTemplate, withClearedValues } from '../lib/templates';
import type { AssetRecord, MappingField } from '../lib/types';

const fields: MappingField[] = [
  { key: 'a', label: '받는 분', kind: 'text' },
  { key: 'b', label: '연락처', kind: 'text' },
  { key: 'c', label: '바코드', kind: 'barcode' },
];

describe('프린터 프로필 공유 코드', () => {
  it('프로필을 코드로 만들고 다시 읽는다', () => {
    const code = encodeProfileShareCode({
      id: 'p1',
      name: '사무실 레이저',
      model: 'SL-M2820',
      note: '2번 트레이',
      offsetXmm: 1.2,
      offsetYmm: -0.5,
    });
    expect(code.startsWith('FT3114P-')).toBe(true);
    expect(decodeProfileShareCode(code)).toEqual({
      name: '사무실 레이저',
      model: 'SL-M2820',
      note: '2번 트레이',
      offsetXmm: 1.2,
      offsetYmm: -0.5,
    });
  });

  it('잘못된 코드는 오류를 낸다', () => {
    expect(() => decodeProfileShareCode('FT3114P-@@@')).toThrow();
    expect(() => decodeProfileShareCode('FT9999P-abc')).toThrow();
    expect(() => decodeProfileShareCode('FT3114P-' + btoa('{}'))).toThrow();
  });

  it('프로필 JSON 가져오기는 오프셋을 보정하고 잘못된 항목을 버린다', () => {
    const state = parseProfilesImportJson(
      JSON.stringify({
        profiles: [
          { name: '프린터 A', offsetXmm: 99, offsetYmm: -99 },
          { name: '', offsetXmm: 1 },
        ],
      }),
    );
    expect(state.profiles).toHaveLength(1);
    expect(state.profiles[0].offsetXmm).toBe(10);
    expect(state.profiles[0].offsetYmm).toBe(-10);
    expect(() => parseProfilesImportJson('{}')).toThrow();
    // 전체 내보내기 형식({ profilesState: { profiles } })도 읽는다.
    const wrapped = parseProfilesImportJson(
      JSON.stringify({ profilesState: { profiles: [{ name: '래핑 프린터', offsetXmm: 0.4, offsetYmm: 0.2 }] } }),
    );
    expect(wrapped.profiles[0]).toMatchObject({ name: '래핑 프린터', offsetXmm: 0.4 });
  });
});

describe('템플릿 공유 코드', () => {
  const asset: AssetRecord = {
    id: 'asset_logo',
    name: 'logo.png',
    mime: 'image/png',
    dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    width: 100,
    height: 50,
    size: 100,
    createdAt: '2026-12-22T00:00:00.000Z',
  };

  it('이미지 자산이 포함된 템플릿을 공유 코드로 주고받는다', () => {
    const label = makeLabelFromTemplate(BUILTIN_TEMPLATES[2]);
    label.blocks = [
      ...label.blocks,
      {
        id: 'img1',
        kind: 'image',
        label: '로고',
        assetId: 'asset_logo',
        widthMm: 30,
        align: 'left',
        opacity: 1,
        grayscale: false,
        visible: true,
      },
    ];
    if (label.blocks[0].kind === 'text') label.blocks[0].value = '비밀 값';
    const code = encodeTemplateShareCode(label, '로고 템플릿', { asset_logo: asset });
    expect(code.startsWith('FT3114T-')).toBe(true);
    const result = decodeTemplateShareCode(code);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.template.name).toBe('로고 템플릿');
    expect(result.assets).toHaveLength(1);
    expect(result.assets[0].id).not.toBe('asset_logo');
    const imageBlock = result.template.label.blocks.find((block) => block.kind === 'image');
    expect(imageBlock).toMatchObject({ assetId: result.assets[0].id });
    // 공유 템플릿은 입력값을 비워 개인정보가 섞이지 않게 한다.
    expect(result.template.label.blocks[0]).toMatchObject({ value: '' });
  });

  it('JSON 파일 형식과 손상된 코드를 처리한다', () => {
    const label = withClearedValues(makeLabelFromTemplate(BUILTIN_TEMPLATES[0]));
    const json = JSON.stringify({ name: '배송 공유', label, assets: [] });
    const parsed = parseSharedTemplateJson(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.template.name).toBe('배송 공유');
    expect(decodeTemplateShareCode('FT3114T-@@@').ok).toBe(false);
    expect(parseSharedTemplateJson('{').ok).toBe(false);
  });
});

describe('매핑 프리셋·시퀀스·셀 검증', () => {
  it('필드 시그니처는 순서와 무관하게 같다', () => {
    expect(fieldSignature(fields)).toBe(fieldSignature([...fields].reverse()));
  });

  it('매핑 프리셋은 헤더 이름을 우선 적용하고 없으면 열 순서를 쓴다', () => {
    const preset = createMappingPreset(
      '배송 매핑',
      fields,
      [
        { colIndex: 0, fieldKey: 'a' },
        { colIndex: 1, fieldKey: 'b' },
        { colIndex: 2, fieldKey: 'c' },
      ],
      ['받는 분', '연락처', '바코드'],
    );
    expect(preset.fieldSignature).toBe(fieldSignature(fields));
    expect(applyMappingPreset(preset, fields, 3, ['연락처', '받는 분', '바코드'])).toEqual([
      { colIndex: 0, fieldKey: 'b' },
      { colIndex: 1, fieldKey: 'a' },
      { colIndex: 2, fieldKey: 'c' },
    ]);
    expect(applyMappingPreset(preset, fields, 3, null)).toEqual([
      { colIndex: 0, fieldKey: 'a' },
      { colIndex: 1, fieldKey: 'b' },
      { colIndex: 2, fieldKey: 'c' },
    ]);
  });

  it('시퀀스 값을 접두어·자릿수·간격·접미어로 만든다', () => {
    const options = { prefix: 'BOX-', start: 1, count: 4, step: 2, digits: 3, suffix: '-A' };
    expect(generateSequenceRows(options)).toEqual([['BOX-001-A'], ['BOX-003-A'], ['BOX-005-A'], ['BOX-007-A']]);
    expect(formatSequenceValue(0, { ...options, start: -5, digits: 2 })).toBe('BOX--05-A');
    expect(generateSequenceRows({ ...options, count: 0 })).toEqual([]);
  });

  it('바코드 셀의 ASCII 여부를 검증한다', () => {
    expect(validateCellValue('barcode', 'BOX-001')).toBeNull();
    expect(validateCellValue('barcode', '한글')).toContain('CODE128');
    expect(validateCellValue('barcode', '')).toBeNull();
    expect(validateCellValue('text', '아무 내용')).toBeNull();
  });
});
