import { useAppStore, type ConfirmRequest } from '../store/useAppStore';
import { Modal } from './Modal';

interface ConfirmModalProps {
  request: ConfirmRequest;
  onClose: () => void;
}

export function ConfirmModal({ request, onClose }: ConfirmModalProps) {
  const handleConfirm = () => {
    onClose();
    request.onConfirm();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={request.title}
      size="sm"
      footer={
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {request.cancelLabel ?? '취소'}
          </button>
          <button
            type="button"
            className={`btn ${request.tone === 'danger' ? 'btn-danger' : 'btn-primary'}`}
            onClick={handleConfirm}
          >
            {request.confirmLabel}
          </button>
        </div>
      }
    >
      <p className="confirm-message">{request.message}</p>
    </Modal>
  );
}

/** store의 confirm 모달을 연결하는 래퍼 (App에서 조건부 렌더링) */
export function ConfirmModalHost() {
  const modal = useAppStore((state) => state.modal);
  const closeModal = useAppStore((state) => state.closeModal);
  if (!modal || modal.type !== 'confirm') return null;
  return <ConfirmModal request={modal} onClose={closeModal} />;
}
