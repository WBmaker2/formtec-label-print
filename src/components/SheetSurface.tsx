import { useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { mm, slotAriaLabel, slotIndexToRowCol, slotRectMm } from '../lib/geometry';
import { slotCount } from '../lib/presets';
import { getLabelSummary, hasPrintableContent } from '../lib/templates';
import type { OffsetMm, Sheet, SheetPreset } from '../lib/types';
import { LabelView } from './LabelView';

interface SheetSurfaceProps {
  preset: SheetPreset;
  page: Sheet;
  mode: 'screen' | 'print';
  offset?: OffsetMm;
  selectedSlotIndex?: number;
  onSelectSlot?: (slotIndex: number) => void;
  showGuides?: boolean;
  /** false이면 시작 화면 시각 자료처럼 선택 버튼 없이 정적으로 표시한다. */
  interactive?: boolean;
  /** 자유 위치 모드에서 블록 드래그를 허용할지 */
  freeEdit?: boolean;
  onMoveBlock?: (blockId: string, xMm: number, yMm: number) => void;
}

const ZERO_OFFSET: OffsetMm = { x: 0, y: 0 };

/**
 * A4 시트 한 장. 화면과 인쇄가 같은 좌표 계산(slotRectMm)을 쓴다.
 * - screen: 재단 가이드, 라벨 번호, 선택 테두리, 키보드 방향키 이동 포함
 * - print: 가이드·번호·버튼 없이, 빈 라벨은 제외하고 보정 오프셋을 적용
 */
export function SheetSurface({
  preset,
  page,
  mode,
  offset = ZERO_OFFSET,
  selectedSlotIndex = 0,
  onSelectSlot,
  showGuides = true,
  interactive = true,
  freeEdit = false,
  onMoveBlock,
}: SheetSurfaceProps) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const count = slotCount(preset);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const { row, col } = slotIndexToRowCol(preset, index);
    let next = index;
    switch (event.key) {
      case 'ArrowRight':
        next = col < preset.cols - 1 ? index + 1 : index;
        break;
      case 'ArrowLeft':
        next = col > 0 ? index - 1 : index;
        break;
      case 'ArrowDown':
        next = index + preset.cols < count ? index + preset.cols : index;
        break;
      case 'ArrowUp':
        next = row > 0 ? index - preset.cols : index;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = count - 1;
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
    width: mm(preset.pageWidthMm),
    height: mm(preset.pageHeightMm),
  };

  if (mode === 'print') {
    return (
      <div className="sheet sheet-print" style={sheetStyle} data-print-sheet="true">
        {page.slots.map((label, index) => {
          if (!hasPrintableContent(label)) return null;
          const rect = slotRectMm(preset, index, offset);
          const slotStyle: CSSProperties = {
            left: mm(rect.xMm),
            top: mm(rect.yMm),
            width: mm(rect.widthMm),
            height: mm(rect.heightMm),
          };
          return (
            <div key={label.id} className="print-slot" style={slotStyle}>
              <LabelView label={label} mode="print" preset={preset} />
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
        const rect = slotRectMm(preset, index);
        const selected = selectedSlotIndex === index;
        const filled = hasPrintableContent(label);
        const summary = filled ? getLabelSummary(label) : '';
        const slotStyle: CSSProperties = {
          left: mm(rect.xMm),
          top: mm(rect.yMm),
          width: mm(rect.widthMm),
          height: mm(rect.heightMm),
        };
        const ariaLabel = `${slotAriaLabel(preset, index)}${selected ? ', 선택됨' : ''}, ${
          filled ? summary : '비어 있음'
        }`;
        return (
          <div
            key={label.id}
            className={`slot${selected ? ' is-selected' : ''}`}
            style={slotStyle}
            data-slot-index={index}
          >
            <LabelView
              label={label}
              mode="screen"
              preset={preset}
              selected={selected}
              freeEdit={freeEdit && selected && interactive}
              onMoveBlock={onMoveBlock}
            />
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
