import { useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { SHEET_GEOMETRY, SLOT_COUNT, mm, slotAriaLabel, slotRectMm } from '../lib/geometry';
import { getLabelSummary, hasPrintableContent } from '../lib/templates';
import type { OffsetMm, Sheet } from '../lib/types';
import { LabelView } from './LabelView';

interface SheetSurfaceProps {
  page: Sheet;
  mode: 'screen' | 'print';
  offset?: OffsetMm;
  selectedSlotIndex?: number;
  onSelectSlot?: (slotIndex: number) => void;
  showGuides?: boolean;
  /** false이면 시작 화면 시각 자료처럼 선택 버튼 없이 정적으로 표시한다. */
  interactive?: boolean;
}

const ZERO_OFFSET: OffsetMm = { x: 0, y: 0 };

/**
 * A4 210×297mm 시트 한 장. 화면과 인쇄가 같은 좌표 계산(slotRectMm)을 쓴다.
 * - screen: 재단 가이드, 라벨 번호, 선택 테두리, 키보드 방향키 이동 포함
 * - print: 가이드·번호·버튼 없이, 빈 라벨은 제외하고 보정 오프셋을 적용
 */
export function SheetSurface({
  page,
  mode,
  offset = ZERO_OFFSET,
  selectedSlotIndex = 0,
  onSelectSlot,
  showGuides = true,
  interactive = true,
}: SheetSurfaceProps) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    switch (event.key) {
      case 'ArrowRight':
        next = index % 2 === 0 ? index + 1 : index;
        break;
      case 'ArrowLeft':
        next = index % 2 === 1 ? index - 1 : index;
        break;
      case 'ArrowDown':
        next = index + 2 < SLOT_COUNT ? index + 2 : index;
        break;
      case 'ArrowUp':
        next = index - 2 >= 0 ? index - 2 : index;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = SLOT_COUNT - 1;
        break;
      default:
        return;
    }
    if (next !== index) {
      event.preventDefault();
      onSelectSlot?.(next);
      buttonRefs.current[next]?.focus();
    }
  };

  const sheetStyle: CSSProperties = {
    width: mm(SHEET_GEOMETRY.widthMm),
    height: mm(SHEET_GEOMETRY.heightMm),
  };

  if (mode === 'print') {
    return (
      <div className="sheet sheet-print" style={sheetStyle} data-print-sheet="true">
        {page.slots.map((label, index) => {
          if (!hasPrintableContent(label)) return null;
          const rect = slotRectMm(index, offset);
          const slotStyle: CSSProperties = {
            left: mm(rect.xMm),
            top: mm(rect.yMm),
            width: mm(rect.widthMm),
            height: mm(rect.heightMm),
          };
          return (
            <div key={label.id} className="print-slot" style={slotStyle}>
              <LabelView label={label} mode="print" />
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className="sheet sheet-screen"
      style={sheetStyle}
      data-guides={showGuides ? 'true' : 'false'}
      data-testid="sheet-surface"
      aria-hidden={interactive ? undefined : 'true'}
    >
      {page.slots.map((label, index) => {
        const rect = slotRectMm(index);
        const selected = selectedSlotIndex === index;
        const filled = hasPrintableContent(label);
        const summary = filled ? getLabelSummary(label) : '';
        const slotStyle: CSSProperties = {
          left: mm(rect.xMm),
          top: mm(rect.yMm),
          width: mm(rect.widthMm),
          height: mm(rect.heightMm),
        };
        const ariaLabel = `${slotAriaLabel(index)}${selected ? ', 선택됨' : ''}, ${
          filled ? summary : '비어 있음'
        }`;
        return (
          <div
            key={label.id}
            className={`slot${selected ? ' is-selected' : ''}`}
            style={slotStyle}
            data-slot-index={index}
          >
            <LabelView label={label} mode="screen" selected={selected} />
            {!filled && !selected ? (
              <span className="slot-empty-hint" aria-hidden="true">
                빈 라벨
              </span>
            ) : null}
            <span className="slot-guide" aria-hidden="true" />
            <span className="slot-number" aria-hidden="true">
              {index + 1}
            </span>
            {interactive ? (
              <button
                type="button"
                ref={(element) => {
                  buttonRefs.current[index] = element;
                }}
                className="slot-button"
                aria-pressed={selected}
                aria-label={ariaLabel}
                onClick={() => onSelectSlot?.(index)}
                onKeyDown={(event) => handleKeyDown(event, index)}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
