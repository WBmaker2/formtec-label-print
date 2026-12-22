import { useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import {
  AlertCircle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Barcode,
  Bold,
  Columns2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Minus,
  Plus,
  QrCode,
  Table2,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { buildQrMatrix } from '../lib/qr';
import {
  canAddBlock,
  createBarcodeBlock,
  createColumnsBlock,
  createDividerBlock,
  createImageBlock,
  createQrBlock,
  createTableBlock,
  createTextBlock,
  isValidBarcodeValue,
} from '../lib/templates';
import type {
  Align,
  BarcodeBlock,
  ColumnsBlock,
  DividerBlock,
  ImageBlock,
  LabelBlock,
  LabelData,
  QrBlock,
  SheetPreset,
  TableBlock,
  TextBlock,
} from '../lib/types';
import { useAppStore } from '../store/useAppStore';
import { NumberField } from './NumberField';

interface ContentTabProps {
  label: LabelData;
  preset: SheetPreset;
  onUpdate: (updater: (label: LabelData) => LabelData, options?: { group?: string }) => void;
}

interface BlockMove {
  up?: () => void;
  down?: () => void;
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
    case 'image':
      return <ImageIcon size={15} aria-hidden="true" />;
    case 'columns':
      return <Columns2 size={15} aria-hidden="true" />;
    case 'table':
      return <Table2 size={15} aria-hidden="true" />;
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
  move?: BlockMove;
  children: ReactNode;
  onUpdate: ContentTabProps['onUpdate'];
}

function BlockCardShell({ block, move, children, onUpdate }: BlockCardShellProps) {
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
            aria-label={`${block.label} 위로 이동`}
            title="위로 이동"
            disabled={!move?.up}
            onClick={move?.up}
          >
            <ArrowUp size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            aria-label={`${block.label} 아래로 이동`}
            title="아래로 이동"
            disabled={!move?.down}
            onClick={move?.down}
          >
            <ArrowDown size={15} aria-hidden="true" />
          </button>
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
  move,
}: {
  block: TextBlock;
  onUpdate: ContentTabProps['onUpdate'];
  autoFocus: boolean;
  move?: BlockMove;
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
    <BlockCardShell block={block} onUpdate={onUpdate} move={move}>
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
        <AlignButtons value={block.align} label={block.label} onChange={(align) => update({ align })} />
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
  move,
}: {
  block: QrBlock;
  onUpdate: ContentTabProps['onUpdate'];
  autoFocus: boolean;
  move?: BlockMove;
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
    <BlockCardShell block={block} onUpdate={onUpdate} move={move}>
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
            max={80}
            step={1}
            suffix="mm"
            className="number-sm"
            aria-label="QR 코드 크기"
          />
        </span>
        <AlignButtons value={block.align} label="QR 코드" onChange={(align) => update({ align })} />
      </div>
    </BlockCardShell>
  );
}

function BarcodeBlockCard({
  block,
  onUpdate,
  autoFocus,
  move,
}: {
  block: BarcodeBlock;
  onUpdate: ContentTabProps['onUpdate'];
  autoFocus: boolean;
  move?: BlockMove;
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
    <BlockCardShell block={block} onUpdate={onUpdate} move={move}>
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
        <AlignButtons value={block.align} label="바코드" onChange={(align) => update({ align })} />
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
  move,
}: {
  block: DividerBlock;
  onUpdate: ContentTabProps['onUpdate'];
  move?: BlockMove;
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
    <BlockCardShell block={block} onUpdate={onUpdate} move={move}>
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

function ImageBlockCard({
  block,
  onUpdate,
  move,
}: {
  block: ImageBlock;
  onUpdate: ContentTabProps['onUpdate'];
  move?: BlockMove;
}) {
  const assets = useAppStore((state) => state.assets);
  const uploadAssetFromFile = useAppStore((state) => state.uploadAssetFromFile);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const asset = block.assetId ? assets[block.assetId] : undefined;

  const update = (patch: Partial<ImageBlock>, group?: string) => {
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

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const result = await uploadAssetFromFile(file);
      if (result.ok) update({ assetId: result.asset.id });
    } finally {
      setUploading(false);
    }
  };

  return (
    <BlockCardShell block={block} onUpdate={onUpdate} move={move}>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        aria-label={`${block.label} 이미지 파일 선택`}
        onChange={(event) => void handleFile(event)}
      />
      {asset ? (
        <div className="image-asset-row">
          <img className="image-card-thumb" src={asset.dataUrl} alt="" />
          <div className="image-asset-meta">
            <strong>{asset.name}</strong>
            <span>
              {asset.width}×{asset.height}px · {(asset.size / 1024).toFixed(0)}KB
            </span>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
          >
            <Upload size={14} aria-hidden="true" />
            {uploading ? '올리는 중…' : '교체'}
          </button>
        </div>
      ) : (
        <div className="image-empty-row">
          <p className={block.assetId ? 'field-error' : 'field-hint'}>
            {block.assetId
              ? '이미지를 찾을 수 없습니다. 다시 선택해 주세요.'
              : 'PNG·JPEG·WebP 이미지를 선택하세요. (3MB 이하, SVG 제외)'}
          </p>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
          >
            <Upload size={15} aria-hidden="true" />
            {uploading ? '올리는 중…' : '이미지 선택'}
          </button>
        </div>
      )}
      <div className="block-toolbar">
        <span className="toolbar-item">
          <span className="toolbar-label">너비</span>
          <NumberField
            value={block.widthMm}
            onValueChange={(value) => update({ widthMm: value }, `imgw:${block.id}`)}
            min={5}
            max={210}
            step={1}
            suffix="mm"
            className="number-sm"
            aria-label="이미지 너비"
          />
        </span>
        <AlignButtons value={block.align} label="이미지" onChange={(align) => update({ align })} />
        <span className="toolbar-item">
          <span className="toolbar-label">진하기</span>
          <NumberField
            value={Math.round(block.opacity * 100)}
            onValueChange={(value) => update({ opacity: Math.min(1, Math.max(0.1, value / 100)) }, `imgo:${block.id}`)}
            min={10}
            max={100}
            step={5}
            suffix="%"
            className="number-sm"
            aria-label="이미지 진하기"
          />
        </span>
        <label className="checkbox-inline checkbox-sm">
          <input
            type="checkbox"
            checked={block.grayscale}
            onChange={(event) => update({ grayscale: event.target.checked })}
          />
          <span>흑백 인쇄</span>
        </label>
      </div>
      <p className="field-hint">높이는 이미지 비율에 맞춰 자동으로 정해집니다. 너비가 라벨보다 넓으면 줄어듭니다.</p>
    </BlockCardShell>
  );
}

function ColumnsBlockCard({
  block,
  onUpdate,
  move,
}: {
  block: ColumnsBlock;
  onUpdate: ContentTabProps['onUpdate'];
  move?: BlockMove;
}) {
  const update = (patch: Partial<ColumnsBlock>, group?: string) => {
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
  const bold = block.fontWeight >= 700;
  const hasLineHeight = LINE_HEIGHT_OPTIONS.includes(block.lineHeight);

  return (
    <BlockCardShell block={block} onUpdate={onUpdate} move={move}>
      <div className="columns-editor">
        <div className="field">
          <label htmlFor={`col-left-${block.id}`} className="field-label field-label-sm">
            왼쪽 내용
          </label>
          <textarea
            id={`col-left-${block.id}`}
            className="textarea block-textarea"
            rows={2}
            value={block.left}
            placeholder="예: 받는 분"
            onChange={(event) => update({ left: event.target.value }, `colleft:${block.id}`)}
          />
        </div>
        <div className="field">
          <label htmlFor={`col-right-${block.id}`} className="field-label field-label-sm">
            오른쪽 내용
          </label>
          <textarea
            id={`col-right-${block.id}`}
            className="textarea block-textarea"
            rows={2}
            value={block.right}
            placeholder="예: 보내는 분"
            onChange={(event) => update({ right: event.target.value }, `colright:${block.id}`)}
          />
        </div>
      </div>
      <div className="block-toolbar">
        <span className="toolbar-item">
          <span className="toolbar-label">크기</span>
          <NumberField
            value={block.fontSizePt}
            onValueChange={(value) => update({ fontSizePt: value }, `colsize:${block.id}`)}
            min={5}
            max={72}
            step={0.5}
            suffix="pt"
            className="number-sm"
            aria-label="2단 글자 크기"
          />
        </span>
        <button
          type="button"
          className={`tool-btn tool-bold${bold ? ' is-active' : ''}`}
          aria-label="2단 글자 굵게"
          aria-pressed={bold}
          onClick={() => update({ fontWeight: bold ? 500 : 700 })}
        >
          <Bold size={16} aria-hidden="true" />
        </button>
        <label className="toolbar-item">
          <span className="sr-only">2단 줄 간격</span>
          <select
            className="select select-xs"
            value={block.lineHeight}
            aria-label="2단 줄 간격"
            onChange={(event) => update({ lineHeight: Number(event.target.value) })}
          >
            {!hasLineHeight ? <option value={block.lineHeight}>기본 {block.lineHeight}</option> : null}
            {LINE_HEIGHT_OPTIONS.map((value) => (
              <option key={value} value={value}>
                줄 {value}
              </option>
            ))}
          </select>
        </label>
        <label className="color-field" title="2단 글자색">
          <span className="sr-only">2단 글자색</span>
          <input
            type="color"
            className="color-input"
            value={block.color}
            onChange={(event) => update({ color: event.target.value }, `colcolor:${block.id}`)}
          />
        </label>
        <span className="toolbar-item">
          <span className="toolbar-label">간격</span>
          <NumberField
            value={block.gapMm}
            onValueChange={(value) => update({ gapMm: value }, `colgap:${block.id}`)}
            min={0}
            max={30}
            step={0.5}
            suffix="mm"
            className="number-sm"
            aria-label="2단 사이 간격"
          />
        </span>
        <label className="checkbox-inline checkbox-sm">
          <input
            type="checkbox"
            checked={block.divider}
            onChange={(event) => update({ divider: event.target.checked })}
          />
          <span>세로 구분선</span>
        </label>
        {block.divider ? (
          <label className="color-field" title="구분선 색">
            <span className="sr-only">2단 구분선 색</span>
            <input
              type="color"
              className="color-input"
              value={block.dividerColor}
              onChange={(event) => update({ dividerColor: event.target.value }, `coldiv:${block.id}`)}
            />
          </label>
        ) : null}
      </div>
      <div className="block-toolbar">
        <span className="toolbar-label">왼쪽 정렬</span>
        <AlignButtons
          value={block.leftAlign}
          label="2단 왼쪽"
          onChange={(leftAlign) => update({ leftAlign })}
        />
        <span className="toolbar-label">오른쪽 정렬</span>
        <AlignButtons
          value={block.rightAlign}
          label="2단 오른쪽"
          onChange={(rightAlign) => update({ rightAlign })}
        />
      </div>
    </BlockCardShell>
  );
}

function TableBlockCard({
  block,
  onUpdate,
  move,
}: {
  block: TableBlock;
  onUpdate: ContentTabProps['onUpdate'];
  move?: BlockMove;
}) {
  const update = (patch: Partial<TableBlock>, group?: string) => {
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

  const setCell = (rowIndex: number, colIndex: number, value: string) => {
    const rows = block.rows.map((row, r) =>
      r === rowIndex ? row.map((cell, c) => (c === colIndex ? value : cell)) : row,
    );
    update({ rows }, `tablecell:${block.id}:${rowIndex}:${colIndex}`);
  };

  const setColumn = (colIndex: number, value: string) => {
    const columns = block.columns.map((column, c) => (c === colIndex ? value : column));
    update({ columns }, `tablecol:${block.id}:${colIndex}`);
  };

  const addRow = () => {
    if (block.rows.length >= 20) return;
    update({ rows: [...block.rows, block.columns.map(() => '')] });
  };

  const removeRow = (rowIndex: number) => {
    if (block.rows.length <= 1) return;
    update({ rows: block.rows.filter((_, r) => r !== rowIndex) });
  };

  const addColumn = () => {
    if (block.columns.length >= 8) return;
    update({
      columns: [...block.columns, `열 ${block.columns.length + 1}`],
      rows: block.rows.map((row) => [...row, '']),
    });
  };

  const removeColumn = (colIndex: number) => {
    if (block.columns.length <= 1) return;
    update({
      columns: block.columns.filter((_, c) => c !== colIndex),
      rows: block.rows.map((row) => row.filter((_, c) => c !== colIndex)),
    });
  };

  return (
    <BlockCardShell block={block} onUpdate={onUpdate} move={move}>
      <div className="table-editor-scroll">
        <table className="table-editor">
          <thead>
            <tr>
              <th scope="col">#</th>
              {block.columns.map((column, colIndex) => (
                <th key={colIndex} scope="col">
                  <div className="table-col-head">
                    <input
                      type="text"
                      className="table-cell-input"
                      value={column}
                      aria-label={`${block.label} ${colIndex + 1}열 제목`}
                      onChange={(event) => setColumn(colIndex, event.target.value)}
                    />
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      aria-label={`${colIndex + 1}열 삭제`}
                      disabled={block.columns.length <= 1}
                      onClick={() => removeColumn(colIndex)}
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  </div>
                </th>
              ))}
              <th scope="col">
                <span className="sr-only">행 삭제</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                <th scope="row">{rowIndex + 1}</th>
                {block.columns.map((_, colIndex) => (
                  <td key={colIndex}>
                    <input
                      type="text"
                      className="table-cell-input"
                      value={row[colIndex] ?? ''}
                      aria-label={`${block.label} ${rowIndex + 1}행 ${colIndex + 1}열`}
                      onChange={(event) => setCell(rowIndex, colIndex, event.target.value)}
                    />
                  </td>
                ))}
                <td>
                  <button
                    type="button"
                    className="icon-btn icon-btn-sm"
                    aria-label={`${rowIndex + 1}행 삭제`}
                    disabled={block.rows.length <= 1}
                    onClick={() => removeRow(rowIndex)}
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="table-editor-actions">
        <button type="button" className="btn btn-secondary btn-xs" onClick={addRow} disabled={block.rows.length >= 20}>
          <Plus size={14} aria-hidden="true" />
          행 추가
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-xs"
          onClick={addColumn}
          disabled={block.columns.length >= 8}
        >
          <Plus size={14} aria-hidden="true" />
          열 추가
        </button>
        <span className="field-hint">
          {block.rows.length}행 × {block.columns.length}열 (최대 20행 × 8열)
        </span>
      </div>
      <div className="block-toolbar">
        <label className="checkbox-inline checkbox-sm">
          <input
            type="checkbox"
            checked={block.headerRow}
            onChange={(event) => update({ headerRow: event.target.checked })}
          />
          <span>첫 행을 머리글로</span>
        </label>
        <span className="toolbar-item">
          <span className="toolbar-label">크기</span>
          <NumberField
            value={block.fontSizePt}
            onValueChange={(value) => update({ fontSizePt: value }, `tblsize:${block.id}`)}
            min={5}
            max={48}
            step={0.5}
            suffix="pt"
            className="number-sm"
            aria-label="표 글자 크기"
          />
        </span>
        <label className="color-field" title="표 글자색">
          <span className="sr-only">표 글자색</span>
          <input
            type="color"
            className="color-input"
            value={block.color}
            onChange={(event) => update({ color: event.target.value }, `tblcolor:${block.id}`)}
          />
        </label>
        <label className="color-field" title="표 테두리 색">
          <span className="sr-only">표 테두리 색</span>
          <input
            type="color"
            className="color-input"
            value={block.borderColor}
            onChange={(event) => update({ borderColor: event.target.value }, `tblborder:${block.id}`)}
          />
        </label>
        <span className="toolbar-item">
          <span className="toolbar-label">선</span>
          <NumberField
            value={block.borderThicknessMm}
            onValueChange={(value) => update({ borderThicknessMm: value }, `tblbw:${block.id}`)}
            min={0.05}
            max={2}
            step={0.05}
            suffix="mm"
            className="number-sm"
            aria-label="표 테두리 두께"
          />
        </span>
        <span className="toolbar-item">
          <span className="toolbar-label">셀 여백</span>
          <NumberField
            value={block.cellPaddingMm}
            onValueChange={(value) => update({ cellPaddingMm: value }, `tblpad:${block.id}`)}
            min={0}
            max={5}
            step={0.2}
            suffix="mm"
            className="number-sm"
            aria-label="표 셀 여백"
          />
        </span>
        <AlignButtons value={block.align} label="표" onChange={(align) => update({ align })} />
      </div>
    </BlockCardShell>
  );
}

export function ContentTab({ label, preset, onUpdate }: ContentTabProps) {
  const firstFillableId = label.blocks.find(
    (block) => block.kind === 'text' || block.kind === 'qr' || block.kind === 'barcode',
  )?.id;
  const canAdd = canAddBlock(label);

  const moveBlock = (index: number, dir: -1 | 1) => {
    onUpdate((current) => {
      const target = index + dir;
      if (target < 0 || target >= current.blocks.length) return current;
      const blocks = [...current.blocks];
      const [item] = blocks.splice(index, 1);
      blocks.splice(target, 0, item);
      return { ...current, blocks };
    });
  };

  const moveFor = (index: number): BlockMove => ({
    up: index > 0 ? () => moveBlock(index, -1) : undefined,
    down: index < label.blocks.length - 1 ? () => moveBlock(index, 1) : undefined,
  });

  const addBlock = (kind: 'text' | 'qr' | 'barcode' | 'divider' | 'image' | 'columns' | 'table') => {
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
            : kind === 'divider'
              ? createDividerBlock(label.blocks)
              : kind === 'image'
                ? createImageBlock(label.blocks)
                : kind === 'columns'
                  ? createColumnsBlock(label.blocks)
                  : createTableBlock(label.blocks);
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

  const updateFree = (block: LabelBlock, index: number, patch: { xMm?: number; yMm?: number; widthMm?: number }, group: string) => {
    const fallbackWidth = Math.max(10, preset.labelWidthMm - label.paddingMm * 2);
    const base = block.free ?? {
      xMm: label.paddingMm,
      yMm: Math.min(label.paddingMm + index * 13, Math.max(label.paddingMm, preset.labelHeightMm - label.paddingMm - 8)),
      widthMm: fallbackWidth,
    };
    onUpdate(
      (current) => ({
        ...current,
        blocks: current.blocks.map((item) =>
          item.id === block.id ? ({ ...item, free: { ...base, ...patch } }) : item,
        ),
      }),
      { group },
    );
  };

  return (
    <div className="tab-panel">
      {label.layoutMode === 'free' ? (
        <section className="free-positions" aria-labelledby="free-pos-title">
          <div className="sheet-tab-head">
            <h3 id="free-pos-title">자유 위치 (mm)</h3>
            <span className="chip">자유 위치 모드</span>
          </div>
          <p className="field-hint">
            각 블록의 왼쪽 위 기준 X·Y 위치와 너비입니다. 미리보기에서 블록을 직접 끌어 옮길 수도 있습니다.
          </p>
          <ul className="free-pos-list">
            {label.blocks.map((block, index) => {
              const fallbackWidth = Math.max(10, preset.labelWidthMm - label.paddingMm * 2);
              const base = block.free ?? {
                xMm: label.paddingMm,
                yMm: Math.min(
                  label.paddingMm + index * 13,
                  Math.max(label.paddingMm, preset.labelHeightMm - label.paddingMm - 8),
                ),
                widthMm: fallbackWidth,
              };
              return (
                <li key={block.id} className="free-pos-item">
                  <span className="free-pos-name">
                    <span className="block-kind-icon" aria-hidden="true">
                      {blockIcon(block.kind)}
                    </span>
                    {block.label}
                  </span>
                  <div className="free-pos-fields">
                    <label className="free-pos-field">
                      <span>X</span>
                      <NumberField
                        value={base.xMm}
                        onValueChange={(value) => updateFree(block, index, { xMm: value }, `free:${block.id}:x`)}
                        min={0}
                        max={Math.max(0, preset.labelWidthMm - 5)}
                        step={0.5}
                        suffix="mm"
                        className="number-sm"
                        aria-label={`${block.label} X 위치`}
                      />
                    </label>
                    <label className="free-pos-field">
                      <span>Y</span>
                      <NumberField
                        value={base.yMm}
                        onValueChange={(value) => updateFree(block, index, { yMm: value }, `free:${block.id}:y`)}
                        min={0}
                        max={Math.max(0, preset.labelHeightMm - 3)}
                        step={0.5}
                        suffix="mm"
                        className="number-sm"
                        aria-label={`${block.label} Y 위치`}
                      />
                    </label>
                    <label className="free-pos-field">
                      <span>너비</span>
                      <NumberField
                        value={base.widthMm}
                        onValueChange={(value) => updateFree(block, index, { widthMm: value }, `free:${block.id}:w`)}
                        min={5}
                        max={preset.labelWidthMm}
                        step={0.5}
                        suffix="mm"
                        className="number-sm"
                        aria-label={`${block.label} 너비`}
                      />
                    </label>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {label.blocks.length === 0 ? (
        <div className="empty-panel">
          <p>이 라벨에는 블록이 없습니다. 아래에서 텍스트·이미지·2단·표·QR·바코드·구분선을 추가하세요.</p>
        </div>
      ) : null}

      <div className="block-list">
        {label.blocks.map((block, index) => {
          const move = moveFor(index);
          if (block.kind === 'text') {
            return (
              <TextBlockCard
                key={block.id}
                block={block}
                onUpdate={onUpdate}
                autoFocus={block.id === firstFillableId}
                move={move}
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
                move={move}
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
                move={move}
              />
            );
          }
          if (block.kind === 'image') {
            return <ImageBlockCard key={block.id} block={block} onUpdate={onUpdate} move={move} />;
          }
          if (block.kind === 'columns') {
            return <ColumnsBlockCard key={block.id} block={block} onUpdate={onUpdate} move={move} />;
          }
          if (block.kind === 'table') {
            return <TableBlockCard key={block.id} block={block} onUpdate={onUpdate} move={move} />;
          }
          return <DividerBlockCard key={block.id} block={block} onUpdate={onUpdate} move={move} />;
        })}
      </div>

      <section className="add-block" aria-labelledby="add-block-title">
        <div className="add-block-head">
          <h3 id="add-block-title">블록 추가</h3>
          <span className="field-hint">
            {label.blocks.length} / 12개{!canAdd ? ' · 최대 개수에 도달했습니다' : ''}
          </span>
        </div>
        <div className="add-block-grid add-block-grid-7">
          <button type="button" className="add-block-btn" onClick={() => addBlock('text')} disabled={!canAdd}>
            <Type size={17} aria-hidden="true" />
            텍스트
          </button>
          <button type="button" className="add-block-btn" onClick={() => addBlock('image')} disabled={!canAdd}>
            <ImageIcon size={17} aria-hidden="true" />
            이미지
          </button>
          <button type="button" className="add-block-btn" onClick={() => addBlock('columns')} disabled={!canAdd}>
            <Columns2 size={17} aria-hidden="true" />
            2단
          </button>
          <button type="button" className="add-block-btn" onClick={() => addBlock('table')} disabled={!canAdd}>
            <Table2 size={17} aria-hidden="true" />
            표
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
