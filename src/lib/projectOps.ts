import { createId } from './ids';
import { getBuiltinTemplate, cloneLabel, hasPrintableContent, makeLabelFromTemplate, withClearedValues } from './templates';
import { getProjectPreset, presetTitle, slotCount } from './presets';
import type { LabelData, Project, Sheet, SheetPreset, TemplateDef } from './types';

export function createSheetFromTemplate(template: TemplateDef, preset: SheetPreset): Sheet {
  return {
    id: createId('sheet'),
    slots: Array.from({ length: slotCount(preset) }, () => makeLabelFromTemplate(template)),
  };
}

export function createSheetFromLabel(label: LabelData, preset: SheetPreset): Sheet {
  return {
    id: createId('sheet'),
    slots: Array.from({ length: slotCount(preset) }, () => cloneLabel(label, { clearValues: true })),
  };
}

export function cloneSheet(sheet: Sheet): Sheet {
  return {
    id: createId('sheet'),
    slots: sheet.slots.map((label) => cloneLabel(label, { clearValues: false })),
  };
}

export function createProjectFromTemplate(
  templateOrId: TemplateDef | string,
  options: { preset?: SheetPreset; name?: string } = {},
): Project {
  const template = typeof templateOrId === 'string' ? getBuiltinTemplate(templateOrId) : templateOrId;
  const preset = options.preset ?? getProjectPreset({ presetId: '3114' });
  const now = new Date().toISOString();
  const project: Project = {
    version: 2,
    id: createId('prj'),
    name: options.name?.trim() || `${presetTitle(preset)} · ${template.name}`,
    presetId: preset.id,
    createdAt: now,
    updatedAt: now,
    pages: [createSheetFromTemplate(template, preset)],
  };
  if (preset.isCustom) project.customPreset = { ...preset };
  return project;
}

export function countFilledLabels(page: Sheet): number {
  return page.slots.filter(hasPrintableContent).length;
}

export function projectFilledCount(project: Project): number {
  return project.pages.reduce((total, page) => total + countFilledLabels(page), 0);
}

export function pageHasContent(page: Sheet): boolean {
  return page.slots.some(hasPrintableContent);
}

export function projectHasContent(project: Project | null): boolean {
  return project ? projectFilledCount(project) > 0 : false;
}

export function firstEmptySlotIndex(page: Sheet): number {
  const index = page.slots.findIndex((label) => !hasPrintableContent(label));
  return index === -1 ? 0 : index;
}

export function updateLabelAt(
  project: Project,
  pageIndex: number,
  slotIndex: number,
  updater: (label: LabelData) => LabelData,
): void {
  const page = project.pages[pageIndex];
  if (!page) return;
  const label = page.slots[slotIndex];
  if (!label) return;
  page.slots[slotIndex] = updater(label);
}

/** 템플릿을 선택한 라벨 하나 또는 현재 시트 전체에 적용한다. 입력값은 비워진다. */
export function applyTemplate(
  project: Project,
  pageIndex: number,
  slotIndex: number,
  template: TemplateDef,
  target: 'slot' | 'page',
): void {
  const page = project.pages[pageIndex];
  if (!page) return;
  if (target === 'slot') {
    page.slots[slotIndex] = makeLabelFromTemplate(template);
    return;
  }
  const preset = getProjectPreset(project);
  page.slots = Array.from({ length: slotCount(preset) }, () => makeLabelFromTemplate(template));
}

export function clearSlot(page: Sheet, slotIndex: number): void {
  const label = page.slots[slotIndex];
  if (!label) return;
  page.slots[slotIndex] = withClearedValues(label);
}

/** 선택한 라벨의 내용·서식을 현재 시트의 빈 칸 모두에 복제한다. 채운 칸 수를 반환. */
export function fillEmptySlots(page: Sheet, sourceSlotIndex: number): number {
  const source = page.slots[sourceSlotIndex];
  if (!source || !hasPrintableContent(source)) return 0;
  let filled = 0;
  page.slots = page.slots.map((label, index) => {
    if (index === sourceSlotIndex) return label;
    if (hasPrintableContent(label)) return label;
    filled += 1;
    return cloneLabel(source, { clearValues: false });
  });
  return filled;
}

/** 선택한 라벨을 현재 시트의 모든 칸에 복제한다. */
export function applyLabelToAll(page: Sheet, sourceSlotIndex: number): void {
  const source = page.slots[sourceSlotIndex];
  if (!source) return;
  page.slots = page.slots.map(() => cloneLabel(source, { clearValues: false }));
}

/** 새 시트를 현재 라벨의 서식으로 추가한다. */
export function appendSheetFromLabel(project: Project, sourceLabel: LabelData): Sheet {
  const sheet = createSheetFromLabel(sourceLabel, getProjectPreset(project));
  project.pages.push(sheet);
  return sheet;
}

/** 자유 위치 모드로 전환할 때 모든 블록에 기본 위치를 부여한다. */
export function ensureFreePositions(label: LabelData, preset: SheetPreset): LabelData {
  const width = Math.max(10, Math.round((preset.labelWidthMm - label.paddingMm * 2) * 100) / 100);
  let nextY = label.paddingMm;
  const blocks = label.blocks.map((block) => {
    if (block.free) {
      nextY = Math.max(nextY, block.free.yMm + 8);
      return block;
    }
    const free = {
      xMm: label.paddingMm,
      yMm: Math.min(nextY, Math.max(label.paddingMm, preset.labelHeightMm - label.paddingMm - 8)),
      widthMm: width,
    };
    nextY += 13;
    return { ...block, free };
  });
  return { ...label, layoutMode: 'free', blocks };
}
