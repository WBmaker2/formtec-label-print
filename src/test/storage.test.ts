import { afterEach, describe, expect, it, vi } from 'vitest';
import { BUILTIN_TEMPLATES, createUserTemplate, makeLabelFromTemplate } from '../lib/templates';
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
  parseProject,
  parseUserTemplate,
  savePresets,
  saveProfiles,
  saveProject,
} from '../lib/storage';
import { parseUpdateLog } from '../lib/markdown';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('저장 데이터 검증', () => {
  it('내보내기 파일을 다시 읽으면 같은 프로젝트가 된다', () => {
    const project = createProjectFromTemplate('box');
    project.pages[0].slots[0].blocks[0].kind === 'text' &&
      ((project.pages[0].slots[0].blocks[0] as { value: string }).value = 'A-01');
    const text = buildExportPayload(project);
    const imported = parseImportedProjectJson(text);
    expect(imported.pages).toHaveLength(1);
    expect(imported.pages[0].slots[0].blocks[0]).toMatchObject({ kind: 'text', value: 'A-01' });
    expect(imported.pages[0].slots[1].blocks[0]).toMatchObject({ value: '' });
  });

  it('잘못된 JSON·버전·칸 수를 거부한다', () => {
    expect(() => parseImportedProjectJson('{')).toThrow();
    expect(() => parseProject({ version: 2, pages: [] })).toThrow();
    const project = createProjectFromTemplate('shipping');
    const broken = structuredClone(project) as unknown as { pages: { slots: unknown[] }[] };
    broken.pages[0].slots.pop();
    expect(() => parseProject(broken)).toThrow(/8칸/);
  });

  it('블록 값이 범위를 벗어나면 안전하게 보정한다', () => {
    const label = makeLabelFromTemplate(BUILTIN_TEMPLATES[0]);
    const raw = structuredClone(label) as unknown as Record<string, unknown>;
    raw.blocks = (raw.blocks as Record<string, unknown>[]).map((block) =>
      block.kind === 'text' ? { ...block, fontSizePt: 999, fontWeight: 123, color: 'red' } : block,
    );
    raw.paddingMm = -5;
    raw.background = 'not-a-color';
    const parsed = parseLabelData(raw);
    const text = parsed.blocks.find((block) => block.kind === 'text')!;
    expect(text).toMatchObject({ fontSizePt: 96, fontWeight: 500, color: '#171b1a' });
    expect(parsed.paddingMm).toBe(0);
    expect(parsed.background).toBe('#ffffff');
  });

  it('중복 블록 ID는 새 ID로 바꾼다', () => {
    const label = makeLabelFromTemplate(BUILTIN_TEMPLATES[2]);
    const raw = structuredClone(label);
    raw.blocks[1].id = raw.blocks[0].id;
    const parsed = parseLabelData(raw);
    expect(parsed.blocks[0].id).not.toBe(parsed.blocks[1].id);
  });
});

describe('로컬 저장', () => {
  it('프로젝트·프로필·템플릿을 저장하고 복원한다', () => {
    const storage = memoryStorage();
    vi.stubGlobal('window', { localStorage: storage });

    const project = createProjectFromTemplate('shipping');
    expect(saveProject(project)).toBe(true);
    expect(loadSavedProject()?.id).toBe(project.id);

    const profile = createDefaultProfile();
    expect(saveProfiles({ profiles: [{ ...profile, offsetXmm: 1.5 }], activeProfileId: profile.id })).toBe(true);
    expect(loadProfiles().profiles[0].offsetXmm).toBe(1.5);

    const preset = createUserTemplate(makeLabelFromTemplate(BUILTIN_TEMPLATES[0]), '내 템플릿');
    expect(savePresets([preset])).toBe(true);
    expect(loadPresets()[0].name).toBe('내 템플릿');
    expect(JSON.parse(storage.getItem(STORAGE_KEYS.project)!).version).toBe(1);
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
