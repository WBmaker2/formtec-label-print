import { describe, expect, it } from 'vitest';
import {
  BASIC_TEMPLATES,
  BUILTIN_TEMPLATES,
  PACK_TEMPLATES,
  cloneLabel,
  createColumnsBlock,
  createTableBlock,
  createUserTemplate,
  getFillableFields,
  getLabelSummary,
  hasPrintableContent,
  isValidBarcodeValue,
  makeLabelFromTemplate,
  withClearedValues,
} from '../lib/templates';
import {
  appendSheetFromLabel,
  applyLabelToAll,
  applyTemplate,
  clearSlot,
  countFilledLabels,
  createProjectFromTemplate,
  ensureFreePositions,
  fillEmptySlots,
  firstEmptySlotIndex,
  projectFilledCount,
} from '../lib/projectOps';
import { getBuiltinPreset } from '../lib/presets';
import { parseProject } from '../lib/storage';
import type { LabelData, TextBlock } from '../lib/types';

function setFirstText(label: LabelData, value: string): LabelData {
  return {
    ...label,
    blocks: label.blocks.map((block, index) =>
      index === 0 && block.kind === 'text' ? { ...block, value } : block,
    ),
  };
}

function textBlocks(label: LabelData): TextBlock[] {
  return label.blocks.filter((block): block is TextBlock => block.kind === 'text');
}

describe('템플릿과 라벨', () => {
  it('기본 템플릿 3종과 템플릿 팩 4종이 있다', () => {
    expect(BUILTIN_TEMPLATES).toHaveLength(7);
    expect(BASIC_TEMPLATES.map((template) => template.id)).toEqual(['shipping', 'box', 'free']);
    expect(PACK_TEMPLATES.map((template) => template.id)).toEqual([
      'pack-asset',
      'pack-shelf',
      'pack-shipping-aux',
      'pack-product',
    ]);
  });

  it('새 프로젝트는 v2이며 1장 8칸, 모든 블록 ID가 서로 다르다', () => {
    const project = createProjectFromTemplate('shipping');
    expect(project.version).toBe(2);
    expect(project.presetId).toBe('3114');
    expect(project.pages).toHaveLength(1);
    expect(project.pages[0].slots).toHaveLength(8);
    const ids = project.pages[0].slots.flatMap((label) => label.blocks.map((block) => block.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(projectFilledCount(project)).toBe(0);
    expect(parseProject(project).pages[0].slots).toHaveLength(8);
  });

  it('다른 규격으로 프로젝트를 만들면 그 규격의 칸 수만큼 라벨이 생긴다', () => {
    const project = createProjectFromTemplate('shipping', { preset: getBuiltinPreset('3108') });
    expect(project.presetId).toBe('3108');
    expect(project.pages[0].slots).toHaveLength(14);
    expect(project.name).toContain('3108');
  });

  it('빈 라벨·구분선만 있는 라벨은 인쇄 대상이 아니다', () => {
    const empty = makeLabelFromTemplate(BUILTIN_TEMPLATES[0]);
    expect(hasPrintableContent(empty)).toBe(false);
    const dividerOnly: LabelData = {
      ...empty,
      blocks: empty.blocks.map((block) => ({ ...block, visible: block.kind === 'divider' })),
    };
    expect(hasPrintableContent(dividerOnly)).toBe(false);
    expect(hasPrintableContent(setFirstText(empty, '홍길동'))).toBe(true);
  });

  it('2단·표 블록도 내용이 있으면 인쇄 대상이며 비우면 값이 지워진다', () => {
    let label = makeLabelFromTemplate(BUILTIN_TEMPLATES[2]);
    const columns = createColumnsBlock(label.blocks);
    columns.left = '왼쪽';
    const table = createTableBlock(label.blocks);
    table.rows[0] = ['품목', '수량'];
    label = { ...label, blocks: [...label.blocks, columns, table] };
    expect(hasPrintableContent(label)).toBe(true);
    const fields = getFillableFields(label);
    expect(fields.map((field) => field.label)).toEqual(
      expect.arrayContaining(['2단 (왼쪽)', '2단 (오른쪽)']),
    );
    const cleared = withClearedValues(label);
    expect(hasPrintableContent(cleared)).toBe(false);
    const clearedColumns = cleared.blocks.find((block) => block.kind === 'columns');
    expect(clearedColumns).toMatchObject({ left: '', right: '' });
  });

  it('숨긴 블록의 값은 인쇄 대상과 일괄 매핑에서 제외된다', () => {
    const label = makeLabelFromTemplate(BUILTIN_TEMPLATES[0]);
    const hidden: LabelData = {
      ...label,
      blocks: label.blocks.map((block, index) =>
        index === 0 && block.kind === 'text' ? { ...block, value: '숨김', visible: false } : block,
      ),
    };
    expect(hasPrintableContent(hidden)).toBe(false);
    expect(getFillableFields(hidden).some((field) => field.label === '받는 분')).toBe(false);
  });

  it('사용자 템플릿은 값을 비우고 서식만 저장한다', () => {
    const label = setFirstText(makeLabelFromTemplate(BUILTIN_TEMPLATES[0]), '테스트');
    const preset = createUserTemplate(label, '  내 배송 템플릿  ');
    expect(preset.name).toBe('내 배송 템플릿');
    expect(hasPrintableContent(preset.label)).toBe(false);
    expect(preset.label.templateName).toBe('내 배송 템플릿');
    expect(getFillableFields(preset.label).map((field) => field.label)).toContain('받는 분');
  });

  it('라벨 요약과 바코드 값 검증', () => {
    const label = setFirstText(makeLabelFromTemplate(BUILTIN_TEMPLATES[0]), '김하늘');
    expect(getLabelSummary(label)).toContain('김하늘');
    expect(isValidBarcodeValue('BOX-001')).toBe(true);
    expect(isValidBarcodeValue('한글')).toBe(false);
    expect(isValidBarcodeValue('   ')).toBe(false);
  });
});

describe('빠른 입력과 자유 위치', () => {
  it('빈 칸 모두 채우기는 빈 칸만 복제하고 기존 내용은 유지한다', () => {
    const project = createProjectFromTemplate('shipping');
    const page = project.pages[0];
    page.slots[0] = setFirstText(page.slots[0], '첫째');
    page.slots[2] = setFirstText(page.slots[2], '기존');
    const filled = fillEmptySlots(page, 0);
    expect(filled).toBe(6);
    expect(countFilledLabels(page)).toBe(8);
    expect(textBlocks(page.slots[2])[0].value).toBe('기존');
    expect(textBlocks(page.slots[1])[0].value).toBe('첫째');
    expect(firstEmptySlotIndex(page)).toBe(0);
  });

  it('모든 라벨에 적용은 모든 칸을 같은 내용으로 덮어쓴다', () => {
    const project = createProjectFromTemplate('free');
    const page = project.pages[0];
    page.slots[0] = setFirstText(page.slots[0], '반복');
    applyLabelToAll(page, 0);
    expect(page.slots.every((label) => textBlocks(label)[0].value === '반복')).toBe(true);
    const ids = page.slots.flatMap((label) => label.blocks.map((block) => block.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('비우기는 블록 구조는 유지하고 값만 지운다', () => {
    const project = createProjectFromTemplate('shipping');
    const page = project.pages[0];
    page.slots[0] = setFirstText(page.slots[0], '지울 내용');
    const before = page.slots[0].blocks.length;
    clearSlot(page, 0);
    expect(page.slots[0].blocks).toHaveLength(before);
    expect(hasPrintableContent(page.slots[0])).toBe(false);
  });

  it('템플릿을 선택 라벨 또는 시트 전체에 적용한다', () => {
    const project = createProjectFromTemplate('shipping');
    applyTemplate(project, 0, 0, BUILTIN_TEMPLATES[1], 'slot');
    expect(project.pages[0].slots[0].templateId).toBe('box');
    expect(project.pages[0].slots[1].templateId).toBe('shipping');
    applyTemplate(project, 0, 0, BUILTIN_TEMPLATES[2], 'page');
    expect(project.pages[0].slots.every((label) => label.templateId === 'free')).toBe(true);
  });

  it('새 시트는 현재 라벨 서식과 규격 칸 수로 빈 라벨을 만든다', () => {
    const project = createProjectFromTemplate('shipping');
    const source = setFirstText(project.pages[0].slots[0], '원본');
    const sheet = appendSheetFromLabel(project, source);
    expect(project.pages).toHaveLength(2);
    expect(sheet.slots).toHaveLength(8);
    expect(countFilledLabels(sheet)).toBe(0);
    expect(cloneLabel(source).id).not.toBe(source.id);
  });

  it('자유 위치 모드로 바꾸면 모든 블록에 위치와 너비가 생긴다', () => {
    const preset = getBuiltinPreset('3114');
    const label = makeLabelFromTemplate(BUILTIN_TEMPLATES[0]);
    const free = ensureFreePositions(label, preset);
    expect(free.layoutMode).toBe('free');
    for (const block of free.blocks) {
      expect(block.free).toBeTruthy();
      expect(block.free!.xMm).toBeGreaterThanOrEqual(0);
      expect(block.free!.yMm).toBeGreaterThanOrEqual(0);
      expect(block.free!.widthMm).toBeGreaterThan(0);
    }
  });
});
