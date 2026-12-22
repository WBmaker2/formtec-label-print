import { afterEach, describe, expect, it, vi } from 'vitest';
import { BUILTIN_TEMPLATES, createColumnsBlock, createTableBlock, createUserTemplate, makeLabelFromTemplate } from '../lib/templates';
import { createProjectFromTemplate } from '../lib/projectOps';
import {
  STORAGE_KEYS,
  buildExportPayload,
  createDefaultProfile,
  loadPresets,
  loadProfiles,
  loadSavedProject,
  parseImportedProjectJson,
  parseLabelData,
  parseMappingPresets,
  parsePrintHistory,
  parseProfilesState,
  parseProject,
  parseUserTemplate,
  savePresets,
  saveProfiles,
  saveProject,
} from '../lib/storage';
import { parseUpdateLog } from '../lib/markdown';
import type { AssetRecord, Project } from '../lib/types';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

const sampleAsset: AssetRecord = {
  id: 'asset_1',
  name: 'logo.png',
  mime: 'image/png',
  dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
  width: 120,
  height: 60,
  size: 1234,
  createdAt: '2026-12-22T00:00:00.000Z',
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('저장 데이터 검증 v2', () => {
  it('내보내기 파일을 다시 읽으면 프로젝트와 사용한 이미지를 복원한다', () => {
    const project = createProjectFromTemplate('box');
    const label = project.pages[0].slots[0];
    const first = label.blocks[0];
    if (first.kind === 'text') first.value = 'A-01';
    label.blocks.push({
      id: 'img_block',
      kind: 'image',
      label: '로고',
      assetId: 'asset_1',
      widthMm: 30,
      align: 'left',
      opacity: 1,
      grayscale: false,
      visible: true,
    });
    const text = buildExportPayload(project, { asset_1: sampleAsset, unused: { ...sampleAsset, id: 'unused' } });
    const imported = parseImportedProjectJson(text);
    expect(imported.project.pages).toHaveLength(1);
    expect(imported.project.pages[0].slots[0].blocks[0]).toMatchObject({ kind: 'text', value: 'A-01' });
    expect(imported.project.pages[0].slots[1].blocks[0]).toMatchObject({ value: '' });
    expect(imported.assets).toHaveLength(1);
    expect(imported.assets[0].id).toBe('asset_1');
  });

  it('v1 프로젝트를 3114 v2 프로젝트로 변환한다', () => {
    const v2 = createProjectFromTemplate('shipping');
    const v1 = {
      version: 1,
      id: v2.id,
      createdAt: v2.createdAt,
      updatedAt: v2.updatedAt,
      pages: v2.pages.map((page) => ({
        id: page.id,
        slots: page.slots.map((label) => {
          const { layoutMode: _layoutMode, ...rest } = label;
          void _layoutMode;
          return rest;
        }),
      })),
    };
    const migrated = parseProject(v1);
    expect(migrated.version).toBe(2);
    expect(migrated.presetId).toBe('3114');
    expect(migrated.name).toBe('내 라벨');
    expect(migrated.pages[0].slots).toHaveLength(8);
    expect(migrated.pages[0].slots[0].layoutMode).toBe('flow');
  });

  it('v2 프로젝트의 규격 칸 수가 맞지 않으면 거부한다', () => {
    const project = createProjectFromTemplate('shipping');
    project.presetId = '3108';
    expect(() => parseProject(project)).toThrow(/14칸/);
  });

  it('잘못된 JSON·버전을 거부한다', () => {
    expect(() => parseImportedProjectJson('{')).toThrow();
    expect(() => parseProject({ version: 3, pages: [] })).toThrow();
    expect(() => parseProject({ version: 2, presetId: '3114', pages: [] })).toThrow();
  });

  it('블록 값이 범위를 벗어나면 안전하게 보정한다', () => {
    const label = makeLabelFromTemplate(BUILTIN_TEMPLATES[0]);
    const raw = structuredClone(label) as unknown as Record<string, unknown>;
    raw.blocks = (raw.blocks as Record<string, unknown>[]).map((block) =>
      block.kind === 'text' ? { ...block, fontSizePt: 999, fontWeight: 123, color: 'red' } : block,
    );
    raw.paddingMm = -5;
    raw.background = 'not-a-color';
    raw.layoutMode = 'free';
    const parsed = parseLabelData(raw);
    const text = parsed.blocks.find((block) => block.kind === 'text')!;
    expect(text).toMatchObject({ fontSizePt: 96, fontWeight: 500, color: '#171b1a' });
    expect(parsed.paddingMm).toBe(0);
    expect(parsed.background).toBe('#ffffff');
    expect(parsed.layoutMode).toBe('free');
  });

  it('새 블록(2단·표)을 저장하고 다시 읽을 수 있다', () => {
    const label = makeLabelFromTemplate(BUILTIN_TEMPLATES[2]);
    const columns = createColumnsBlock(label.blocks);
    columns.left = '왼쪽';
    const table = createTableBlock(label.blocks);
    table.rows[0] = ['품목', '수량'];
    const raw = { ...label, blocks: [...label.blocks, columns, table] };
    const parsed = parseLabelData(JSON.parse(JSON.stringify(raw)));
    expect(parsed.blocks.find((block) => block.kind === 'columns')).toMatchObject({ left: '왼쪽' });
    expect(parsed.blocks.find((block) => block.kind === 'table')).toMatchObject({
      rows: [
        ['품목', '수량'],
        ['', ''],
      ],
    });
  });

  it('중복 블록 ID는 새 ID로 바꾼다', () => {
    const label = makeLabelFromTemplate(BUILTIN_TEMPLATES[2]);
    const raw = structuredClone(label);
    raw.blocks[1].id = raw.blocks[0].id;
    const parsed = parseLabelData(raw);
    expect(parsed.blocks[0].id).not.toBe(parsed.blocks[1].id);
  });

  it('프로필의 모델·메모·확인일과 매핑 프리셋·인쇄 이력을 읽는다', () => {
    const profile = createDefaultProfile();
    const state = parseProfilesState({
      profiles: [
        {
          ...profile,
          model: 'SL-M2820ND',
          note: '2번 트레이',
          calibratedAt: '2026-12-22T01:00:00.000Z',
          offsetXmm: 1.5,
        },
      ],
      activeProfileId: profile.id,
    });
    expect(state?.profiles[0]).toMatchObject({ model: 'SL-M2820ND', offsetXmm: 1.5 });
    expect(state?.profiles[0].calibratedAt).toBeTruthy();

    const mapping = parseMappingPresets([
      {
        id: 'map1',
        name: '배송',
        fieldSignature: 'a:text',
        assignments: [{ fieldKey: 'a', header: '받는 분', colIndex: 0 }],
      },
    ]);
    expect(mapping[0].assignments[0].header).toBe('받는 분');

    const history = parsePrintHistory([
      {
        id: 'h1',
        timestamp: '2026-12-22T01:00:00.000Z',
        projectId: 'p1',
        projectName: '작업',
        presetCode: '3114',
        presetName: '폼텍 3114',
        kind: 'labels',
        pageIndices: [0],
        labelCount: 8,
        profileName: '기본 프린터',
        offsetXmm: 0,
        offsetYmm: 0,
      },
    ]);
    expect(history[0].labelCount).toBe(8);
    expect(history[0].kind).toBe('labels');
  });
});

describe('v1 로컬 저장소 호환', () => {
  it('프로젝트·프로필·템플릿을 저장하고 복원한다', () => {
    const storage = memoryStorage();
    vi.stubGlobal('window', { localStorage: storage });

    const project: Project = createProjectFromTemplate('shipping');
    expect(saveProject(project)).toBe(true);
    expect(loadSavedProject()?.id).toBe(project.id);
    expect(loadSavedProject()?.version).toBe(2);

    const profile = createDefaultProfile();
    expect(saveProfiles({ profiles: [{ ...profile, offsetXmm: 1.5 }], activeProfileId: profile.id })).toBe(true);
    expect(loadProfiles().profiles[0].offsetXmm).toBe(1.5);

    const preset = createUserTemplate(makeLabelFromTemplate(BUILTIN_TEMPLATES[0]), '내 템플릿');
    expect(savePresets([preset])).toBe(true);
    expect(loadPresets()[0].name).toBe('내 템플릿');
    expect(JSON.parse(storage.getItem(STORAGE_KEYS.project)!).version).toBe(2);
  });

  it('저장소가 없거나 값이 깨져도 기본값으로 시작한다', () => {
    vi.stubGlobal('window', undefined);
    expect(loadSavedProject()).toBeNull();
    expect(loadProfiles().profiles).toHaveLength(1);
    expect(loadPresets()).toEqual([]);
    const broken = memoryStorage();
    broken.setItem(STORAGE_KEYS.profiles, 'not json');
    vi.stubGlobal('window', { localStorage: broken });
    expect(loadProfiles().profiles[0].name).toBe('기본 프린터');
  });

  it('사용자 템플릿의 잘못된 항목은 버린다', () => {
    expect(parseUserTemplate({ id: 'x', name: '', label: {} })).toBeNull();
    expect(parseUserTemplate(null)).toBeNull();
  });
});

describe('업데이트 내역 파서', () => {
  it('날짜·소제목·목록·문단을 읽는다', () => {
    const entries = parseUpdateLog(
      ['# 업데이트 내역', '', '## 2026-12-22', '### 첫 공개', '- 항목 하나', '- 항목 둘', '', '## 2026-12-21', '문단입니다.'].join('\n'),
    );
    expect(entries).toHaveLength(2);
    expect(entries[0].date).toBe('2026-12-22');
    expect(entries[0].blocks[0]).toEqual({ type: 'subheading', text: '첫 공개' });
    expect(entries[0].blocks[1]).toEqual({ type: 'list', items: ['항목 하나', '항목 둘'] });
    expect(entries[1].blocks[0]).toEqual({ type: 'paragraph', text: '문단입니다.' });
  });
});
