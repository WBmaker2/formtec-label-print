import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { buildBarcodeArt } from '../lib/barcode';
import { MIN_FIT_SCALE } from '../lib/geometry';
import { getBuiltinPreset } from '../lib/presets';
import { buildQrMatrix, qrViewBox } from '../lib/qr';
import { hasPrintableContent, isValidBarcodeValue } from '../lib/templates';
import type {
  AssetRecord,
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

interface LabelMetrics {
  overflow: boolean;
  fitScale: number;
}

interface LabelViewProps {
  label: LabelData;
  mode: 'screen' | 'print';
  preset?: SheetPreset;
  /** 화면에서 선택된 라벨이면 빈 라벨일 때 템플릿 자리표시자를 보여준다. */
  selected?: boolean;
  /** 자유 위치 모드에서 블록 드래그 편집 허용 */
  freeEdit?: boolean;
  onMoveBlock?: (blockId: string, xMm: number, yMm: number) => void;
  onMetrics?: (metrics: LabelMetrics) => void;
}

interface DragState {
  blockId: string;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  originX: number;
  originY: number;
  currentX: number;
  currentY: number;
  mmPerPx: number;
}

function blockHasRenderValue(block: LabelBlock): boolean {
  switch (block.kind) {
    case 'divider':
      return true;
    case 'text':
    case 'qr':
    case 'barcode':
      return block.value.trim().length > 0;
    case 'image':
      return Boolean(block.assetId);
    case 'columns':
      return block.left.trim().length > 0 || block.right.trim().length > 0;
    case 'table':
      return block.rows.some((row) => row.some((cell) => cell.trim().length > 0));
    default:
      return false;
  }
}

function useFontsReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    if (typeof document === 'undefined' || !document.fonts) {
      setReady(true);
      return undefined;
    }
    document.fonts.ready.then(() => {
      if (alive) setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);
  return ready;
}

function TextBlockView({ block, placeholder }: { block: TextBlock; placeholder: boolean }) {
  const style: CSSProperties = {
    fontSize: `calc(var(--fit, 1) * ${block.fontSizePt}pt)`,
    fontWeight: block.fontWeight,
    textAlign: block.align,
    lineHeight: block.lineHeight,
    color: block.color,
  };
  return (
    <div className={`lb-text${placeholder ? ' lb-placeholder' : ''}`} style={style}>
      {placeholder ? block.placeholder || block.label : block.value}
    </div>
  );
}

function QrBlockView({ block, placeholder }: { block: QrBlock; placeholder: boolean }) {
  const matrix = useMemo(
    () => (placeholder ? null : buildQrMatrix(block.value, block.errorCorrection)),
    [block.value, block.errorCorrection, placeholder],
  );
  const boxStyle: CSSProperties = {
    width: `calc(var(--fit, 1) * ${block.sizeMm}mm)`,
    height: `calc(var(--fit, 1) * ${block.sizeMm}mm)`,
  };
  if (placeholder) {
    return (
      <div className={`lb-row lb-row-${block.align}`}>
        <div className="lb-qr-placeholder" style={boxStyle}>
          QR
        </div>
      </div>
    );
  }
  if (!matrix) {
    return (
      <div className={`lb-row lb-row-${block.align}`}>
        <div className="lb-qr-placeholder lb-invalid" style={boxStyle}>
          QR 오류
        </div>
      </div>
    );
  }
  return (
    <div className={`lb-row lb-row-${block.align}`}>
      <div className="lb-qr" style={boxStyle}>
        <svg viewBox={qrViewBox(matrix.count)} shapeRendering="crispEdges" role="presentation" focusable="false">
          <rect x={-4} y={-4} width={matrix.count + 8} height={matrix.count + 8} fill="#ffffff" />
          <path d={matrix.path} fill="#000000" />
        </svg>
      </div>
    </div>
  );
}

function BarcodeBlockView({ block, placeholder }: { block: BarcodeBlock; placeholder: boolean }) {
  const art = useMemo(
    () => (placeholder ? null : buildBarcodeArt(block.value, block.heightMm)),
    [block.value, block.heightMm, placeholder],
  );
  if (placeholder) {
    return (
      <div className={`lb-row lb-row-${block.align}`}>
        <div
          className="lb-barcode-placeholder"
          style={{ height: `calc(var(--fit, 1) * ${block.heightMm}mm)` }}
        >
          바코드
        </div>
      </div>
    );
  }
  if (!art) {
    const message = isValidBarcodeValue(block.value) ? '바코드 오류' : '영문·숫자만 입력';
    return (
      <div className={`lb-row lb-row-${block.align}`}>
        <div
          className="lb-barcode-placeholder lb-invalid"
          style={{ height: `calc(var(--fit, 1) * ${block.heightMm}mm)` }}
        >
          {message}
        </div>
      </div>
    );
  }
  const widthExpr = `min(100%, calc(var(--fit, 1) * ${(block.heightMm * art.ratio).toFixed(2)}mm))`;
  return (
    <div className={`lb-row lb-row-${block.align}`}>
      <div className="lb-barcode" style={{ width: widthExpr }}>
        <div
          className="lb-barcode-art"
          style={{ aspectRatio: String(art.ratio) }}
          dangerouslySetInnerHTML={{ __html: art.svg }}
        />
        {block.showText ? (
          <div className="lb-barcode-text" style={{ fontSize: 'calc(var(--fit, 1) * 7.5pt)' }}>
            {block.value.trim()}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function DividerBlockView({ block }: { block: DividerBlock }) {
  return (
    <div
      className="lb-divider"
      style={{
        height: `calc(var(--fit, 1) * ${block.thicknessMm}mm)`,
        background: block.color,
      }}
    />
  );
}

function ImageBlockView({
  block,
  placeholder,
  assets,
  onImageLoad,
}: {
  block: ImageBlock;
  placeholder: boolean;
  assets: Record<string, AssetRecord>;
  onImageLoad: () => void;
}) {
  const asset = block.assetId ? assets[block.assetId] : undefined;
  if (placeholder) {
    return (
      <div className={`lb-row lb-row-${block.align}`}>
        <div
          className="lb-image-placeholder"
          style={{ width: `calc(var(--fit, 1) * ${block.widthMm}mm)` }}
        >
          이미지
        </div>
      </div>
    );
  }
  if (!asset) {
    return (
      <div className={`lb-row lb-row-${block.align}`}>
        <div
          className="lb-image-placeholder lb-invalid"
          style={{ width: `calc(var(--fit, 1) * ${block.widthMm}mm)` }}
        >
          이미지 없음
        </div>
      </div>
    );
  }
  return (
    <div className={`lb-row lb-row-${block.align}`}>
      <img
        className="lb-image"
        src={asset.dataUrl}
        alt=""
        draggable={false}
        onLoad={onImageLoad}
        style={{
          width: `calc(var(--fit, 1) * ${block.widthMm}mm)`,
          opacity: block.opacity,
          filter: block.grayscale ? 'grayscale(1)' : undefined,
        }}
      />
    </div>
  );
}

function ColumnsBlockView({ block, placeholder }: { block: ColumnsBlock; placeholder: boolean }) {
  const style: CSSProperties = {
    fontSize: `calc(var(--fit, 1) * ${block.fontSizePt}pt)`,
    fontWeight: block.fontWeight,
    lineHeight: block.lineHeight,
    color: block.color,
    columnGap: `calc(var(--fit, 1) * ${block.gapMm}mm)`,
  };
  const left = block.left || (placeholder ? '왼쪽 내용' : '');
  const right = block.right || (placeholder ? '오른쪽 내용' : '');
  return (
    <div className={`lb-columns${placeholder ? ' lb-placeholder' : ''}`} style={style}>
      <div className="lb-col" style={{ textAlign: block.leftAlign }}>
        {left || '\u00A0'}
      </div>
      {block.divider ? (
        <div
          className="lb-col-divider"
          style={{ background: block.dividerColor, width: 'calc(var(--fit, 1) * 0.25mm)' }}
          aria-hidden="true"
        />
      ) : null}
      <div className="lb-col" style={{ textAlign: block.rightAlign }}>
        {right || '\u00A0'}
      </div>
    </div>
  );
}

function TableBlockView({ block, placeholder }: { block: TableBlock; placeholder: boolean }) {
  const columns = block.columns.length > 0 ? block.columns : ['항목', '내용'];
  const rows = block.rows.length > 0 ? block.rows : [columns.map(() => '')];
  const border = `calc(var(--fit, 1) * ${block.borderThicknessMm}mm) solid ${block.borderColor}`;
  const cellStyle = (align: 'left' | 'center' | 'right'): CSSProperties => ({
    border,
    padding: `calc(var(--fit, 1) * ${block.cellPaddingMm}mm)`,
    textAlign: align,
  });
  return (
    <table
      className={`lb-table${placeholder ? ' lb-placeholder' : ''}`}
      style={{
        fontSize: `calc(var(--fit, 1) * ${block.fontSizePt}pt)`,
        color: block.color,
      }}
    >
      {block.headerRow ? (
        <thead>
          <tr>
            {columns.map((column, colIndex) => (
              <th key={colIndex} scope="col" style={cellStyle(block.align)}>
                {column || '\u00A0'}
              </th>
            ))}
          </tr>
        </thead>
      ) : null}
      <tbody>
        {rows.map((row, rowIndex) => (
          <tr key={rowIndex}>
            {columns.map((_, colIndex) => {
              const cell = row[colIndex] ?? '';
              return (
                <td key={colIndex} style={cellStyle(block.align)}>
                  {cell || (placeholder ? '—' : '\u00A0')}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * 라벨 한 칸의 실제 렌더러. 화면 미리보기와 인쇄가 같은 컴포넌트를 사용한다.
 * 자동 맞춤은 라벨 내용 높이를 측정해 CSS 변수 --fit을 0.04씩 줄여가며 계산한다.
 * 자유 위치 모드에서는 블록을 절대 좌표로 배치하고 화면에서 드래그할 수 있다.
 */
export function LabelView({
  label,
  mode,
  preset = getBuiltinPreset('3114'),
  selected = false,
  freeEdit = false,
  onMoveBlock,
  onMetrics,
}: LabelViewProps) {
  const labelRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const onMetricsRef = useRef(onMetrics);
  onMetricsRef.current = onMetrics;
  const fontsReady = useFontsReady();
  const assets = useAppStore((state) => state.assets);
  const [imageEpoch, setImageEpoch] = useState(0);
  const [fitScale, setFitScale] = useState(1);
  const [overflow, setOverflow] = useState(false);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);

  const printable = hasPrintableContent(label);
  const placeholderMode = mode === 'screen' && selected && !printable;
  const freeMode = label.layoutMode === 'free';

  useEffect(() => {
    const handleImageLoad = () => setImageEpoch((value) => value + 1);
    window.addEventListener('label-image-load', handleImageLoad);
    return () => window.removeEventListener('label-image-load', handleImageLoad);
  }, []);

  const printBlocks = useMemo(() => {
    if (mode !== 'print') return [];
    return label.blocks.filter((block) => {
      if (!block.visible) return false;
      if (block.kind === 'divider') return true;
      if (block.kind === 'text') return block.value.trim().length > 0;
      if (block.kind === 'qr') return buildQrMatrix(block.value, block.errorCorrection) !== null;
      if (block.kind === 'barcode') return isValidBarcodeValue(block.value);
      if (block.kind === 'image') return Boolean(block.assetId && assets[block.assetId]);
      if (block.kind === 'columns') return block.left.trim().length > 0 || block.right.trim().length > 0;
      if (block.kind === 'table') return block.rows.some((row) => row.some((cell) => cell.trim().length > 0));
      return false;
    });
  }, [label.blocks, mode, assets]);

  const screenBlocks = placeholderMode
    ? label.blocks.filter((block) => block.visible)
    : label.blocks.filter((block) => block.visible && blockHasRenderValue(block));

  const blocks = mode === 'print' ? printBlocks : screenBlocks;

  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    el.style.setProperty('--fit', '1');

    if (freeMode) {
      let nextOverflow = false;
      if (printable && !placeholderMode && labelRef.current) {
        const labelRect = labelRef.current.getBoundingClientRect();
        const blockEls = labelRef.current.querySelectorAll<HTMLElement>('.free-block');
        for (const blockEl of blockEls) {
          const rect = blockEl.getBoundingClientRect();
          if (
            rect.left < labelRect.left - 0.6 ||
            rect.top < labelRect.top - 0.6 ||
            rect.right > labelRect.right + 0.6 ||
            rect.bottom > labelRect.bottom + 0.6
          ) {
            nextOverflow = true;
            break;
          }
        }
      }
      setFitScale(1);
      setOverflow(nextOverflow);
      onMetricsRef.current?.({ overflow: nextOverflow, fitScale: 1 });
      return;
    }

    if (!printable) {
      setFitScale(1);
      setOverflow(false);
      onMetricsRef.current?.({ overflow: false, fitScale: 1 });
      return;
    }
    if (!label.autoFit) {
      const nextOverflow = el.scrollHeight > el.clientHeight + 1;
      setFitScale(1);
      setOverflow(nextOverflow);
      onMetricsRef.current?.({ overflow: nextOverflow, fitScale: 1 });
      return;
    }
    let scale = 1;
    while (scale > MIN_FIT_SCALE && el.scrollHeight > el.clientHeight + 1) {
      scale = Math.round((scale - 0.04) * 100) / 100;
      el.style.setProperty('--fit', String(scale));
    }
    const nextOverflow = el.scrollHeight > el.clientHeight + 1;
    setFitScale(scale);
    setOverflow(nextOverflow);
    onMetricsRef.current?.({ overflow: nextOverflow, fitScale: scale });
  }, [label, mode, printable, placeholderMode, selected, fontsReady, freeMode, imageEpoch]);

  if (mode === 'print' && printBlocks.length === 0) return null;
  if (mode === 'screen' && !placeholderMode && !printable) return null;

  const rootStyle: CSSProperties = { background: label.background };
  const fallbackFree = (index: number) => {
    const width = Math.max(10, preset.labelWidthMm - label.paddingMm * 2);
    return {
      xMm: label.paddingMm,
      yMm: Math.min(label.paddingMm + index * 13, Math.max(label.paddingMm, preset.labelHeightMm - label.paddingMm - 8)),
      widthMm: width,
    };
  };

  const handlePointerDown = (
    event: ReactPointerEvent<HTMLDivElement>,
    block: LabelBlock,
    index: number,
  ) => {
    if (!freeEdit || !onMoveBlock || mode !== 'screen') return;
    if (!labelRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = labelRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const origin = block.free ?? fallbackFree(index);
    const next: DragState = {
      blockId: block.id,
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      originX: origin.xMm,
      originY: origin.yMm,
      currentX: origin.xMm,
      currentY: origin.yMm,
      mmPerPx: preset.labelWidthMm / rect.width,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragRef.current = next;
    setDrag(next);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>, block: LabelBlock) => {
    const current = dragRef.current;
    if (!current || current.blockId !== block.id || current.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const nextX = Math.min(
      Math.max(0, current.originX + (event.clientX - current.startClientX) * current.mmPerPx),
      Math.max(0, preset.labelWidthMm - 5),
    );
    const nextY = Math.min(
      Math.max(0, current.originY + (event.clientY - current.startClientY) * current.mmPerPx),
      Math.max(0, preset.labelHeightMm - 3),
    );
    const next = {
      ...current,
      currentX: Math.round(nextX * 10) / 10,
      currentY: Math.round(nextY * 10) / 10,
    };
    dragRef.current = next;
    setDrag(next);
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>, block: LabelBlock) => {
    const current = dragRef.current;
    if (!current || current.blockId !== block.id || current.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    dragRef.current = null;
    setDrag(null);
    onMoveBlock?.(block.id, current.currentX, current.currentY);
  };

  const renderBlock = (block: LabelBlock): ReactNode => {
    switch (block.kind) {
      case 'text':
        return <TextBlockView block={block} placeholder={placeholderMode} />;
      case 'qr':
        return <QrBlockView block={block} placeholder={placeholderMode} />;
      case 'barcode':
        return <BarcodeBlockView block={block} placeholder={placeholderMode} />;
      case 'divider':
        return <DividerBlockView block={block} />;
      case 'image':
        return (
          <ImageBlockView
            block={block}
            placeholder={placeholderMode}
            assets={assets}
            onImageLoad={() => window.dispatchEvent(new Event('label-image-load'))}
          />
        );
      case 'columns':
        return <ColumnsBlockView block={block} placeholder={placeholderMode} />;
      case 'table':
        return <TableBlockView block={block} placeholder={placeholderMode} />;
      default:
        return null;
    }
  };

  const contentStyle: CSSProperties = freeMode
    ? { padding: 0, gap: 0 }
    : {
        padding: `${label.paddingMm}mm`,
        gap: `calc(var(--fit, 1) * ${label.gapMm}mm)`,
      };

  return (
    <div
      ref={labelRef}
      className={`label label-${mode}${selected ? ' is-selected' : ''}${placeholderMode ? ' is-placeholder' : ''}${
        freeMode ? ' is-free' : ''
      }${freeMode && freeEdit && mode === 'screen' ? ' is-free-editing' : ''}`}
      style={rootStyle}
      aria-hidden={mode === 'screen' ? 'true' : undefined}
    >
      {label.frame.enabled ? (
        <div className="label-frame" style={{ borderColor: label.frame.color }} aria-hidden="true" />
      ) : null}
      <div
        ref={contentRef}
        className={`label-content${freeMode ? ' label-free' : ''}`}
        style={contentStyle}
      >
        {blocks.length === 0 && placeholderMode ? (
          <div className="label-empty-note">내용을 입력하세요</div>
        ) : freeMode ? (
          blocks.map((block, index) => {
            const base = block.free ?? fallbackFree(index);
            const position =
              drag && drag.blockId === block.id
                ? { ...base, xMm: drag.currentX, yMm: drag.currentY }
                : base;
            const freeStyle: CSSProperties = {
              left: `${position.xMm}mm`,
              top: `${position.yMm}mm`,
              width: `${position.widthMm}mm`,
            };
            return (
              <div
                key={block.id}
                className={`free-block${drag?.blockId === block.id ? ' is-dragging' : ''}`}
                style={freeStyle}
                data-block-id={block.id}
                onPointerDown={(event) => handlePointerDown(event, block, index)}
                onPointerMove={(event) => handlePointerMove(event, block)}
                onPointerUp={(event) => handlePointerUp(event, block)}
                onPointerCancel={(event) => handlePointerUp(event, block)}
              >
                {renderBlock(block)}
              </div>
            );
          })
        ) : (
          blocks.map((block) => (
            <div key={block.id} className="flow-block">
              {renderBlock(block)}
            </div>
          ))
        )}
      </div>
      {mode === 'screen' && overflow && printable ? (
        <span className="label-badge label-badge-warning">내용 넘침</span>
      ) : null}
      {mode === 'screen' && selected && printable && !freeMode && label.autoFit && fitScale < 0.99 ? (
        <span className="label-badge label-badge-fit">자동 맞춤 {Math.round(fitScale * 100)}%</span>
      ) : null}
    </div>
  );
}
