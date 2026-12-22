import { lazy, Suspense, useEffect } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { saveProject } from './lib/storage';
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
    </Suspense>
  );
}

export default function App() {
  const screen = useAppStore((state) => state.screen);
  const project = useAppStore((state) => state.project);
  const saveStatus = useAppStore((state) => state.saveStatus);

  // 프로젝트 변경을 디바운스해 브라우저 로컬 저장소에 자동 저장한다.
  useEffect(() => {
    if (!project || saveStatus !== 'saving') return undefined;
    const timer = window.setTimeout(() => {
      const current = useAppStore.getState().project;
      if (!current) return;
      const ok = saveProject(current);
      useAppStore.getState().markSaved(ok ? 'saved' : 'error');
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
      <PrintPortal />
    </>
  );
}
