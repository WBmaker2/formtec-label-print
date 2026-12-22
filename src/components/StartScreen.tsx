import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  Copy,
  Download,
  FileUp,
  FolderOpen,
  History,
  Pencil,
  Plus,
  Smartphone,
  Trash2,
} from 'lucide-react';
import {
  BUILTIN_PRESETS,
  getBuiltinPreset,
  slotCount,
} from '../lib/presets';
import { createSheetFromTemplate } from '../lib/projectOps';
import { readFileAsText, buildExportPayload, downloadTextFile, exportFilename } from '../lib/storage';
import {
  makeLabelFromTemplate,
  BUILTIN_TEMPLATES,
  PACK_TEMPLATES,
  BASIC_TEMPLATES,
  getBuiltinTemplate,
} from '../lib/templates';
import { getProjectRecord } from '../lib/workspace';
import type { LabelData, SheetPreset, TemplateDef } from '../lib/types';
import { useAppStore } from '../store/useAppStore';
import { Brand } from './Brand';
import { LabelView } from './LabelView';
import { NewProjectModal } from './NewProjectModal';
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
function buildSpecimenPage(preset: SheetPreset) {
  const page = createSheetFromTemplate(getBuiltinTemplate('shipping'), preset);
  const count = slotCount(preset);
  if (count > 0) {
    let shipping = makeLabelFromTemplate(BUILTIN_TEMPLATES[0]);
    shipping = setTextValue(shipping, '받는 분', '배송 라벨');
    shipping = setTextValue(shipping, '연락처', '받는 분 · 연락처');
    shipping = setTextValue(shipping, '주소', '주소 · 메모');
    shipping = setTextValue(shipping, '보내는 분·메모', '보내는 분 · 메모');
    page.slots[0] = shipping;
  }
  if (count > 1) {
    let box = makeLabelFromTemplate(BUILTIN_TEMPLATES[1]);
    box = setTextValue(box, '제목 (위치·품명)', '박스 라벨');
    box = setTextValue(box, '코드·관리번호', '위치 · 코드');
    box = setTextValue(box, '수량·설명', '수량 · 설명');
    box = {
      ...box,
      blocks: box.blocks.map((block) =>
        block.kind === 'qr' ? { ...block, value: '3114-BOX-A01-03' } : block,
      ),
    };
    page.slots[1] = box;
  }
  if (count > 2) {
    let free = makeLabelFromTemplate(BUILTIN_TEMPLATES[2]);
    free = setTextValue(free, '제목', '자유 라벨');
    free = setTextValue(free, '내용', '텍스트 · 이미지 · 표 · QR');
    page.slots[2] = free;
  }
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

function initialSpecId(): string {
  if (typeof window === 'undefined') return '3114';
  const param = new URLSearchParams(window.location.search).get('spec');
  return param && BUILTIN_PRESETS.some((preset) => preset.id === param) ? param : '3114';
}

function scrollToTemplates(): void {
  document.getElementById('templates')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const firstCard = document.querySelector<HTMLButtonElement>('.template-card');
  if (firstCard) window.setTimeout(() => firstCard.focus({ preventScroll: true }), 450);
}

export function StartScreen() {
  const projects = useAppStore((state) => state.projects);
  const assets = useAppStore((state) => state.assets);
  const openProject = useAppStore((state) => state.openProject);
  const duplicateProject = useAppStore((state) => state.duplicateProject);
  const deleteProject = useAppStore((state) => state.deleteProject);
  const renameProjectById = useAppStore((state) => state.renameProjectById);
  const startNewProject = useAppStore((state) => state.startNewProject);
  const importProjectFromText = useAppStore((state) => state.importProjectFromText);
  const openModal = useAppStore((state) => state.openModal);
  const showToast = useAppStore((state) => state.showToast);
  const installPrompt = useAppStore((state) => state.pwa.installPrompt);
  const promptInstall = useAppStore((state) => state.promptInstall);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [specId, setSpecId] = useState(initialSpecId);
  const [customOpen, setCustomOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');

  const preset = useMemo(() => getBuiltinPreset(specId), [specId]);
  const specimenPage = useMemo(() => buildSpecimenPage(preset), [preset]);
  const count = slotCount(preset);

  const selectSpec = (id: string) => {
    setSpecId(id);
    const url = new URL(window.location.href);
    if (id === '3114') url.searchParams.delete('spec');
    else url.searchParams.set('spec', id);
    window.history.replaceState(null, '', url.toString());
  };

  const handleStartTemplate = (template: TemplateDef) => {
    void startNewProject(template, preset);
  };

  const handleDelete = (projectId: string, name: string) => {
    openModal({
      type: 'confirm',
      title: '프로젝트를 삭제할까요?',
      message: `'${name}' 프로젝트와 백업이 삭제됩니다. 이 작업은 되돌릴 수 없습니다.`,
      confirmLabel: '프로젝트 삭제',
      cancelLabel: '취소',
      tone: 'danger',
      onConfirm: () => void deleteProject(projectId),
    });
  };

  const handleExport = async (projectId: string) => {
    const record = await getProjectRecord(projectId);
    if (!record) {
      showToast('프로젝트를 불러오지 못했습니다.', 'error');
      return;
    }
    downloadTextFile(exportFilename(), buildExportPayload(record, assets), 'application/json');
    showToast('프로젝트 JSON을 내보냈습니다.', 'success');
  };

  const beginRename = (projectId: string, name: string) => {
    setEditingId(projectId);
    setNameDraft(name);
  };

  const submitRename = async (event: FormEvent, projectId: string) => {
    event.preventDefault();
    if (!nameDraft.trim()) return;
    await renameProjectById(projectId, nameDraft);
    setEditingId(null);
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

  return (
    <div className="start-page">
      <a className="skip-link" href="#main-content">
        본문으로 건너뛰기
      </a>
      <header className="start-header">
        <div className="start-header-inner">
          <Brand />
          <nav className="start-nav" aria-label="도움말">
            {installPrompt ? (
              <button
                type="button"
                className="text-btn"
                aria-label="앱 설치"
                title="앱 설치"
                onClick={() => void promptInstall()}
              >
                <Smartphone size={17} aria-hidden="true" />
                <span className="nav-label">앱 설치</span>
              </button>
            ) : null}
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
              <p className="eyebrow">
                폼텍 {preset.code} 전용 · A4 {preset.cols}×{preset.rows} · {count}칸
              </p>
              <h1 id="hero-title">
                폼텍 {preset.code} 라벨,
                <br />
                입력하고 바로 인쇄하세요.
              </h1>
              <p className="hero-lead">
                {preset.description}에 맞는 규격으로 배송·박스·로케이션 라벨을 빠르게 채우고, 실제
                프린터에 맞춘 보정값으로 출력합니다. 회원가입 없이 브라우저에서만 동작하며, 입력한
                내용은 서버로 전송되지 않습니다.
              </p>

              <dl className="hero-facts">
                <div>
                  <dt>라벨 1칸</dt>
                  <dd>
                    {preset.labelWidthMm} × {preset.labelHeightMm} mm
                  </dd>
                </div>
                <div>
                  <dt>배치</dt>
                  <dd>
                    A4 {preset.cols} × {preset.rows} · {count}칸
                  </dd>
                </div>
                <div>
                  <dt>출력</dt>
                  <dd>100% 실제 크기</dd>
                </div>
              </dl>

              <div className="hero-actions">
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
              </div>

              <p className="hero-note">
                모든 프로젝트·템플릿·보정값은 이 브라우저에만 저장됩니다.
              </p>
            </div>

            <div className="hero-visual" aria-hidden="true">
              <div className="hero-visual-chip hero-chip-top">
                {preset.cols} × {preset.rows} · {count}칸
              </div>
              <div className="hero-sheet-shadow">
                <SheetScaler preset={preset} fit="width" maxScale={0.68} className="hero-sheet-scaler">
                  {() => (
                    <SheetSurface
                      preset={preset}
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

        <section className="start-section start-recent" aria-labelledby="recent-title">
          <div className="start-section-inner">
            <div className="section-head section-head-row">
              <div>
                <p className="eyebrow">작업 목록</p>
                <h2 id="recent-title">최근 작업</h2>
                <p>저장된 프로젝트를 열어 이어서 편집하거나 복제·백업할 수 있습니다.</p>
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setCustomOpen(true)}
              >
                <Plus size={17} aria-hidden="true" />
                사용자 지정 규격
              </button>
            </div>

            {projects.length === 0 ? (
              <div className="recent-empty">
                <FolderOpen size={24} aria-hidden="true" />
                <p>아직 저장된 작업이 없습니다. 아래에서 규격과 템플릿을 골라 첫 라벨을 만들어 보세요.</p>
              </div>
            ) : (
              <ul className="project-grid">
                {projects.map((project) => (
                  <li key={project.id} className="project-card">
                    <div className="project-card-head">
                      <span className="chip chip-accent">{project.presetCode}</span>
                      <span className="project-card-date">{formatSavedAt(project.updatedAt)}</span>
                    </div>
                    {editingId === project.id ? (
                      <form className="project-rename-inline" onSubmit={(event) => void submitRename(event, project.id)}>
                        <label htmlFor={`rename-${project.id}`} className="sr-only">
                          프로젝트 이름
                        </label>
                        <input
                          id={`rename-${project.id}`}
                          type="text"
                          className="input"
                          maxLength={80}
                          value={nameDraft}
                          autoFocus
                          onChange={(event) => setNameDraft(event.target.value)}
                        />
                        <button type="submit" className="btn btn-primary btn-xs">
                          저장
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => setEditingId(null)}
                        >
                          취소
                        </button>
                      </form>
                    ) : (
                      <h3 className="project-card-title">{project.name}</h3>
                    )}
                    <p className="project-card-meta">
                      {project.presetName} · 시트 {project.pagesCount}장 · 라벨 {project.labelCount}개
                    </p>
                    <div className="project-card-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => void openProject(project.id)}
                      >
                        열기
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        aria-label={`${project.name} 복제`}
                        title="복제"
                        onClick={() => void duplicateProject(project.id)}
                      >
                        <Copy size={16} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        aria-label={`${project.name} 이름 변경`}
                        title="이름 변경"
                        onClick={() => beginRename(project.id, project.name)}
                      >
                        <Pencil size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        aria-label={`${project.name} JSON 내보내기`}
                        title="JSON 내보내기"
                        onClick={() => void handleExport(project.id)}
                      >
                        <Download size={16} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm icon-btn-danger"
                        aria-label={`${project.name} 삭제`}
                        title="삭제"
                        onClick={() => handleDelete(project.id, project.name)}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="start-section start-templates" id="templates" aria-labelledby="templates-title">
          <div className="start-section-inner">
            <div className="section-head">
              <p className="eyebrow">새 라벨 시작</p>
              <h2 id="templates-title">규격과 템플릿을 고르세요</h2>
              <p>
                규격을 먼저 고르면 그 규격의 빈 라벨로 새 프로젝트가 만들어집니다. 라벨을 클릭해 내용을
                입력하고, 블록은 언제든 추가하거나 숨길 수 있습니다.
              </p>
            </div>

            <div className="spec-picker" role="group" aria-label="라벨 규격 선택">
              {BUILTIN_PRESETS.map((item) => {
                const active = item.id === specId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`spec-chip${active ? ' is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => selectSpec(item.id)}
                    title={item.description}
                  >
                    <strong>{item.code}</strong>
                    <span>
                      {item.cols}×{item.rows} · {item.labelWidthMm}×{item.labelHeightMm}mm
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                className="spec-chip spec-chip-custom"
                onClick={() => setCustomOpen(true)}
              >
                <strong>사용자 지정</strong>
                <span>A4 안에서 직접 설정</span>
              </button>
            </div>

            <div className="template-group-head">
              <h3>기본 템플릿</h3>
              <span className="chip chip-accent">{preset.code} · {count}칸</span>
            </div>
            <div className="template-grid">
              {BASIC_TEMPLATES.map((template) => (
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

            <div className="template-group-head template-group-head-pack">
              <h3>템플릿 팩</h3>
              <span className="chip">자산 · 선반 · 배송 보조 · 상품</span>
            </div>
            <div className="template-grid template-grid-pack">
              {PACK_TEMPLATES.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  className="template-card template-card-pack"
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
                브라우저는 프린터를 직접 제어하지 않습니다. 대신 실제 프린터에 맞는 위치를 이 브라우저에
                기억해 두고, 인쇄할 때마다 그 값을 적용합니다.
              </p>
            </div>
            <ol className="steps-list">
              <li>
                <span className="step-num" aria-hidden="true">
                  01
                </span>
                <h3>100% 실제 크기로 인쇄</h3>
                <p>
                  인쇄 대화상자에서 A4·세로·여백 없음·배율 100%를 확인하고 ‘페이지에 맞춤’과 ‘머리글 및
                  바닥글’은 끕니다. 배경색·테두리를 쓸 때는 배경 그래픽도 켭니다.
                </p>
              </li>
              <li>
                <span className="step-num" aria-hidden="true">
                  02
                </span>
                <h3>정렬 테스트로 위치 확인</h3>
                <p>
                  규격에 맞는 칸 외곽선과 100mm 자가 그려진 테스트 페이지를 일반 A4에 출력해 라벨지 위에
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
            폼텍(Formtec)은 코스틱폼텍(주)의 상표입니다. 이 앱은 제조사 공식 앱이 아닌 폼텍 라벨 규격
            호환 도구이며, 제조사 로고를 사용하지 않습니다. 규격 수치는 호환 규격 자료를 바탕으로 하며
            실제 재단 위치는 정렬 테스트로 확인해 주세요.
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
              <BookOpen size={16} aria-hidden="true" />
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

      {customOpen ? <NewProjectModal open onClose={() => setCustomOpen(false)} /> : null}
    </div>
  );
}
