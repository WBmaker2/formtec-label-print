import { useMemo, useState } from 'react';
import { CheckCircle2, Crosshair, Printer, Settings2 } from 'lucide-react';
import { countFilledLabels, pageHasContent } from '../lib/projectOps';
import { useAppStore } from '../store/useAppStore';
import { Modal } from './Modal';

interface PrintModalProps {
  open: boolean;
  onClose: () => void;
}

export function PrintModal({ open, onClose }: PrintModalProps) {
  const project = useAppStore((state) => state.project);
  const currentPageIndex = useAppStore((state) => state.currentPageIndex);
  const profilesState = useAppStore((state) => state.profilesState);
  const startPrint = useAppStore((state) => state.startPrint);
  const startTestPrint = useAppStore((state) => state.startTestPrint);
  const openModal = useAppStore((state) => state.openModal);

  const pages = project?.pages ?? [];
  const currentPage = pages[currentPageIndex];
  const currentHasContent = currentPage ? pageHasContent(currentPage) : false;
  const filledPageIndices = useMemo(
    () => pages.map((page, index) => (pageHasContent(page) ? index : -1)).filter((index) => index >= 0),
    [pages],
  );
  const totalLabels = useMemo(
    () => pages.reduce((total, page) => total + countFilledLabels(page), 0),
    [pages],
  );
  const [scope, setScope] = useState<'all' | 'current'>(currentHasContent ? 'current' : 'all');

  const activeProfile =
    profilesState.profiles.find((profile) => profile.id === profilesState.activeProfileId) ??
    profilesState.profiles[0];
  const offsetX = activeProfile?.offsetXmm ?? 0;
  const offsetY = activeProfile?.offsetYmm ?? 0;

  const selectedPages =
    scope === 'current' && currentHasContent ? [currentPageIndex] : filledPageIndices;
  const selectedLabels = selectedPages.reduce(
    (total, index) => total + (pages[index] ? countFilledLabels(pages[index]) : 0),
    0,
  );

  const handleCalibration = () => {
    onClose();
    openModal({ type: 'calibration' });
  };

  const handleTestPrint = () => {
    startTestPrint();
  };

  const handlePrint = () => {
    startPrint(selectedPages);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="프린터로 인쇄"
      description="브라우저가 운영체제 인쇄 대화상자를 엽니다. 실제 프린터와 인쇄 설정은 그 창에서 선택하세요."
      size="lg"
      footer={
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            취소
          </button>
          <button type="button" className="btn btn-primary btn-pulse" onClick={handlePrint}>
            <Printer size={18} aria-hidden="true" />
            인쇄 대화상자 열기
          </button>
        </div>
      }
    >
      <div className="print-grid">
        <section className="print-panel" aria-labelledby="print-summary-title">
          <h3 id="print-summary-title">인쇄 요약</h3>
          <dl className="summary-list">
            <div>
              <dt>용지</dt>
              <dd>폼텍 3114 · A4 세로 · 8칸</dd>
            </div>
            <div>
              <dt>인쇄 범위</dt>
              <dd>
                {selectedPages.length}장 · 라벨 {selectedLabels}개
              </dd>
            </div>
            <div>
              <dt>프린터 보정</dt>
              <dd>
                {activeProfile?.name ?? '기본 프린터'} · X {offsetX >= 0 ? '+' : ''}
                {offsetX.toFixed(1)}mm · Y {offsetY >= 0 ? '+' : ''}
                {offsetY.toFixed(1)}mm
              </dd>
            </div>
          </dl>

          <fieldset className="print-scope">
            <legend>인쇄할 시트</legend>
            <label className={`radio-line${scope === 'all' ? ' is-active' : ''}`}>
              <input
                type="radio"
                name="print-scope"
                checked={scope === 'all'}
                onChange={() => setScope('all')}
              />
              <span>
                <strong>내용이 있는 전체 시트</strong>
                <small>
                  {filledPageIndices.length}장 · 라벨 {totalLabels}개 (빈 시트는 인쇄하지 않음)
                </small>
              </span>
            </label>
            <label
              className={`radio-line${scope === 'current' ? ' is-active' : ''}${
                currentHasContent ? '' : ' is-disabled'
              }`}
            >
              <input
                type="radio"
                name="print-scope"
                checked={scope === 'current'}
                disabled={!currentHasContent}
                onChange={() => setScope('current')}
              />
              <span>
                <strong>현재 시트만</strong>
                <small>
                  {currentPage
                    ? currentHasContent
                      ? `시트 ${currentPageIndex + 1} · 라벨 ${countFilledLabels(currentPage)}개`
                      : `시트 ${currentPageIndex + 1}은 비어 있습니다`
                    : '현재 시트가 없습니다'}
                </small>
              </span>
            </label>
          </fieldset>

          <button type="button" className="link-btn" onClick={handleCalibration}>
            <Settings2 size={16} aria-hidden="true" />
            프린터 보정값 변경
          </button>
        </section>

        <section className="print-panel print-panel-checklist" aria-labelledby="print-check-title">
          <h3 id="print-check-title">인쇄 대화상자에서 확인하세요</h3>
          <ul className="print-checklist">
            <li>
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>
                <strong>용지 크기 A4</strong>, 방향은 <strong>세로</strong>
              </span>
            </li>
            <li>
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>
                <strong>여백 없음</strong>, 배율 <strong>100% (실제 크기)</strong> · ‘페이지에 맞춤’ 끄기
              </span>
            </li>
            <li>
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>
                배경색·테두리를 쓸 때는 <strong>배경 그래픽 켜기</strong>
              </span>
            </li>
            <li>
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>
                <strong>머리글 및 바닥글 끄기</strong> · 인쇄 품질은 일반 용지, 3114 라벨지는 급지 방향 확인
              </span>
            </li>
          </ul>

          <div className="test-print-box">
            <div>
              <h4>처음 인쇄하거나 위치가 밀릴 때</h4>
              <p>
                정렬 테스트 페이지를 일반 A4에 출력해 3114 라벨지와 겹쳐 보세요. 8칸 외곽선과 100mm
                자로 위치·배율을 확인한 뒤 보정값을 조정합니다.
              </p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleTestPrint}>
              <Crosshair size={16} aria-hidden="true" />
              정렬 테스트 인쇄
            </button>
          </div>
        </section>
      </div>
    </Modal>
  );
}
