import { createId } from './ids';
import { MAX_BLOCKS } from './geometry';
import type {
  Align,
  BarcodeBlock,
  BlockKind,
  ColumnsBlock,
  DividerBlock,
  ImageBlock,
  LabelBlock,
  LabelData,
  MappingField,
  QrBlock,
  TableBlock,
  TemplateCategory,
  TemplateDef,
  TextBlock,
  UserTemplate,
} from './types';

export const INK = '#171b1a';
export const MUTED_INK = '#5f6966';
export const ACCENT_INK = '#0d5c4d';

export const TEXT_COLOR_PRESETS = [INK, MUTED_INK, ACCENT_INK, '#b42318', '#1d4ed8'];
export const LABEL_BACKGROUND_PRESETS = ['#ffffff', '#faf6ec', '#e9f1ec', '#edf3f8', '#171b1a'];

const alignValues: Align[] = ['left', 'center', 'right'];

function builtInLabel(
  templateId: string,
  templateName: string,
  blocks: LabelBlock[],
  overrides: Partial<LabelData> = {},
): LabelData {
  return {
    id: `tpl_label_${templateId}`,
    templateId,
    templateName,
    blocks,
    paddingMm: 4.5,
    gapMm: 2,
    background: '#ffffff',
    frame: { enabled: false, color: INK },
    autoFit: true,
    layoutMode: 'flow',
    ...overrides,
  };
}

const shippingTemplate: TemplateDef = {
  id: 'shipping',
  name: '배송 라벨',
  description: '받는 분, 연락처, 주소, 보내는 분·메모를 한 장에',
  category: 'basic',
  label: builtInLabel('shipping', '배송 라벨', [
    {
      id: 'shipping_recipient',
      kind: 'text',
      label: '받는 분',
      value: '',
      placeholder: '받는 분',
      fontSizePt: 16,
      fontWeight: 700,
      align: 'left',
      lineHeight: 1.25,
      color: INK,
      visible: true,
    },
    {
      id: 'shipping_phone',
      kind: 'text',
      label: '연락처',
      value: '',
      placeholder: '연락처',
      fontSizePt: 10.5,
      fontWeight: 600,
      align: 'left',
      lineHeight: 1.3,
      color: INK,
      visible: true,
    },
    {
      id: 'shipping_address',
      kind: 'text',
      label: '주소',
      value: '',
      placeholder: '주소를 입력하세요',
      fontSizePt: 12,
      fontWeight: 600,
      align: 'left',
      lineHeight: 1.4,
      color: INK,
      visible: true,
    },
    {
      id: 'shipping_divider',
      kind: 'divider',
      label: '구분선',
      thicknessMm: 0.25,
      color: '#c9c4b8',
      visible: true,
    },
    {
      id: 'shipping_sender',
      kind: 'text',
      label: '보내는 분·메모',
      value: '',
      placeholder: '보내는 분 · 메모',
      fontSizePt: 9,
      fontWeight: 500,
      align: 'left',
      lineHeight: 1.4,
      color: MUTED_INK,
      visible: true,
    },
  ]),
};

const boxTemplate: TemplateDef = {
  id: 'box',
  name: '박스·로케이션 라벨',
  description: '큰 위치·품명과 코드, QR 코드를 함께',
  category: 'basic',
  label: builtInLabel(
    'box',
    '박스·로케이션 라벨',
    [
      {
        id: 'box_title',
        kind: 'text',
        label: '제목 (위치·품명)',
        value: '',
        placeholder: 'A-01-03',
        fontSizePt: 28,
        fontWeight: 800,
        align: 'left',
        lineHeight: 1.1,
        color: INK,
        visible: true,
      },
      {
        id: 'box_code',
        kind: 'text',
        label: '코드·관리번호',
        value: '',
        placeholder: 'BOX-0001',
        fontSizePt: 12,
        fontWeight: 600,
        align: 'left',
        lineHeight: 1.3,
        color: ACCENT_INK,
        visible: true,
      },
      {
        id: 'box_divider',
        kind: 'divider',
        label: '구분선',
        thicknessMm: 0.25,
        color: '#c9c4b8',
        visible: true,
      },
      {
        id: 'box_note',
        kind: 'text',
        label: '수량·설명',
        value: '',
        placeholder: '수량 · 설명',
        fontSizePt: 10.5,
        fontWeight: 500,
        align: 'left',
        lineHeight: 1.4,
        color: '#3c4542',
        visible: true,
      },
      {
        id: 'box_qr',
        kind: 'qr',
        label: 'QR 코드',
        value: '',
        sizeMm: 19,
        align: 'left',
        errorCorrection: 'M',
        visible: true,
      },
    ],
    { paddingMm: 4, gapMm: 1.8 },
  ),
};

const freeTemplate: TemplateDef = {
  id: 'free',
  name: '자유 라벨',
  description: '제목과 내용으로 시작해 텍스트·이미지·표·QR·바코드를 자유롭게',
  category: 'basic',
  label: builtInLabel('free', '자유 라벨', [
    {
      id: 'free_title',
      kind: 'text',
      label: '제목',
      value: '',
      placeholder: '제목',
      fontSizePt: 22,
      fontWeight: 700,
      align: 'left',
      lineHeight: 1.2,
      color: INK,
      visible: true,
    },
    {
      id: 'free_body',
      kind: 'text',
      label: '내용',
      value: '',
      placeholder: '내용을 입력하세요',
      fontSizePt: 12,
      fontWeight: 500,
      align: 'left',
      lineHeight: 1.5,
      color: INK,
      visible: true,
    },
  ]),
};

const assetTemplate: TemplateDef = {
  id: 'pack-asset',
  name: '자산 태그',
  description: '자산명·관리번호·보유자와 QR 코드를 붙이는 자산 관리용',
  category: 'pack',
  label: builtInLabel(
    'pack-asset',
    '자산 태그',
    [
      {
        id: 'asset_name',
        kind: 'text',
        label: '자산명',
        value: '',
        placeholder: '자산명',
        fontSizePt: 20,
        fontWeight: 700,
        align: 'left',
        lineHeight: 1.2,
        color: INK,
        visible: true,
      },
      {
        id: 'asset_code',
        kind: 'text',
        label: '관리번호',
        value: '',
        placeholder: 'AST-0001',
        fontSizePt: 11,
        fontWeight: 600,
        align: 'left',
        lineHeight: 1.3,
        color: ACCENT_INK,
        visible: true,
      },
      {
        id: 'asset_info',
        kind: 'text',
        label: '보유자·위치',
        value: '',
        placeholder: '보유자 · 위치',
        fontSizePt: 10,
        fontWeight: 500,
        align: 'left',
        lineHeight: 1.4,
        color: INK,
        visible: true,
      },
      {
        id: 'asset_qr',
        kind: 'qr',
        label: 'QR 코드',
        value: '',
        sizeMm: 20,
        align: 'left',
        errorCorrection: 'M',
        visible: true,
      },
    ],
    { paddingMm: 4.5, gapMm: 1.8 },
  ),
};

const shelfTemplate: TemplateDef = {
  id: 'pack-shelf',
  name: '선반 위치 라벨',
  description: '큰 위치 코드와 QR로 선반·구역을 빠르게 찾기',
  category: 'pack',
  label: builtInLabel(
    'pack-shelf',
    '선반 위치 라벨',
    [
      {
        id: 'shelf_code',
        kind: 'text',
        label: '위치 코드',
        value: '',
        placeholder: 'A-01-03',
        fontSizePt: 32,
        fontWeight: 800,
        align: 'left',
        lineHeight: 1.1,
        color: INK,
        visible: true,
      },
      {
        id: 'shelf_desc',
        kind: 'text',
        label: '구역 설명',
        value: '',
        placeholder: '구역 · 선반 설명',
        fontSizePt: 11,
        fontWeight: 500,
        align: 'left',
        lineHeight: 1.4,
        color: INK,
        visible: true,
      },
      {
        id: 'shelf_qr',
        kind: 'qr',
        label: 'QR 코드',
        value: '',
        sizeMm: 22,
        align: 'left',
        errorCorrection: 'M',
        visible: true,
      },
      {
        id: 'shelf_note',
        kind: 'text',
        label: '메모',
        value: '',
        placeholder: '메모',
        fontSizePt: 9,
        fontWeight: 500,
        align: 'left',
        lineHeight: 1.4,
        color: MUTED_INK,
        visible: true,
      },
    ],
    { paddingMm: 4.5, gapMm: 1.6 },
  ),
};

const shippingAuxTemplate: TemplateDef = {
  id: 'pack-shipping-aux',
  name: '배송 보조 라벨',
  description: '주문번호·박스 순번·QR을 한 장에 담는 배송 보조용',
  category: 'pack',
  label: builtInLabel(
    'pack-shipping-aux',
    '배송 보조 라벨',
    [
      {
        id: 'aux_order',
        kind: 'text',
        label: '주문번호',
        value: '',
        placeholder: 'ORD-2026-0001',
        fontSizePt: 20,
        fontWeight: 700,
        align: 'left',
        lineHeight: 1.2,
        color: INK,
        visible: true,
      },
      {
        id: 'aux_box',
        kind: 'text',
        label: '박스 수량·순번',
        value: '',
        placeholder: '1 / 3 박스',
        fontSizePt: 18,
        fontWeight: 800,
        align: 'left',
        lineHeight: 1.2,
        color: ACCENT_INK,
        visible: true,
      },
      {
        id: 'aux_qr',
        kind: 'qr',
        label: 'QR 코드',
        value: '',
        sizeMm: 18,
        align: 'left',
        errorCorrection: 'M',
        visible: true,
      },
      {
        id: 'aux_note',
        kind: 'text',
        label: '메모',
        value: '',
        placeholder: '배송 메모',
        fontSizePt: 9,
        fontWeight: 500,
        align: 'left',
        lineHeight: 1.4,
        color: MUTED_INK,
        visible: true,
      },
    ],
    { paddingMm: 4.5, gapMm: 1.6 },
  ),
};

const productTagTemplate: TemplateDef = {
  id: 'pack-product',
  name: '상품 태그',
  description: '상품명·옵션·가격과 CODE128 바코드를 함께',
  category: 'pack',
  label: builtInLabel(
    'pack-product',
    '상품 태그',
    [
      {
        id: 'product_name',
        kind: 'text',
        label: '상품명',
        value: '',
        placeholder: '상품명',
        fontSizePt: 16,
        fontWeight: 700,
        align: 'left',
        lineHeight: 1.25,
        color: INK,
        visible: true,
      },
      {
        id: 'product_price',
        kind: 'text',
        label: '옵션·가격',
        value: '',
        placeholder: '옵션 · 가격',
        fontSizePt: 13,
        fontWeight: 600,
        align: 'left',
        lineHeight: 1.3,
        color: ACCENT_INK,
        visible: true,
      },
      {
        id: 'product_barcode',
        kind: 'barcode',
        label: '바코드',
        value: '',
        heightMm: 10,
        align: 'left',
        showText: true,
        visible: true,
      },
      {
        id: 'product_note',
        kind: 'text',
        label: '메모',
        value: '',
        placeholder: '브랜드 · 메모',
        fontSizePt: 9,
        fontWeight: 500,
        align: 'left',
        lineHeight: 1.4,
        color: MUTED_INK,
        visible: true,
      },
    ],
    { paddingMm: 4.5, gapMm: 1.6 },
  ),
};

export const BUILTIN_TEMPLATES: TemplateDef[] = [
  shippingTemplate,
  boxTemplate,
  freeTemplate,
  assetTemplate,
  shelfTemplate,
  shippingAuxTemplate,
  productTagTemplate,
];

export const BASIC_TEMPLATES = BUILTIN_TEMPLATES.filter((template) => template.category === 'basic');
export const PACK_TEMPLATES = BUILTIN_TEMPLATES.filter((template) => template.category === 'pack');

export function getBuiltinTemplate(id: string): TemplateDef {
  return BUILTIN_TEMPLATES.find((template) => template.id === id) ?? shippingTemplate;
}

export function templateFromUser(user: UserTemplate): TemplateDef {
  return {
    id: user.id,
    name: user.name,
    description: '내가 저장한 템플릿',
    category: 'basic',
    label: user.label,
  };
}

/**
 * 라벨을 복제한다. 블록 ID는 항상 새로 발급하고, 필요하면 입력값만 비운다.
 * idMap은 '원본 블록 id → 복제 블록 id' 매핑이다.
 */
export function cloneLabelWithIdMap(
  label: LabelData,
  options: { clearValues?: boolean } = {},
): { label: LabelData; idMap: Record<string, string> } {
  const { clearValues = false } = options;
  const idMap: Record<string, string> = {};
  const blocks = label.blocks.map((block) => {
    const nextId = createId('blk');
    idMap[block.id] = nextId;
    const base = { ...block, id: nextId, free: block.free ? { ...block.free } : undefined };
    if (block.kind === 'text' || block.kind === 'qr' || block.kind === 'barcode') {
      return { ...base, kind: block.kind, value: clearValues ? '' : block.value } as LabelBlock;
    }
    if (block.kind === 'columns') {
      return {
        ...block,
        ...base,
        left: clearValues ? '' : block.left,
        right: clearValues ? '' : block.right,
      } as ColumnsBlock;
    }
    if (block.kind === 'table') {
      return {
        ...block,
        ...base,
        columns: [...block.columns],
        rows: block.rows.map((row) =>
          row.map((cell) => (clearValues ? '' : cell)),
        ),
      } as TableBlock;
    }
    return base as LabelBlock;
  });
  return {
    label: {
      ...label,
      id: createId('lbl'),
      blocks,
      frame: { ...label.frame },
      layoutMode: label.layoutMode ?? 'flow',
    },
    idMap,
  };
}

export function cloneLabel(
  label: LabelData,
  options: { clearValues?: boolean } = {},
): LabelData {
  return cloneLabelWithIdMap(label, options).label;
}

/** 템플릿으로 빈 라벨을 만든다. 값은 모두 비워진다. */
export function makeLabelFromTemplate(template: TemplateDef): LabelData {
  const cloned = cloneLabel(template.label, { clearValues: true });
  return {
    ...cloned,
    templateId: template.id,
    templateName: template.name,
    layoutMode: 'flow',
  };
}

export function withClearedValues(label: LabelData): LabelData {
  return {
    ...label,
    blocks: label.blocks
      .filter((block) => block.kind !== 'image')
      .map((block) => {
        if (block.kind === 'text' || block.kind === 'qr' || block.kind === 'barcode') {
          return { ...block, value: '' };
        }
        if (block.kind === 'columns') {
          return { ...block, left: '', right: '' };
        }
        if (block.kind === 'table') {
          return { ...block, rows: block.rows.map((row) => row.map(() => '')) };
        }
        return { ...block };
      }),
    frame: { ...label.frame },
  };
}

export function createUserTemplate(label: LabelData, name: string): UserTemplate {
  const id = createId('utpl');
  const cleared = cloneLabel(label, { clearValues: true });
  return {
    id,
    name: name.trim(),
    createdAt: new Date().toISOString(),
    label: {
      ...cleared,
      templateId: `user_${id}`,
      templateName: name.trim(),
    },
  };
}

function tableHasValue(block: TableBlock): boolean {
  return block.rows.some((row) => row.some((cell) => cell.trim().length > 0));
}

/** 값이 들어 있는 블록인지 (숨김 여부와 무관) */
export function blockHasUserValue(block: LabelBlock): boolean {
  switch (block.kind) {
    case 'text':
    case 'qr':
    case 'barcode':
      return block.value.trim().length > 0;
    case 'columns':
      return block.left.trim().length > 0 || block.right.trim().length > 0;
    case 'table':
      return tableHasValue(block);
    case 'image':
      return block.assetId.trim().length > 0;
    default:
      return false;
  }
}

export function hasPrintableContent(label: LabelData): boolean {
  return label.blocks.some((block) => block.visible && block.kind !== 'divider' && blockHasUserValue(block));
}

export function getLabelSummary(label: LabelData, maxLength = 36): string {
  const parts: string[] = [];
  for (const block of label.blocks) {
    if (!block.visible) continue;
    if (block.kind === 'text' || block.kind === 'qr' || block.kind === 'barcode') {
      const value = block.value.trim().replace(/\s+/g, ' ');
      if (value) parts.push(value);
    } else if (block.kind === 'columns') {
      const value = `${block.left} ${block.right}`.trim().replace(/\s+/g, ' ');
      if (value) parts.push(value);
    } else if (block.kind === 'table') {
      const first = block.rows.flat().find((cell) => cell.trim());
      if (first) parts.push(first.trim());
    } else if (block.kind === 'image') {
      parts.push('이미지');
    }
  }
  const text = parts.join(' · ');
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 1)}…`;
}

/** 일괄 입력·매핑 프리셋에서 채울 수 있는 필드 목록 */
export function getFillableFields(label: LabelData): MappingField[] {
  const fields: MappingField[] = [];
  for (const block of label.blocks) {
    if (!block.visible) continue;
    if (block.kind === 'text') {
      fields.push({ key: block.id, label: block.label, kind: 'text' });
    } else if (block.kind === 'qr') {
      fields.push({ key: block.id, label: block.label, kind: 'qr' });
    } else if (block.kind === 'barcode') {
      fields.push({ key: block.id, label: block.label, kind: 'barcode' });
    } else if (block.kind === 'columns') {
      fields.push({ key: `${block.id}:left`, label: `${block.label} (왼쪽)`, kind: 'text' });
      fields.push({ key: `${block.id}:right`, label: `${block.label} (오른쪽)`, kind: 'text' });
    }
  }
  return fields;
}

/** 필드 키에 값을 써 넣는다. 2단 블록의 `id:left` / `id:right`도 처리. */
export function setFieldValue(label: LabelData, fieldKey: string, value: string): LabelData {
  const columnMatch = /^(.+):(left|right)$/.exec(fieldKey);
  if (columnMatch) {
    const [, blockId, side] = columnMatch;
    return {
      ...label,
      blocks: label.blocks.map((block) =>
        block.id === blockId && block.kind === 'columns'
          ? { ...block, [side]: value }
          : block,
      ),
    };
  }
  return {
    ...label,
    blocks: label.blocks.map((block) => {
      if (block.id !== fieldKey) return block;
      if (block.kind === 'text' || block.kind === 'qr' || block.kind === 'barcode') {
        return { ...block, value };
      }
      return block;
    }),
  };
}

export function isValidBarcodeValue(value: string): boolean {
  return value.trim().length > 0 && /^[\x20-\x7E]+$/.test(value);
}

const blockBaseNames: Record<BlockKind, string> = {
  text: '텍스트',
  qr: 'QR 코드',
  barcode: '바코드',
  divider: '구분선',
  image: '이미지',
  columns: '2단',
  table: '표',
};

export function nextBlockLabel(existing: LabelBlock[], kind: BlockKind): string {
  const base = blockBaseNames[kind];
  const used = new Set(existing.map((block) => block.label));
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base} ${n}`)) n += 1;
  return `${base} ${n}`;
}

export function canAddBlock(label: LabelData): boolean {
  return label.blocks.length < MAX_BLOCKS;
}

export function createTextBlock(existing: LabelBlock[]): TextBlock {
  return {
    id: createId('blk'),
    kind: 'text',
    label: nextBlockLabel(existing, 'text'),
    value: '',
    placeholder: '내용을 입력하세요',
    fontSizePt: 12,
    fontWeight: 500,
    align: 'left',
    lineHeight: 1.4,
    color: INK,
    visible: true,
  };
}

export function createQrBlock(existing: LabelBlock[]): QrBlock {
  return {
    id: createId('blk'),
    kind: 'qr',
    label: nextBlockLabel(existing, 'qr'),
    value: '',
    sizeMm: 22,
    align: 'left',
    errorCorrection: 'M',
    visible: true,
  };
}

export function createBarcodeBlock(existing: LabelBlock[]): BarcodeBlock {
  return {
    id: createId('blk'),
    kind: 'barcode',
    label: nextBlockLabel(existing, 'barcode'),
    value: '',
    heightMm: 10,
    align: 'left',
    showText: true,
    visible: true,
  };
}

export function createDividerBlock(existing: LabelBlock[]): DividerBlock {
  return {
    id: createId('blk'),
    kind: 'divider',
    label: nextBlockLabel(existing, 'divider'),
    thicknessMm: 0.25,
    color: '#c9c4b8',
    visible: true,
  };
}

export function createImageBlock(existing: LabelBlock[]): ImageBlock {
  return {
    id: createId('blk'),
    kind: 'image',
    label: nextBlockLabel(existing, 'image'),
    assetId: '',
    widthMm: 28,
    align: 'left',
    opacity: 1,
    grayscale: false,
    visible: true,
  };
}

export function createColumnsBlock(existing: LabelBlock[]): ColumnsBlock {
  return {
    id: createId('blk'),
    kind: 'columns',
    label: nextBlockLabel(existing, 'columns'),
    left: '',
    right: '',
    fontSizePt: 11,
    fontWeight: 500,
    lineHeight: 1.4,
    color: INK,
    leftAlign: 'left',
    rightAlign: 'left',
    gapMm: 4,
    divider: true,
    dividerColor: '#c9c4b8',
    visible: true,
  };
}

export function createTableBlock(existing: LabelBlock[]): TableBlock {
  return {
    id: createId('blk'),
    kind: 'table',
    label: nextBlockLabel(existing, 'table'),
    columns: ['항목', '내용'],
    rows: [
      ['', ''],
      ['', ''],
    ],
    headerRow: true,
    fontSizePt: 10,
    color: INK,
    borderColor: '#c9c4b8',
    borderThicknessMm: 0.2,
    cellPaddingMm: 1.2,
    align: 'left',
    visible: true,
  };
}

export function isAlign(value: unknown): value is Align {
  return typeof value === 'string' && (alignValues as string[]).includes(value);
}

export function templateCategoryLabel(category: TemplateCategory): string {
  return category === 'pack' ? '템플릿 팩' : '기본 템플릿';
}
