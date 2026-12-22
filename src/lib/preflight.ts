import { buildQrMatrix } from './qr';
import { slotAriaLabel } from './geometry';
import {
  blockHasUserValue,
  getLabelSummary,
  hasPrintableContent,
  isValidBarcodeValue,
} from './templates';
import type {
  AssetRecord,
  PrinterProfile,
  Project,
  SheetPreset,
} from './types';

export type PreflightSeverity = 'error' | 'warning' | 'info';

export interface PreflightIssue {
  id: string;
  severity: PreflightSeverity;
  pageIndex?: number;
  slotIndex?: number;
  blockId?: string;
  title: string;
  message: string;
  actionLabel?: string;
}

export interface LabelMetrics {
  overflow: boolean;
  fitScale: number;
}

export interface PreflightReport {
  issues: PreflightIssue[];
  errorCount: number;
  warningCount: number;
  infoCount: number;
  printablePageIndices: number[];
  totalLabels: number;
  emptyLabelCount: number;
  skippedPageCount: number;
  checkedLabelCount: number;
}

export interface PreflightInput {
  project: Project;
  preset: SheetPreset;
  metrics: Record<string, LabelMetrics>;
  assets: Record<string, AssetRecord>;
  profile?: PrinterProfile;
}

export function metricsKey(pageId: string, slotIndex: number): string {
  return `${pageId}:${slotIndex}`;
}

export function buildPreflightReport({
  project,
  preset,
  metrics,
  assets,
  profile,
}: PreflightInput): PreflightReport {
  const issues: PreflightIssue[] = [];
  const printablePageIndices: number[] = [];
  let totalLabels = 0;
  let emptyLabelCount = 0;
  let skippedPageCount = 0;
  const seenSummaries = new Map<string, { pageIndex: number; slotIndex: number; count: number }>();

  project.pages.forEach((page, pageIndex) => {
    let pageHasPrintable = false;
    page.slots.forEach((label, slotIndex) => {
      const printable = hasPrintableContent(label);
      const hiddenHasValue = label.blocks.some((block) => !block.visible && blockHasUserValue(block));
      if (!printable) {
        emptyLabelCount += 1;
        if (hiddenHasValue) {
          issues.push({
            id: `hidden-${page.id}-${slotIndex}`,
            severity: 'warning',
            pageIndex,
            slotIndex,
            title: '숨긴 블록에만 내용이 있습니다',
            message: `${slotAriaLabel(preset, slotIndex)}의 내용이 모두 숨김 상태라 인쇄되지 않습니다.`,
            actionLabel: '라벨 열기',
          });
        }
        return;
      }
      pageHasPrintable = true;
      totalLabels += 1;

      const metric = metrics[metricsKey(page.id, slotIndex)];
      if (metric?.overflow) {
        issues.push({
          id: `overflow-${page.id}-${slotIndex}`,
          severity: 'error',
          pageIndex,
          slotIndex,
          title: '내용이 라벨을 넘칩니다',
          message: `${slotAriaLabel(preset, slotIndex)}의 내용이 라벨 밖으로 잘립니다. 글자를 줄이거나 블록을 숨겨 주세요.`,
          actionLabel: '라벨 열기',
        });
      }

      for (const block of label.blocks) {
        if (!block.visible) continue;
        if (block.kind === 'barcode') {
          const value = block.value.trim();
          if (value && !isValidBarcodeValue(value)) {
            issues.push({
              id: `barcode-${block.id}`,
              severity: 'error',
              pageIndex,
              slotIndex,
              blockId: block.id,
              title: '바코드 값을 확인해 주세요',
              message: `${slotAriaLabel(preset, slotIndex)} · ${block.label}: CODE128은 영문·숫자·기본 기호만 인쇄됩니다.`,
              actionLabel: '라벨 열기',
            });
          }
        } else if (block.kind === 'qr') {
          const value = block.value.trim();
          if (value && buildQrMatrix(value, block.errorCorrection) === null) {
            issues.push({
              id: `qr-${block.id}`,
              severity: 'error',
              pageIndex,
              slotIndex,
              blockId: block.id,
              title: 'QR 코드를 만들 수 없습니다',
              message: `${slotAriaLabel(preset, slotIndex)} · ${block.label}: 내용이 너무 깁니다.`,
              actionLabel: '라벨 열기',
            });
          }
        } else if (block.kind === 'image') {
          if (!block.assetId || !assets[block.assetId]) {
            issues.push({
              id: `image-${block.id}`,
              severity: 'error',
              pageIndex,
              slotIndex,
              blockId: block.id,
              title: '이미지가 없습니다',
              message: `${slotAriaLabel(preset, slotIndex)} · ${block.label}: 이미지를 선택하거나 블록을 삭제해 주세요.`,
              actionLabel: '라벨 열기',
            });
          }
        }
      }

      if (label.background.toLowerCase() !== '#ffffff' || label.frame.enabled) {
        issues.push({
          id: `ink-${page.id}-${slotIndex}`,
          severity: 'warning',
          pageIndex,
          slotIndex,
          title: '잉크가 많이 사용될 수 있습니다',
          message: `${slotAriaLabel(preset, slotIndex)}에 배경색 또는 테두리가 있습니다. 인쇄 대화상자에서 배경 그래픽을 켜야 보입니다.`,
          actionLabel: '라벨 열기',
        });
      }

      const summary = getLabelSummary(label, 80);
      if (summary) {
        const first = seenSummaries.get(summary);
        if (first) {
          first.count += 1;
          issues.push({
            id: `duplicate-${page.id}-${slotIndex}`,
            severity: 'warning',
            pageIndex,
            slotIndex,
            title: '같은 내용의 라벨이 있습니다',
            message: `${slotAriaLabel(preset, slotIndex)}이(가) 시트 ${first.pageIndex + 1}의 ${first.slotIndex + 1}번 라벨과 내용이 같습니다.`,
            actionLabel: '라벨 열기',
          });
        } else {
          seenSummaries.set(summary, { pageIndex, slotIndex, count: 1 });
        }
      }
    });

    if (pageHasPrintable) {
      printablePageIndices.push(pageIndex);
    } else {
      skippedPageCount += 1;
    }
  });

  if (emptyLabelCount > 0) {
    issues.push({
      id: 'empty-labels',
      severity: 'info',
      title: '빈 라벨은 인쇄하지 않습니다',
      message: `빈 라벨 ${emptyLabelCount}개는 건너뜁니다.`,
    });
  }
  if (skippedPageCount > 0) {
    issues.push({
      id: 'empty-pages',
      severity: 'info',
      title: '빈 시트는 인쇄하지 않습니다',
      message: `내용이 없는 시트 ${skippedPageCount}장은 인쇄 대상에서 제외됩니다.`,
    });
  }
  if (profile && !profile.calibratedAt) {
    issues.push({
      id: 'uncalibrated-profile',
      severity: 'info',
      title: '아직 정렬 확인 기록이 없는 프린터입니다',
      message: `‘${profile.name}’ 프로필로 정렬 테스트를 한 번 출력해 외곽선을 확인해 보세요.`,
    });
  }

  const errorCount = issues.filter((issue) => issue.severity === 'error').length;
  const warningCount = issues.filter((issue) => issue.severity === 'warning').length;
  const infoCount = issues.filter((issue) => issue.severity === 'info').length;

  return {
    issues,
    errorCount,
    warningCount,
    infoCount,
    printablePageIndices,
    totalLabels,
    emptyLabelCount,
    skippedPageCount,
    checkedLabelCount: totalLabels,
  };
}
