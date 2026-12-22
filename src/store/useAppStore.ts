import { create } from 'zustand';
import { applyBatchFill, type BatchFillResult } from '../lib/batch';
import { createAssetRecordFromFile, validateImageFile } from '../lib/assets';
import { MAX_OFFSET_MM, MAX_PAGES, clampOffsetMm } from '../lib/geometry';
import { createId } from '../lib/ids';
import { createMappingPreset } from '../lib/mappingPresets';
import { getProjectPreset, presetTitle, slotCount } from '../lib/presets';
import {
  appendSheetFromLabel,
  applyLabelToAll,
  applyTemplate,
  clearSlot,
  cloneSheet,
  createProjectFromTemplate,
  createSheetFromLabel,
  fillEmptySlots,
} from '../lib/projectOps';
import { decodeProfileShareCode, parseProfilesImportJson } from '../lib/profileShare';
import {
  buildExportPayload,
  createDefaultProfile,
  downloadTextFile,
  exportFilename,
  parseImportedProjectJson,
  parseProject,
} from '../lib/storage';
import {
  createUserTemplate,
  cloneLabel,
  hasPrintableContent,
} from '../lib/templates';
import { decodeTemplateShareCode, parseSharedTemplateJson } from '../lib/templateShare';
import {
  addBackup,
  buildWorkspaceBackup,
  deleteProjectRecord,
  duplicateProjectRecord,
  getBackup,
  getProjectRecord,
  listProjectSummaries,
  loadWorkspace,
  parseWorkspaceBackup,
  putAssetRecord,
  putProjectRecord,
  restoreWorkspaceBackup,
  saveMappingPresetsToKv,
  savePresetsToKv,
  savePrintHistoryToKv,
  saveProfilesToKv,
  saveUiPrefsToKv,
  setActiveProjectId,
  summarizeProject,
  type ProjectSummary,
  type WorkspaceData,
} from '../lib/workspace';
import type {
  AssetRecord,
  BatchStart,
  ColumnMapping,
  LabelData,
  MappingField,
  MappingPreset,
  OffsetMm,
  PrinterProfile,
  PrintHistoryEntry,
  PrintJob,
  ProfileState,
  Project,
  SaveStatus,
  SheetPreset,
  TemplateDef,
  UiPrefs,
  UserTemplate,
} from '../lib/types';

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'default' | 'success' | 'error';
}

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'default' | 'danger';
  onConfirm: () => void;
}

export type ModalState =
  | { type: 'template' }
  | { type: 'batch' }
  | { type: 'print' }
  | { type: 'calibration' }
  | { type: 'guide' }
  | { type: 'updates' }
  | { type: 'history' }
  | { type: 'project' }
  | { type: 'zoom' }
  | ({ type: 'confirm' } & ConfirmRequest);

export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface CommitOptions {
  group?: string;
}

interface PwaState {
  updateReady: boolean;
  offlineReady: boolean;
  isOnline: boolean;
  installPrompt: InstallPromptEvent | null;
  updateFn: ((reloadPage?: boolean) => Promise<void>) | null;
}

export interface AppState {
  hydrated: boolean;
  projects: ProjectSummary[];
  project: Project | null;
  screen: 'start' | 'editor';
  currentPageIndex: number;
  selectedSlotIndex: number;
  past: Project[];
  future: Project[];
  lastGroup: string | null;
  lastGroupTime: number;
  saveStatus: SaveStatus;
  assets: Record<string, AssetRecord>;
  profilesState: ProfileState;
  presets: UserTemplate[];
  mappingPresets: MappingPreset[];
  printHistory: PrintHistoryEntry[];
  uiPrefs: UiPrefs;
  copiedLabel: LabelData | null;
  toast: ToastMessage | null;
  modal: ModalState | null;
  printJob: PrintJob | null;
  pwa: PwaState;

  hydrateWorkspace: (data: WorkspaceData) => void;

  // 프로젝트
  startNewProject: (template: TemplateDef, preset: SheetPreset, name?: string) => Promise<string>;
  openProject: (projectId: string) => Promise<boolean>;
  goToStart: () => void;
  saveActiveProject: () => Promise<void>;
  refreshSummaries: () => Promise<void>;
  renameProjectById: (projectId: string, name: string) => Promise<void>;
  duplicateProject: (projectId: string) => Promise<void>;
  deleteProject: (projectId: string) => Promise<void>;
  createBackupNow: (reason?: string) => Promise<void>;
  restoreBackup: (backupId: string) => Promise<void>;
  exportActiveProject: () => void;
  importProjectFromText: (text: string) => { ok: true; projectId: string } | { ok: false; error: string };
  exportWorkspaceBackup: () => Promise<void>;
  importWorkspaceBackup: (text: string) => Promise<{ ok: true } | { ok: false; error: string }>;

  // 선택·시트
  selectSlot: (slotIndex: number) => void;
  setCurrentPage: (pageIndex: number) => void;
  addPage: () => void;
  deletePage: (pageIndex: number) => void;
  duplicatePage: (pageIndex: number) => void;
  movePage: (pageIndex: number, dir: -1 | 1) => void;

  // 편집
  updateLabel: (updater: (label: LabelData) => LabelData, options?: CommitOptions) => void;
  commitProject: (recipe: (project: Project) => void, options?: CommitOptions) => void;
  undo: () => void;
  redo: () => void;
  markSaved: (status: SaveStatus) => void;
  setUiPrefs: (patch: Partial<UiPrefs>) => void;

  // 빠른 입력
  applyTemplateToCurrent: (template: TemplateDef, target: 'slot' | 'page') => void;
  duplicateToEmptySlots: () => void;
  applyCurrentLabelToAll: () => void;
  clearCurrentLabel: () => void;
  copyCurrentLabel: () => void;
  pasteLabelToCurrent: () => void;

  // 일괄 입력·매핑 프리셋
  applyBatch: (
    rows: string[][],
    mappings: ColumnMapping[],
    start: BatchStart,
  ) => { ok: true; result: BatchFillResult } | { ok: false; error: string };
  saveMappingPreset: (
    name: string,
    fields: MappingField[],
    mappings: ColumnMapping[],
    headerValues: string[] | null,
  ) => MappingPreset | null;
  deleteMappingPreset: (presetId: string) => void;

  // 템플릿·자산
  saveCurrentAsPreset: (name: string) => boolean;
  deletePreset: (presetId: string) => void;
  importSharedTemplate: (code: string, mode?: 'code' | 'json') => { ok: true; name: string } | { ok: false; error: string };
  uploadAssetFromFile: (file: File) => Promise<{ ok: true; asset: AssetRecord } | { ok: false; error: string }>;

  // 프린터 프로필
  setActiveProfile: (profileId: string) => void;
  addProfile: (name: string, extra?: { model?: string; note?: string }) => string | null;
  updateProfile: (
    profileId: string,
    patch: Partial<Pick<PrinterProfile, 'name' | 'model' | 'note' | 'offsetXmm' | 'offsetYmm' | 'calibratedAt' | 'lastTestAt'>>,
  ) => void;
  nudgeProfile: (profileId: string, dx: number, dy: number) => void;
  deleteProfile: (profileId: string) => void;
  importProfileShareCode: (code: string) => { ok: true; name: string } | { ok: false; error: string };
  importProfilesJson: (text: string) => { ok: true; count: number } | { ok: false; error: string };

  // 인쇄·이력
  startPrint: (pageIndices: number[]) => void;
  startTestPrint: () => void;
  finishPrintJob: () => void;
  reprintFromHistory: (entryId: string) => Promise<void>;

  // UI·PWA
  openModal: (modal: ModalState) => void;
  closeModal: () => void;
  showToast: (message: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  setPwaUpdateReady: (ready: boolean) => void;
  setPwaOfflineReady: (ready: boolean) => void;
  setOnlineStatus: (online: boolean) => void;
  setInstallPrompt: (event: InstallPromptEvent | null) => void;
  setSwUpdateFn: (fn: ((reloadPage?: boolean) => Promise<void>) | null) => void;
  applyPwaUpdate: () => void;
  promptInstall: () => Promise<void>;
}

const HISTORY_LIMIT = 60;
const GROUP_WINDOW_MS = 900;
const AUTOSAVE_BACKUP_INTERVAL_MS = 5 * 60 * 1000;

let lastBackupAt = 0;

function uniqueName(name: string, existing: string[]): string {
  if (!existing.includes(name)) return name;
  let n = 2;
  while (existing.includes(`${name} (${n})`)) n += 1;
  return `${name} (${n})`.slice(0, 50);
}

function profileWithUniqueName(name: string, profiles: PrinterProfile[]): string {
  return uniqueName(name, profiles.map((profile) => profile.name));
}

export const useAppStore = create<AppState>((set, get) => ({
  hydrated: false,
  projects: [],
  project: null,
  screen: 'start',
  currentPageIndex: 0,
  selectedSlotIndex: 0,
  past: [],
  future: [],
  lastGroup: null,
  lastGroupTime: 0,
  saveStatus: 'saved',
  assets: {},
  profilesState: { profiles: [createDefaultProfile()], activeProfileId: 'profile_default' },
  presets: [],
  mappingPresets: [],
  printHistory: [],
  uiPrefs: { onboardingDismissed: false },
  copiedLabel: null,
  toast: null,
  modal: null,
  printJob: null,
  pwa: {
    updateReady: false,
    offlineReady: false,
    isOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
    installPrompt: null,
    updateFn: null,
  },

  hydrateWorkspace: (data) => {
    set({
      hydrated: true,
      projects: data.summaries,
      project: null,
      screen: 'start',
      currentPageIndex: 0,
      selectedSlotIndex: 0,
      past: [],
      future: [],
      assets: data.assets,
      profilesState: data.settings.profilesState,
      presets: data.settings.presets,
      mappingPresets: data.settings.mappingPresets,
      printHistory: data.settings.printHistory,
      uiPrefs: data.settings.uiPrefs,
      saveStatus: 'saved',
      modal: null,
    });
  },

  startNewProject: async (template, preset, name) => {
    const project = createProjectFromTemplate(template, { preset, name });
    await putProjectRecord(project);
    await setActiveProjectId(project.id);
    lastBackupAt = Date.now();
    set((state) => ({
      project,
      projects: [summarizeProject(project), ...state.projects.filter((item) => item.id !== project.id)],
      screen: 'editor',
      currentPageIndex: 0,
      selectedSlotIndex: 0,
      past: [],
      future: [],
      lastGroup: null,
      lastGroupTime: 0,
      saveStatus: 'saved',
      modal: null,
    }));
    return project.id;
  },

  openProject: async (projectId) => {
    const project = await getProjectRecord(projectId);
    if (!project) {
      get().showToast('작업을 불러오지 못했습니다.', 'error');
      return false;
    }
    await setActiveProjectId(project.id);
    lastBackupAt = Date.now();
    set({
      project,
      screen: 'editor',
      currentPageIndex: 0,
      selectedSlotIndex: 0,
      past: [],
      future: [],
      lastGroup: null,
      lastGroupTime: 0,
      saveStatus: 'saved',
      modal: null,
    });
    return true;
  },

  goToStart: () => {
    set({ screen: 'start', modal: null });
    void setActiveProjectId(get().project?.id ?? null);
    void get().refreshSummaries();
  },

  saveActiveProject: async () => {
    const project = get().project;
    if (!project) return;
    try {
      await putProjectRecord(project);
      const summary = summarizeProject(project);
      set((state) => ({
        projects: [summary, ...state.projects.filter((item) => item.id !== project.id)],
        saveStatus: 'saved',
      }));
      const now = Date.now();
      if (now - lastBackupAt > AUTOSAVE_BACKUP_INTERVAL_MS) {
        lastBackupAt = now;
        await addBackup(project, '자동 백업');
      }
    } catch {
      set({ saveStatus: 'error' });
    }
  },

  refreshSummaries: async () => {
    try {
      set({ projects: await listProjectSummaries() });
    } catch {
      // 무시: 목록 갱신 실패는 다음 저장 때 다시 시도한다.
    }
  },

  renameProjectById: async (projectId, name) => {
    const trimmed = name.trim().slice(0, 80);
    if (!trimmed) {
      get().showToast('프로젝트 이름을 입력해 주세요.', 'error');
      return;
    }
    const now = new Date().toISOString();
    const active = get().project;
    if (active && active.id === projectId) {
      const next = { ...active, name: trimmed, updatedAt: now };
      set({ project: next, saveStatus: 'saving' });
      await putProjectRecord(next);
      set((state) => ({
        projects: [summarizeProject(next), ...state.projects.filter((item) => item.id !== projectId)],
        saveStatus: 'saved',
      }));
    } else {
      const record = await getProjectRecord(projectId);
      if (!record) return;
      record.name = trimmed;
      record.updatedAt = now;
      await putProjectRecord(record);
    }
    await get().refreshSummaries();
    get().showToast('프로젝트 이름을 바꿨습니다.', 'success');
  },

  duplicateProject: async (projectId) => {
    const copy = await duplicateProjectRecord(projectId);
    if (!copy) {
      get().showToast('복제할 작업을 찾지 못했습니다.', 'error');
      return;
    }
    await get().refreshSummaries();
    get().showToast(`'${copy.name}' 작업을 만들었습니다.`, 'success');
  },

  deleteProject: async (projectId) => {
    await deleteProjectRecord(projectId);
    const active = get().project;
    if (active && active.id === projectId) {
      set({ project: null, screen: 'start', past: [], future: [] });
    }
    await get().refreshSummaries();
    get().showToast('프로젝트를 삭제했습니다.', 'success');
  },

  createBackupNow: async (reason = '수동 백업') => {
    const project = get().project;
    if (!project) return;
    await addBackup(project, reason);
    get().showToast('현재 상태를 백업했습니다.', 'success');
  },

  restoreBackup: async (backupId) => {
    const backup = await getBackup(backupId);
    if (!backup) {
      get().showToast('백업을 찾지 못했습니다.', 'error');
      return;
    }
    try {
      const restored = parseProject(backup.project);
      const current = get().project;
      set({
        project: restored,
        screen: 'editor',
        currentPageIndex: Math.min(get().currentPageIndex, restored.pages.length - 1),
        selectedSlotIndex: 0,
        past: current ? [...get().past, current].slice(-HISTORY_LIMIT) : [],
        future: [],
        lastGroup: null,
        lastGroupTime: 0,
        saveStatus: 'saving',
        modal: null,
      });
      get().showToast('백업에서 복원했습니다. 실행 취소로 되돌릴 수 있습니다.', 'success');
    } catch {
      get().showToast('백업 데이터를 읽지 못했습니다.', 'error');
    }
  },

  exportActiveProject: () => {
    const { project, assets, showToast } = get();
    if (!project) return;
    downloadTextFile(exportFilename(), buildExportPayload(project, assets), 'application/json');
    showToast('작업 파일을 내보냈습니다.', 'success');
  },

  importProjectFromText: (text) => {
    try {
      const { project: imported, assets: importedAssets } = parseImportedProjectJson(text);
      const existing = get().projects;
      const projectId = existing.some((item) => item.id === imported.id) ? createId('prj') : imported.id;
      const name = uniqueName(imported.name, existing.map((item) => item.name));
      const project: Project = { ...imported, id: projectId, name, updatedAt: new Date().toISOString() };
      for (const asset of importedAssets) {
        void putAssetRecord(asset);
      }
      set((state) => {
        const assets = { ...state.assets };
        for (const asset of importedAssets) assets[asset.id] = asset;
        return {
          assets,
          project,
          projects: [summarizeProject(project), ...state.projects.filter((item) => item.id !== project.id)],
          screen: 'editor',
          currentPageIndex: 0,
          selectedSlotIndex: 0,
          past: [],
          future: [],
          lastGroup: null,
          lastGroupTime: 0,
          saveStatus: 'saving',
          modal: null,
        };
      });
      void putProjectRecord(project);
      void setActiveProjectId(project.id);
      get().showToast('작업 파일을 새 프로젝트로 불러왔습니다.', 'success');
      return { ok: true, projectId };
    } catch (error) {
      const message = error instanceof Error ? error.message : '작업 파일을 불러오지 못했습니다.';
      get().showToast(message, 'error');
      return { ok: false, error: message };
    }
  },

  exportWorkspaceBackup: async () => {
    try {
      const state = get();
      const allProjects = await listProjectSummaries();
      const loaded: Project[] = [];
      for (const summary of allProjects) {
        const record = await getProjectRecord(summary.id);
        if (record) loaded.push(record);
      }
      const active = state.project;
      if (active) {
        const index = loaded.findIndex((item) => item.id === active.id);
        if (index >= 0) loaded[index] = active;
        else loaded.push(active);
      }
      const content = buildWorkspaceBackup({
        projects: loaded,
        assets: state.assets,
        profilesState: state.profilesState,
        presets: state.presets,
        mappingPresets: state.mappingPresets,
        printHistory: state.printHistory,
      });
      downloadTextFile('formtec-labelprint-workspace.json', content, 'application/json');
      state.showToast('전체 백업 파일을 내보냈습니다.', 'success');
    } catch {
      get().showToast('전체 백업을 만들지 못했습니다.', 'error');
    }
  },

  importWorkspaceBackup: async (text) => {
    try {
      const backup = parseWorkspaceBackup(text);
      const data = await restoreWorkspaceBackup(backup);
      get().hydrateWorkspace(data);
      get().showToast(`전체 백업을 복원했습니다. 프로젝트 ${backup.projects.length}개`, 'success');
      return { ok: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : '전체 백업을 복원하지 못했습니다.';
      get().showToast(message, 'error');
      return { ok: false, error: message };
    }
  },

  selectSlot: (slotIndex) => {
    const project = get().project;
    if (!project) return;
    const count = slotCount(getProjectPreset(project));
    if (slotIndex < 0 || slotIndex >= count) return;
    set({ selectedSlotIndex: slotIndex });
  },

  setCurrentPage: (pageIndex) => {
    const { project } = get();
    if (!project || pageIndex < 0 || pageIndex >= project.pages.length) return;
    set({ currentPageIndex: pageIndex });
  },

  addPage: () => {
    const { project, currentPageIndex, selectedSlotIndex, showToast } = get();
    if (!project) return;
    if (project.pages.length >= MAX_PAGES) {
      showToast(`시트는 최대 ${MAX_PAGES}장까지 만들 수 있습니다.`, 'error');
      return;
    }
    const source = project.pages[currentPageIndex]?.slots[selectedSlotIndex];
    if (!source) return;
    const newPageIndex = project.pages.length;
    get().commitProject((draft) => {
      appendSheetFromLabel(draft, source);
    });
    set({ currentPageIndex: newPageIndex, selectedSlotIndex: 0 });
    showToast('새 시트를 추가했습니다.', 'success');
  },

  deletePage: (pageIndex) => {
    const { project, currentPageIndex, selectedSlotIndex, showToast } = get();
    if (!project || !project.pages[pageIndex]) return;
    if (project.pages.length === 1) {
      const source = project.pages[0].slots[selectedSlotIndex] ?? project.pages[0].slots[0];
      const preset = getProjectPreset(project);
      get().commitProject((draft) => {
        draft.pages[0] = createSheetFromLabel(source, preset);
      });
      set({ selectedSlotIndex: 0 });
      showToast('시트를 비웠습니다.', 'success');
      return;
    }
    get().commitProject((draft) => {
      draft.pages.splice(pageIndex, 1);
    });
    const nextLength = project.pages.length - 1;
    set({ currentPageIndex: Math.min(currentPageIndex, nextLength - 1) });
    showToast('시트를 삭제했습니다. 실행 취소로 되돌릴 수 있습니다.', 'success');
  },

  duplicatePage: (pageIndex) => {
    const { project, showToast } = get();
    if (!project || !project.pages[pageIndex]) return;
    if (project.pages.length >= MAX_PAGES) {
      showToast(`시트는 최대 ${MAX_PAGES}장까지 만들 수 있습니다.`, 'error');
      return;
    }
    get().commitProject((draft) => {
      draft.pages.splice(pageIndex + 1, 0, cloneSheet(draft.pages[pageIndex]));
    });
    set({ currentPageIndex: pageIndex + 1, selectedSlotIndex: 0 });
    showToast(`시트 ${pageIndex + 1}을(를) 복제했습니다.`, 'success');
  },

  movePage: (pageIndex, dir) => {
    const { project, currentPageIndex, showToast } = get();
    if (!project) return;
    const target = pageIndex + dir;
    if (target < 0 || target >= project.pages.length) return;
    get().commitProject((draft) => {
      const [page] = draft.pages.splice(pageIndex, 1);
      draft.pages.splice(target, 0, page);
    });
    let nextCurrent = currentPageIndex;
    if (currentPageIndex === pageIndex) nextCurrent = target;
    else if (currentPageIndex === target) nextCurrent = pageIndex;
    set({ currentPageIndex: nextCurrent });
    showToast('시트 순서를 옮겼습니다.', 'success');
  },

  commitProject: (recipe, options = {}) => {
    const state = get();
    const current = state.project;
    if (!current) return;
    const next = structuredClone(current);
    recipe(next);
    next.updatedAt = new Date().toISOString();
    const now = Date.now();
    const canGroup =
      Boolean(options.group) &&
      state.lastGroup === options.group &&
      now - state.lastGroupTime < GROUP_WINDOW_MS;
    const past = canGroup ? state.past : [...state.past, current].slice(-HISTORY_LIMIT);
    set({
      project: next,
      past,
      future: [],
      lastGroup: options.group ?? null,
      lastGroupTime: now,
      saveStatus: 'saving',
    });
  },

  updateLabel: (updater, options = {}) => {
    const { project, currentPageIndex, selectedSlotIndex } = get();
    if (!project) return;
    get().commitProject((draft) => {
      const page = draft.pages[currentPageIndex];
      if (!page) return;
      const label = page.slots[selectedSlotIndex];
      if (!label) return;
      page.slots[selectedSlotIndex] = updater(label);
    }, options);
  },

  undo: () => {
    const { project, past, future } = get();
    if (!project || past.length === 0) return;
    const previous = past[past.length - 1];
    set({
      project: previous,
      past: past.slice(0, -1),
      future: [project, ...future].slice(0, HISTORY_LIMIT),
      lastGroup: null,
      lastGroupTime: 0,
      saveStatus: 'saving',
      currentPageIndex: Math.min(get().currentPageIndex, previous.pages.length - 1),
    });
  },

  redo: () => {
    const { project, past, future } = get();
    if (!project || future.length === 0) return;
    const next = future[0];
    set({
      project: next,
      past: [...past, project].slice(-HISTORY_LIMIT),
      future: future.slice(1),
      lastGroup: null,
      lastGroupTime: 0,
      saveStatus: 'saving',
      currentPageIndex: Math.min(get().currentPageIndex, next.pages.length - 1),
    });
  },

  markSaved: (status) => set({ saveStatus: status }),

  setUiPrefs: (patch) => {
    const next = { ...get().uiPrefs, ...patch };
    set({ uiPrefs: next });
    void saveUiPrefsToKv(next);
  },

  applyTemplateToCurrent: (template, target) => {
    const { project, currentPageIndex, selectedSlotIndex, showToast } = get();
    if (!project) return;
    if (target === 'page') void addBackup(project, '템플릿 일괄 적용 전');
    get().commitProject((draft) => {
      applyTemplate(draft, currentPageIndex, selectedSlotIndex, template, target);
    });
    showToast(
      target === 'page'
        ? `현재 시트 전체에 '${template.name}' 템플릿을 적용했습니다.`
        : `선택한 라벨에 '${template.name}' 템플릿을 적용했습니다.`,
      'success',
    );
  },

  duplicateToEmptySlots: () => {
    const { project, currentPageIndex, selectedSlotIndex, showToast } = get();
    const page = project?.pages[currentPageIndex];
    const source = page?.slots[selectedSlotIndex];
    if (!page || !source) return;
    if (!hasPrintableContent(source)) {
      showToast('먼저 이 라벨에 내용을 입력해 주세요.', 'error');
      return;
    }
    const emptyCount = page.slots.filter((label) => !hasPrintableContent(label)).length;
    if (emptyCount === 0) {
      showToast('현재 시트에 빈 라벨이 없습니다.', 'error');
      return;
    }
    let filled = 0;
    get().commitProject((draft) => {
      filled = fillEmptySlots(draft.pages[currentPageIndex], selectedSlotIndex);
    });
    showToast(`빈 라벨 ${filled}칸에 복제했습니다.`, 'success');
  },

  applyCurrentLabelToAll: () => {
    const { project, currentPageIndex, selectedSlotIndex, showToast } = get();
    const page = project?.pages[currentPageIndex];
    if (!page) return;
    get().commitProject((draft) => {
      applyLabelToAll(draft.pages[currentPageIndex], selectedSlotIndex);
    });
    showToast('현재 시트의 모든 칸에 적용했습니다.', 'success');
  },

  clearCurrentLabel: () => {
    const { project, currentPageIndex, selectedSlotIndex, showToast } = get();
    const page = project?.pages[currentPageIndex];
    if (!page) return;
    get().commitProject((draft) => {
      clearSlot(draft.pages[currentPageIndex], selectedSlotIndex);
    });
    showToast('라벨 내용을 비웠습니다.', 'success');
  },

  copyCurrentLabel: () => {
    const { project, currentPageIndex, selectedSlotIndex, showToast } = get();
    const label = project?.pages[currentPageIndex]?.slots[selectedSlotIndex];
    if (!label) return;
    set({ copiedLabel: cloneLabel(label, { clearValues: false }) });
    showToast('라벨을 복사했습니다. 다른 시트에서 붙여넣을 수 있습니다.', 'success');
  },

  pasteLabelToCurrent: () => {
    const { copiedLabel, showToast } = get();
    if (!copiedLabel) {
      showToast('복사한 라벨이 없습니다. 먼저 라벨을 복사해 주세요.', 'error');
      return;
    }
    get().updateLabel(() => cloneLabel(copiedLabel, { clearValues: false }));
    showToast('복사한 라벨을 붙여넣었습니다.', 'success');
  },

  applyBatch: (rows, mappings, start) => {
    const { project, currentPageIndex, selectedSlotIndex } = get();
    const source = project?.pages[currentPageIndex]?.slots[selectedSlotIndex];
    if (!project || !source) return { ok: false, error: '현재 라벨을 찾을 수 없습니다.' };
    try {
      const result = applyBatchFill(project, currentPageIndex, source, rows, mappings, start);
      void addBackup(project, '일괄 입력 전');
      set({
        project: { ...result.project, updatedAt: new Date().toISOString() },
        past: [...get().past, project].slice(-HISTORY_LIMIT),
        future: [],
        lastGroup: null,
        lastGroupTime: 0,
        saveStatus: 'saving',
        currentPageIndex: result.firstPageIndex,
        selectedSlotIndex: result.firstSlotIndex,
      });
      return { ok: true, result };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : '일괄 입력에 실패했습니다.' };
    }
  },

  saveMappingPreset: (name, fields, mappings, headerValues) => {
    const trimmed = name.trim();
    if (!trimmed) {
      get().showToast('매핑 프리셋 이름을 입력해 주세요.', 'error');
      return null;
    }
    const created = createMappingPreset(trimmed, fields, mappings, headerValues);
    if (created.assignments.length === 0) {
      get().showToast('연결된 열이 없어 저장할 수 없습니다.', 'error');
      return null;
    }
    const existing = get().mappingPresets;
    const duplicateIndex = existing.findIndex(
      (preset) => preset.name === created.name && preset.fieldSignature === created.fieldSignature,
    );
    let next: MappingPreset[];
    if (duplicateIndex >= 0) {
      next = existing.map((preset, index) =>
        index === duplicateIndex ? { ...created, id: preset.id } : preset,
      );
    } else {
      next = [created, ...existing].slice(0, 50);
    }
    set({ mappingPresets: next });
    void saveMappingPresetsToKv(next);
    get().showToast('매핑 프리셋을 저장했습니다.', 'success');
    return next.find((preset) => preset.name === created.name && preset.fieldSignature === created.fieldSignature) ?? created;
  },

  deleteMappingPreset: (presetId) => {
    const next = get().mappingPresets.filter((preset) => preset.id !== presetId);
    set({ mappingPresets: next });
    void saveMappingPresetsToKv(next);
    get().showToast('매핑 프리셋을 삭제했습니다.', 'success');
  },

  saveCurrentAsPreset: (name) => {
    const { project, currentPageIndex, selectedSlotIndex, presets, showToast } = get();
    const label = project?.pages[currentPageIndex]?.slots[selectedSlotIndex];
    const trimmed = name.trim();
    if (!label) return false;
    if (!trimmed) {
      showToast('템플릿 이름을 입력해 주세요.', 'error');
      return false;
    }
    const created = createUserTemplate(label, trimmed.slice(0, 40));
    const existingIndex = presets.findIndex((preset) => preset.name === created.name);
    let next: UserTemplate[];
    if (existingIndex >= 0) {
      next = presets.map((preset, index) =>
        index === existingIndex
          ? { ...created, id: preset.id, label: { ...created.label, templateId: `user_${preset.id}` } }
          : preset,
      );
    } else {
      if (presets.length >= 50) {
        showToast('사용자 템플릿은 최대 50개까지 저장할 수 있습니다.', 'error');
        return false;
      }
      next = [created, ...presets];
    }
    set({ presets: next });
    void savePresetsToKv(next);
    showToast(existingIndex >= 0 ? '기존 템플릿을 새 내용으로 바꿨습니다.' : '내 템플릿으로 저장했습니다.', 'success');
    return true;
  },

  deletePreset: (presetId) => {
    const next = get().presets.filter((preset) => preset.id !== presetId);
    set({ presets: next });
    void savePresetsToKv(next);
    get().showToast('사용자 템플릿을 삭제했습니다.', 'success');
  },

  importSharedTemplate: (input, mode = 'code') => {
    const result = mode === 'json' ? parseSharedTemplateJson(input) : decodeTemplateShareCode(input);
    if (!result.ok) {
      get().showToast(result.error, 'error');
      return result;
    }
    const state = get();
    const assets = { ...state.assets };
    for (const asset of result.assets) {
      assets[asset.id] = asset;
      void putAssetRecord(asset);
    }
    const name = uniqueName(result.template.name, state.presets.map((preset) => preset.name));
    const template: UserTemplate = {
      ...result.template,
      name,
      label: { ...result.template.label, templateName: name },
    };
    const presets = [template, ...state.presets].slice(0, 50);
    set({ assets, presets });
    void savePresetsToKv(presets);
    get().showToast(`'${name}' 템플릿을 가져왔습니다.`, 'success');
    return { ok: true, name };
  },

  uploadAssetFromFile: async (file) => {
    const error = validateImageFile(file);
    if (error) {
      get().showToast(error, 'error');
      return { ok: false, error };
    }
    try {
      const asset = await createAssetRecordFromFile(file);
      await putAssetRecord(asset);
      set((state) => ({ assets: { ...state.assets, [asset.id]: asset } }));
      return { ok: true, asset };
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : '이미지를 불러오지 못했습니다.';
      get().showToast(message, 'error');
      return { ok: false, error: message };
    }
  },

  setActiveProfile: (profileId) => {
    const state = get().profilesState;
    if (!state.profiles.some((profile) => profile.id === profileId)) return;
    const next = { ...state, activeProfileId: profileId };
    set({ profilesState: next });
    void saveProfilesToKv(next);
  },

  addProfile: (name, extra = {}) => {
    const state = get().profilesState;
    const trimmed = name.trim();
    if (!trimmed) {
      get().showToast('프린터 이름을 입력해 주세요.', 'error');
      return null;
    }
    if (state.profiles.length >= 30) {
      get().showToast('프린터 프로필은 최대 30개까지 만들 수 있습니다.', 'error');
      return null;
    }
    const profile: PrinterProfile = {
      id: createId('profile'),
      name: trimmed.slice(0, 40),
      offsetXmm: 0,
      offsetYmm: 0,
    };
    if (extra.model?.trim()) profile.model = extra.model.trim().slice(0, 60);
    if (extra.note?.trim()) profile.note = extra.note.trim().slice(0, 200);
    const next: ProfileState = {
      profiles: [...state.profiles, profile],
      activeProfileId: profile.id,
    };
    set({ profilesState: next });
    void saveProfilesToKv(next);
    get().showToast(`'${profile.name}' 프로필을 추가했습니다.`, 'success');
    return profile.id;
  },

  updateProfile: (profileId, patch) => {
    const state = get().profilesState;
    const profiles = state.profiles.map((profile) => {
      if (profile.id !== profileId) return profile;
      const next = { ...profile };
      if (patch.name !== undefined) {
        const trimmed = patch.name.trim().slice(0, 40);
        if (trimmed) next.name = trimmed;
      }
      if (patch.model !== undefined) next.model = patch.model.trim().slice(0, 60) || undefined;
      if (patch.note !== undefined) next.note = patch.note.trim().slice(0, 200) || undefined;
      if (patch.offsetXmm !== undefined) next.offsetXmm = clampOffsetMm(patch.offsetXmm);
      if (patch.offsetYmm !== undefined) next.offsetYmm = clampOffsetMm(patch.offsetYmm);
      if (patch.calibratedAt !== undefined) next.calibratedAt = patch.calibratedAt || undefined;
      if (patch.lastTestAt !== undefined) next.lastTestAt = patch.lastTestAt || undefined;
      return next;
    });
    const next: ProfileState = { ...state, profiles };
    set({ profilesState: next });
    void saveProfilesToKv(next);
  },

  nudgeProfile: (profileId, dx, dy) => {
    const current = get().profilesState.profiles.find((item) => item.id === profileId);
    if (!current) return;
    get().updateProfile(profileId, {
      offsetXmm: Math.min(MAX_OFFSET_MM, Math.max(-MAX_OFFSET_MM, current.offsetXmm + dx)),
      offsetYmm: Math.min(MAX_OFFSET_MM, Math.max(-MAX_OFFSET_MM, current.offsetYmm + dy)),
    });
  },

  deleteProfile: (profileId) => {
    const state = get().profilesState;
    if (state.profiles.length <= 1) {
      get().showToast('프로필은 하나 이상 있어야 합니다.', 'error');
      return;
    }
    const profiles = state.profiles.filter((profile) => profile.id !== profileId);
    const activeProfileId = state.activeProfileId === profileId ? profiles[0].id : state.activeProfileId;
    const next: ProfileState = { profiles, activeProfileId };
    set({ profilesState: next });
    void saveProfilesToKv(next);
    get().showToast('프린터 프로필을 삭제했습니다.', 'success');
  },

  importProfileShareCode: (code) => {
    try {
      const shared = decodeProfileShareCode(code);
      const state = get().profilesState;
      if (state.profiles.length >= 30) {
        get().showToast('프린터 프로필은 최대 30개까지 저장할 수 있습니다.', 'error');
        return { ok: false, error: '프로필 최대 개수에 도달했습니다.' };
      }
      const profile: PrinterProfile = {
        id: createId('profile'),
        name: profileWithUniqueName(shared.name, state.profiles),
        offsetXmm: shared.offsetXmm,
        offsetYmm: shared.offsetYmm,
        ...(shared.model ? { model: shared.model } : {}),
        ...(shared.note ? { note: shared.note } : {}),
      };
      const next: ProfileState = {
        profiles: [...state.profiles, profile],
        activeProfileId: profile.id,
      };
      set({ profilesState: next });
      void saveProfilesToKv(next);
      get().showToast(`'${profile.name}' 프로필을 공유 코드로 추가했습니다.`, 'success');
      return { ok: true, name: profile.name };
    } catch (error) {
      const message = error instanceof Error ? error.message : '공유 코드를 가져오지 못했습니다.';
      get().showToast(message, 'error');
      return { ok: false, error: message };
    }
  },

  importProfilesJson: (text) => {
    try {
      const parsed = parseProfilesImportJson(text);
      const state = get().profilesState;
      const profiles = [...state.profiles];
      for (const incoming of parsed.profiles) {
        if (profiles.length >= 30) break;
        profiles.push({
          ...incoming,
          name: profileWithUniqueName(incoming.name, profiles),
        });
      }
      if (profiles.length === state.profiles.length) {
        get().showToast('추가할 수 있는 프로필이 없습니다.', 'error');
        return { ok: false, error: '추가할 프로필이 없습니다.' };
      }
      const next: ProfileState = { profiles, activeProfileId: profiles[profiles.length - 1].id };
      set({ profilesState: next });
      void saveProfilesToKv(next);
      const count = profiles.length - state.profiles.length;
      get().showToast(`프로필 ${count}개를 가져왔습니다.`, 'success');
      return { ok: true, count };
    } catch (error) {
      const message = error instanceof Error ? error.message : '프로필 JSON을 가져오지 못했습니다.';
      get().showToast(message, 'error');
      return { ok: false, error: message };
    }
  },

  startPrint: (pageIndices) => {
    const { project, profilesState, assets, showToast } = get();
    if (!project) return;
    const active = profilesState.profiles.find((profile) => profile.id === profilesState.activeProfileId);
    const preset = getProjectPreset(project);
    const valid = pageIndices.filter(
      (index) =>
        project.pages[index] &&
        project.pages[index].slots.some((label) => hasPrintableContent(label)),
    );
    if (valid.length === 0) {
      showToast('인쇄할 내용이 없습니다. 먼저 라벨에 내용을 입력해 주세요.', 'error');
      return;
    }
    const labelCount = valid.reduce(
      (total, index) => total + project.pages[index].slots.filter(hasPrintableContent).length,
      0,
    );
    void assets;
    set({
      printJob: {
        kind: 'labels',
        pageIndices: valid,
        offset: { x: active?.offsetXmm ?? 0, y: active?.offsetYmm ?? 0 },
        profileId: active?.id,
        profileName: active?.name ?? '기본 프린터',
        offsetXmm: active?.offsetXmm ?? 0,
        offsetYmm: active?.offsetYmm ?? 0,
        projectId: project.id,
        projectName: project.name,
        presetCode: preset.code,
        presetName: presetTitle(preset),
        labelCount,
      },
      modal: null,
    });
  },

  startTestPrint: () => {
    const { profilesState, project } = get();
    const active = profilesState.profiles.find((profile) => profile.id === profilesState.activeProfileId);
    const preset = project ? getProjectPreset(project) : getProjectPreset({ presetId: '3114' });
    set({
      printJob: {
        kind: 'test',
        offset: { x: active?.offsetXmm ?? 0, y: active?.offsetYmm ?? 0 },
        profileId: active?.id,
        profileName: active?.name ?? '기본 프린터',
        offsetXmm: active?.offsetXmm ?? 0,
        offsetYmm: active?.offsetYmm ?? 0,
        projectId: project?.id,
        projectName: project?.name,
        presetCode: preset.code,
        presetName: presetTitle(preset),
        labelCount: 0,
      },
    });
  },

  finishPrintJob: () => {
    const job = get().printJob;
    if (!job) return;
    const now = new Date().toISOString();
    const entry: PrintHistoryEntry = {
      id: createId('hist'),
      timestamp: now,
      projectId: job.projectId,
      projectName: job.projectName ?? '정렬 테스트',
      presetCode: job.presetCode,
      presetName: job.presetName,
      kind: job.kind,
      pageIndices: job.kind === 'labels' ? job.pageIndices : [],
      labelCount: job.labelCount,
      profileId: job.profileId,
      profileName: job.profileName,
      offsetXmm: job.offsetXmm,
      offsetYmm: job.offsetYmm,
    };
    const history = [entry, ...get().printHistory].slice(0, 30);
    set({ printHistory: history, printJob: null });
    void savePrintHistoryToKv(history);
    if (job.kind === 'test' && job.profileId) {
      get().updateProfile(job.profileId, { lastTestAt: now });
    }
  },

  reprintFromHistory: async (entryId) => {
    const entry = get().printHistory.find((item) => item.id === entryId);
    if (!entry) return;
    if (entry.kind === 'test' || !entry.projectId) {
      set({ modal: { type: 'calibration' } });
      return;
    }
    const active = get().project;
    let project = active && active.id === entry.projectId ? active : await getProjectRecord(entry.projectId);
    if (!project) {
      get().showToast('이 인쇄 이력의 프로젝트가 삭제되었습니다.', 'error');
      return;
    }
    await setActiveProjectId(project.id);
    set({
      project,
      screen: 'editor',
      currentPageIndex: 0,
      selectedSlotIndex: 0,
      past: [],
      future: [],
      lastGroup: null,
      lastGroupTime: 0,
      saveStatus: 'saved',
      modal: { type: 'print' },
    });
  },

  openModal: (modal) => set({ modal }),
  closeModal: () => set({ modal: null }),

  showToast: (message, tone = 'default') => {
    set({ toast: { id: createId('toast'), message, tone } });
  },

  dismissToast: (id) => {
    if (get().toast?.id === id) set({ toast: null });
  },

  setPwaUpdateReady: (ready) => set((state) => ({ pwa: { ...state.pwa, updateReady: ready } })),
  setPwaOfflineReady: (ready) => set((state) => ({ pwa: { ...state.pwa, offlineReady: ready } })),
  setOnlineStatus: (online) => set((state) => ({ pwa: { ...state.pwa, isOnline: online } })),
  setInstallPrompt: (event) => set((state) => ({ pwa: { ...state.pwa, installPrompt: event } })),
  setSwUpdateFn: (fn) => set((state) => ({ pwa: { ...state.pwa, updateFn: fn } })),
  applyPwaUpdate: () => {
    const fn = get().pwa.updateFn;
    const reload = () => window.location.reload();
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      reload();
      return;
    }
    void navigator.serviceWorker
      .getRegistration()
      .then((registration) => {
        if (registration?.waiting && fn) {
          void fn(true);
        } else {
          reload();
        }
      })
      .catch(reload);
  },
  promptInstall: async () => {
    const event = get().pwa.installPrompt;
    if (!event) return;
    await event.prompt();
    try {
      await event.userChoice;
    } catch {
      // 사용자 선택 대기 실패는 무시한다.
    }
    set((state) => ({ pwa: { ...state.pwa, installPrompt: null } }));
  },
}));

/** 현재 활성 프린터 프로필을 찾는다. 없으면 기본값을 반환한다. */
export function getActiveProfile(state: Pick<AppState, 'profilesState'>): PrinterProfile {
  return (
    state.profilesState.profiles.find((profile) => profile.id === state.profilesState.activeProfileId) ??
    state.profilesState.profiles[0] ??
    createDefaultProfile()
  );
}

/** 현재 활성 프로필의 인쇄 보정 오프셋을 반환한다. */
export function getActiveOffset(state: Pick<AppState, 'profilesState'>): OffsetMm {
  const profile = getActiveProfile(state);
  return { x: profile.offsetXmm, y: profile.offsetYmm };
}

export { loadWorkspace };
