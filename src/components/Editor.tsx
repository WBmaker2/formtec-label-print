import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FolderOpen,
  LayoutTemplate,
  Loader2,
  PencilLine,
  Plus,
  Printer,
  Redo2,
  Settings2,
  Undo2,
} from 'lucide-react';
import { MAX_PAGES } from '../lib/geometry';
import { getProjectPreset, presetTitle, slotCount } from '../lib/presets';
import { countFilledLabels, pageHasContent, projectFilledCount, projectHasContent } from '../lib/projectOps';
import { useAppStore } from '../store/useAppStore';
import { Brand } from './Brand';
import { Inspector } from './Inspector';
import { SheetScaler } from './SheetScaler';
import { SheetSurface } from './SheetSurface';

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function openPrintOrToast(): void {
  const state = useAppStore.getState();
  if (!projectHasContent(state.project)) {
    state.showToast('인쇄할 내용이 없습니다. 먼저 라벨에 내용을 입력해 주세요.', 'error');
    return;
  }
  state.openModal({ type: 'print' });
}

export function Editor() {
  const project = useAppStore((state) => state.project);
  const currentPageIndex = useAppStore((state) => state.currentPageIndex);
  const selectedSlotIndex = useAppStore((state) => state.selectedSlotIndex);
  const past = useAppStore((state) => state.past);
  const future = useAppStore((state) => state.future);
  const saveStatus = useAppStore((state) => state.saveStatus);
  const printHistory = useAppStore((state) => state.printHistory);
  const profilesState = useAppStore((state) => state.profilesState);
  const uiPrefs = useAppStore((state) => state.uiPrefs);
  const goToStart = useAppStore((state) => state.goToStart);
  const selectSlot = useAppStore((state) => state.selectSlot);
  const setCurrentPage = useAppStore((state) => state.setCurrentPage);
  const addPage = useAppStore((state) => state.addPage);
  const undo = useAppStore((state) => state.undo);
  const redo = useAppStore((state) => state.redo);
  const updateLabel = useAppStore((state) => state.updateLabel);
  const setUiPrefs = useAppStore((state) => state.setUiPrefs);
  const openModal = useAppStore((state) => state.openModal);

  const [showGuides, setShowGuides] = useState(true);
  const [mobileView, setMobileView] = useState<'preview' | 'edit'>('preview');
  const pageTabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      const state = useAppStore.getState();
      if (state.screen !== 'editor') return;
      const mod = event.metaKey || event.ctrlKey;
      if (!mod) return;
      const key = event.key.toLowerCase();

      // 브라우저 기본 인쇄(편집 화면 출력) 대신 앱의 인쇄 준비 모달을 연다.
      // 모달이 열려 있을 때도 기본 인쇄를 막아 빈 페이지가 출력되지 않게 한다.
      if (key === 'p' && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        if (state.modal) return;
        openPrintOrToast();
        return;
      }
      if (state.modal) return;
      if (isEditableTarget(event.target)) return;
      if (key === 'z') {
        event.preventDefault();
        if (event.shiftKey) state.redo();
        else state.undo();
      } else if (key === 'y') {
        event.preventDefault();
        state.redo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  if (!project) return null;
  const preset = getProjectPreset(project);
  const totalSlots = slotCount(preset);
  const page = project.pages[currentPageIndex] ?? project.pages[0];
  const selectedLabel = page.slots[selectedSlotIndex];
  const pageEmpty = !pageHasContent(page);
  const filledTotal = projectFilledCount(project);
  const hasLabelPrint = printHistory.some((entry) => entry.kind === 'labels');
  const hasTestPrint =
    printHistory.some((entry) => entry.kind === 'test') ||
    profilesState.profiles.some((profile) => Boolean(profile.calibratedAt));
  const showOnboarding = !uiPrefs.onboardingDismissed;

  const handlePageTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (event.key === 'ArrowRight') next = Math.min(project.pages.length - 1, index + 1);
    else if (event.key === 'ArrowLeft') next = Math.max(0, index - 1);
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = project.pages.length - 1;
    else return;
    event.preventDefault();
    if (next !== index) {
      setCurrentPage(next);
      window.requestAnimationFrame(() => pageTabRefs.current[next]?.focus());
    }
  };

  const handleMoveBlock = (blockId: string, xMm: number, yMm: number) => {
    updateLabel(
      (label) => ({
        ...label,
        blocks: label.blocks.map((block) => {
          if (block.id !== blockId) return block;
          const fallbackWidth = Math.max(10, preset.labelWidthMm - label.paddingMm * 2);
          const free = block.free ?? {
            xMm: label.paddingMm,
            yMm: label.paddingMm,
            widthMm: fallbackWidth,
          };
          return { ...block, free: { ...free, xMm, yMm } };
        }),
      }),
      { group: `free:${blockId}` },
    );
  };

  const saveLabel =
    saveStatus === 'saved' ? '자동 저장됨' : saveStatus === 'saving' ? '저장 중…' : '저장 실패';

  return (
    <div className="editor">
      <a className="skip-link" href="#editor-main">
        편집 영역으로 건너뛰기
      </a>
      <header className="topbar">
        <div className="topbar-brand">
          <Brand asButton onClick={goToStart} />
          <h1 className="sr-only">{presetTitle(preset)} 라벨 편집기</h1>
        </div>

        <button
          type="button"
          className="project-chip"
          title="프로젝트 이름 변경·백업·내보내기"
          onClick={() => openModal({ type: 'project' })}
        >
          <FolderOpen size={15} aria-hidden="true" />
          <span className="project-chip-name">{project.name}</span>
          <span className="project-chip-spec">{preset.code}</span>
        </button>

        <div
          className={`save-status save-status-${saveStatus}`}
          role="status"
          aria-live="polite"
          title="입력한 내용은 이 브라우저에 자동 저장됩니다."
        >
          {saveStatus === 'saved' ? (
            <Check size={15} aria-hidden="true" />
          ) : saveStatus === 'saving' ? (
            <Loader2 size={15} className="spin" aria-hidden="true" />
          ) : (
            <AlertCircle size={15} aria-hidden="true" />
          )}
          <span>{saveLabel}</span>
        </div>

        <div className="topbar-actions">
          <div className="topbar-group" role="group" aria-label="실행 취소와 다시 실행">
            <button
              type="button"
              className="icon-btn"
              aria-label="실행 취소"
              title="실행 취소 (Ctrl/⌘+Z)"
              disabled={past.length === 0}
              onClick={undo}
            >
              <Undo2 size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="다시 실행"
              title="다시 실행 (Ctrl/⌘+Shift+Z)"
              disabled={future.length === 0}
              onClick={redo}
            >
              <Redo2 size={18} aria-hidden="true" />
            </button>
          </div>

          <div className="topbar-divider" aria-hidden="true" />

          <button
            type="button"
            className="btn btn-ghost btn-sm topbar-tool"
            onClick={() => openModal({ type: 'template' })}
            title="템플릿"
          >
            <LayoutTemplate size={17} aria-hidden="true" />
            <span className="tool-label">템플릿</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm topbar-tool"
            onClick={() => openModal({ type: 'batch' })}
            title="일괄 입력"
          >
            <FileSpreadsheet size={17} aria-hidden="true" />
            <span className="tool-label">일괄 입력</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm topbar-tool"
            onClick={() => openModal({ type: 'calibration' })}
            title="프린터 보정"
          >
            <Settings2 size={17} aria-hidden="true" />
            <span className="tool-label">보정</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm topbar-tool"
            onClick={() => openModal({ type: 'guide' })}
            title="인쇄 가이드"
          >
            <BookOpen size={17} aria-hidden="true" />
            <span className="tool-label">가이드</span>
          </button>

          <button
            type="button"
            className="btn btn-primary btn-sm topbar-print btn-pulse"
            onClick={openPrintOrToast}
            title="프린터로 인쇄 (Ctrl/⌘+P)"
          >
            <Printer size={17} aria-hidden="true" />
            프린터로 인쇄
          </button>
        </div>
      </header>

      <div className="mobile-view-switch" role="group" aria-label="모바일 화면 전환">
        <button
          type="button"
          className={`mobile-view-btn${mobileView === 'preview' ? ' is-active' : ''}`}
          aria-pressed={mobileView === 'preview'}
          onClick={() => setMobileView('preview')}
        >
          <Eye size={16} aria-hidden="true" />
          미리보기
        </button>
        <button
          type="button"
          className={`mobile-view-btn${mobileView === 'edit' ? ' is-active' : ''}`}
          aria-pressed={mobileView === 'edit'}
          onClick={() => setMobileView('edit')}
        >
          <PencilLine size={16} aria-hidden="true" />
          내용 편집
        </button>
      </div>

      <main className="editor-main" id="editor-main" data-mobile-view={mobileView}>
        <section className="workspace" aria-label={`${presetTitle(preset)} 시트 미리보기`}>
          <div className="page-bar">
            <div className="page-tabs-wrap">
              <div className="page-tabs" role="tablist" aria-label="시트 선택">
                {project.pages.map((sheet, index) => {
                  const count = countFilledLabels(sheet);
                  const active = index === currentPageIndex;
                  return (
                    <button
                      key={sheet.id}
                      ref={(element) => {
                        pageTabRefs.current[index] = element;
                      }}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      tabIndex={active ? 0 : -1}
                      className={`page-tab${active ? ' is-active' : ''}`}
                      title={`시트 ${index + 1} · 라벨 ${count}/${totalSlots}`}
                      onClick={() => setCurrentPage(index)}
                      onKeyDown={(event) => handlePageTabKeyDown(event, index)}
                    >
                      <span className="page-tab-label">시트 {index + 1}</span>
                      {count > 0 ? (
                        <span className="page-tab-count" aria-hidden="true">
                          {count}
                        </span>
                      ) : null}
                      <span className="sr-only">
                        , {totalSlots}칸 중 라벨 {count}개 사용
                      </span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                className="page-add"
                aria-label="새 시트 추가"
                title={project.pages.length >= MAX_PAGES ? `최대 ${MAX_PAGES}장` : '새 시트 추가'}
                onClick={addPage}
              >
                <Plus size={17} aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              className="btn btn-ghost btn-sm guide-toggle"
              aria-pressed={showGuides}
              title="화면의 재단 가이드 점선을 켜고 끕니다. 인쇄물에는 나오지 않습니다."
              onClick={() => setShowGuides((value) => !value)}
            >
              {showGuides ? <Eye size={16} aria-hidden="true" /> : <EyeOff size={16} aria-hidden="true" />}
              <span>재단 가이드</span>
            </button>
          </div>

          {showOnboarding ? (
            <div className="onboarding-banner" role="note" aria-label="시작 안내">
              <div className="onboarding-steps">
                <span className={`onboarding-step${filledTotal > 0 ? ' is-done' : ''}`}>
                  {filledTotal > 0 ? <CheckCircle2 size={15} aria-hidden="true" /> : <Circle size={15} aria-hidden="true" />}
                  라벨 입력
                </span>
                <span className={`onboarding-step${hasLabelPrint ? ' is-done' : ''}`}>
                  {hasLabelPrint ? <CheckCircle2 size={15} aria-hidden="true" /> : <Circle size={15} aria-hidden="true" />}
                  인쇄 전 확인
                </span>
                <span className={`onboarding-step${hasTestPrint ? ' is-done' : ''}`}>
                  {hasTestPrint ? <CheckCircle2 size={15} aria-hidden="true" /> : <Circle size={15} aria-hidden="true" />}
                  정렬 테스트
                </span>
              </div>
              <button
                type="button"
                className="link-btn onboarding-dismiss"
                onClick={() => setUiPrefs({ onboardingDismissed: true })}
              >
                다시 보지 않기
              </button>
            </div>
          ) : null}

          <div className="stage">
            <SheetScaler preset={preset} fit="contain" paddingPx={26} maxScale={0.98} className="stage-scaler">
              {() => (
                <SheetSurface
                  preset={preset}
                  page={page}
                  mode="screen"
                  selectedSlotIndex={selectedSlotIndex}
                  onSelectSlot={selectSlot}
                  showGuides={showGuides}
                  freeEdit={selectedLabel?.layoutMode === 'free'}
                  onMoveBlock={handleMoveBlock}
                />
              )}
            </SheetScaler>
            {pageEmpty ? (
              <div className="empty-sheet-tip" role="status">
                이 시트는 비어 있습니다. 라벨을 클릭해 입력하거나 <strong>일괄 입력</strong>을 사용하세요.
              </div>
            ) : null}
          </div>

          <div className="stage-foot">
            <span>
              점선은 재단 위치 안내이며 인쇄물에는 나오지 않습니다.
              {selectedLabel?.layoutMode === 'free' ? ' 자유 위치 모드: 선택한 라벨의 블록을 끌어 옮길 수 있습니다.' : ''}
            </span>
            <span>
              빈 라벨은 인쇄하지 않습니다 · {preset.code} {totalSlots}칸
            </span>
          </div>
        </section>

        <Inspector />
      </main>

      <div className="mobile-print-bar">
        <button type="button" className="btn btn-primary btn-block btn-pulse" onClick={openPrintOrToast}>
          <Printer size={18} aria-hidden="true" />
          프린터로 인쇄
        </button>
      </div>
    </div>
  );
}
