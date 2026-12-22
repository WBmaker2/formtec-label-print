import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: ReactNode;
  footer?: ReactNode;
  /** 본문 패딩 없이 내용을 꽉 채울 때 */
  flush?: boolean;
  /** 본문에 포커스 가능한 요소가 없는 스크롤 영역일 때 키보드 스크롤을 위해 포커스를 허용 */
  bodyFocusable?: boolean;
}

/**
 * 네이티브 <dialog> 기반 모달.
 * 포커스 트랩, Esc 닫기, 바깥 클릭 닫기를 브라우저 기본 동작으로 처리한다.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  size = 'md',
  children,
  footer,
  flush = false,
  bodyFocusable = false,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className={`modal modal-${size}`}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
    >
      <div className="modal-card">
        <header className="modal-head">
          <div className="modal-heading">
            <h2 id={titleId}>{title}</h2>
            {description ? (
              <p id={descriptionId} className="modal-desc">
                {description}
              </p>
            ) : null}
          </div>
          <button type="button" className="icon-btn modal-close" aria-label="닫기" onClick={onClose}>
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <div
          className={`modal-body${flush ? ' modal-body-flush' : ''}`}
          tabIndex={bodyFocusable ? 0 : undefined}
          aria-label={bodyFocusable ? `${title} 내용` : undefined}
        >
          {children}
        </div>
        {footer ? <footer className="modal-foot">{footer}</footer> : null}
      </div>
    </dialog>
  );
}
