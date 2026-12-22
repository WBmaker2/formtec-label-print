export type Align = 'left' | 'center' | 'right';

export type BlockKind = 'text' | 'qr' | 'barcode' | 'divider';

interface BlockBase {
  id: string;
  /** 인쇄·미리보기에서 블록을 표시할지 여부 */
  visible: boolean;
  /** 편집 패널과 일괄 입력 매핑에 표시되는 필드 이름 */
  label: string;
}

export interface TextBlock extends BlockBase {
  kind: 'text';
  value: string;
  placeholder: string;
  fontSizePt: number;
  fontWeight: 400 | 500 | 600 | 700 | 800;
  align: Align;
  lineHeight: number;
  color: string;
}

export interface QrBlock extends BlockBase {
  kind: 'qr';
  value: string;
  sizeMm: number;
  align: Align;
  errorCorrection: 'L' | 'M' | 'Q' | 'H';
}

export interface BarcodeBlock extends BlockBase {
  kind: 'barcode';
  value: string;
  heightMm: number;
  align: Align;
  showText: boolean;
}

export interface DividerBlock extends BlockBase {
  kind: 'divider';
  thicknessMm: number;
  color: string;
}

export type LabelBlock = TextBlock | QrBlock | BarcodeBlock | DividerBlock;

export interface LabelData {
  id: string;
  templateId: string;
  templateName: string;
  blocks: LabelBlock[];
  /** 라벨 안쪽 여백 (상하좌우 동일, mm) */
  paddingMm: number;
  /** 블록 사이 간격 (mm) */
  gapMm: number;
  background: string;
  frame: {
    enabled: boolean;
    color: string;
  };
  autoFit: boolean;
}

export interface Sheet {
  id: string;
  /** 항상 8칸 */
  slots: LabelData[];
}

export interface Project {
  version: 1;
  id: string;
  createdAt: string;
  updatedAt: string;
  pages: Sheet[];
}

export interface TemplateDef {
  id: string;
  name: string;
  description: string;
  label: LabelData;
}

export interface UserTemplate {
  id: string;
  name: string;
  createdAt: string;
  label: LabelData;
}

export interface PrinterProfile {
  id: string;
  name: string;
  offsetXmm: number;
  offsetYmm: number;
}

export interface ProfileState {
  profiles: PrinterProfile[];
  activeProfileId: string;
}

export interface OffsetMm {
  x: number;
  y: number;
}

export type BatchStart =
  | { mode: 'current'; slotIndex: number }
  | { mode: 'newSheet' };

export interface ColumnMapping {
  /** 데이터 표의 열 인덱스 (0부터) */
  colIndex: number;
  /** 대상 블록 id. null이면 매핑하지 않음 */
  blockId: string | null;
}

export interface ParsedTable {
  rows: string[][];
  headerLikely: boolean;
  delimiterLabel: string;
}

export type PrintJob =
  | { kind: 'labels'; pageIndices: number[]; offset: OffsetMm }
  | { kind: 'test'; offset: OffsetMm };

export type SaveStatus = 'saved' | 'saving' | 'error';
