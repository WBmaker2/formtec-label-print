import { describe, expect, it } from 'vitest';
import { buildPreflightReport, metricsKey } from '../lib/preflight';
import { createProjectFromTemplate } from '../lib/projectOps';
import { getBuiltinPreset } from '../lib/presets';
import { BUILTIN_TEMPLATES, createBarcodeBlock, createImageBlock, createQrBlock, makeLabelFromTemplate } from '../lib/templates';
import type { LabelData, ProfileState } from '../lib/types';

const preset = getBuiltinPreset('3114');
const uncalibrated: ProfileState = {
  profiles: [{ id: 'p', name: '기본 프린터', offsetXmm: 0, offsetYmm: 0 }],
  activeProfileId: 'p',
};

function baseLabel(): LabelData {
  const label = makeLabelFromTemplate(BUILTIN_TEMPLATES[2]);
  const first = label.blocks[0];
  if (first.kind === 'text') first.value = '라벨';
  return label;
}

describe('인쇄 전 프리플라이트', () => {
  it('내용이 없으면 빈 라벨·빈 시트 안내만 나온다', () => {
    const project = createProjectFromTemplate('shipping');
    const report = buildPreflightReport({
      project,
      preset,
      metrics: {},
      assets: {},
      profile: uncalibrated.profiles[0],
    });
    expect(report.errorCount).toBe(0);
    expect(report.warningCount).toBe(0);
    expect(report.totalLabels).toBe(0);
    expect(report.emptyLabelCount).toBe(8);
    expect(report.skippedPageCount).toBe(1);
    expect(report.issues.map((issue) => issue.id)).toEqual(
      expect.arrayContaining(['empty-labels', 'empty-pages', 'uncalibrated-profile']),
    );
  });

  it('넘침·바코드·QR·이미지 오류와 잉크·중복 경고를 찾는다', () => {
    const project = createProjectFromTemplate('free');
    const page = project.pages[0];

    const overflowLabel = baseLabel();
    page.slots[0] = overflowLabel;

    const duplicate = baseLabel();
    page.slots[1] = duplicate;

    const barcodeLabel = baseLabel();
    const barcode = createBarcodeBlock(barcodeLabel.blocks);
    barcode.value = '한글바코드';
    barcodeLabel.blocks = [...barcodeLabel.blocks, barcode];
    barcodeLabel.background = '#e9f1ec';
    page.slots[2] = barcodeLabel;

    const qrLabel = baseLabel();
    const qr = createQrBlock(qrLabel.blocks);
    qr.value = '가'.repeat(5000);
    qrLabel.blocks = [...qrLabel.blocks, qr];
    page.slots[3] = qrLabel;

    const imageLabel = baseLabel();
    const image = createImageBlock(imageLabel.blocks);
    image.assetId = 'missing_asset';
    imageLabel.blocks = [...imageLabel.blocks, image];
    page.slots[4] = imageLabel;

    const metrics = {
      [metricsKey(page.id, 0)]: { overflow: true, fitScale: 0.6 },
    };
    const report = buildPreflightReport({
      project,
      preset,
      metrics,
      assets: {},
      profile: { ...uncalibrated.profiles[0], calibratedAt: '2026-12-22T00:00:00.000Z' },
    });

    const titles = report.issues.map((issue) => issue.title);
    expect(titles).toEqual(
      expect.arrayContaining([
        '내용이 라벨을 넘칩니다',
        '바코드 값을 확인해 주세요',
        'QR 코드를 만들 수 없습니다',
        '이미지가 없습니다',
        '잉크가 많이 사용될 수 있습니다',
        '같은 내용의 라벨이 있습니다',
      ]),
    );
    expect(report.errorCount).toBeGreaterThanOrEqual(4);
    expect(report.totalLabels).toBe(5);
    expect(report.emptyLabelCount).toBe(3);
    expect(report.printablePageIndices).toEqual([0]);
    expect(report.issues.some((issue) => issue.id === 'uncalibrated-profile')).toBe(false);
    const overflow = report.issues.find((issue) => issue.id.startsWith('overflow-'));
    expect(overflow).toMatchObject({ pageIndex: 0, slotIndex: 0, severity: 'error' });
  });

  it('숨긴 블록에만 값이 있으면 경고한다', () => {
    const project = createProjectFromTemplate('free');
    const page = project.pages[0];
    const label = baseLabel();
    label.blocks = label.blocks.map((block) => ({ ...block, visible: false }));
    page.slots[0] = label;
    const report = buildPreflightReport({ project, preset, metrics: {}, assets: {}, profile: uncalibrated.profiles[0] });
    expect(report.issues.some((issue) => issue.title === '숨긴 블록에만 내용이 있습니다')).toBe(true);
    expect(report.totalLabels).toBe(0);
  });
});
