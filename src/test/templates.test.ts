import { describe, expect, it } from 'vitest';
import {
  BUILTIN_TEMPLATES,
  cloneLabel,
  createUserTemplate,
  getFillableBlocks,
  getLabelSummary,
  hasPrintableContent,
  isValidBarcodeValue,
  makeLabelFromTemplate,
} from '../lib/templates';
import {
  appendSheetFromLabel,
  applyLabelToAll,
  applyTemplate,
  clearSlot,
  countFilledLabels,
  createProjectFromTemplate,
  fillEmptySlots,
  firstEmptySlotIndex,
  projectFilledCount,
} from '../lib/projectOps';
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
  it('기본 템플릿 3종이 있다', () => {
    expect(BUILTIN_TEMPLATES.map((template) => template.id)).toEqual(['shipping', 'box', 'free']);
  });

  it('새 프로젝트는 1장 8칸이며 모든 칸의 블록 ID가 서로 다르다', () => {
    const project = createProjectFromTemplate('shipping');
    expect(project.pages).toHaveLength(1);
    expect(project.pages[0].slots).toHaveLength(8);
    const ids = project.pages[0].slots.flatMap((label) => label.blocks.map((block) => block.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(projectFilledCount(project)).toBe(0);
    expect(parseProject(project).pages[0].slots).toHaveLength(8);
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

  it('숨긴 블록의 값은 인쇄 대상과 일괄 매핑에서 제외된다', () => {
    const label = makeLabelFromTemplate(BUILTIN_TEMPLATES[0]);
    const hidden: LabelData = {
      ...label,
      blocks: label.blocks.map((block, index) =>
        index === 0 && block.kind === 'text' ? { ...block, value: '숨김', visible: false } : block,
      ),
    };
    expect(hasPrintableContent(hidden)).toBe(false);
    expect(getFillableBlocks(hidden).some((block) => block.label === '받는 분')).toBe(false);
  });

  it('사용자 템플릿은 값을 비우고 서식만 저장한다', () => {
    const label = setFirstText(makeLabelFromTemplate(BUILTIN_TEMPLATES[0]), '테스트');
    const preset = createUserTemplate(label, '  내 배송 템플릿  ');
    expect(preset.name).toBe('내 배송 템플릿');
    expect(hasPrintableContent(preset.label)).toBe(false);
    expect(preset.label.templateName).toBe('내 배송 템플릿');
    expect(getFillableBlocks(preset.label).map((block) => block.label)).toContain('받는 분');
  });

  it('라벨 요약과 바코드 값 검증', () => {
    const label = setFirstText(makeLabelFromTemplate(BUILTIN_TEMPLATES[0]), '김하늘');
    expect(getLabelSummary(label)).toContain('김하늘');
    expect(isValidBarcodeValue('BOX-001')).toBe(true);
    expect(isValidBarcodeValue('한글')).toBe(false);
    expect(isValidBarcodeValue('   ')).toBe(false);
  });
});

describe('빠른 입력 동작', () => {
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

  it('모든 라벨에 적용은 8칸을 모두 같은 내용으로 덮어쓴다', () => {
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

  it('새 시트는 선택 라벨 서식으로 빈 라벨 8칸을 만든다', () => {
    const project = createProjectFromTemplate('shipping');
    const source = setFirstText(project.pages[0].slots[0], '원본');
    const sheet = appendSheetFromLabel(project, source);
    expect(project.pages).toHaveLength(2);
    expect(sheet.slots).toHaveLength(8);
    expect(countFilledLabels(sheet)).toBe(0);
    expect(sheet.slots[0].templateId).toBe('shipping');
    expect(cloneLabel(source).id).not.toBe(source.id);
  });
});
