import { describe, expect, it } from 'vitest';
import { applyBatchFill, batchRequiredPages, batchTargets } from '../lib/batch';
import { getBuiltinPreset, slotCount } from '../lib/presets';
import { BUILTIN_TEMPLATES, createColumnsBlock, makeLabelFromTemplate } from '../lib/templates';
import { createProjectFromTemplate, projectFilledCount } from '../lib/projectOps';
import type { LabelData, TextBlock } from '../lib/types';

const preset3114 = getBuiltinPreset('3114');

function sourceLabel(): LabelData {
  const label = makeLabelFromTemplate(BUILTIN_TEMPLATES[0]);
  return {
    ...label,
    blocks: label.blocks.map((block) => {
      if (block.kind === 'text') return { ...block, value: `원본-${block.label}` };
      return block;
    }),
  };
}

function texts(label: LabelData): TextBlock[] {
  return label.blocks.filter((block): block is TextBlock => block.kind === 'text');
}

const mappings = (label: LabelData) => {
  const byLabel = (name: string) => label.blocks.find((block) => block.label === name)!.id;
  return [
    { colIndex: 0, fieldKey: byLabel('받는 분') },
    { colIndex: 1, fieldKey: byLabel('연락처') },
    { colIndex: 2, fieldKey: byLabel('주소') },
  ];
};

describe('일괄 입력 배치', () => {
  it('현재 시트 중간부터 채우면 남은 칸을 채우고 새 시트를 만든다', () => {
    const project = createProjectFromTemplate('shipping');
    const source = sourceLabel();
    project.pages[0].slots[0] = source;
    const rows = Array.from({ length: 10 }, (_, i) => [`이름${i + 1}`, `010-0000-${i + 1}`, `주소 ${i + 1}`]);

    const result = applyBatchFill(project, 0, source, rows, mappings(source), { mode: 'current', slotIndex: 6 });
    expect(result.filled).toBe(10);
    expect(result.pagesAdded).toBe(1);
    expect(result.project.pages).toHaveLength(2);
    expect(result.firstPageIndex).toBe(0);
    expect(result.firstSlotIndex).toBe(6);
    expect(projectFilledCount(result.project)).toBe(11);

    const firstNew = texts(result.project.pages[0].slots[6]);
    expect(firstNew[0].value).toBe('이름1');
    expect(firstNew[1].value).toBe('010-0000-1');
    expect(firstNew[2].value).toBe('주소 1');

    expect(texts(result.project.pages[1].slots[0])[0].value).toBe('이름3');
    expect(texts(result.project.pages[1].slots[7])[0].value).toBe('이름10');
    expect(project.pages).toHaveLength(1);
  });

  it('새 시트 1번 칸부터 채운다', () => {
    const project = createProjectFromTemplate('shipping');
    const source = sourceLabel();
    project.pages[0].slots[0] = source;
    const rows = [
      ['가', '1', 'A'],
      ['나', '2', 'B'],
    ];
    const result = applyBatchFill(project, 0, source, rows, mappings(source), { mode: 'newSheet' });
    expect(result.project.pages).toHaveLength(2);
    expect(result.firstPageIndex).toBe(1);
    expect(texts(result.project.pages[1].slots[0])[0].value).toBe('가');
    expect(texts(result.project.pages[1].slots[1])[0].value).toBe('나');
    expect(texts(result.project.pages[1].slots[2])[0].value).toBe('');
    expect(projectFilledCount(result.project)).toBe(3);
  });

  it('2단 블록의 왼쪽·오른쪽 필드도 채운다', () => {
    const project = createProjectFromTemplate('free');
    const source = makeLabelFromTemplate(BUILTIN_TEMPLATES[2]);
    const columns = createColumnsBlock(source.blocks);
    source.blocks = [...source.blocks, columns];
    const result = applyBatchFill(
      project,
      0,
      source,
      [['왼쪽값', '오른쪽값']],
      [
        { colIndex: 0, fieldKey: `${columns.id}:left` },
        { colIndex: 1, fieldKey: `${columns.id}:right` },
      ],
      { mode: 'current', slotIndex: 0 },
    );
    const filled = result.project.pages[0].slots[0];
    const block = filled.blocks.find((item) => item.kind === 'columns');
    expect(block).toMatchObject({ left: '왼쪽값', right: '오른쪽값' });
  });

  it('다른 규격에서는 그 규격의 칸 수대로 시트를 채운다', () => {
    const preset3107 = getBuiltinPreset('3107');
    expect(slotCount(preset3107)).toBe(16);
    const project = createProjectFromTemplate('shipping', { preset: preset3107 });
    const source = project.pages[0].slots[0];
    const result = applyBatchFill(
      project,
      0,
      source,
      Array.from({ length: 17 }, (_, i) => [`이름${i}`, '', '']),
      mappings(source),
      { mode: 'current', slotIndex: 0 },
    );
    expect(result.project.pages).toHaveLength(2);
    expect(result.project.pages[0].slots).toHaveLength(16);
    expect(result.project.pages[1].slots).toHaveLength(16);
    expect(texts(result.project.pages[1].slots[0])[0].value).toBe('이름16');
  });

  it('대상 칸의 기존 내용을 덮어쓰고 새 블록 ID를 발급한다', () => {
    const project = createProjectFromTemplate('shipping');
    const source = sourceLabel();
    project.pages[0].slots[0] = source;
    const result = applyBatchFill(project, 0, source, [['새이름', '010', '새주소']], mappings(source), {
      mode: 'current',
      slotIndex: 0,
    });
    const updated = result.project.pages[0].slots[0];
    expect(texts(updated)[0].value).toBe('새이름');
    expect(updated.blocks[0].id).not.toBe(source.blocks[0].id);
    expect(updated.id).not.toBe(source.id);
  });

  it('매핑이 없거나 데이터가 없으면 오류를 낸다', () => {
    const project = createProjectFromTemplate('shipping');
    const source = sourceLabel();
    expect(() =>
      applyBatchFill(project, 0, source, [['a']], [{ colIndex: 0, fieldKey: null }], { mode: 'newSheet' }),
    ).toThrow();
    expect(() => applyBatchFill(project, 0, source, [['   ']], mappings(source), { mode: 'newSheet' })).toThrow();
  });

  it('최대 시트 수를 넘으면 거부한다', () => {
    const project = createProjectFromTemplate('shipping');
    const source = sourceLabel();
    const tooManyRows = Array.from({ length: 8 * 30 + 1 }, (_, i) => [`이름${i}`, '1', '주소']);
    expect(() => applyBatchFill(project, 0, source, tooManyRows, mappings(source), { mode: 'newSheet' })).toThrow(
      RangeError,
    );
    const rows = Array.from({ length: 9 }, (_, i) => [`이름${i}`, '1', '주소']);
    expect(() =>
      applyBatchFill(project, 0, source, rows, mappings(source), { mode: 'current', slotIndex: 0 }),
    ).not.toThrow();
  });

  it('필요 시트 수와 대상 칸을 규격 칸 수 기준으로 계산한다', () => {
    expect(batchRequiredPages(1, 0, 10, { mode: 'current', slotIndex: 6 }, 8)).toBe(2);
    expect(batchRequiredPages(1, 0, 3, { mode: 'newSheet' }, 8)).toBe(2);
    expect(batchRequiredPages(2, 0, 3, { mode: 'current', slotIndex: 0 }, 8)).toBe(2);
    expect(batchRequiredPages(1, 0, 17, { mode: 'current', slotIndex: 0 }, 16)).toBe(2);
    const targets = batchTargets(0, 3, { mode: 'current', slotIndex: 6 }, 8);
    expect(targets.map((t) => `${t.pageIndex}:${t.slotNumber}`)).toEqual(['0:7', '0:8', '1:1']);
    expect(slotCount(preset3114)).toBe(8);
  });
});
