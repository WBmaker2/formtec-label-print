import { History, Printer, RotateCcw } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { Modal } from './Modal';

interface PrintHistoryModalProps {
  open: boolean;
  onClose: () => void;
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('ko-KR', {
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function PrintHistoryModal({ open, onClose }: PrintHistoryModalProps) {
  const printHistory = useAppStore((state) => state.printHistory);
  const reprintFromHistory = useAppStore((state) => state.reprintFromHistory);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="인쇄 이력"
      description="최근에 인쇄 대화상자를 연 기록입니다. 같은 작업을 다시 열어 바로 인쇄할 수 있습니다."
      size="md"
      bodyFocusable={printHistory.length === 0}
      footer={
        <div className="modal-actions">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            닫기
          </button>
        </div>
      }
    >
      {printHistory.length === 0 ? (
        <div className="history-empty">
          <History size={28} aria-hidden="true" />
          <p>아직 인쇄 이력이 없습니다. 라벨을 인쇄하거나 정렬 테스트를 출력하면 여기에 기록됩니다.</p>
        </div>
      ) : (
        <ul className="history-list">
          {printHistory.map((entry) => (
            <li key={entry.id} className="history-item">
              <div className="history-main">
                <div className="history-title-row">
                  <span className={`chip ${entry.kind === 'test' ? 'chip-muted' : 'chip-accent'}`}>
                    {entry.kind === 'test' ? '정렬 테스트' : '라벨 인쇄'}
                  </span>
                  <strong className="history-title">
                    {entry.kind === 'test' ? entry.presetName : entry.projectName}
                  </strong>
                </div>
                <p className="history-meta">
                  {formatTimestamp(entry.timestamp)} · {entry.presetCode} ·{' '}
                  {entry.kind === 'test'
                    ? `보정 X ${entry.offsetXmm >= 0 ? '+' : ''}${entry.offsetXmm.toFixed(1)}mm · Y ${
                        entry.offsetYmm >= 0 ? '+' : ''
                      }${entry.offsetYmm.toFixed(1)}mm`
                    : `시트 ${entry.pageIndices.length}장 · 라벨 ${entry.labelCount}개`}
                </p>
                <p className="history-meta">
                  프린터: {entry.profileName}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void reprintFromHistory(entry.id)}
              >
                {entry.kind === 'test' ? (
                  <>
                    <RotateCcw size={15} aria-hidden="true" />
                    보정 열기
                  </>
                ) : (
                  <>
                    <Printer size={15} aria-hidden="true" />
                    다시 인쇄
                  </>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
