import type { ColumnMapping, ParsedTable } from './types';

export type Delimiter = '\t' | ',' | ';';

const HEADER_KEYWORDS = [
  '이름',
  '성명',
  '받는분',
  '받는사람',
  '수령인',
  '연락처',
  '전화',
  '전화번호',
  '휴대폰',
  '주소',
  '보내는분',
  '보내는사람',
  '메모',
  '제목',
  '품명',
  '위치',
  '코드',
  '관리번호',
  '수량',
  '설명',
  'qr',
  'qrcode',
  '바코드',
  '우편번호',
  '회사',
  '상호',
  'name',
  'recipient',
  'phone',
  'tel',
  'address',
  'title',
  'code',
  'qty',
  'quantity',
  'note',
  'memo',
  'barcode',
  'item',
  'location',
];

export function normalizeHeader(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\s_\-()[\]{}·./\\:]+/g, '')
    .replace(/[^0-9a-z가-힣]/g, '');
}

function countDelimiter(line: string, delimiter: string): number {
  let count = 0;
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes && char === delimiter) {
      count += 1;
    }
  }
  return count;
}

function firstNonEmptyLine(text: string): string {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  return lines.find((line) => line.trim().length > 0) ?? '';
}

export function detectDelimiter(text: string): { delimiter: Delimiter; label: string } {
  const line = firstNonEmptyLine(text);
  if (!line) return { delimiter: ',', label: '한 열' };
  const tab = countDelimiter(line, '\t');
  const comma = countDelimiter(line, ',');
  const semicolon = countDelimiter(line, ';');
  const max = Math.max(tab, comma, semicolon);
  if (max === 0) return { delimiter: ',', label: '한 열' };
  if (tab === max) return { delimiter: '\t', label: '탭' };
  if (comma === max) return { delimiter: ',', label: '쉼표' };
  return { delimiter: ';', label: '세미콜론' };
}

/** 따옴표로 감싼 쉼표·줄바꿈·이중 따옴표를 처리하는 구분자 파서 */
export function parseDelimitedText(
  text: string,
  delimiter?: Delimiter,
): { rows: string[][]; delimiter: Delimiter; delimiterLabel: string } {
  const detected = delimiter
    ? { delimiter, label: delimiter === '\t' ? '탭' : delimiter === ',' ? '쉼표' : '세미콜론' }
    : detectDelimiter(text);
  const activeDelimiter = detected.delimiter;
  const source = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const pushCell = () => {
    row.push(cell.trim());
    cell = '';
  };
  const pushRow = () => {
    pushCell();
    if (row.some((value) => value.length > 0)) {
      rows.push(row);
    }
    row = [];
  };

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (inQuotes) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"' && cell.trim().length === 0) {
      inQuotes = true;
      cell = '';
    } else if (char === activeDelimiter) {
      pushCell();
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i += 1;
      pushRow();
    } else {
      cell += char;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    pushRow();
  }

  return { rows: normalizeRows(rows), delimiter: activeDelimiter, delimiterLabel: detected.label };
}

export function normalizeRows(rows: unknown[][]): string[][] {
  const stringRows = rows
    .map((row) => row.map((cell) => cellToText(cell)))
    .filter((row) => row.some((cell) => cell.trim().length > 0));
  const width = stringRows.reduce((max, row) => Math.max(max, row.length), 0);
  if (width === 0) return [];
  return stringRows.map((row) => {
    const next = row.slice(0, width);
    while (next.length < width) next.push('');
    return next;
  });
}

export function cellToText(cell: unknown): string {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date) {
    if (Number.isNaN(cell.getTime())) return '';
    const y = cell.getFullYear();
    const m = String(cell.getMonth() + 1).padStart(2, '0');
    const d = String(cell.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof cell === 'number') return String(cell);
  if (typeof cell === 'boolean') return cell ? 'TRUE' : 'FALSE';
  return String(cell).replace(/\r\n/g, '\n').trim();
}

function looksLikeHeaderRow(row: string[]): boolean {
  let matches = 0;
  let nonEmpty = 0;
  for (const cell of row) {
    const normalized = normalizeHeader(cell);
    if (!normalized) continue;
    nonEmpty += 1;
    if (HEADER_KEYWORDS.includes(normalized)) {
      matches += 1;
      continue;
    }
    // "받는 분", "QR 코드", "Barcode Value"처럼 키워드를 포함한 제목도 인정
    if (HEADER_KEYWORDS.some((keyword) => keyword.length >= 2 && normalized.includes(keyword))) {
      matches += 1;
    }
  }
  return nonEmpty > 0 && matches > 0;
}

export function detectHeaderLikely(rows: string[][]): boolean {
  if (rows.length < 2) return false;
  return looksLikeHeaderRow(rows[0]);
}

export function tableFromRows(rows: string[][], delimiterLabel = '파일'): ParsedTable {
  const normalized = normalizeRows(rows);
  return {
    rows: normalized,
    headerLikely: detectHeaderLikely(normalized),
    delimiterLabel,
  };
}

export function parseTableText(text: string): ParsedTable {
  const parsed = parseDelimitedText(text);
  return {
    rows: parsed.rows,
    headerLikely: detectHeaderLikely(parsed.rows),
    delimiterLabel: parsed.delimiterLabel,
  };
}

export interface MappingField {
  blockId: string;
  label: string;
  kind: 'text' | 'qr' | 'barcode';
}

const FIELD_ALIASES: Record<string, string[]> = {
  받는분: ['받는분', '받는사람', '수령인', '이름', '성명', 'recipient', 'name', 'to'],
  연락처: ['연락처', '전화', '전화번호', '휴대폰', 'phone', 'tel', 'mobile'],
  주소: ['주소', '배송지', 'address'],
  '보내는분·메모': ['보내는분메모', '보내는분', '보낸분', '메모', '비고', 'note', 'memo', 'sender', 'from'],
  '제목(위치·품명)': ['제목위치품명', '제목', '품명', '위치', 'title', 'item', 'location', 'name'],
  '코드·관리번호': ['코드관리번호', '코드', '관리번호', 'code', 'sku', 'id'],
  '수량·설명': ['수량설명', '수량', '설명', 'qty', 'quantity', 'description', 'desc'],
  QR코드: ['qr', 'qrcode', '큐알', '큐알코드', 'qr코드'],
  바코드: ['바코드', 'barcode', 'code128'],
};

export function aliasesForField(label: string, kind: MappingField['kind']): string[] {
  const normalizedLabel = normalizeHeader(label);
  const base = normalizedLabel.replace(/\d+$/, '');
  const direct = FIELD_ALIASES[normalizedLabel] ?? FIELD_ALIASES[base] ?? [];
  const kindAliases =
    kind === 'qr'
      ? ['qr', 'qrcode', '큐알', '큐알코드']
      : kind === 'barcode'
        ? ['바코드', 'barcode', 'code128']
        : [];
  return Array.from(new Set([normalizedLabel, base, ...direct, ...kindAliases].filter(Boolean)));
}

/**
 * 열 제목이 있으면 제목과 필드 이름·별칭을 맞춰 매핑하고,
 * 없으면 열 순서대로 필드를 하나씩 매핑한다.
 */
export function suggestMapping(
  columnCount: number,
  headerRow: string[] | null,
  fields: MappingField[],
): ColumnMapping[] {
  const usedBlocks = new Set<string>();
  const mappings: ColumnMapping[] = [];
  for (let colIndex = 0; colIndex < columnCount; colIndex += 1) {
    let blockId: string | null = null;
    if (headerRow) {
      const header = normalizeHeader(headerRow[colIndex] ?? '');
      if (header) {
        const exact = fields.find(
          (field) => !usedBlocks.has(field.blockId) && aliasesForField(field.label, field.kind).includes(header),
        );
        if (exact) {
          blockId = exact.blockId;
        } else {
          const partial = fields.find(
            (field) =>
              !usedBlocks.has(field.blockId) &&
              aliasesForField(field.label, field.kind).some(
                (alias) => alias.length >= 2 && (header.includes(alias) || alias.includes(header)),
              ),
          );
          blockId = partial?.blockId ?? null;
        }
      }
    } else if (colIndex < fields.length) {
      blockId = fields[colIndex].blockId;
    }
    if (blockId) usedBlocks.add(blockId);
    mappings.push({ colIndex, blockId });
  }
  return mappings;
}
