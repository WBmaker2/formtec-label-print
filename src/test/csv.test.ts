import { describe, expect, it } from 'vitest';
import {
  cellToText,
  detectDelimiter,
  detectHeaderLikely,
  parseDelimitedText,
  parseTableText,
  suggestMapping,
} from '../lib/csv';
import type { MappingField } from '../lib/types';

const fields: MappingField[] = [
  { key: 'f_recipient', label: '받는 분', kind: 'text' },
  { key: 'f_phone', label: '연락처', kind: 'text' },
  { key: 'f_address', label: '주소', kind: 'text' },
];

describe('표 데이터 파서', () => {
  it('탭·쉼표·세미콜론을 자동 감지한다', () => {
    expect(detectDelimiter('이름\t전화\n김\t010')).toMatchObject({ delimiter: '\t', label: '탭' });
    expect(detectDelimiter('이름,전화\n김,010')).toMatchObject({ delimiter: ',', label: '쉼표' });
    expect(detectDelimiter('이름;전화\n김;010')).toMatchObject({ delimiter: ';', label: '세미콜론' });
    expect(detectDelimiter('한 줄만')).toMatchObject({ label: '한 열' });
  });

  it('따옴표 안의 쉼표·줄바꿈·이중 따옴표를 처리한다', () => {
    const text = '이름,주소,메모\n"김하늘","서울시 강남구, 테헤란로 1","""문 앞""\n경비실"';
    const { rows } = parseDelimitedText(text);
    expect(rows).toEqual([
      ['이름', '주소', '메모'],
      ['김하늘', '서울시 강남구, 테헤란로 1', '"문 앞"\n경비실'],
    ]);
  });

  it('빈 줄과 BOM을 정리하고 열 수를 맞춘다', () => {
    const { rows } = parseDelimitedText('\uFEFFa,b\n\n1\n2,3,4\n');
    expect(rows).toEqual([
      ['a', 'b', ''],
      ['1', '', ''],
      ['2', '3', '4'],
    ]);
  });

  it('CSV 셀 값을 문자열로 바꾼다', () => {
    expect(cellToText(123)).toBe('123');
    expect(cellToText(null)).toBe('');
    expect(cellToText(new Date(2026, 11, 22))).toBe('2026-12-22');
  });

  it('열 제목이 있으면 머리글로 판단한다', () => {
    expect(detectHeaderLikely([['받는 분', '연락처', '주소'], ['김하늘', '010-0000-0000', '서울시']])).toBe(true);
    expect(detectHeaderLikely([['김하늘', '010-0000-0000', '서울시'], ['이바다', '010-1111-1111', '부산시']])).toBe(false);
    const parsed = parseTableText('name\tphone\taddress\nA\t1\tSeoul');
    expect(parsed.headerLikely).toBe(true);
    expect(parsed.delimiterLabel).toBe('탭');
  });
});

describe('열 자동 매핑', () => {
  it('열 제목이 있으면 이름·별칭으로 연결한다', () => {
    const mapping = suggestMapping(3, ['받는분', '전화번호', '배송지'], fields);
    expect(mapping).toEqual([
      { colIndex: 0, fieldKey: 'f_recipient' },
      { colIndex: 1, fieldKey: 'f_phone' },
      { colIndex: 2, fieldKey: 'f_address' },
    ]);
  });

  it('열 제목이 없으면 열 순서대로 필드를 연결한다', () => {
    const mapping = suggestMapping(4, null, fields);
    expect(mapping).toEqual([
      { colIndex: 0, fieldKey: 'f_recipient' },
      { colIndex: 1, fieldKey: 'f_phone' },
      { colIndex: 2, fieldKey: 'f_address' },
      { colIndex: 3, fieldKey: null },
    ]);
  });

  it('한 필드에 두 열이 중복 매핑되지 않는다', () => {
    const mapping = suggestMapping(2, ['이름', '받는 분'], fields);
    expect(mapping.filter((item) => item.fieldKey === 'f_recipient')).toHaveLength(1);
  });
});
