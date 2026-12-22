import type { ReactNode } from 'react';
import {
  AlertCircle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  Barcode,
  Bold,
  Eye,
  EyeOff,
  Minus,
  QrCode,
  Trash2,
  Type,
} from 'lucide-react';
import { buildQrMatrix } from '../lib/qr';
import {
  canAddBlock,
  createBarcodeBlock,
  createDividerBlock,
  createQrBlock,
  createTextBlock,
  isValidBarcodeValue,
} from '../lib/templates';
import type {
  Align,
  BarcodeBlock,
  DividerBlock,
  LabelBlock,
  LabelData,
  QrBlock,
  TextBlock,
} from '../lib/types';
import { useAppStore } from '../store/useAppStore';
import { NumberField } from './NumberField';

interface ContentTabProps {
  label: LabelData;
  onUpdate: (updater: (label: LabelData) => LabelData, options?: { group?: string }) => void;
}

const LINE_HEIGHT_OPTIONS = [1.1, 1.2, 1.3, 1.4, 1.5, 1.65];

function blockIcon(kind: LabelBlock['kind']): ReactNode {
  switch (kind) {
    case 'text':
      return <Type size={15} aria-hidden="true" />;
    case 'qr':
      return <QrCode size={15} aria-hidden="true" />;
    case 'barcode':
      return <Barcode size={15} aria-hidden="true" />;
    default:
      return <Minus size={15} aria-hidden="true" />;
  }
}

function AlignButtons({
  value,
  label,
  onChange,
}: {
  value: Align;
  label: string;
  onChange: (align: Align) => void;
}) {
  const options: Array<{ value: Align; label: string; icon: ReactNode }> = [
    { value: 'left', label: '왼쪽 정렬', icon: <AlignLeft size={16} aria-hidden="true" /> },
    { value: 'center', label: '가운데 정렬', icon: <AlignCenter size={16} aria-hidden="true" /> },
    { value: 'right', label: '오른쪽 정렬', icon: <AlignRight size={16} aria-hidden="true" /> },
  ];
  return (
    <div className="tool-align" role="group" aria-label={`${label} 정렬`}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`tool-btn${value === option.value ? ' is-active' : ''}`}
          aria-label={`${label}: ${option.label}`}
          aria-pressed={value === option.value}
          title={option.label}
          onClick={() => onChange(option.value)}
        >
          {option.icon}
        </button>
      ))}
    </div>
  );
}

interface BlockCardShellProps {
  block: LabelBlock;
  children: ReactNode;
  onUpdate: ContentTabProps['onUpdate'];
}

function BlockCardShell({ block, children, onUpdate }: BlockCardShellProps) {
  const toggleVisible = () => {
    onUpdate((label) => ({
      ...label,
      blocks: label.blocks.map((item) =>
        item.id === block.id ? ({ ...item, visible: !item.visible } as LabelBlock) : item,
      ),
    }));
  };
  const remove = () => {
    onUpdate((label) => ({
      ...label,
      blocks: label.blocks.filter((item) => item.id !== block.id),
    }));
  };

  return (
    <article
      className={`block-card${block.visible ? '' : ' is-hidden'}`}
      data-block-id={block.id}
      aria-label={`${block.label} 블록`}
    >
      <header className="block-card-head">
        <span className="block-kind-icon" aria-hidden="true">
          {blockIcon(block.kind)}
        </span>
        <h3 className="block-card-title">{block.label}</h3>
        {!block.visible ? <span className="chip chip-muted">숨김</span> : null}
        <div className="block-card-actions">
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            aria-label={block.visible ? `${block.label} 블록 숨기기` : `${block.label} 블록 보이기`}
            aria-pressed={!block.visible}
            title={block.visible ? '인쇄에서 숨기기' : '다시 표시하기'}
            onClick={toggleVisible}
          >
            {block.visible ? <Eye size={16} aria-hidden="true" /> : <EyeOff size={16} aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="icon-btn icon-btn-sm icon-btn-danger"
            aria-label={`${block.label} 블록 삭제`}
            title="블록 삭제"
            onClick={remove}
          >
            <Trash2 size={15} aria-hidden="true" />
          </button>
        </div>
      </header>
      {children}
    </article>
  );
}

function TextBlockCard({
  block,
  onUpdate,
  autoFocus,
}: {
  block: TextBlock;
  onUpdate: ContentTabProps['onUpdate'];
  autoFocus: boolean;
}) {
  const update = (patch: Partial<TextBlock>, group?: string) => {
    onUpdate(
      (label) => ({
        ...label,
        blocks: label.blocks.map((item) =>
          item.id === block.id ? ({ ...item, ...patch } as LabelBlock) : item,
        ),
      }),
      group ? { group } : undefined,
    );
  };
  const inputId = `block-input-${block.id}`;
  const lines = block.value.split('\n').length;
  const rows = Math.max(1, Math.min(5, lines + Math.floor(block.value.length / 30)));
  const bold = block.fontWeight >= 700;
  const hasLineHeight = LINE_HEIGHT_OPTIONS.includes(block.lineHeight);

  return (
    <BlockCardShell block={block} onUpdate={onUpdate}>
      <label htmlFor={inputId} className="sr-only">
        {block.label}
      </label>
      <textarea
        id={inputId}
        className="textarea block-textarea"
        rows={rows}
        value={block.value}
        placeholder={block.placeholder}
        autoFocus={autoFocus}
        onChange={(event) => update({ value: event.target.value }, `text:${block.id}`)}
      />
      <div className="block-toolbar">
        <span className="toolbar-item">
          <span className="toolbar-label">크기</span>
          <NumberField
            value={block.fontSizePt}
            onValueChange={(value) => update({ fontSizePt: value }, `size:${block.id}`)}
            min={6}
            max={72}
            step={0.5}
            suffix="pt"
            className="number-sm"
            aria-label={`${block.label} 글자 크기`}
          />
        </span>
        <button
          type="button"
          className={`tool-btn tool-bold${bold ? ' is-active' : ''}`}
          aria-label={`${block.label} 굵게`}
          aria-pressed={bold}
          title="굵게"
          onClick={() => update({ fontWeight: bold ? 500 : 700 })}
        >
          <Bold size={16} aria-hidden="true" />
        </button>
        <label className="toolbar-item">
          <span className="sr-only">{block.label} 줄 간격</span>
          <select
            className="select select-xs"
            value={block.lineHeight}
            aria-label={`${block.label} 줄 간격`}
            onChange={(event) => update({ lineHeight: Number(event.target.value) })}
          >
            {!hasLineHeight ? <option value={block.lineHeight}>기본 {block.lineHeight}</option> : null}
            {LINE_HEIGHT_OPTIONS.map((value) => (
              <option key={value} value={value}>
                줄 {value === 1.1 ? '좁게' : value === 1.4 ? '보통' : value === 1.65 ? '넓게' : value}
              </option>
            ))}
          </select>
        </label>
        <AlignButtons
          value={block.align}
          label={block.label}
          onChange={(align) => update({ align })}
        />
        <label className="color-field" title="글자색">
          <span className="sr-only">{block.label} 글자색</span>
          <input
            type="color"
            className="color-input"
            value={block.color}
            onChange={(event) => update({ color: event.target.value }, `color:${block.id}`)}
          />
        </label>
      </div>
    </BlockCardShell>
  );
}

function QrBlockCard({
  block,
  onUpdate,
  autoFocus,
}: {
  block: QrBlock;
  onUpdate: ContentTabProps['onUpdate'];
  autoFocus: boolean;
}) {
  const update = (patch: Partial<QrBlock>, group?: string) => {
    onUpdate(
      (label) => ({
        ...label,
        blocks: label.blocks.map((item) =>
          item.id === block.id ? ({ ...item, ...patch } as LabelBlock) : item,
        ),
      }),
      group ? { group } : undefined,
    );
  };
  const inputId = `block-input-${block.id}`;
  const invalid = block.value.trim().length > 0 && buildQrMatrix(block.value, block.errorCorrection) === null;

  return (
    <BlockCardShell block={block} onUpdate={onUpdate}>
      <label htmlFor={inputId} className="field-label field-label-sm">
        QR에 넣을 내용
      </label>
      <input
        id={inputId}
        type="text"
        className="input"
        placeholder="https://... 또는 텍스트"
        value={block.value}
        autoFocus={autoFocus}
        onChange={(event) => update({ value: event.target.value }, `qr:${block.id}`)}
      />
      {invalid ? (
        <p className="field-error" role="alert">
          <AlertCircle size={14} aria-hidden="true" />
          QR로 만들 수 없는 내용입니다. 너무 길면 줄여 주세요.
        </p>
      ) : null}
      <div className="block-toolbar">
        <span className="toolbar-item">
          <span className="toolbar-label">크기</span>
          <NumberField
            value={block.sizeMm}
            onValueChange={(value) => update({ sizeMm: value }, `qrsize:${block.id}`)}
            min={8}
            max={60}
            step={1}
            suffix="mm"
            className="number-sm"
            aria-label="QR 코드 크기"
          />
        </span>
        <AlignButtons
          value={block.align}
          label="QR 코드"
          onChange={(align) => update({ align })}
        />
      </div>
    </BlockCardShell>
  );
}

function BarcodeBlockCard({
  block,
  onUpdate,
  autoFocus,
}: {
  block: BarcodeBlock;
  onUpdate: ContentTabProps['onUpdate'];
  autoFocus: boolean;
}) {
  const update = (patch: Partial<BarcodeBlock>, group?: string) => {
    onUpdate(
      (label) => ({
        ...label,
        blocks: label.blocks.map((item) =>
          item.id === block.id ? ({ ...item, ...patch } as LabelBlock) : item,
        ),
      }),
      group ? { group } : undefined,
    );
  };
  const inputId = `block-input-${block.id}`;
  const invalid = block.value.trim().length > 0 && !isValidBarcodeValue(block.value);

  return (
    <BlockCardShell block={block} onUpdate={onUpdate}>
      <label htmlFor={inputId} className="field-label field-label-sm">
        바코드 값 (CODE128)
      </label>
      <input
        id={inputId}
        type="text"
        className="input"
        placeholder="BOX-A01-003"
        value={block.value}
        autoFocus={autoFocus}
        onChange={(event) => update({ value: event.target.value }, `barcode:${block.id}`)}
      />
      {invalid ? (
        <p className="field-error" role="alert">
          <AlertCircle size={14} aria-hidden="true" />
          CODE128 바코드는 영문·숫자·기본 기호(ASCII)만 입력할 수 있습니다.
        </p>
      ) : (
        <p className="field-hint">값이 길수록 바코드가 촘촘해집니다. 한글은 넣을 수 없습니다.</p>
      )}
      <div className="block-toolbar">
        <span className="toolbar-item">
          <span className="toolbar-label">높이</span>
          <NumberField
            value={block.heightMm}
            onValueChange={(value) => update({ heightMm: value }, `bcheight:${block.id}`)}
            min={6}
            max={20}
            step={1}
            suffix="mm"
            className="number-sm"
            aria-label="바코드 높이"
          />
        </span>
        <AlignButtons
          value={block.align}
          label="바코드"
          onChange={(align) => update({ align })}
        />
        <label className="checkbox-inline checkbox-sm">
          <input
            type="checkbox"
            checked={block.showText}
            onChange={(event) => update({ showText: event.target.checked })}
          />
          <span>값 표시</span>
        </label>
      </div>
    </BlockCardShell>
  );
}

function DividerBlockCard({
  block,
  onUpdate,
}: {
  block: DividerBlock;
  onUpdate: ContentTabProps['onUpdate'];
}) {
  const update = (patch: Partial<DividerBlock>, group?: string) => {
    onUpdate(
      (label) => ({
        ...label,
        blocks: label.blocks.map((item) =>
          item.id === block.id ? ({ ...item, ...patch } as LabelBlock) : item,
        ),
      }),
      group ? { group } : undefined,
    );
  };
  return (
    <BlockCardShell block={block} onUpdate={onUpdate}>
      <div className="block-toolbar">
        <span className="toolbar-item">
          <span className="toolbar-label">두께</span>
          <NumberField
            value={block.thicknessMm}
            onValueChange={(value) => update({ thicknessMm: value }, `divthick:${block.id}`)}
            min={0.1}
            max={2}
            step={0.05}
            suffix="mm"
            className="number-sm"
            aria-label="구분선 두께"
          />
        </span>
        <label className="color-field" title="구분선 색">
          <span className="sr-only">구분선 색</span>
          <input
            type="color"
            className="color-input"
            value={block.color}
            onChange={(event) => update({ color: event.target.value }, `divcolor:${block.id}`)}
          />
        </label>
        <span className="toolbar-note">라벨 안에서 가로 구분선으로 표시됩니다.</span>
      </div>
    </BlockCardShell>
  );
}

export function ContentTab({ label, onUpdate }: ContentTabProps) {
  const firstFillableId = label.blocks.find(
    (block) => block.kind === 'text' || block.kind === 'qr' || block.kind === 'barcode',
  )?.id;
  const canAdd = canAddBlock(label);

  const addBlock = (kind: 'text' | 'qr' | 'barcode' | 'divider') => {
    if (!canAddBlock(label)) {
      useAppStore.getState().showToast('블록은 최대 12개까지 추가할 수 있습니다.', 'error');
      return;
    }
    const block =
      kind === 'text'
        ? createTextBlock(label.blocks)
        : kind === 'qr'
          ? createQrBlock(label.blocks)
          : kind === 'barcode'
            ? createBarcodeBlock(label.blocks)
            : createDividerBlock(label.blocks);
    onUpdate((current) => ({ ...current, blocks: [...current.blocks, block] }));
    window.setTimeout(() => {
      const element = document.getElementById(`block-input-${block.id}`);
      if (element) {
        element.focus();
        element.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } else {
        document.querySelector(`[data-block-id="${block.id}"]`)?.scrollIntoView({
          block: 'nearest',
          behavior: 'smooth',
        });
      }
    }, 60);
  };

  return (
    <div className="tab-panel">
      {label.blocks.length === 0 ? (
        <div className="empty-panel">
          <p>이 라벨에는 블록이 없습니다. 아래에서 텍스트·QR·바코드·구분선을 추가하세요.</p>
        </div>
      ) : null}

      <div className="block-list">
        {label.blocks.map((block) => {
          if (block.kind === 'text') {
            return (
              <TextBlockCard
                key={block.id}
                block={block}
                onUpdate={onUpdate}
                autoFocus={block.id === firstFillableId}
              />
            );
          }
          if (block.kind === 'qr') {
            return (
              <QrBlockCard
                key={block.id}
                block={block}
                onUpdate={onUpdate}
                autoFocus={block.id === firstFillableId}
              />
            );
          }
          if (block.kind === 'barcode') {
            return (
              <BarcodeBlockCard
                key={block.id}
                block={block}
                onUpdate={onUpdate}
                autoFocus={block.id === firstFillableId}
              />
            );
          }
          return <DividerBlockCard key={block.id} block={block} onUpdate={onUpdate} />;
        })}
      </div>

      <section className="add-block" aria-labelledby="add-block-title">
        <div className="add-block-head">
          <h3 id="add-block-title">블록 추가</h3>
          <span className="field-hint">
            {label.blocks.length} / 12개{!canAdd ? ' · 최대 개수에 도달했습니다' : ''}
          </span>
        </div>
        <div className="add-block-grid">
          <button type="button" className="add-block-btn" onClick={() => addBlock('text')} disabled={!canAdd}>
            <Type size={17} aria-hidden="true" />
            텍스트
          </button>
          <button type="button" className="add-block-btn" onClick={() => addBlock('qr')} disabled={!canAdd}>
            <QrCode size={17} aria-hidden="true" />
            QR 코드
          </button>
          <button type="button" className="add-block-btn" onClick={() => addBlock('barcode')} disabled={!canAdd}>
            <Barcode size={17} aria-hidden="true" />
            바코드
          </button>
          <button type="button" className="add-block-btn" onClick={() => addBlock('divider')} disabled={!canAdd}>
            <Minus size={17} aria-hidden="true" />
            구분선
          </button>
        </div>
      </section>
    </div>
  );
}
