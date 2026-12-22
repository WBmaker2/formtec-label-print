import { lazy, Suspense, useEffect } from 'react';
import { AlertCircle, CheckCircle2, Info, RefreshCw, WifiOff, X } from 'lucide-react';
import { useAppStore } from './store/useAppStore';
import { ConfirmModalHost } from './components/ConfirmModal';
import { Editor } from './components/Editor';
import { PrintPortal } from './components/PrintPortal';
import { StartScreen } from './components/StartScreen';

// 무거운 모달과 가져오기 라이브러리(XLSX)는 필요할 때만 불러온다.
const TemplateModal = lazy(() =>
  import('./components/TemplateModal').then((module) => ({ default: module.TemplateModal })),
);
const BatchModal = lazy(() =>
  import('./components/BatchModal').then((module) => ({ default: module.BatchModal })),
);
const PrintModal = lazy(() =>
  import('./components/PrintModal').then((module) => ({ default: module.PrintModal })),
);
const CalibrationModal = lazy(() =>
  import('./components/CalibrationModal').then((module) => ({ default: module.CalibrationModal })),
);
const GuideModal = lazy(() =>
  import('./components/GuideModal').then((module) => ({ default: module.GuideModal })),
);
const UpdateLogModal = lazy(() =>
  import('./components/UpdateLogModal').then((module) => ({ default: module.UpdateLogModal })),
);
const PrintHistoryModal = lazy(() =>
  import('./components/PrintHistoryModal').then((module) => ({ default: module.PrintHistoryModal })),
);
const ProjectMenuModal = lazy(() =>
  import('./components/ProjectMenuModal').then((module) => ({ default: module.ProjectMenuModal })),
);
const LabelZoomModal = lazy(() =>
  import('./components/LabelZoomModal').then((module) => ({ default: module.LabelZoomModal })),
);

function ToastHost() {
  const toast = useAppStore((state) => state.toast);
  const dismissToast = useAppStore((state) => state.dismissToast);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => dismissToast(toast.id), toast.tone === 'error' ? 4500 : 3200);
    return () => window.clearTimeout(timer);
  }, [toast, dismissToast]);

  if (!toast) return null;
  return (
    <div className="toast-region" role="status" aria-live="polite" aria-atomic="true">
      <div className={`toast toast-${toast.tone}`}>
        {toast.tone === 'success' ? (
          <CheckCircle2 size={18} aria-hidden="true" />
        ) : toast.tone === 'error' ? (
          <AlertCircle size={18} aria-hidden="true" />
        ) : (
          <Info size={18} aria-hidden="true" />
        )}
        <span className="toast-message">{toast.message}</span>
        <button
          type="button"
          className="icon-btn icon-btn-sm toast-close"
          aria-label="알림 닫기"
          onClick={() => dismissToast(toast.id)}
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function PwaBanners() {
  const pwa = useAppStore((state) => state.pwa);
  const applyPwaUpdate = useAppStore((state) => state.applyPwaUpdate);

  return (
    <>
      {!pwa.isOnline ? (
        <div className="offline-banner" role="status">
          <WifiOff size={15} aria-hidden="true" />
          오프라인 모드 · 저장된 데이터로 계속 사용할 수 있습니다.
        </div>
      ) : null}
      {pwa.updateReady ? (
        <div className="pwa-update-banner" role="status" aria-live="polite">
          <span>새 버전이 준비되었습니다.</span>
          <button type="button" className="btn btn-primary btn-xs" onClick={applyPwaUpdate}>
            <RefreshCw size={14} aria-hidden="true" />
            새로고침
          </button>
        </div>
      ) : null}
    </>
  );
}

function ModalHost() {
  const modal = useAppStore((state) => state.modal);
  const closeModal = useAppStore((state) => state.closeModal);
  if (!modal) return null;
  if (modal.type === 'confirm') return <ConfirmModalHost />;

  return (
    <Suspense fallback={null}>
      {modal.type === 'template' ? <TemplateModal open onClose={closeModal} /> : null}
      {modal.type === 'batch' ? <BatchModal open onClose={closeModal} /> : null}
      {modal.type === 'print' ? <PrintModal open onClose={closeModal} /> : null}
      {modal.type === 'calibration' ? <CalibrationModal open onClose={closeModal} /> : null}
      {modal.type === 'guide' ? <GuideModal open onClose={closeModal} /> : null}
      {modal.type === 'updates' ? <UpdateLogModal open onClose={closeModal} /> : null}
      {modal.type === 'history' ? <PrintHistoryModal open onClose={closeModal} /> : null}
      {modal.type === 'project' ? <ProjectMenuModal open onClose={closeModal} /> : null}
      {modal.type === 'zoom' ? <LabelZoomModal open onClose={closeModal} /> : null}
    </Suspense>
  );
}

export default function App() {
  const screen = useAppStore((state) => state.screen);
  const project = useAppStore((state) => state.project);
  const saveStatus = useAppStore((state) => state.saveStatus);

  // 프로젝트 변경을 디바운스해 IndexedDB에 자동 저장한다.
  useEffect(() => {
    if (!project || saveStatus !== 'saving') return undefined;
    const timer = window.setTimeout(() => {
      void useAppStore.getState().saveActiveProject();
    }, 320);
    return () => window.clearTimeout(timer);
  }, [project, saveStatus]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [screen]);

  const showEditor = screen === 'editor' && project !== null;

  return (
    <>
      {showEditor ? <Editor /> : <StartScreen />}
      <ModalHost />
      <ToastHost />
      <PwaBanners />
      <PrintPortal />
    </>
  );
}
