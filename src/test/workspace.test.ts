import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProjectFromTemplate, projectFilledCount } from '../lib/projectOps';
import { STORAGE_KEYS, createDefaultProfile } from '../lib/storage';
import { createUserTemplate, makeLabelFromTemplate, BUILTIN_TEMPLATES } from '../lib/templates';
import {
  addBackup,
  buildWorkspaceBackup,
  deleteProjectRecord,
  duplicateProjectRecord,
  getProjectRecord,
  listBackups,
  listProjectSummaries,
  loadWorkspace,
  parseWorkspaceBackup,
  putProjectRecord,
  resetWorkspaceForTests,
  restoreWorkspaceBackup,
} from '../lib/workspace';
import type { AssetRecord, Project } from '../lib/types';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

function projectWithValue(name: string, value: string): Project {
  const project = createProjectFromTemplate('shipping', { name });
  const block = project.pages[0].slots[0].blocks[0];
  if (block.kind === 'text') block.value = value;
  return project;
}

beforeEach(async () => {
  vi.unstubAllGlobals();
  await resetWorkspaceForTests();
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await resetWorkspaceForTests();
});

describe('IndexedDB 작업 공간', () => {
  it('프로젝트를 저장하고 최근 수정 순으로 목록을 만든다', async () => {
    const first = projectWithValue('첫 작업', '하나');
    const second = projectWithValue('둘째 작업', '둘');
    second.updatedAt = new Date(Date.now() + 1000).toISOString();
    await putProjectRecord(first);
    await putProjectRecord(second);
    const summaries = await listProjectSummaries();
    expect(summaries.map((item) => item.name)).toEqual(['둘째 작업', '첫 작업']);
    expect(summaries[0]).toMatchObject({ presetCode: '3114', pagesCount: 1, labelCount: 1 });
    expect((await getProjectRecord(first.id))?.pages[0].slots[0].blocks[0]).toMatchObject({ value: '하나' });
  });

  it('프로젝트를 복제하면 새 ID와 새 블록 ID를 쓰고 내용은 유지한다', async () => {
    const source = projectWithValue('원본', '복제 내용');
    await putProjectRecord(source);
    const copy = await duplicateProjectRecord(source.id);
    expect(copy).not.toBeNull();
    expect(copy!.id).not.toBe(source.id);
    expect(copy!.name).toBe('원본 복사본');
    expect(copy!.pages[0].slots[0].blocks[0]).toMatchObject({ value: '복제 내용' });
    expect(copy!.pages[0].slots[0].blocks[0].id).not.toBe(source.pages[0].slots[0].blocks[0].id);
    expect(await listProjectSummaries()).toHaveLength(2);
  });

  it('백업은 최근 10개만 유지하고 프로젝트 삭제 시 함께 지운다', async () => {
    const project = projectWithValue('백업 작업', '값');
    await putProjectRecord(project);
    for (let i = 0; i < 12; i += 1) {
      await addBackup({ ...project, updatedAt: new Date(Date.now() + i * 1000).toISOString() }, `백업 ${i}`);
    }
    const backups = await listBackups(project.id);
    expect(backups).toHaveLength(10);
    expect(backups[0].reason).toBe('백업 11');
    await deleteProjectRecord(project.id);
    expect(await getProjectRecord(project.id)).toBeNull();
    expect(await listBackups(project.id)).toHaveLength(0);
  });

  it('전체 백업을 만들고 복원하면 프로젝트·프로필·템플릿이 돌아온다', async () => {
    const project = projectWithValue('백업 대상', '원래 값');
    await putProjectRecord(project);
    const asset: AssetRecord = {
      id: 'asset_a',
      name: 'a.png',
      mime: 'image/png',
      dataUrl: 'data:image/png;base64,AAAA',
      width: 10,
      height: 10,
      size: 10,
      createdAt: '2026-12-22T00:00:00.000Z',
    };
    const profile = { ...createDefaultProfile(), name: '사무실', offsetXmm: 1.2, model: 'SL-M2820' };
    const preset = createUserTemplate(makeLabelFromTemplate(BUILTIN_TEMPLATES[0]), '내 템플릿');
    const json = buildWorkspaceBackup({
      projects: [project],
      assets: { asset_a: asset },
      profilesState: { profiles: [profile], activeProfileId: profile.id },
      presets: [preset],
      mappingPresets: [],
      printHistory: [],
    });
    const parsed = parseWorkspaceBackup(json);
    await resetWorkspaceForTests();
    const restored = await restoreWorkspaceBackup(parsed);
    expect(restored.projects).toHaveLength(1);
    expect(restored.projects[0].name).toBe('백업 대상');
    expect(restored.assets.asset_a.name).toBe('a.png');
    expect(restored.settings.profilesState.profiles[0]).toMatchObject({ name: '사무실', offsetXmm: 1.2 });
    expect(restored.settings.presets[0].name).toBe('내 템플릿');
    expect(projectFilledCount(restored.projects[0])).toBe(1);
    expect(() => parseWorkspaceBackup('{"app":"other"}')).toThrow();
  });

  it('v1 localStorage의 프로젝트·프로필·템플릿을 IndexedDB로 이전한다', async () => {
    const storage = memoryStorage();
    const v2 = projectWithValue('이전 전', '옛 값');
    const v1 = {
      version: 1,
      id: v2.id,
      createdAt: v2.createdAt,
      updatedAt: v2.updatedAt,
      pages: v2.pages,
    };
    storage.setItem(STORAGE_KEYS.project, JSON.stringify(v1));
    const profile = { ...createDefaultProfile(), offsetXmm: 0.7 };
    storage.setItem(STORAGE_KEYS.profiles, JSON.stringify({ profiles: [profile], activeProfileId: profile.id }));
    const preset = createUserTemplate(makeLabelFromTemplate(BUILTIN_TEMPLATES[0]), '옛 템플릿');
    storage.setItem(STORAGE_KEYS.presets, JSON.stringify([preset]));
    vi.stubGlobal('window', { localStorage: storage });

    const workspace = await loadWorkspace();
    expect(workspace.projects).toHaveLength(1);
    expect(workspace.projects[0].version).toBe(2);
    expect(workspace.projects[0].presetId).toBe('3114');
    expect(workspace.projects[0].name).toBe('내 라벨');
    expect(workspace.projects[0].pages[0].slots[0].blocks[0]).toMatchObject({ value: '옛 값' });
    expect(workspace.settings.profilesState.profiles[0].offsetXmm).toBe(0.7);
    expect(workspace.settings.presets[0].name).toBe('옛 템플릿');
  });
});
