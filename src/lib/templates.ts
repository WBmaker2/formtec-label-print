import { createId } from './ids';
import { MAX_BLOCKS } from './geometry';
import type {
  Align,
  BarcodeBlock,
  BlockKind,
  DividerBlock,
  LabelBlock,
  LabelData,
  QrBlock,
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
    ...overrides,
  };
}

const shippingTemplate: TemplateDef = {
  id: 'shipping',
  name: '배송 라벨',
  description: '받는 분, 연락처, 주소, 보내는 분·메모를 한 장에',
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
  description: '제목과 내용으로 시작해 텍스트·QR·바코드를 자유롭게',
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

export const BUILTIN_TEMPLATES: TemplateDef[] = [shippingTemplate, boxTemplate, freeTemplate];

export function getBuiltinTemplate(id: string): TemplateDef {
  return BUILTIN_TEMPLATES.find((template) => template.id === id) ?? shippingTemplate;
}

export function templateFromUser(user: UserTemplate): TemplateDef {
  return {
    id: user.id,
    name: user.name,
    description: '내가 저장한 템플릿',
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
    if (block.kind === 'text') {
      return { ...block, id: nextId, value: clearValues ? '' : block.value };
    }
    if (block.kind === 'qr' || block.kind === 'barcode') {
      return { ...block, id: nextId, value: clearValues ? '' : block.value };
    }
    return { ...block, id: nextId };
  });
  return {
    label: {
      ...label,
      id: createId('lbl'),
      blocks,
      frame: { ...label.frame },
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
  };
}

export function withClearedValues(label: LabelData): LabelData {
  return {
    ...label,
    blocks: label.blocks.map((block) => {
      if (block.kind === 'text' || block.kind === 'qr' || block.kind === 'barcode') {
        return { ...block, value: '' };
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

export function hasPrintableContent(label: LabelData): boolean {
  return label.blocks.some((block) => {
    if (!block.visible) return false;
    if (block.kind === 'text' || block.kind === 'qr' || block.kind === 'barcode') {
      return block.value.trim().length > 0;
    }
    return false;
  });
}

export function getLabelSummary(label: LabelData, maxLength = 36): string {
  const parts = label.blocks
    .filter((block) => block.visible && block.kind !== 'divider')
    .map((block) => (block.kind === 'divider' ? '' : block.value.trim().replace(/\s+/g, ' ')))
    .filter(Boolean);
  const text = parts.join(' · ');
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 1)}…`;
}

export function getFillableBlocks(label: LabelData): Array<TextBlock | QrBlock | BarcodeBlock> {
  return label.blocks.filter(
    (block): block is TextBlock | QrBlock | BarcodeBlock =>
      block.visible && (block.kind === 'text' || block.kind === 'qr' || block.kind === 'barcode'),
  );
}

export function isValidBarcodeValue(value: string): boolean {
  return value.trim().length > 0 && /^[\x20-\x7E]+$/.test(value);
}

const blockBaseNames: Record<BlockKind, string> = {
  text: '텍스트',
  qr: 'QR 코드',
  barcode: '바코드',
  divider: '구분선',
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

export function isAlign(value: unknown): value is Align {
  return typeof value === 'string' && (alignValues as string[]).includes(value);
}
