import { MAX_PAGES, SLOT_COUNT } from './geometry';
import { cloneLabelWithIdMap } from './templates';
import { createSheetFromLabel } from './projectOps';
import type { BatchStart, ColumnMapping, LabelData, Project } from './types';

export interface BatchFillResult {
  project: Project;
  filled: number;
  firstPageIndex: number;
  firstSlotIndex: number;
  pagesAdded: number;
}

export function batchRequiredPages(
  existingPageCount: number,
  currentPageIndex: number,
  rowCount: number,
  start: BatchStart,
): number {
  if (rowCount <= 0) return existingPageCount;
  const startPageIndex = start.mode === 'current' ? currentPageIndex : existingPageCount;
  const startSlot = start.mode === 'current' ? start.slotIndex : 0;
  const firstAbs = startPageIndex * SLOT_COUNT + startSlot;
  const lastAbs = firstAbs + rowCount - 1;
  return Math.max(existingPageCount, Math.floor(lastAbs / SLOT_COUNT) + 1);
}

export function batchTargets(
  currentPageIndex: number,
  rowCount: number,
  start: BatchStart,
): { pageIndex: number; slotIndex: number; slotNumber: number }[] {
  if (rowCount <= 0) return [];
  const startPageIndex = start.mode === 'current' ? currentPageIndex : -1;
  const startSlot = start.mode === 'current' ? start.slotIndex : 0;
  const baseAbs = start.mode === 'current' ? startPageIndex * SLOT_COUNT + startSlot : 0;
  const targets: { pageIndex: number; slotIndex: number; slotNumber: number }[] = [];
  for (let i = 0; i < rowCount; i += 1) {
    const abs = baseAbs + i;
    targets.push({
      pageIndex: Math.floor(abs / SLOT_COUNT),
      slotIndex: abs % SLOT_COUNT,
      slotNumber: (abs % SLOT_COUNT) + 1,
    });
  }
  return targets;
}

/**
 * 표 데이터를 선택한 라벨 서식으로 복제해 순서대로 채운다.
 * start.mode === 'current'이면 현재 시트의 지정 칸부터 기존 내용을 덮어쓰고,
 * 'newSheet'이면 새 시트 1번 칸부터 채운다. 칸이 부족하면 시트를 자동으로 추가한다.
 */
export function applyBatchFill(
  original: Project,
  currentPageIndex: number,
  sourceLabel: LabelData,
  rows: string[][],
  mappings: ColumnMapping[],
  start: BatchStart,
): BatchFillResult {
  const dataRows = rows.filter((row) => row.some((cell) => cell.trim().length > 0));
  if (dataRows.length === 0) {
    throw new Error('채울 데이터가 없습니다.');
  }
  const fillableIds = new Set(
    sourceLabel.blocks
      .filter((block) => block.kind === 'text' || block.kind === 'qr' || block.kind === 'barcode')
      .map((block) => block.id),
  );
  const effectiveMappings = mappings.filter(
    (mapping): mapping is { colIndex: number; blockId: string } =>
      Boolean(mapping.blockId) && fillableIds.has(mapping.blockId as string),
  );
  if (effectiveMappings.length === 0) {
    throw new Error('열을 하나 이상 라벨 항목에 연결해 주세요.');
  }
  if (start.mode === 'current' && (currentPageIndex < 0 || currentPageIndex >= original.pages.length)) {
    throw new Error('현재 시트를 찾을 수 없습니다.');
  }

  const existingPageCount = original.pages.length;
  const requiredPages = batchRequiredPages(existingPageCount, currentPageIndex, dataRows.length, start);
  if (requiredPages > MAX_PAGES) {
    throw new RangeError(
      `시트가 ${requiredPages}장 필요합니다. 한 프로젝트는 최대 ${MAX_PAGES}장까지 만들 수 있습니다.`,
    );
  }

  const project = structuredClone(original);
  while (project.pages.length < requiredPages) {
    project.pages.push(createSheetFromLabel(sourceLabel));
  }

  const startPageIndex = start.mode === 'current' ? currentPageIndex : existingPageCount;
  const startSlot = start.mode === 'current' ? start.slotIndex : 0;
  const firstAbs = startPageIndex * SLOT_COUNT + startSlot;

  dataRows.forEach((row, index) => {
    const { label, idMap } = cloneLabelWithIdMap(sourceLabel, { clearValues: true });
    for (const mapping of effectiveMappings) {
      const targetId = idMap[mapping.blockId];
      const value = (row[mapping.colIndex] ?? '').trim();
      if (!targetId || !value) continue;
      const block = label.blocks.find((item) => item.id === targetId);
      if (!block) continue;
      if (block.kind === 'text' || block.kind === 'qr' || block.kind === 'barcode') {
        block.value = value;
      }
    }
    const abs = firstAbs + index;
    const pageIndex = Math.floor(abs / SLOT_COUNT);
    const slotIndex = abs % SLOT_COUNT;
    project.pages[pageIndex].slots[slotIndex] = label;
  });

  return {
    project,
    filled: dataRows.length,
    firstPageIndex: startPageIndex,
    firstSlotIndex: startSlot,
    pagesAdded: requiredPages - existingPageCount,
  };
}
