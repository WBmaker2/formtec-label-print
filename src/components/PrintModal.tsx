import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  FileDown,
  History,
  Info,
  Printer,
  Settings2,
} from 'lucide-react';
import { mm, slotRectMm } from '../lib/geometry';
import { getProjectPreset, presetTitle, slotCount } from '../lib/presets';
import {
  buildPreflightReport,
  metricsKey,
  type LabelMetrics,
  type PreflightIssue,
} from '../lib/preflight';
import { countFilledLabels, pageHasContent } from '../lib/projectOps';
import { hasPrintableContent } from '../lib/templates';
import type { Project, SheetPreset } from '../lib/types';
import { useAppStore } from '../store/useAppStore';
import { LabelView } from './LabelView';
import { Modal } from './Modal';

interface PrintModalProps {
  open: boolean;
  onClose: () => void;
}

interface PreflightScannerProps {
  project: Project;
  preset: SheetPreset;
  onMetric: (pageId: string, slotIndex: number, metrics: LabelMetrics) => void;
}

/** 화면 밖에서 실제 mm 레이아웃으로 모든 라벨을 측정해 넘침 여부를 수집한다. */
function PreflightScanner({ project, preset, onMetric }: PreflightScannerProps) {
  const callbackRef = useRef(onMetric);
  callbackRef.current = onMetric;
  return (
    <div className="preflight-scanner" aria-hidden="true">
      {project.pages.map((page) => (
        <div
          key={page.id}
          className="sheet"
          style={{ width: mm(preset.pageWidthMm), height: mm(preset.pageHeightMm), position: 'relative' }}
        >
          {page.slots.map((label, index) => {
            if (!hasPrintableContent(label)) return null;
            const rect = slotRectMm(preset, index);
            return (
              <div
                key={label.id}
                className="print-slot"
                style={{
                  left: mm(rect.xMm),
                  top: mm(rect.yMm),
                  width: mm(rect.widthMm),
                  height: mm(rect.heightMm),
                }}
              >
                <LabelView
                  label={label}
                  mode="print"
                  preset={preset}
                  onMetrics={(metrics) => callbackRef.current(page.id, index, metrics)}
                />
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function IssueIcon({ severity }: { severity: PreflightIssue['severity'] }) {
  if (severity === 'error') return <AlertCircle size={16} aria-hidden="true" />;
  if (severity === 'warning') return <AlertTriangle size={16} aria-hidden="true" />;
  return <Info size={16} aria-hidden="true" />;
}

export function PrintModal({ open, onClose }: PrintModalProps) {
  const project = useAppStore((state) => state.project);
  const currentPageIndex = useAppStore((state) => state.currentPageIndex);
  const profilesState = useAppStore((state) => state.profilesState);
  const assets = useAppStore((state) => state.assets);
  const startPrint = useAppStore((state) => state.startPrint);
  const startTestPrint = useAppStore((state) => state.startTestPrint);
  const openModal = useAppStore((state) => state.openModal);
  const setCurrentPage = useAppStore((state) => state.setCurrentPage);
  const selectSlot = useAppStore((state) => state.selectSlot);
  const showToast = useAppStore((state) => state.showToast);
  const closeModal = useAppStore((state) => state.closeModal);

  const pages = project?.pages ?? [];
  const preset = project ? getProjectPreset(project) : null;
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
  const [metrics, setMetrics] = useState<Record<string, LabelMetrics>>({});

  const activeProfile =
    profilesState.profiles.find((profile) => profile.id === profilesState.activeProfileId) ??
    profilesState.profiles[0];
  const offsetX = activeProfile?.offsetXmm ?? 0;
  const offsetY = activeProfile?.offsetYmm ?? 0;

  const report = useMemo(() => {
    if (!project || !preset) return null;
    return buildPreflightReport({
      project,
      preset,
      metrics,
      assets,
      profile: activeProfile,
    });
  }, [project, preset, metrics, assets, activeProfile]);

  if (!project || !preset || !report) return null;

  const handleMetric = (pageId: string, slotIndex: number, next: LabelMetrics) => {
    const key = metricsKey(pageId, slotIndex);
    setMetrics((previous) => {
      const existing = previous[key];
      if (existing && existing.overflow === next.overflow && existing.fitScale === next.fitScale) return previous;
      return { ...previous, [key]: next };
    });
  };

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

  const handlePdfSave = () => {
    showToast('인쇄 대화상자에서 프린터 대신 ‘PDF로 저장’을 선택하세요.', 'default');
    startPrint(selectedPages);
  };

  const handleHistory = () => {
    onClose();
    openModal({ type: 'history' });
  };

  const handleJump = (issue: PreflightIssue) => {
    if (issue.pageIndex === undefined || issue.slotIndex === undefined) return;
    closeModal();
    setCurrentPage(issue.pageIndex);
    selectSlot(issue.slotIndex);
  };

  const statusTone = report.errorCount > 0 ? 'error' : report.warningCount > 0 ? 'warning' : 'ok';
  const statusTitle =
    report.errorCount > 0
      ? `인쇄 전 오류 ${report.errorCount}개를 확인해 주세요`
      : report.warningCount > 0
        ? `인쇄 전 확인할 항목이 ${report.warningCount}개 있습니다`
        : '인쇄 전 점검을 통과했습니다';
  const statusMessage =
    report.errorCount > 0
      ? '오류가 있는 라벨은 내용이 잘리거나 일부가 빠질 수 있습니다. 라벨을 열어 고친 뒤 인쇄하는 것을 권장합니다.'
      : report.warningCount > 0
        ? '경고를 확인했거나 그대로 인쇄해도 괜찮다면 아래에서 인쇄 대화상자를 여세요.'
        : '내용 넘침·바코드·QR·이미지 오류가 발견되지 않았습니다.';

  return (
    <>
      {createPortal(
        <PreflightScanner project={project} preset={preset} onMetric={handleMetric} />,
        document.body,
      )}
      <Modal
        open={open}
        onClose={onClose}
        title="프린터로 인쇄"
        description="브라우저가 운영체제 인쇄 대화상자를 엽니다. 실제 프린터와 인쇄 설정은 그 창에서 선택하세요."
        size="lg"
        footer={
          <div className="modal-actions modal-actions-split">
            <button type="button" className="link-btn" onClick={handleHistory}>
              <History size={16} aria-hidden="true" />
              인쇄 이력
            </button>
            <div className="modal-actions-right">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                취소
              </button>
              <button type="button" className="btn btn-secondary" onClick={handlePdfSave}>
                <FileDown size={17} aria-hidden="true" />
                PDF로 저장
              </button>
              <button type="button" className="btn btn-primary btn-pulse" onClick={handlePrint}>
                <Printer size={18} aria-hidden="true" />
                인쇄 대화상자 열기
              </button>
            </div>
          </div>
        }
      >
        <section className={`preflight-box preflight-${statusTone}`} aria-labelledby="preflight-title">
          <div className="preflight-head">
            <span className="preflight-icon" aria-hidden="true">
              {statusTone === 'error' ? (
                <AlertCircle size={20} />
              ) : statusTone === 'warning' ? (
                <AlertTriangle size={20} />
              ) : (
                <CheckCircle2 size={20} />
              )}
            </span>
            <div className="preflight-heading">
              <h3 id="preflight-title">{statusTitle}</h3>
              <p>{statusMessage}</p>
            </div>
            <div className="preflight-counts" aria-label="점검 결과 요약">
              <span className="chip chip-danger-soft">오류 {report.errorCount}</span>
              <span className="chip chip-warn">경고 {report.warningCount}</span>
              <span className="chip">안내 {report.infoCount}</span>
            </div>
          </div>
          {report.issues.length > 0 ? (
            <ul className="preflight-list">
              {report.issues.map((issue) => (
                <li key={issue.id} className={`preflight-item preflight-item-${issue.severity}`}>
                  <span className="preflight-item-icon" aria-hidden="true">
                    <IssueIcon severity={issue.severity} />
                  </span>
                  <div className="preflight-item-body">
                    <strong>{issue.title}</strong>
                    <span>{issue.message}</span>
                  </div>
                  {issue.actionLabel && issue.pageIndex !== undefined && issue.slotIndex !== undefined ? (
                    <button type="button" className="btn btn-secondary btn-xs" onClick={() => handleJump(issue)}>
                      {issue.actionLabel}
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <div className="print-grid">
          <section className="print-panel" aria-labelledby="print-summary-title">
            <h3 id="print-summary-title">인쇄 요약</h3>
            <dl className="summary-list">
              <div>
                <dt>용지</dt>
                <dd>
                  {presetTitle(preset)} · A4 세로 · {slotCount(preset)}칸
                </dd>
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
                  <strong>머리글 및 바닥글 끄기</strong> · 인쇄 품질은 일반 용지, 라벨지는 급지 방향 확인
                </span>
              </li>
              <li>
                <CheckCircle2 size={18} aria-hidden="true" />
                <span>
                  PDF로 보관하려면 프린터 대신 <strong>‘PDF로 저장’</strong> 선택
                </span>
              </li>
            </ul>

            <div className="test-print-box">
              <div>
                <h4>처음 인쇄하거나 위치가 밀릴 때</h4>
                <p>
                  정렬 테스트 페이지를 일반 A4에 출력해 실제 라벨지와 겹쳐 보세요. 규격에 맞는 칸 외곽선과
                  100mm 자로 위치·배율을 확인한 뒤 보정값을 조정합니다.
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
    </>
  );
}
