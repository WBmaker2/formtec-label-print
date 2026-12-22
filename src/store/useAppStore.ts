import { create } from 'zustand';
import { applyBatchFill, type BatchFillResult } from '../lib/batch';
import { MAX_OFFSET_MM, MAX_PAGES, SLOT_COUNT, clampOffsetMm } from '../lib/geometry';
import { createId } from '../lib/ids';
import {
  appendSheetFromLabel,
  applyLabelToAll,
  applyTemplate,
  clearSlot,
  createProjectFromTemplate,
  createSheetFromLabel,
  fillEmptySlots,
} from '../lib/projectOps';
import {
  buildExportPayload,
  createDefaultProfile,
  downloadTextFile,
  exportFilename,
  loadPresets,
  loadProfiles,
  loadSavedProject,
  parseImportedProjectJson,
  savePresets,
  saveProfiles,
} from '../lib/storage';
import { createUserTemplate, hasPrintableContent } from '../lib/templates';
import type {
  BatchStart,
  ColumnMapping,
  LabelData,
  OffsetMm,
  PrinterProfile,
  PrintJob,
  ProfileState,
  Project,
  SaveStatus,
  TemplateDef,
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
  | ({ type: 'confirm' } & ConfirmRequest);

interface CommitOptions {
  group?: string;
}

export interface AppState {
  project: Project | null;
  screen: 'start' | 'editor';
  currentPageIndex: number;
  selectedSlotIndex: number;
  past: Project[];
  future: Project[];
  lastGroup: string | null;
  lastGroupTime: number;
  saveStatus: SaveStatus;
  profilesState: ProfileState;
  presets: UserTemplate[];
  toast: ToastMessage | null;
  modal: ModalState | null;
  printJob: PrintJob | null;

  // 화면 이동
  startNewProject: (template: TemplateDef) => void;
  continueProject: () => void;
  goToStart: () => void;

  // 선택·시트
  selectSlot: (slotIndex: number) => void;
  setCurrentPage: (pageIndex: number) => void;
  addPage: () => void;
  deletePage: (pageIndex: number) => void;

  // 편집
  updateLabel: (updater: (label: LabelData) => LabelData, options?: CommitOptions) => void;
  commitProject: (recipe: (project: Project) => void, options?: CommitOptions) => void;
  undo: () => void;
  redo: () => void;
  markSaved: (status: SaveStatus) => void;

  // 빠른 입력
  applyTemplateToCurrent: (template: TemplateDef, target: 'slot' | 'page') => void;
  duplicateToEmptySlots: () => void;
  applyCurrentLabelToAll: () => void;
  clearCurrentLabel: () => void;

  // 일괄 입력
  applyBatch: (
    rows: string[][],
    mappings: ColumnMapping[],
    start: BatchStart,
  ) => { ok: true; result: BatchFillResult } | { ok: false; error: string };

  // 템플릿·프로젝트 파일
  saveCurrentAsPreset: (name: string) => boolean;
  deletePreset: (presetId: string) => void;
  exportProject: () => void;
  importProjectFromText: (text: string) => { ok: true } | { ok: false; error: string };

  // 프린터 프로필
  setActiveProfile: (profileId: string) => void;
  addProfile: (name: string) => void;
  updateProfile: (profileId: string, patch: Partial<Pick<PrinterProfile, 'name' | 'offsetXmm' | 'offsetYmm'>>) => void;
  nudgeProfile: (profileId: string, dx: number, dy: number) => void;
  deleteProfile: (profileId: string) => void;

  // 인쇄
  startPrint: (pageIndices: number[]) => void;
  startTestPrint: () => void;
  finishPrintJob: () => void;

  // UI
  openModal: (modal: ModalState) => void;
  closeModal: () => void;
  showToast: (message: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
}

const HISTORY_LIMIT = 60;
const GROUP_WINDOW_MS = 900;

function persistProfiles(state: ProfileState): void {
  saveProfiles(state);
}

function nextProfileState(
  state: ProfileState,
  updater: (draft: ProfileState) => void,
): ProfileState {
  const draft: ProfileState = {
    profiles: state.profiles.map((profile) => ({ ...profile })),
    activeProfileId: state.activeProfileId,
  };
  updater(draft);
  return draft;
}

export const useAppStore = create<AppState>((set, get) => ({
  project: loadSavedProject(),
  screen: 'start',
  currentPageIndex: 0,
  selectedSlotIndex: 0,
  past: [],
  future: [],
  lastGroup: null,
  lastGroupTime: 0,
  saveStatus: 'saved',
  profilesState: loadProfiles(),
  presets: loadPresets(),
  toast: null,
  modal: null,
  printJob: null,

  startNewProject: (template) => {
    const project = createProjectFromTemplate(template);
    set({
      project,
      screen: 'editor',
      currentPageIndex: 0,
      selectedSlotIndex: 0,
      past: [],
      future: [],
      lastGroup: null,
      lastGroupTime: 0,
      saveStatus: 'saving',
      modal: null,
    });
  },

  continueProject: () => {
    const { project } = get();
    if (!project) return;
    set({ screen: 'editor', modal: null });
  },

  goToStart: () => {
    set({ screen: 'start', modal: null });
  },

  selectSlot: (slotIndex) => {
    if (slotIndex < 0 || slotIndex >= SLOT_COUNT) return;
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
      get().commitProject((draft) => {
        draft.pages[0] = createSheetFromLabel(source);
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

  applyTemplateToCurrent: (template, target) => {
    const { project, currentPageIndex, selectedSlotIndex, showToast } = get();
    if (!project) return;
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
    showToast('현재 시트의 8칸 모두에 적용했습니다.', 'success');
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

  applyBatch: (rows, mappings, start) => {
    const { project, currentPageIndex, selectedSlotIndex } = get();
    const source = project?.pages[currentPageIndex]?.slots[selectedSlotIndex];
    if (!project || !source) return { ok: false, error: '현재 라벨을 찾을 수 없습니다.' };
    try {
      const result = applyBatchFill(project, currentPageIndex, source, rows, mappings, start);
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
        index === existingIndex ? { ...created, id: preset.id, label: { ...created.label, templateId: `user_${preset.id}` } } : preset,
      );
    } else {
      if (presets.length >= 30) {
        showToast('사용자 템플릿은 최대 30개까지 저장할 수 있습니다.', 'error');
        return false;
      }
      next = [created, ...presets];
    }
    if (!savePresets(next)) {
      showToast('템플릿을 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.', 'error');
      return false;
    }
    set({ presets: next });
    showToast(existingIndex >= 0 ? '기존 템플릿을 새 내용으로 바꿨습니다.' : '내 템플릿으로 저장했습니다.', 'success');
    return true;
  },

  deletePreset: (presetId) => {
    const next = get().presets.filter((preset) => preset.id !== presetId);
    savePresets(next);
    set({ presets: next });
    get().showToast('사용자 템플릿을 삭제했습니다.', 'success');
  },

  exportProject: () => {
    const { project, showToast } = get();
    if (!project) return;
    downloadTextFile(exportFilename(), buildExportPayload(project), 'application/json');
    showToast('작업 파일을 내보냈습니다.', 'success');
  },

  importProjectFromText: (text) => {
    try {
      const imported = parseImportedProjectJson(text);
      const current = get().project;
      set({
        project: imported,
        screen: 'editor',
        currentPageIndex: 0,
        selectedSlotIndex: 0,
        past: current ? [...get().past, current].slice(-HISTORY_LIMIT) : [],
        future: [],
        lastGroup: null,
        lastGroupTime: 0,
        saveStatus: 'saving',
        modal: null,
      });
      get().showToast('작업 파일을 불러왔습니다.', 'success');
      return { ok: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : '작업 파일을 불러오지 못했습니다.';
      get().showToast(message, 'error');
      return { ok: false, error: message };
    }
  },

  setActiveProfile: (profileId) => {
    const state = get().profilesState;
    if (!state.profiles.some((profile) => profile.id === profileId)) return;
    const next = { ...state, activeProfileId: profileId };
    persistProfiles(next);
    set({ profilesState: next });
  },

  addProfile: (name) => {
    const state = get().profilesState;
    const trimmed = name.trim();
    if (!trimmed) {
      get().showToast('프린터 이름을 입력해 주세요.', 'error');
      return;
    }
    if (state.profiles.length >= 20) {
      get().showToast('프린터 프로필은 최대 20개까지 만들 수 있습니다.', 'error');
      return;
    }
    const profile: PrinterProfile = {
      id: createId('profile'),
      name: trimmed.slice(0, 40),
      offsetXmm: 0,
      offsetYmm: 0,
    };
    const next: ProfileState = {
      profiles: [...state.profiles, profile],
      activeProfileId: profile.id,
    };
    persistProfiles(next);
    set({ profilesState: next });
    get().showToast(`'${profile.name}' 프로필을 추가했습니다.`, 'success');
  },

  updateProfile: (profileId, patch) => {
    const state = get().profilesState;
    const next = nextProfileState(state, (draft) => {
      const profile = draft.profiles.find((item) => item.id === profileId);
      if (!profile) return;
      if (patch.name !== undefined) {
        const trimmed = patch.name.trim().slice(0, 40);
        if (trimmed) profile.name = trimmed;
      }
      if (patch.offsetXmm !== undefined) profile.offsetXmm = clampOffsetMm(patch.offsetXmm);
      if (patch.offsetYmm !== undefined) profile.offsetYmm = clampOffsetMm(patch.offsetYmm);
    });
    persistProfiles(next);
    set({ profilesState: next });
  },

  nudgeProfile: (profileId, dx, dy) => {
    const state = get().profilesState;
    const current = state.profiles.find((item) => item.id === profileId);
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
    const activeProfileId =
      state.activeProfileId === profileId ? profiles[0].id : state.activeProfileId;
    const next: ProfileState = { profiles, activeProfileId };
    persistProfiles(next);
    set({ profilesState: next });
    get().showToast('프린터 프로필을 삭제했습니다.', 'success');
  },

  startPrint: (pageIndices) => {
    const { project, profilesState, showToast } = get();
    if (!project) return;
    const active = profilesState.profiles.find((profile) => profile.id === profilesState.activeProfileId);
    const valid = pageIndices.filter((index) => project.pages[index] && project.pages[index].slots.some(hasPrintableContent));
    if (valid.length === 0) {
      showToast('인쇄할 내용이 없습니다. 먼저 라벨에 내용을 입력해 주세요.', 'error');
      return;
    }
    set({
      printJob: {
        kind: 'labels',
        pageIndices: valid,
        offset: { x: active?.offsetXmm ?? 0, y: active?.offsetYmm ?? 0 },
      },
      modal: null,
    });
  },

  startTestPrint: () => {
    const { profilesState } = get();
    const active = profilesState.profiles.find((profile) => profile.id === profilesState.activeProfileId);
    set({
      printJob: {
        kind: 'test',
        offset: { x: active?.offsetXmm ?? 0, y: active?.offsetYmm ?? 0 },
      },
    });
  },

  finishPrintJob: () => set({ printJob: null }),

  openModal: (modal) => set({ modal }),
  closeModal: () => set({ modal: null }),

  showToast: (message, tone = 'default') => {
    set({ toast: { id: createId('toast'), message, tone } });
  },

  dismissToast: (id) => {
    if (get().toast?.id === id) set({ toast: null });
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
