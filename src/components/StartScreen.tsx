import { useMemo, useRef, type ChangeEvent } from 'react';
import { ArrowRight, BookOpen, FileUp, History, Printer, ShieldCheck } from 'lucide-react';
import { BUILTIN_TEMPLATES, getBuiltinTemplate, makeLabelFromTemplate } from '../lib/templates';
import {
  createSheetFromTemplate,
  pageHasContent,
  projectFilledCount,
  projectHasContent,
} from '../lib/projectOps';
import { readFileAsText } from '../lib/storage';
import type { LabelData, Sheet, TemplateDef } from '../lib/types';
import { useAppStore } from '../store/useAppStore';
import { Brand } from './Brand';
import { LabelView } from './LabelView';
import { SheetScaler } from './SheetScaler';
import { SheetSurface } from './SheetSurface';

function setTextValue(label: LabelData, blockLabel: string, value: string): LabelData {
  return {
    ...label,
    blocks: label.blocks.map((block) =>
      block.kind === 'text' && block.label === blockLabel ? { ...block, value } : block,
    ),
  };
}

/** 시작 화면 히어로에 보여줄 규격 견본 시트 (실제 사람 정보가 아닌 템플릿 이름 사용) */
function buildSpecimenPage(): Sheet {
  const page = createSheetFromTemplate(getBuiltinTemplate('shipping'));

  let shipping = makeLabelFromTemplate(BUILTIN_TEMPLATES[0]);
  shipping = setTextValue(shipping, '받는 분', '배송 라벨');
  shipping = setTextValue(shipping, '연락처', '받는 분 · 연락처');
  shipping = setTextValue(shipping, '주소', '주소 · 배송 메모');
  shipping = setTextValue(shipping, '보내는 분·메모', '보내는 분 · 메모');
  page.slots[0] = shipping;

  let box = makeLabelFromTemplate(BUILTIN_TEMPLATES[1]);
  box = setTextValue(box, '제목 (위치·품명)', '박스 라벨');
  box = setTextValue(box, '코드·관리번호', '위치 · 품명 · 코드');
  box = setTextValue(box, '수량·설명', '수량 · 설명');
  box = {
    ...box,
    blocks: box.blocks.map((block) =>
      block.kind === 'qr' ? { ...block, value: '3114-BOX-A01-03' } : block,
    ),
  };
  page.slots[1] = box;

  let free = makeLabelFromTemplate(BUILTIN_TEMPLATES[2]);
  free = setTextValue(free, '제목', '자유 라벨');
  free = setTextValue(free, '내용', '텍스트 · QR · 바코드');
  page.slots[2] = free;

  return page;
}

function formatSavedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('ko-KR', {
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function scrollToTemplates(): void {
  document.getElementById('templates')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const firstCard = document.querySelector<HTMLButtonElement>('.template-card');
  if (firstCard) {
    window.setTimeout(() => firstCard.focus({ preventScroll: true }), 450);
  }
}

export function StartScreen() {
  const project = useAppStore((state) => state.project);
  const continueProject = useAppStore((state) => state.continueProject);
  const startNewProject = useAppStore((state) => state.startNewProject);
  const openModal = useAppStore((state) => state.openModal);
  const importProjectFromText = useAppStore((state) => state.importProjectFromText);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const specimenPage = useMemo(buildSpecimenPage, []);
  const hasSaved = projectHasContent(project);
  const filledLabels = project ? projectFilledCount(project) : 0;
  const filledSheets = project ? project.pages.filter(pageHasContent).length : 0;

  const handleStartTemplate = (template: TemplateDef) => {
    if (hasSaved) {
      openModal({
        type: 'confirm',
        title: '새 라벨을 시작할까요?',
        message: `지금 저장된 작업(${filledLabels}개 라벨)이 새 템플릿으로 바뀝니다. 필요하면 먼저 편집기에서 작업 파일을 내보내 두세요.`,
        confirmLabel: '새로 시작',
        cancelLabel: '취소',
        tone: 'danger',
        onConfirm: () => startNewProject(template),
      });
    } else {
      startNewProject(template);
    }
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await readFileAsText(file);
      importProjectFromText(text);
    } catch {
      useAppStore.getState().showToast('파일을 읽지 못했습니다.', 'error');
    }
  };

  return (
    <div className="start-page">
      <a className="skip-link" href="#main-content">
        본문으로 건너뛰기
      </a>
      <header className="start-header">
        <div className="start-header-inner">
          <Brand />
          <nav className="start-nav" aria-label="도움말">
            <button
              type="button"
              className="text-btn"
              aria-label="인쇄 가이드"
              title="인쇄 가이드"
              onClick={() => openModal({ type: 'guide' })}
            >
              <BookOpen size={17} aria-hidden="true" />
              <span className="nav-label">인쇄 가이드</span>
            </button>
            <button
              type="button"
              className="text-btn"
              aria-label="업데이트 내역"
              title="업데이트 내역"
              onClick={() => openModal({ type: 'updates' })}
            >
              <History size={17} aria-hidden="true" />
              <span className="nav-label">업데이트 내역</span>
            </button>
          </nav>
        </div>
      </header>

      <main id="main-content">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-inner">
            <div className="hero-copy" data-enter="true">
              <p className="eyebrow">폼텍 3114 전용 · A4 8칸</p>
              <h1 id="hero-title">
                폼텍 3114 라벨,
                <br />
                입력하고 바로 인쇄하세요.
              </h1>
              <p className="hero-lead">
                배송·박스·로케이션 라벨을 템플릿으로 빠르게 채우고, 실제 프린터에 맞춘 보정값으로
                출력합니다. 회원가입 없이 브라우저에서만 동작하며, 입력한 내용은 서버로 전송되지
                않습니다.
              </p>

              <dl className="hero-facts">
                <div>
                  <dt>라벨 1칸</dt>
                  <dd>99.1 × 67.7 mm</dd>
                </div>
                <div>
                  <dt>배치</dt>
                  <dd>A4 2 × 4 · 8칸</dd>
                </div>
                <div>
                  <dt>출력</dt>
                  <dd>100% 실제 크기</dd>
                </div>
              </dl>

              <div className="hero-actions">
                {hasSaved && project ? (
                  <>
                    <button type="button" className="btn btn-primary btn-lg btn-pulse" onClick={continueProject}>
                      최근 작업 이어하기
                      <ArrowRight size={18} aria-hidden="true" />
                    </button>
                    <button type="button" className="btn btn-secondary btn-lg" onClick={scrollToTemplates}>
                      새 라벨 시작하기
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" className="btn btn-primary btn-lg btn-pulse" onClick={scrollToTemplates}>
                      새 라벨 시작하기
                      <ArrowRight size={18} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-lg"
                      onClick={() => openModal({ type: 'guide' })}
                    >
                      <BookOpen size={18} aria-hidden="true" />
                      인쇄 가이드
                    </button>
                  </>
                )}
              </div>

              {hasSaved && project ? (
                <p className="hero-recent">
                  <span className="status-dot" aria-hidden="true" />
                  최근 작업 · 시트 {filledSheets}장 · 라벨 {filledLabels}개 · {formatSavedAt(project.updatedAt)} 저장
                </p>
              ) : (
                <p className="hero-note">
                  <ShieldCheck size={16} aria-hidden="true" />
                  모든 입력과 보정값은 이 브라우저에만 저장됩니다.
                </p>
              )}
            </div>

            <div className="hero-visual" aria-hidden="true">
              <div className="hero-visual-chip hero-chip-top">2 × 4 · 8칸</div>
              <div className="hero-sheet-shadow">
                <SheetScaler fit="width" maxScale={0.68} className="hero-sheet-scaler">
                  {() => (
                    <SheetSurface
                      page={specimenPage}
                      mode="screen"
                      selectedSlotIndex={0}
                      showGuides
                      interactive={false}
                    />
                  )}
                </SheetScaler>
              </div>
              <div className="hero-visual-chip hero-chip-bottom">A4 210 × 297 mm</div>
            </div>
          </div>
        </section>

        <section className="start-section start-templates" id="templates" aria-labelledby="templates-title">
          <div className="start-section-inner">
            <div className="section-head">
              <p className="eyebrow">템플릿</p>
              <h2 id="templates-title">어떤 라벨을 만들까요?</h2>
              <p>
                템플릿을 고르면 빈 라벨 8칸이 준비됩니다. 라벨을 클릭해 내용을 입력하고, 블록은
                언제든 추가하거나 숨길 수 있습니다.
              </p>
            </div>
            <div className="template-grid">
              {BUILTIN_TEMPLATES.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  className="template-card"
                  onClick={() => handleStartTemplate(template)}
                >
                  <span className="template-preview" aria-hidden="true">
                    <span className="template-preview-inner">
                      <LabelView label={template.label} mode="screen" selected />
                    </span>
                  </span>
                  <span className="template-card-body">
                    <span className="template-card-title">{template.name}</span>
                    <span className="template-card-desc">{template.description}</span>
                    <span className="template-card-cta">
                      이 템플릿으로 시작
                      <ArrowRight size={16} aria-hidden="true" />
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="start-section start-steps" aria-labelledby="steps-title">
          <div className="start-section-inner">
            <div className="section-head">
              <p className="eyebrow">인쇄 준비</p>
              <h2 id="steps-title">인쇄가 밀리지 않도록, 세 단계</h2>
              <p>
                브라우저는 프린터를 직접 제어하지 않습니다. 대신 실제 프린터에 맞는 위치를 이
                브라우저에 기억해 두고, 인쇄할 때마다 그 값을 적용합니다.
              </p>
            </div>
            <ol className="steps-list">
              <li>
                <span className="step-num" aria-hidden="true">
                  01
                </span>
                <h3>100% 실제 크기로 인쇄</h3>
                <p>
                  인쇄 대화상자에서 A4·세로·여백 없음·배율 100%를 확인하고 ‘페이지에 맞춤’은 끕니다.
                  배경색·테두리를 쓸 때는 배경 그래픽도 켭니다.
                </p>
              </li>
              <li>
                <span className="step-num" aria-hidden="true">
                  02
                </span>
                <h3>정렬 테스트로 위치 확인</h3>
                <p>
                  8칸 외곽선과 100mm 자가 그려진 테스트 페이지를 일반 A4에 출력해 3114 라벨지 위에
                  겹쳐 보고, 밀린 방향과 배율을 확인합니다.
                </p>
              </li>
              <li>
                <span className="step-num" aria-hidden="true">
                  03
                </span>
                <h3>프린터별 보정값 저장</h3>
                <p>
                  테스트 선이 실제 라벨보다 밀린 만큼 X/Y를 조정하면 프린터 이름별로 저장됩니다. 보정은
                  편집 화면이 아니라 인쇄에만 적용됩니다.
                </p>
              </li>
            </ol>
            <div className="steps-actions">
              <button type="button" className="btn btn-secondary" onClick={() => openModal({ type: 'guide' })}>
                <BookOpen size={18} aria-hidden="true" />
                인쇄·정렬 가이드 읽기
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="start-footer">
        <div className="start-footer-inner">
          <p className="footer-disclaimer">
            폼텍(Formtec)은 코스틱폼텍(주)의 상표입니다. 이 앱은 제조사 공식 앱이 아닌 폼텍 3114 규격
            호환 도구이며, 제조사 로고를 사용하지 않습니다.
          </p>
          <div className="footer-actions">
            <button type="button" className="text-btn" onClick={() => fileInputRef.current?.click()}>
              <FileUp size={16} aria-hidden="true" />
              작업 파일 가져오기
            </button>
            <button type="button" className="text-btn" onClick={() => openModal({ type: 'updates' })}>
              <History size={16} aria-hidden="true" />
              업데이트 내역
            </button>
            <button type="button" className="text-btn" onClick={() => openModal({ type: 'guide' })}>
              <Printer size={16} aria-hidden="true" />
              인쇄 가이드
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            aria-label="작업 파일 가져오기"
            onChange={handleImportFile}
          />
        </div>
      </footer>
    </div>
  );
}
