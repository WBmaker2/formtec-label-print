import { useLayoutEffect, useRef, useState } from 'react';
import { MM_TO_PX, mm } from '../lib/geometry';
import { getProjectPreset } from '../lib/presets';
import { useAppStore } from '../store/useAppStore';
import { LabelView } from './LabelView';
import { Modal } from './Modal';

interface LabelZoomModalProps {
  open: boolean;
  onClose: () => void;
}

export function LabelZoomModal({ open, onClose }: LabelZoomModalProps) {
  const project = useAppStore((state) => state.project);
  const currentPageIndex = useAppStore((state) => state.currentPageIndex);
  const selectedSlotIndex = useAppStore((state) => state.selectedSlotIndex);
  const stageRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1.6);

  const preset = project ? getProjectPreset(project) : null;
  const label = project?.pages[currentPageIndex]?.slots[selectedSlotIndex];

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!open || !stage || !preset) return undefined;
    const compute = () => {
      const rect = stage.getBoundingClientRect();
      if (rect.width <= 0) return;
      const labelWidthPx = preset.labelWidthMm * MM_TO_PX;
      const next = Math.min(2.4, Math.max(0.7, (rect.width - 24) / labelWidthPx));
      setScale((previous) => (Math.abs(previous - next) < 0.01 ? previous : next));
    };
    compute();
    const observer = new ResizeObserver(compute);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [open, preset]);

  if (!project || !preset || !label) return null;

  const widthPx = preset.labelWidthMm * MM_TO_PX * scale;
  const heightPx = preset.labelHeightMm * MM_TO_PX * scale;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`${selectedSlotIndex + 1}번 라벨 크게 보기`}
      description={`${label.templateName} · ${preset.labelWidthMm} × ${preset.labelHeightMm}mm · 화면 확대 ${Math.round(
        scale * 100,
      )}%`}
      size="lg"
      footer={
        <div className="modal-actions">
          <span className="modal-foot-note">점선·번호·배지는 화면 전용이며 인쇄물에는 나오지 않습니다.</span>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            닫기
          </button>
        </div>
      }
    >
      <div ref={stageRef} className="zoom-stage">
        <div className="zoom-frame" style={{ width: widthPx, height: heightPx }}>
          <div
            className="zoom-inner"
            style={{
              width: mm(preset.labelWidthMm),
              height: mm(preset.labelHeightMm),
              transform: `scale(${scale})`,
            }}
          >
            <LabelView label={label} mode="screen" preset={preset} selected />
          </div>
        </div>
      </div>
    </Modal>
  );
}
