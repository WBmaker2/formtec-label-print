import { useRef, type ChangeEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  CopyPlus,
  Eraser,
  FileUp,
  LayoutTemplate,
  Move,
  Plus,
  Trash2,
  ClipboardPaste,
  ClipboardCopy,
} from 'lucide-react';
import { ensureFreePositions } from '../lib/projectOps';
import { slotCount } from '../lib/presets';
import { LABEL_BACKGROUND_PRESETS, hasPrintableContent } from '../lib/templates';
import { readFileAsText } from '../lib/storage';
import type { LabelData, Sheet, SheetPreset } from '../lib/types';
import { useAppStore } from '../store/useAppStore';
import { NumberField } from './NumberField';

interface SheetTabProps {
  label: LabelData;
  preset: SheetPreset;
  page: Sheet;
  pageIndex: number;
  pageCount: number;
  selectedSlotIndex: number;
  filledCount: number;
  onUpdate: (updater: (label: LabelData) => LabelData, options?: { group?: string }) => void;
}

const BACKGROUND_NAMES = ['흰색', '크림', '세이지', '하늘', '잉크'];

export function SheetTab({
  label,
  preset,
  page,
  pageIndex,
  pageCount,
  selectedSlotIndex,
  filledCount,
  onUpdate,
}: SheetTabProps) {
  const duplicateToEmptySlots = useAppStore((state) => state.duplicateToEmptySlots);
  const applyCurrentLabelToAll = useAppStore((state) => state.applyCurrentLabelToAll);
  const clearCurrentLabel = useAppStore((state) => state.clearCurrentLabel);
  const copyCurrentLabel = useAppStore((state) => state.copyCurrentLabel);
  const pasteLabelToCurrent = useAppStore((state) => state.pasteLabelToCurrent);
  const copiedLabel = useAppStore((state) => state.copiedLabel);
  const addPage = useAppStore((state) => state.addPage);
  const deletePage = useAppStore((state) => state.deletePage);
  const duplicatePage = useAppStore((state) => state.duplicatePage);
  const movePage = useAppStore((state) => state.movePage);
  const openModal = useAppStore((state) => state.openModal);
  const importProjectFromText = useAppStore((state) => state.importProjectFromText);
  const showToast = useAppStore((state) => state.showToast);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const totalSlots = slotCount(preset);

  const hasOtherContent = page.slots.some(
    (slot, index) => index !== selectedSlotIndex && hasPrintableContent(slot),
  );

  const handleApplyAll = () => {
    if (!hasOtherContent) {
      applyCurrentLabelToAll();
      return;
    }
    openModal({
      type: 'confirm',
      title: '모든 라벨에 적용할까요?',
      message: `현재 시트의 다른 라벨 내용이 이 라벨과 같은 내용으로 바뀝니다. (${totalSlots}칸) 실행 취소로 되돌릴 수 있습니다.`,
      confirmLabel: `${totalSlots}칸 모두에 적용`,
      cancelLabel: '취소',
      tone: 'danger',
      onConfirm: applyCurrentLabelToAll,
    });
  };

  const handleClear = () => {
    if (!hasPrintableContent(label)) {
      showToast('이미 비어 있는 라벨입니다.', 'default');
      return;
    }
    openModal({
      type: 'confirm',
      title: '라벨 내용을 비울까요?',
      message: '이 라벨의 입력값을 모두 지웁니다. 블록 구성과 서식은 그대로 남으며 실행 취소로 되돌릴 수 있습니다.',
      confirmLabel: '내용 비우기',
      cancelLabel: '취소',
      tone: 'danger',
      onConfirm: clearCurrentLabel,
    });
  };

  const handleDeleteSheet = () => {
    if (pageCount === 1) {
      openModal({
        type: 'confirm',
        title: '시트를 비울까요?',
        message: `이 시트의 ${totalSlots}칸 내용을 모두 비웁니다. 라벨 서식은 유지되며 실행 취소로 되돌릴 수 있습니다.`,
        confirmLabel: '시트 비우기',
        cancelLabel: '취소',
        tone: 'danger',
        onConfirm: () => deletePage(pageIndex),
      });
      return;
    }
    openModal({
      type: 'confirm',
      title: `시트 ${pageIndex + 1}을(를) 삭제할까요?`,
      message: `이 시트의 라벨 ${filledCount}개가 함께 삭제됩니다. 실행 취소로 되돌릴 수 있습니다.`,
      confirmLabel: '시트 삭제',
      cancelLabel: '취소',
      tone: 'danger',
      onConfirm: () => deletePage(pageIndex),
    });
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await readFileAsText(file);
      importProjectFromText(text);
    } catch {
      showToast('파일을 읽지 못했습니다.', 'error');
    }
  };

  const toggleFreeMode = (enabled: boolean) => {
    if (enabled) {
      onUpdate((current) => ensureFreePositions(current, preset));
      showToast('자유 위치 모드를 켰습니다. 내용 탭에서 위치를 입력하거나 라벨의 블록을 끌어 옮기세요.', 'success');
    } else {
      onUpdate((current) => ({ ...current, layoutMode: 'flow' }));
      showToast('흐름 배치로 되돌렸습니다.', 'success');
    }
  };

  return (
    <div className="tab-panel">
      <section className="sheet-tab-section" aria-labelledby="quick-title">
        <div className="sheet-tab-head">
          <h3 id="quick-title">빠른 입력</h3>
        </div>
        <div className="quick-grid">
          <button type="button" className="action-btn" onClick={duplicateToEmptySlots}>
            <CopyPlus size={18} aria-hidden="true" />
            <span>
              <strong>빈 칸 모두 채우기</strong>
              <small>이 라벨을 현재 시트의 빈 칸에 복제</small>
            </span>
          </button>
          <button type="button" className="action-btn" onClick={handleApplyAll}>
            <Copy size={18} aria-hidden="true" />
            <span>
              <strong>모든 라벨에 적용</strong>
              <small>현재 시트 {totalSlots}칸을 같은 내용으로</small>
            </span>
          </button>
          <button type="button" className="action-btn" onClick={handleClear}>
            <Eraser size={18} aria-hidden="true" />
            <span>
              <strong>이 라벨 비우기</strong>
              <small>서식은 두고 입력값만 지우기</small>
            </span>
          </button>
          <button
            type="button"
            className="action-btn"
            onClick={() => openModal({ type: 'template' })}
          >
            <LayoutTemplate size={18} aria-hidden="true" />
            <span>
              <strong>템플릿 변경</strong>
              <small>기본·팩·내 템플릿 적용 또는 저장</small>
            </span>
          </button>
          <button type="button" className="action-btn" onClick={copyCurrentLabel}>
            <ClipboardCopy size={18} aria-hidden="true" />
            <span>
              <strong>라벨 복사</strong>
              <small>다른 시트에서 붙여넣을 수 있게 복사</small>
            </span>
          </button>
          <button
            type="button"
            className={`action-btn${copiedLabel ? '' : ' is-muted'}`}
            onClick={pasteLabelToCurrent}
          >
            <ClipboardPaste size={18} aria-hidden="true" />
            <span>
              <strong>붙여넣기</strong>
              <small>{copiedLabel ? '복사한 라벨로 이 칸을 바꾸기' : '먼저 라벨을 복사해 주세요'}</small>
            </span>
          </button>
        </div>
      </section>

      <section className="sheet-tab-section" aria-labelledby="design-title">
        <div className="sheet-tab-head">
          <h3 id="design-title">라벨 디자인</h3>
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="label-padding" className="field-label">
              안쪽 여백
            </label>
            <NumberField
              id="label-padding"
              value={label.paddingMm}
              onValueChange={(value) =>
                onUpdate((current) => ({ ...current, paddingMm: value }), { group: `padding:${label.id}` })
              }
              min={0}
              max={15}
              step={0.5}
              suffix="mm"
            />
          </div>
          <div className="field">
            <label htmlFor="label-gap" className="field-label">
              블록 간격
            </label>
            <NumberField
              id="label-gap"
              value={label.gapMm}
              onValueChange={(value) =>
                onUpdate((current) => ({ ...current, gapMm: value }), { group: `gap:${label.id}` })
              }
              min={0}
              max={10}
              step={0.5}
              suffix="mm"
            />
          </div>
        </div>
        <p className="field-hint">안쪽 여백은 흐름 배치에서 상하좌우에 똑같이 적용됩니다.</p>

        <div className="field">
          <span className="field-label" id="label-bg-label">
            배경색
          </span>
          <div className="swatch-row" role="group" aria-labelledby="label-bg-label">
            {LABEL_BACKGROUND_PRESETS.map((color, index) => {
              const active = label.background.toLowerCase() === color.toLowerCase();
              return (
                <button
                  key={color}
                  type="button"
                  className={`swatch-btn${active ? ' is-active' : ''}${color === '#171b1a' ? ' is-dark' : ''}`}
                  style={{ background: color }}
                  aria-label={`${BACKGROUND_NAMES[index]} 배경`}
                  aria-pressed={active}
                  title={BACKGROUND_NAMES[index]}
                  onClick={() =>
                    onUpdate((current) => ({ ...current, background: color }), {
                      group: `bg:${label.id}`,
                    })
                  }
                />
              );
            })}
            <label className="color-field color-field-lg" title="배경색 직접 선택">
              <span className="sr-only">라벨 배경색 직접 선택</span>
              <input
                type="color"
                className="color-input"
                value={label.background}
                onChange={(event) =>
                  onUpdate((current) => ({ ...current, background: event.target.value }), {
                    group: `bgcustom:${label.id}`,
                  })
                }
              />
            </label>
          </div>
        </div>

        <div className="toggle-row">
          <label className="checkbox-inline">
            <input
              type="checkbox"
              checked={label.frame.enabled}
              onChange={(event) =>
                onUpdate((current) => ({
                  ...current,
                  frame: { ...current.frame, enabled: event.target.checked },
                }))
              }
            />
            <span>라벨 테두리 표시</span>
          </label>
          {label.frame.enabled ? (
            <label className="color-field" title="테두리 색">
              <span className="sr-only">라벨 테두리 색</span>
              <input
                type="color"
                className="color-input"
                value={label.frame.color}
                onChange={(event) =>
                  onUpdate((current) => ({ ...current, frame: { ...current.frame, color: event.target.value } }), {
                    group: `framecolor:${label.id}`,
                  })
                }
              />
            </label>
          ) : null}
        </div>
        <p className="field-hint">테두리는 라벨 가장자리에서 2mm 안쪽에 0.3mm 두께로 그려집니다.</p>

        <div className="toggle-row">
          <label className="checkbox-inline">
            <input
              type="checkbox"
              checked={label.layoutMode === 'free'}
              onChange={(event) => toggleFreeMode(event.target.checked)}
            />
            <span>자유 위치 사용 (블록 끌어 배치)</span>
          </label>
        </div>
        <p className="field-hint">
          켜면 각 블록을 라벨 안 원하는 위치에 둘 수 있습니다. 내용 탭에서 X·Y·너비를 숫자로 입력하거나
          화면에서 블록을 끌어 옮기세요. 흐름 배치로 되돌려도 저장된 위치는 유지됩니다.
        </p>

        <div className="toggle-row">
          <label className="checkbox-inline">
            <input
              type="checkbox"
              checked={label.autoFit}
              disabled={label.layoutMode === 'free'}
              onChange={(event) =>
                onUpdate((current) => ({ ...current, autoFit: event.target.checked }))
              }
            />
            <span>내용에 맞춰 자동으로 줄이기</span>
          </label>
        </div>
        <p className="field-hint">
          {label.layoutMode === 'free'
            ? '자유 위치 모드에서는 자동 맞춤 대신 블록이 라벨 밖으로 나가면 넘침 경고를 표시합니다.'
            : '내용이 라벨을 넘치면 글자·QR·바코드를 최대 60%까지 줄여 맞춥니다. 끄면 ‘내용 넘침’ 경고만 표시합니다.'}
        </p>
      </section>

      <section className="sheet-tab-section" aria-labelledby="sheet-manage-title">
        <div className="sheet-tab-head">
          <h3 id="sheet-manage-title">시트 관리</h3>
          <span className="chip">
            시트 {pageIndex + 1} / {pageCount} · 라벨 {filledCount}/{totalSlots}
          </span>
        </div>
        <div className="sheet-manage-actions">
          <button type="button" className="btn btn-secondary btn-block" onClick={addPage}>
            <Plus size={17} aria-hidden="true" />
            새 시트 추가
          </button>
          <button type="button" className="btn btn-secondary btn-block" onClick={() => duplicatePage(pageIndex)}>
            <CopyPlus size={17} aria-hidden="true" />
            이 시트 복제
          </button>
          <div className="sheet-move-row">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={pageIndex === 0}
              onClick={() => movePage(pageIndex, -1)}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              앞으로 이동
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={pageIndex >= pageCount - 1}
              onClick={() => movePage(pageIndex, 1)}
            >
              뒤로 이동
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
          <button type="button" className="btn btn-ghost btn-block btn-danger-text" onClick={handleDeleteSheet}>
            <Trash2 size={17} aria-hidden="true" />
            {pageCount === 1 ? '이 시트 비우기' : '이 시트 삭제'}
          </button>
        </div>
        <p className="field-hint">
          새 시트와 복제 시트는 현재 라벨의 서식으로 빈 라벨 {totalSlots}칸이 만들어집니다. 시트는 최대
          30장까지 만들 수 있습니다.
        </p>
      </section>

      <section className="sheet-tab-section" aria-labelledby="project-file-title">
        <div className="sheet-tab-head">
          <h3 id="project-file-title">작업 파일</h3>
        </div>
        <div className="sheet-manage-actions">
          <button
            type="button"
            className="btn btn-secondary btn-block"
            onClick={() => openModal({ type: 'project' })}
          >
            <Move size={17} aria-hidden="true" />
            프로젝트 메뉴 · 백업 · 내보내기
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-block"
            onClick={() => fileInputRef.current?.click()}
          >
            <FileUp size={17} aria-hidden="true" />
            JSON 가져오기
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            aria-label="작업 파일 가져오기"
            onChange={handleImportFile}
          />
        </div>
        <p className="field-hint">
          프로젝트 JSON 내보내기·전체 백업은 프로젝트 메뉴에서 할 수 있습니다. JSON 가져오기는 기존
          작업을 덮어쓰지 않고 새 프로젝트로 엽니다.
        </p>
      </section>
    </div>
  );
}
