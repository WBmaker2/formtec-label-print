import type { CSSProperties } from 'react';
import { mm, slotRectMm } from '../lib/geometry';
import { slotCount } from '../lib/presets';
import type { OffsetMm, SheetPreset } from '../lib/types';

interface PrintTestSheetProps {
  preset: SheetPreset;
  offset: OffsetMm;
  profileName: string;
}

/**
 * 정렬 테스트 페이지. 규격의 모든 칸 외곽선과 100mm 자를 실제 mm 위치에 그린다.
 * 현재 프린터 보정값(offset)이 외곽선에 반영되므로, 보정 후 다시 출력해 확인할 수 있다.
 */
export function PrintTestSheet({ preset, offset, profileName }: PrintTestSheetProps) {
  const count = slotCount(preset);
  const rects = Array.from({ length: count }, (_, index) => slotRectMm(preset, index, offset));
  const sheetStyle: CSSProperties = {
    width: mm(preset.pageWidthMm),
    height: mm(preset.pageHeightMm),
  };
  const ticks = Array.from({ length: 21 }, (_, index) => index * 5);

  return (
    <div className="sheet sheet-print test-sheet" style={sheetStyle} data-print-sheet="true">
      <div className="test-title" style={{ left: '4.7mm', top: '4.2mm' }}>
        {preset.code} 정렬 테스트 · A4 세로 · 여백 없음 · 배율 100%
      </div>
      <div className="test-meta" style={{ left: '4.7mm', top: '8.4mm' }}>
        프린터 프로필: {profileName} · 보정 X {offset.x >= 0 ? '+' : ''}
        {offset.x.toFixed(1)}mm · Y {offset.y >= 0 ? '+' : ''}
        {offset.y.toFixed(1)}mm
      </div>

      {rects.map((rect, index) => (
        <div
          key={index}
          className="test-outline"
          style={{
            left: mm(rect.xMm),
            top: mm(rect.yMm),
            width: mm(rect.widthMm),
            height: mm(rect.heightMm),
          }}
        >
          <span className="test-slot-num">{index + 1}</span>
          <span className="test-cross" aria-hidden="true" />
        </div>
      ))}

      <div className="test-ruler" style={{ left: '55mm', top: '288mm', width: '100mm' }}>
        <div className="test-ruler-line" />
        {ticks.map((position) => (
          <span
            key={position}
            className={`test-ruler-tick${position % 10 === 0 ? ' is-major' : ''}`}
            style={{ left: `${position}mm` }}
          />
        ))}
        <span className="test-ruler-label" style={{ left: '0mm' }}>
          0
        </span>
        <span className="test-ruler-label" style={{ left: '50mm', transform: 'translateX(-50%)' }}>
          50
        </span>
        <span className="test-ruler-label" style={{ left: '100mm', transform: 'translateX(-100%)' }}>
          100 mm
        </span>
      </div>
      <div className="test-note" style={{ left: '55mm', top: '292.6mm', width: '100mm' }}>
        100mm 자가 실제보다 짧거나 길면 인쇄 대화상자에서 ‘페이지에 맞춤’을 끄세요.
      </div>
    </div>
  );
}
