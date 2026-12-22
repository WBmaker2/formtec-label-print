import { normalizeHeader } from './csv';
import { createId } from './ids';
import type { ColumnMapping, MappingField, MappingPreset } from './types';

export function fieldSignature(fields: MappingField[]): string {
  return fields
    .map((field) => `${field.key}:${field.kind}`)
    .sort()
    .join('|');
}

export function createMappingPreset(
  name: string,
  fields: MappingField[],
  mappings: ColumnMapping[],
  headerValues: string[] | null,
): MappingPreset {
  const fieldKeys = new Set(fields.map((field) => field.key));
  const used = new Set<string>();
  const assignments: MappingPreset['assignments'] = [];
  for (const mapping of mappings) {
    if (!mapping.fieldKey || !fieldKeys.has(mapping.fieldKey) || used.has(mapping.fieldKey)) continue;
    used.add(mapping.fieldKey);
    const header = headerValues?.[mapping.colIndex]?.trim();
    assignments.push({
      fieldKey: mapping.fieldKey,
      header: header ? header : null,
      colIndex: mapping.colIndex,
    });
  }
  return {
    id: createId('map'),
    name: name.trim().slice(0, 40),
    fieldSignature: fieldSignature(fields),
    assignments,
    createdAt: new Date().toISOString(),
  };
}

/**
 * 저장된 매핑을 현재 표에 적용한다.
 * 열 제목이 있으면 제목 이름을 우선 사용하고, 없거나 바뀌었으면 저장 당시 열 순서를 사용한다.
 */
export function applyMappingPreset(
  preset: MappingPreset,
  fields: MappingField[],
  columnCount: number,
  headerValues: string[] | null,
): ColumnMapping[] {
  const result: ColumnMapping[] = Array.from({ length: columnCount }, (_, colIndex) => ({
    colIndex,
    fieldKey: null,
  }));
  const fieldKeys = new Set(fields.map((field) => field.key));
  const usedFields = new Set<string>();
  const usedColumns = new Set<number>();
  const normalizedHeaders = (headerValues ?? []).map((header) => normalizeHeader(header));

  for (const assignment of preset.assignments) {
    if (!fieldKeys.has(assignment.fieldKey) || usedFields.has(assignment.fieldKey)) continue;
    let colIndex = -1;
    if (assignment.header) {
      const target = normalizeHeader(assignment.header);
      colIndex = normalizedHeaders.findIndex((header, index) => header === target && !usedColumns.has(index));
    }
    if (colIndex < 0 && assignment.colIndex >= 0 && assignment.colIndex < columnCount) {
      if (!usedColumns.has(assignment.colIndex)) colIndex = assignment.colIndex;
      else {
        colIndex = result.findIndex((mapping) => mapping.fieldKey === null);
      }
    }
    if (colIndex < 0 || colIndex >= columnCount || usedColumns.has(colIndex)) continue;
    result[colIndex] = { colIndex, fieldKey: assignment.fieldKey };
    usedFields.add(assignment.fieldKey);
    usedColumns.add(colIndex);
  }
  return result;
}

export interface SequenceOptions {
  prefix: string;
  start: number;
  count: number;
  step: number;
  digits: number;
  suffix: string;
}

export const MAX_SEQUENCE_COUNT = 240;

export function formatSequenceValue(index: number, options: SequenceOptions): string {
  const value = Math.round(options.start + index * options.step);
  const digits = Math.min(10, Math.max(1, Math.round(options.digits)));
  const negative = value < 0;
  const padded = String(Math.abs(value)).padStart(digits, '0');
  return `${options.prefix}${negative ? '-' : ''}${padded}${options.suffix}`;
}

export function generateSequenceRows(options: SequenceOptions): string[][] {
  const count = Math.min(MAX_SEQUENCE_COUNT, Math.max(0, Math.floor(options.count)));
  return Array.from({ length: count }, (_, index) => [formatSequenceValue(index, options)]);
}

export function validateCellValue(kind: MappingField['kind'], value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  if (kind === 'barcode') {
    return /^[\x20-\x7E]+$/.test(text) ? null : 'CODE128은 영문·숫자·기본 기호만 입력할 수 있습니다.';
  }
  return null;
}
