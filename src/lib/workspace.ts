import { createId } from './ids';
import { closeDB, getDB, type BackupRecord } from './db';
import { cloneLabel } from './templates';
import { getProjectPreset, presetTitle } from './presets';
import { projectFilledCount } from './projectOps';
import {
  STORAGE_KEYS,
  defaultProfileState,
  loadLegacyProject,
  loadPresets,
  loadProfiles,
  parseAssetRecord,
  parseMappingPresets,
  parsePresetsList,
  parsePrintHistory,
  parseProfilesState,
  parseProject,
  parseUiPrefs,
} from './storage';
import type {
  AssetRecord,
  MappingPreset,
  PrintHistoryEntry,
  ProfileState,
  Project,
  UiPrefs,
  UserTemplate,
} from './types';

export interface ProjectSummary {
  id: string;
  name: string;
  presetId: string;
  presetCode: string;
  presetName: string;
  pagesCount: number;
  labelCount: number;
  updatedAt: string;
  createdAt: string;
}

export interface WorkspaceSettings {
  activeProjectId: string | null;
  profilesState: ProfileState;
  presets: UserTemplate[];
  mappingPresets: MappingPreset[];
  printHistory: PrintHistoryEntry[];
  uiPrefs: UiPrefs;
}

export interface WorkspaceData {
  projects: Project[];
  summaries: ProjectSummary[];
  assets: Record<string, AssetRecord>;
  settings: WorkspaceSettings;
}

export interface WorkspaceBackup {
  app: 'formtec-label-print-workspace';
  version: 2;
  exportedAt: string;
  projects: Project[];
  assets: AssetRecord[];
  profilesState: ProfileState;
  presets: UserTemplate[];
  mappingPresets: MappingPreset[];
  printHistory: PrintHistoryEntry[];
}

const KV = {
  activeProjectId: 'activeProjectId',
  profiles: 'profiles',
  presets: 'presets',
  mappingPresets: 'mappingPresets',
  printHistory: 'printHistory',
  uiPrefs: 'uiPrefs',
  migration: 'migration',
} as const;

const MAX_BACKUPS_PER_PROJECT = 10;

export function summarizeProject(project: Project): ProjectSummary {
  const preset = getProjectPreset(project);
  return {
    id: project.id,
    name: project.name,
    presetId: project.presetId,
    presetCode: preset.code,
    presetName: presetTitle(preset),
    pagesCount: project.pages.length,
    labelCount: projectFilledCount(project),
    updatedAt: project.updatedAt,
    createdAt: project.createdAt,
  };
}

export function summarizeProjects(projects: Project[]): ProjectSummary[] {
  return projects
    .map(summarizeProject)
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
}

export async function getKvValue<T>(key: string, fallback: T): Promise<T> {
  const db = await getDB();
  const entry = await db.get('kv', key);
  return entry === undefined ? fallback : (entry.value as T);
}

export async function setKvValue(key: string, value: unknown): Promise<void> {
  const db = await getDB();
  await db.put('kv', { key, value });
}

export async function getAllProjects(): Promise<Project[]> {
  const db = await getDB();
  return db.getAll('projects');
}

export async function getProjectRecord(id: string): Promise<Project | null> {
  const db = await getDB();
  const raw = await db.get('projects', id);
  if (!raw) return null;
  try {
    return parseProject(raw);
  } catch {
    return null;
  }
}

export async function putProjectRecord(project: Project): Promise<void> {
  const db = await getDB();
  await db.put('projects', project);
}

export async function deleteProjectRecord(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('projects', id);
  const tx = db.transaction('backups', 'readwrite');
  const index = tx.store.index('by-project');
  for (const backup of await index.getAll(id)) {
    await tx.store.delete(backup.id);
  }
  await tx.done;
  const activeId = await getKvValue<string | null>(KV.activeProjectId, null);
  if (activeId === id) await setKvValue(KV.activeProjectId, null);
}

export async function duplicateProjectRecord(id: string): Promise<Project | null> {
  const source = await getProjectRecord(id);
  if (!source) return null;
  const now = new Date().toISOString();
  const copy: Project = {
    ...structuredClone(source),
    id: createId('prj'),
    name: `${source.name} 복사본`.slice(0, 80),
    createdAt: now,
    updatedAt: now,
    pages: source.pages.map((page) => ({
      id: createId('sheet'),
      slots: page.slots.map((label) => cloneLabel(label, { clearValues: false })),
    })),
  };
  await putProjectRecord(copy);
  return copy;
}

export async function listProjectSummaries(): Promise<ProjectSummary[]> {
  return summarizeProjects(await getAllProjects());
}

export async function getAllAssets(): Promise<Record<string, AssetRecord>> {
  const db = await getDB();
  const assets = await db.getAll('assets');
  const record: Record<string, AssetRecord> = {};
  for (const asset of assets) {
    const parsed = parseAssetRecord(asset);
    if (parsed) record[parsed.id] = parsed;
  }
  return record;
}

export async function putAssetRecord(asset: AssetRecord): Promise<void> {
  const db = await getDB();
  await db.put('assets', asset);
}

let lastBackupStamp = 0;

export async function addBackup(project: Project, reason = '자동 백업'): Promise<BackupRecord> {
  const db = await getDB();
  const stamp = Math.max(Date.now(), lastBackupStamp + 1);
  lastBackupStamp = stamp;
  const record: BackupRecord = {
    id: createId('bak'),
    projectId: project.id,
    createdAt: new Date(stamp).toISOString(),
    reason,
    project: structuredClone(project),
  };
  await db.put('backups', record);
  const all = await db.getAllFromIndex('backups', 'by-project', project.id);
  const sorted = all.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  for (const old of sorted.slice(MAX_BACKUPS_PER_PROJECT)) {
    await db.delete('backups', old.id);
  }
  return record;
}

export async function listBackups(projectId: string): Promise<BackupRecord[]> {
  const db = await getDB();
  const all = await db.getAllFromIndex('backups', 'by-project', projectId);
  return all.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function getBackup(id: string): Promise<BackupRecord | null> {
  const db = await getDB();
  return (await db.get('backups', id)) ?? null;
}

export async function deleteBackup(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('backups', id);
}

async function migrateLegacyLocalStorage(): Promise<void> {
  const migration = await getKvValue<{ v1?: boolean } | null>(KV.migration, null);
  if (migration?.v1) return;

  const db = await getDB();
  const existingProjects = await db.count('projects');
  const legacyProject = loadLegacyProject();
  if (legacyProject && existingProjects === 0) {
    legacyProject.name = '내 라벨';
    await db.put('projects', legacyProject);
  }

  const existingProfiles = await db.get('kv', KV.profiles);
  if (!existingProfiles) {
    const profiles = loadProfiles();
    if (profiles.profiles.length > 0) await db.put('kv', { key: KV.profiles, value: profiles });
  }
  const existingPresets = await db.get('kv', KV.presets);
  if (!existingPresets) {
    const presets = loadPresets();
    if (presets.length > 0) await db.put('kv', { key: KV.presets, value: presets });
  }
  await db.put('kv', { key: KV.migration, value: { v1: true, doneAt: new Date().toISOString() } });
}

export async function loadWorkspace(): Promise<WorkspaceData> {
  await migrateLegacyLocalStorage();
  const projects = (await getAllProjects()).map((project) => parseProject(project));
  const assets = await getAllAssets();
  const activeProjectId = await getKvValue<string | null>(KV.activeProjectId, null);
  const profilesState = parseProfilesState(await getKvValue<unknown>(KV.profiles, null)) ?? defaultProfileState();
  const presets = parsePresetsList(await getKvValue<unknown>(KV.presets, []));
  const mappingPresets = parseMappingPresets(await getKvValue<unknown>(KV.mappingPresets, []));
  const printHistory = parsePrintHistory(await getKvValue<unknown>(KV.printHistory, []));
  const uiPrefs = parseUiPrefs(await getKvValue<unknown>(KV.uiPrefs, {}));
  return {
    projects,
    summaries: summarizeProjects(projects),
    assets,
    settings: {
      activeProjectId: activeProjectId && projects.some((project) => project.id === activeProjectId) ? activeProjectId : null,
      profilesState,
      presets,
      mappingPresets,
      printHistory,
      uiPrefs,
    },
  };
}

export async function setActiveProjectId(id: string | null): Promise<void> {
  await setKvValue(KV.activeProjectId, id);
}

export async function saveProfilesToKv(state: ProfileState): Promise<void> {
  await setKvValue(KV.profiles, state);
}

export async function savePresetsToKv(presets: UserTemplate[]): Promise<void> {
  await setKvValue(KV.presets, presets);
}

export async function saveMappingPresetsToKv(presets: MappingPreset[]): Promise<void> {
  await setKvValue(KV.mappingPresets, presets);
}

export async function savePrintHistoryToKv(history: PrintHistoryEntry[]): Promise<void> {
  await setKvValue(KV.printHistory, history);
}

export async function saveUiPrefsToKv(prefs: UiPrefs): Promise<void> {
  await setKvValue(KV.uiPrefs, prefs);
}

export function buildWorkspaceBackup(data: {
  projects: Project[];
  assets: Record<string, AssetRecord>;
  profilesState: ProfileState;
  presets: UserTemplate[];
  mappingPresets: MappingPreset[];
  printHistory: PrintHistoryEntry[];
}): string {
  const payload: WorkspaceBackup = {
    app: 'formtec-label-print-workspace',
    version: 2,
    exportedAt: new Date().toISOString(),
    projects: data.projects,
    assets: Object.values(data.assets),
    profilesState: data.profilesState,
    presets: data.presets,
    mappingPresets: data.mappingPresets,
    printHistory: data.printHistory,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseWorkspaceBackup(text: string): WorkspaceBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('백업 JSON을 읽을 수 없습니다.');
  }
  if (!raw || typeof raw !== 'object') throw new Error('백업 파일 형식이 올바르지 않습니다.');
  const data = raw as Record<string, unknown>;
  if (data.app !== 'formtec-label-print-workspace' || data.version !== 2 || !Array.isArray(data.projects)) {
    throw new Error('이 앱의 전체 백업 파일이 아닙니다.');
  }
  const projects = data.projects.map((project) => parseProject(project));
  const assets = (Array.isArray(data.assets) ? data.assets : [])
    .map(parseAssetRecord)
    .filter((asset): asset is AssetRecord => asset !== null);
  const profilesState = parseProfilesState(data.profilesState) ?? defaultProfileState();
  const presets = parsePresetsList(data.presets);
  const mappingPresets = parseMappingPresets(data.mappingPresets);
  const printHistory = parsePrintHistory(data.printHistory);
  return {
    app: 'formtec-label-print-workspace',
    version: 2,
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : new Date().toISOString(),
    projects,
    assets,
    profilesState,
    presets,
    mappingPresets,
    printHistory,
  };
}

/** 전체 백업 복원: 기존 프로젝트를 백업 내용으로 교체한다. */
export async function restoreWorkspaceBackup(backup: WorkspaceBackup): Promise<WorkspaceData> {
  const db = await getDB();
  await db.clear('projects');
  await db.clear('assets');
  await db.clear('backups');
  for (const project of backup.projects) await db.put('projects', project);
  for (const asset of backup.assets) await db.put('assets', asset);
  await saveProfilesToKv(backup.profilesState);
  await savePresetsToKv(backup.presets);
  await saveMappingPresetsToKv(backup.mappingPresets);
  await savePrintHistoryToKv(backup.printHistory);
  await setActiveProjectId(null);
  return loadWorkspace();
}

/** 테스트용: DB를 비우고 연결을 닫는다. */
export async function resetWorkspaceForTests(): Promise<void> {
  await closeDB();
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase('formtec-labelprint');
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => resolve();
  });
}

export type { BackupRecord };
export { STORAGE_KEYS };
