import type { ReactNode } from 'react';
import updateLogMarkdown from '../../docs/UPDATELOG.md?raw';
import { parseUpdateLog, type UpdateLogBlock } from '../lib/markdown';
import { Modal } from './Modal';

interface UpdateLogModalProps {
  open: boolean;
  onClose: () => void;
}

/** **굵게** 표시만 처리하는 작은 인라인 렌더러 */
function renderInline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    return <span key={index}>{part}</span>;
  });
}

function renderBlock(block: UpdateLogBlock, index: number): ReactNode {
  if (block.type === 'subheading') {
    return <h4 key={index}>{renderInline(block.text)}</h4>;
  }
  if (block.type === 'paragraph') {
    return <p key={index}>{renderInline(block.text)}</p>;
  }
  return (
    <ul key={index}>
      {block.items.map((item, itemIndex) => (
        <li key={itemIndex}>{renderInline(item)}</li>
      ))}
    </ul>
  );
}

export function UpdateLogModal({ open, onClose }: UpdateLogModalProps) {
  const entries = parseUpdateLog(updateLogMarkdown);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="업데이트 내역"
      description="이 앱이 처음 공개된 날부터 지금까지 어떤 점이 바뀌었는지 날짜별로 정리했습니다."
      size="md"
      bodyFocusable
      footer={
        <div className="modal-actions">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            확인
          </button>
        </div>
      }
    >
      {entries.length === 0 ? (
        <p className="updates-empty">아직 기록된 업데이트 내역이 없습니다.</p>
      ) : (
        <ol className="updates-list">
          {entries.map((entry, entryIndex) => (
            <li key={`${entry.date}-${entryIndex}`} className="updates-entry">
              <div className="updates-date">
                <span className="updates-dot" aria-hidden="true" />
                <h3>{entry.date}</h3>
              </div>
              <div className="updates-body">{entry.blocks.map(renderBlock)}</div>
            </li>
          ))}
        </ol>
      )}
    </Modal>
  );
}
