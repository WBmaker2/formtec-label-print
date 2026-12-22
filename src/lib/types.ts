export type Align = 'left' | 'center' | 'right';

export type BlockKind = 'text' | 'qr' | 'barcode' | 'divider' | 'image' | 'columns' | 'table';

export interface FreePosition {
  xMm: number;
  yMm: number;
  widthMm: number;
}

interface BlockBase {
  id: string;
  /** 인쇄·미리보기에서 블록을 표시할지 여부 */
  visible: boolean;
  /** 편집 패널과 일괄 입력 매핑에 표시되는 필드 이름 */
  label: string;
  /** 자유 위치 모드에서 사용하는 절대 위치(mm) */
  free?: FreePosition;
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

export interface ImageBlock extends BlockBase {
  kind: 'image';
  assetId: string;
  widthMm: number;
  align: Align;
  opacity: number;
  grayscale: boolean;
}

export interface ColumnsBlock extends BlockBase {
  kind: 'columns';
  left: string;
  right: string;
  fontSizePt: number;
  fontWeight: 400 | 500 | 600 | 700 | 800;
  lineHeight: number;
  color: string;
  leftAlign: Align;
  rightAlign: Align;
  gapMm: number;
  divider: boolean;
  dividerColor: string;
}

export interface TableBlock extends BlockBase {
  kind: 'table';
  columns: string[];
  rows: string[][];
  headerRow: boolean;
  fontSizePt: number;
  color: string;
  borderColor: string;
  borderThicknessMm: number;
  cellPaddingMm: number;
  align: Align;
}

export type LabelBlock =
  | TextBlock
  | QrBlock
  | BarcodeBlock
  | DividerBlock
  | ImageBlock
  | ColumnsBlock
  | TableBlock;

export type LayoutMode = 'flow' | 'free';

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
  /** 기본은 흐름 배치, free는 블록별 절대 위치 사용 */
  layoutMode: LayoutMode;
}

export interface Sheet {
  id: string;
  /** 길이는 규격의 칸 수와 같다 */
  slots: LabelData[];
}

export interface Project {
  version: 2;
  id: string;
  name: string;
  presetId: string;
  customPreset?: SheetPreset;
  createdAt: string;
  updatedAt: string;
  pages: Sheet[];
}

export interface SheetPreset {
  id: string;
  code: string;
  name: string;
  shortName: string;
  description: string;
  cols: number;
  rows: number;
  labelWidthMm: number;
  labelHeightMm: number;
  marginLeftMm: number;
  marginTopMm: number;
  pitchXMm: number;
  pitchYMm: number;
  pageWidthMm: number;
  pageHeightMm: number;
  isCustom?: boolean;
}

export type TemplateCategory = 'basic' | 'pack';

export interface TemplateDef {
  id: string;
  name: string;
  description: string;
  category: TemplateCategory;
  label: LabelData;
}

export interface UserTemplate {
  id: string;
  name: string;
  createdAt: string;
  label: LabelData;
}

export interface AssetRecord {
  id: string;
  name: string;
  mime: string;
  dataUrl: string;
  width: number;
  height: number;
  size: number;
  createdAt: string;
}

export interface PrinterProfile {
  id: string;
  name: string;
  model?: string;
  note?: string;
  offsetXmm: number;
  offsetYmm: number;
  calibratedAt?: string;
  lastTestAt?: string;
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
  /** 대상 필드 키. null이면 매핑하지 않음 */
  fieldKey: string | null;
}

export interface ParsedTable {
  rows: string[][];
  headerLikely: boolean;
  delimiterLabel: string;
}

/** 일괄 입력·매핑 프리셋에서 쓰는 채울 수 있는 필드 */
export interface MappingField {
  /** 일반 블록은 blockId, 2단 블록은 `${blockId}:left` / `:right` */
  key: string;
  label: string;
  kind: 'text' | 'qr' | 'barcode';
}

export interface MappingPresetAssignment {
  fieldKey: string;
  header: string | null;
  colIndex: number;
}

export interface MappingPreset {
  id: string;
  name: string;
  fieldSignature: string;
  assignments: MappingPresetAssignment[];
  createdAt: string;
}

export interface PrintJobMeta {
  offset: OffsetMm;
  profileId?: string;
  profileName: string;
  offsetXmm: number;
  offsetYmm: number;
}

export type PrintJob =
  | ({
      kind: 'labels';
      pageIndices: number[];
      projectId: string;
      projectName: string;
      presetCode: string;
      presetName: string;
      labelCount: number;
    } & PrintJobMeta)
  | ({
      kind: 'test';
      projectId?: string;
      projectName?: string;
      presetCode: string;
      presetName: string;
      labelCount: number;
    } & PrintJobMeta);

export interface PrintHistoryEntry {
  id: string;
  timestamp: string;
  projectId?: string;
  projectName: string;
  presetCode: string;
  presetName: string;
  kind: 'labels' | 'test';
  pageIndices: number[];
  labelCount: number;
  profileId?: string;
  profileName: string;
  offsetXmm: number;
  offsetYmm: number;
}

export type SaveStatus = 'saved' | 'saving' | 'error';

export interface UiPrefs {
  onboardingDismissed: boolean;
}
