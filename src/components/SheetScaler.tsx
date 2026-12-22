import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { MM_TO_PX, SHEET_GEOMETRY } from '../lib/geometry';

interface SheetScalerProps {
  /** contain: 컨테이너 안에 가로·세로 모두 맞춤 / width: 너비에 맞추고 높이는 비율대로 */
  fit: 'contain' | 'width';
  paddingPx?: number;
  maxScale?: number;
  minScale?: number;
  className?: string;
  children: (scale: number) => ReactNode;
}

const SHEET_WIDTH_PX = SHEET_GEOMETRY.widthMm * MM_TO_PX;
const SHEET_HEIGHT_PX = SHEET_GEOMETRY.heightMm * MM_TO_PX;

/**
 * A4 시트(210×297mm)를 컨테이너 크기에 맞춰 transform: scale로 줄여 보여준다.
 * 시트 자체는 항상 실제 mm 크기로 레이아웃되므로 화면과 인쇄 좌표가 일치한다.
 */
export function SheetScaler({
  fit,
  paddingPx = 0,
  maxScale = 1,
  minScale = 0.2,
  className = '',
  children,
}: SheetScalerProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);

  useLayoutEffect(() => {
    const outer = outerRef.current;
    if (!outer) return undefined;
    const compute = () => {
      const rect = outer.getBoundingClientRect();
      if (rect.width <= 0) return;
      let next: number;
      if (fit === 'width') {
        next = (rect.width - paddingPx * 2) / SHEET_WIDTH_PX;
      } else {
        if (rect.height <= 0) return;
        next = Math.min(
          (rect.width - paddingPx * 2) / SHEET_WIDTH_PX,
          (rect.height - paddingPx * 2) / SHEET_HEIGHT_PX,
        );
      }
      next = Math.min(maxScale, Math.max(minScale, next));
      setScale((previous) => (Math.abs(previous - next) < 0.002 ? previous : next));
    };
    compute();
    const observer = new ResizeObserver(compute);
    observer.observe(outer);
    return () => observer.disconnect();
  }, [fit, paddingPx, maxScale, minScale]);

  const width = SHEET_WIDTH_PX * scale;
  const height = SHEET_HEIGHT_PX * scale;

  return (
    <div ref={outerRef} className={`sheet-scaler sheet-scaler-${fit} ${className}`.trim()}>
      <div className="sheet-scaler-frame" style={{ width, height }}>
        <div
          className="sheet-scaler-inner"
          style={{ width: SHEET_WIDTH_PX, height: SHEET_HEIGHT_PX, transform: `scale(${scale})` }}
        >
          {children(scale)}
        </div>
      </div>
    </div>
  );
}
