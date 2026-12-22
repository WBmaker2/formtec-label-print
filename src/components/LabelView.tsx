import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { buildBarcodeArt } from '../lib/barcode';
import { MIN_FIT_SCALE } from '../lib/geometry';
import { buildQrMatrix, qrViewBox } from '../lib/qr';
import { hasPrintableContent, isValidBarcodeValue } from '../lib/templates';
import type { BarcodeBlock, DividerBlock, LabelBlock, LabelData, QrBlock, TextBlock } from '../lib/types';

interface LabelViewProps {
  label: LabelData;
  mode: 'screen' | 'print';
  /** 화면에서 선택된 라벨이면 빈 라벨일 때 템플릿 자리표시자를 보여준다. */
  selected?: boolean;
}

function blockHasValue(block: LabelBlock): boolean {
  if (block.kind === 'divider') return true;
  return block.value.trim().length > 0;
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
          // bwip-js가 만든 자체 SVG (외부 입력은 텍스트로만 전달되어 안전)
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

/**
 * 라벨 한 칸의 실제 렌더러. 화면 미리보기와 인쇄가 같은 컴포넌트를 사용한다.
 * 자동 맞춤은 라벨 내용 높이를 측정해 CSS 변수 --fit을 0.04씩 줄여가며 계산한다.
 */
export function LabelView({ label, mode, selected = false }: LabelViewProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const fontsReady = useFontsReady();
  const [fitScale, setFitScale] = useState(1);
  const [overflow, setOverflow] = useState(false);

  const printable = hasPrintableContent(label);
  const placeholderMode = mode === 'screen' && selected && !printable;

  const printBlocks = useMemo(() => {
    if (mode !== 'print') return [];
    return label.blocks.filter((block) => {
      if (!block.visible) return false;
      if (block.kind === 'divider') return true;
      if (block.kind === 'text') return block.value.trim().length > 0;
      if (block.kind === 'qr') return buildQrMatrix(block.value, block.errorCorrection) !== null;
      if (block.kind === 'barcode') return isValidBarcodeValue(block.value);
      return false;
    });
  }, [label.blocks, mode]);

  const screenBlocks = placeholderMode
    ? label.blocks.filter((block) => block.visible)
    : label.blocks.filter((block) => block.visible && blockHasValue(block));

  const blocks = mode === 'print' ? printBlocks : screenBlocks;

  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    el.style.setProperty('--fit', '1');

    if (mode === 'print' || !printable) {
      setFitScale(1);
      setOverflow(false);
      return;
    }
    if (!label.autoFit) {
      setFitScale(1);
      setOverflow(el.scrollHeight > el.clientHeight + 1);
      return;
    }
    let scale = 1;
    while (scale > MIN_FIT_SCALE && el.scrollHeight > el.clientHeight + 1) {
      scale = Math.round((scale - 0.04) * 100) / 100;
      el.style.setProperty('--fit', String(scale));
    }
    setFitScale(scale);
    setOverflow(el.scrollHeight > el.clientHeight + 1);
  }, [label, mode, printable, placeholderMode, selected, fontsReady]);

  if (mode === 'print' && printBlocks.length === 0) return null;
  if (mode === 'screen' && !placeholderMode && !printable) return null;

  const rootStyle: CSSProperties = {
    background: label.background,
  };

  return (
    <div
      className={`label label-${mode}${selected ? ' is-selected' : ''}${placeholderMode ? ' is-placeholder' : ''}`}
      style={rootStyle}
      aria-hidden={mode === 'screen' ? 'true' : undefined}
    >
      {label.frame.enabled ? (
        <div className="label-frame" style={{ borderColor: label.frame.color }} aria-hidden="true" />
      ) : null}
      <div
        ref={contentRef}
        className="label-content"
        style={{
          padding: `${label.paddingMm}mm`,
          gap: `calc(var(--fit, 1) * ${label.gapMm}mm)`,
        }}
      >
        {blocks.length === 0 && placeholderMode ? (
          <div className="label-empty-note">내용을 입력하세요</div>
        ) : (
          blocks.map((block) => {
            if (block.kind === 'text') {
              return <TextBlockView key={block.id} block={block} placeholder={placeholderMode} />;
            }
            if (block.kind === 'qr') {
              return <QrBlockView key={block.id} block={block} placeholder={placeholderMode} />;
            }
            if (block.kind === 'barcode') {
              return <BarcodeBlockView key={block.id} block={block} placeholder={placeholderMode} />;
            }
            return <DividerBlockView key={block.id} block={block} />;
          })
        )}
      </div>
      {mode === 'screen' && overflow && printable ? (
        <span className="label-badge label-badge-warning">내용 넘침</span>
      ) : null}
      {mode === 'screen' && selected && printable && label.autoFit && fitScale < 0.99 ? (
        <span className="label-badge label-badge-fit">자동 맞춤 {Math.round(fitScale * 100)}%</span>
      ) : null}
    </div>
  );
}
