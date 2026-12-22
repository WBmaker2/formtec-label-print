import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Copy,
  Crosshair,
  Download,
  FileUp,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { MAX_OFFSET_MM } from '../lib/geometry';
import { encodeProfileShareCode } from '../lib/profileShare';
import { downloadTextFile, readFileAsText } from '../lib/storage';
import { useAppStore } from '../store/useAppStore';
import { Modal } from './Modal';
import { NumberField } from './NumberField';

interface CalibrationModalProps {
  open: boolean;
  onClose: () => void;
}

const STEPS = [
  { id: 1, label: '프린터' },
  { id: 2, label: '배율 확인' },
  { id: 3, label: '위치 맞추기' },
  { id: 4, label: '확인·저장' },
] as const;

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 대체 방법 시도
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

export function CalibrationModal({ open, onClose }: CalibrationModalProps) {
  const profilesState = useAppStore((state) => state.profilesState);
  const setActiveProfile = useAppStore((state) => state.setActiveProfile);
  const addProfile = useAppStore((state) => state.addProfile);
  const updateProfile = useAppStore((state) => state.updateProfile);
  const nudgeProfile = useAppStore((state) => state.nudgeProfile);
  const deleteProfile = useAppStore((state) => state.deleteProfile);
  const startTestPrint = useAppStore((state) => state.startTestPrint);
  const importProfileShareCode = useAppStore((state) => state.importProfileShareCode);
  const importProfilesJson = useAppStore((state) => state.importProfilesJson);
  const showToast = useAppStore((state) => state.showToast);

  const active =
    profilesState.profiles.find((profile) => profile.id === profilesState.activeProfileId) ??
    profilesState.profiles[0];

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [nameDraft, setNameDraft] = useState(active?.name ?? '');
  const [modelDraft, setModelDraft] = useState(active?.model ?? '');
  const [noteDraft, setNoteDraft] = useState(active?.note ?? '');
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [pendingDelete, setPendingDelete] = useState(false);
  const [scaleOk, setScaleOk] = useState<'yes' | 'no' | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [stepError, setStepError] = useState('');
  const [shareCodeInput, setShareCodeInput] = useState('');
  const jsonInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setNameDraft(active?.name ?? '');
    setModelDraft(active?.model ?? '');
    setNoteDraft(active?.note ?? '');
    setPendingDelete(false);
    // 프로필을 바꿀 때만 입력값을 초기화한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id]);

  if (!active) return null;

  const commitName = () => {
    const trimmed = nameDraft.trim();
    if (trimmed) {
      updateProfile(active.id, { name: trimmed });
      setNameDraft(trimmed);
    } else {
      setNameDraft(active.name);
    }
  };

  const commitModel = () => {
    const trimmed = modelDraft.trim();
    updateProfile(active.id, { model: trimmed });
    setModelDraft(trimmed);
  };

  const commitNote = () => {
    const trimmed = noteDraft.trim();
    updateProfile(active.id, { note: trimmed });
    setNoteDraft(trimmed);
  };

  const handleAddProfile = () => {
    const trimmed = newName.trim();
    if (!trimmed) {
      document.getElementById('calib-new-name')?.focus();
      return;
    }
    addProfile(trimmed);
    setNewName('');
    setShowAdd(false);
  };

  const handleReset = () => {
    updateProfile(active.id, { offsetXmm: 0, offsetYmm: 0 });
  };

  const handleCopyShareCode = async () => {
    const code = encodeProfileShareCode(active);
    const ok = await copyText(code);
    if (ok) showToast('프로필 공유 코드를 클립보드에 복사했습니다.', 'success');
    else {
      setShareCodeInput(code);
      showToast('클립보드에 복사하지 못했습니다. 공유 코드 입력란에 표시했습니다.', 'error');
    }
  };

  const handleExportProfiles = () => {
    downloadTextFile(
      'formtec-labelprint-profiles.json',
      JSON.stringify({ app: 'formtec-label-print-profiles', version: 2, profilesState }, null, 2),
      'application/json',
    );
    showToast('프린터 프로필 JSON을 내보냈습니다.', 'success');
  };

  const handleImportProfilesFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await readFileAsText(file);
      importProfilesJson(text);
    } catch {
      showToast('프로필 파일을 읽지 못했습니다.', 'error');
    }
  };

  const handleImportShareCode = () => {
    const result = importProfileShareCode(shareCodeInput);
    if (result.ok) setShareCodeInput('');
  };

  const handleFinish = () => {
    if (!confirmed) {
      setStepError('테스트 페이지의 외곽선이 실제 라벨과 맞는지 확인하고 체크해 주세요.');
      return;
    }
    updateProfile(active.id, { calibratedAt: new Date().toISOString() });
    showToast(`'${active.name}' 프로필을 정렬 확인 완료로 저장했습니다.`, 'success');
    onClose();
  };

  const goNext = () => {
    setStepError('');
    if (step < 4) setStep((step + 1) as 1 | 2 | 3 | 4);
  };
  const goPrev = () => {
    setStepError('');
    if (step > 1) setStep((step - 1) as 1 | 2 | 3 | 4);
  };

  const testPrintButton = (
    <button type="button" className="btn btn-secondary" onClick={startTestPrint}>
      <Crosshair size={17} aria-hidden="true" />
      정렬 테스트 인쇄
    </button>
  );

  const footer =
    step === 1 ? (
      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          닫기
        </button>
        <button type="button" className="btn btn-primary btn-pulse" onClick={goNext}>
          다음: 배율 확인
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      </div>
    ) : step === 2 ? (
      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={goPrev}>
          <ArrowLeft size={17} aria-hidden="true" />
          이전
        </button>
        <button type="button" className="btn btn-primary btn-pulse" onClick={goNext}>
          다음: 위치 맞추기
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      </div>
    ) : step === 3 ? (
      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={goPrev}>
          <ArrowLeft size={17} aria-hidden="true" />
          이전
        </button>
        <button type="button" className="btn btn-primary btn-pulse" onClick={goNext}>
          다음: 확인·저장
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      </div>
    ) : (
      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={goPrev}>
          <ArrowLeft size={17} aria-hidden="true" />
          이전
        </button>
        <button type="button" className="btn btn-primary btn-pulse" onClick={handleFinish}>
          <CheckCircle2 size={17} aria-hidden="true" />
          완료하고 저장
        </button>
      </div>
    );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="프린터 보정"
      description="4단계로 배율과 위치를 확인하고 프린터별 보정값을 저장합니다. 보정값은 인쇄에만 적용됩니다."
      size="lg"
      footer={footer}
    >
      <ol className="calib-stepper" aria-label="보정 단계">
        {STEPS.map((item) => (
          <li
            key={item.id}
            className={`calib-step${step === item.id ? ' is-current' : ''}${step > item.id ? ' is-done' : ''}`}
            aria-current={step === item.id ? 'step' : undefined}
          >
            <span className="calib-step-num" aria-hidden="true">
              {step > item.id ? '✓' : item.id}
            </span>
            <span>{item.label}</span>
          </li>
        ))}
      </ol>

      {step === 1 ? (
        <div className="calib-step-panel">
          <section className="calib-profile" aria-labelledby="calib-profile-title">
            <div className="calib-profile-head">
              <h3 id="calib-profile-title">프린터 프로필</h3>
              <div className="calib-profile-actions">
                {!showAdd ? (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowAdd(true)}>
                    <Plus size={16} aria-hidden="true" />
                    프린터 추가
                  </button>
                ) : null}
                {profilesState.profiles.length > 1 && !pendingDelete ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm btn-danger-text"
                    onClick={() => setPendingDelete(true)}
                    aria-label={`${active.name} 프로필 삭제`}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                    삭제
                  </button>
                ) : null}
              </div>
            </div>

            <div className="calib-profile-fields">
              <div className="field">
                <label htmlFor="calib-profile-select" className="field-label">
                  보정할 프린터
                </label>
                <select
                  id="calib-profile-select"
                  className="select"
                  value={active.id}
                  onChange={(event) => setActiveProfile(event.target.value)}
                >
                  {profilesState.profiles.map((profile) => (
                    <option key={profile.id} value={profile.id}>
                      {profile.name}
                      {profile.calibratedAt ? ' · 확인됨' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="calib-profile-name" className="field-label">
                  프로필 이름
                </label>
                <input
                  id="calib-profile-name"
                  type="text"
                  className="input"
                  maxLength={40}
                  value={nameDraft}
                  onChange={(event) => setNameDraft(event.target.value)}
                  onBlur={commitName}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.currentTarget.blur();
                  }}
                />
              </div>
              <div className="field">
                <label htmlFor="calib-profile-model" className="field-label">
                  프린터 모델 <span className="field-optional">(선택)</span>
                </label>
                <input
                  id="calib-profile-model"
                  type="text"
                  className="input"
                  maxLength={60}
                  placeholder="예: 삼성 SL-M2820ND"
                  value={modelDraft}
                  onChange={(event) => setModelDraft(event.target.value)}
                  onBlur={commitModel}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.currentTarget.blur();
                  }}
                />
              </div>
              <div className="field">
                <label htmlFor="calib-profile-note" className="field-label">
                  메모 <span className="field-optional">(선택)</span>
                </label>
                <input
                  id="calib-profile-note"
                  type="text"
                  className="input"
                  maxLength={200}
                  placeholder="예: 2번 트레이, 일반 용지"
                  value={noteDraft}
                  onChange={(event) => setNoteDraft(event.target.value)}
                  onBlur={commitNote}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.currentTarget.blur();
                  }}
                />
              </div>
            </div>

            {showAdd ? (
              <div className="calib-add-row">
                <label htmlFor="calib-new-name" className="sr-only">
                  새 프린터 이름
                </label>
                <input
                  id="calib-new-name"
                  type="text"
                  className="input"
                  placeholder="예: 사무실 레이저 프린터"
                  maxLength={40}
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      handleAddProfile();
                    }
                  }}
                />
                <button type="button" className="btn btn-primary btn-sm" onClick={handleAddProfile}>
                  추가
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setShowAdd(false);
                    setNewName('');
                  }}
                >
                  취소
                </button>
              </div>
            ) : null}

            {pendingDelete ? (
              <div className="inline-confirm" role="group" aria-label="프린터 프로필 삭제 확인">
                <span>‘{active.name}’ 프로필을 삭제할까요?</span>
                <button
                  type="button"
                  className="btn btn-danger btn-xs"
                  onClick={() => {
                    deleteProfile(active.id);
                    setPendingDelete(false);
                  }}
                >
                  삭제
                </button>
                <button type="button" className="btn btn-ghost btn-xs" onClick={() => setPendingDelete(false)}>
                  취소
                </button>
              </div>
            ) : null}

            <p className="field-hint">
              {active.calibratedAt
                ? `마지막 정렬 확인: ${new Date(active.calibratedAt).toLocaleDateString('ko-KR')}`
                : '아직 정렬 확인 기록이 없습니다. 이어지는 단계에서 테스트 인쇄로 확인해 보세요.'}
            </p>
          </section>

          <details className="calib-share">
            <summary>프로필 공유·백업</summary>
            <div className="calib-share-body">
              <p className="field-hint">
                같은 프린터를 쓰는 다른 사람에게 보정값을 공유 코드로 전달하거나, JSON으로 백업할 수
                있습니다. 기기마다 오차가 있으므로 받은 값도 테스트 인쇄로 확인하세요.
              </p>
              <div className="calib-share-actions">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleCopyShareCode()}>
                  <Copy size={15} aria-hidden="true" />
                  공유 코드 복사
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportProfiles}>
                  <Download size={15} aria-hidden="true" />
                  JSON 내보내기
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => jsonInputRef.current?.click()}
                >
                  <FileUp size={15} aria-hidden="true" />
                  JSON 가져오기
                </button>
                <input
                  ref={jsonInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="sr-only"
                  aria-label="프린터 프로필 JSON 가져오기"
                  onChange={handleImportProfilesFile}
                />
              </div>
              <div className="calib-share-import">
                <label htmlFor="calib-share-input" className="sr-only">
                  프린터 프로필 공유 코드
                </label>
                <input
                  id="calib-share-input"
                  type="text"
                  className="input"
                  placeholder="FT3114P-로 시작하는 공유 코드"
                  value={shareCodeInput}
                  onChange={(event) => setShareCodeInput(event.target.value)}
                />
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleImportShareCode}>
                  코드로 추가
                </button>
              </div>
            </div>
          </details>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="calib-step-panel">
          <section className="calib-guide" aria-labelledby="calib-scale-title">
            <h3 id="calib-scale-title">1. 배율(100mm 자)을 먼저 확인하세요</h3>
            <ol>
              <li>아래 ‘정렬 테스트 인쇄’를 눌러 일반 A4에 100% 실제 크기로 출력합니다.</li>
              <li>출력물 아래쪽의 100mm 자를 실제 자로 재어 봅니다.</li>
              <li>
                100mm 자가 실제와 다르면 위치 보정이 아니라 인쇄 대화상자의 배율 문제입니다. ‘페이지에
                맞춤’을 끄고 배율을 100%로 바꾼 뒤 다시 출력하세요.
              </li>
            </ol>
            <div className="calib-test-row">{testPrintButton}</div>
          </section>

          <fieldset className="calib-scale-check">
            <legend>100mm 자가 실제와 같나요?</legend>
            <label className={`radio-card${scaleOk === 'yes' ? ' is-active' : ''}`}>
              <span className="radio-card-main">
                <input
                  type="radio"
                  name="calib-scale"
                  checked={scaleOk === 'yes'}
                  onChange={() => setScaleOk('yes')}
                />
                <span className="radio-card-body">
                  <span className="radio-card-title">네, 100mm로 맞습니다</span>
                  <span className="radio-card-note">다음 단계에서 외곽선 위치를 맞춥니다.</span>
                </span>
              </span>
            </label>
            <label className={`radio-card${scaleOk === 'no' ? ' is-active' : ''}`}>
              <span className="radio-card-main">
                <input
                  type="radio"
                  name="calib-scale"
                  checked={scaleOk === 'no'}
                  onChange={() => setScaleOk('no')}
                />
                <span className="radio-card-body">
                  <span className="radio-card-title">아니요, 더 짧거나 깁니다</span>
                  <span className="radio-card-note">인쇄 대화상자에서 배율을 100%로 고친 뒤 다시 테스트하세요.</span>
                </span>
              </span>
            </label>
            {scaleOk === 'no' ? (
              <p className="calib-scale-note">
                Chrome·Edge: ‘페이지에 맞춤’ 대신 ‘배율 100%’를 선택하고 여백을 ‘없음’으로 두세요. 그래도
                다르면 용지 크기가 A4인지 확인하세요.
              </p>
            ) : null}
          </fieldset>
        </div>
      ) : null}

      {step === 3 ? (
        <div className="calib-step-panel">
          <section className="calib-offsets" aria-labelledby="calib-offset-title">
            <div className="calib-offset-head">
              <h3 id="calib-offset-title">2. 외곽선 위치 맞추기</h3>
              <button type="button" className="link-btn" onClick={handleReset}>
                <RotateCcw size={15} aria-hidden="true" />
                0으로 초기화
              </button>
            </div>

            <div className="offset-row">
              <span className="offset-axis" aria-hidden="true">
                X
              </span>
              <span className="offset-axis-label">가로</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm offset-btn"
                onClick={() => nudgeProfile(active.id, -0.5, 0)}
              >
                <ArrowLeft size={16} aria-hidden="true" />
                왼쪽 0.5
                <span className="sr-only"> mm 이동</span>
              </button>
              <label htmlFor="calib-offset-x" className="sr-only">
                가로 보정 X (mm)
              </label>
              <NumberField
                id="calib-offset-x"
                value={active.offsetXmm}
                onValueChange={(value) => updateProfile(active.id, { offsetXmm: value })}
                min={-MAX_OFFSET_MM}
                max={MAX_OFFSET_MM}
                step={0.1}
                suffix="mm"
                className="offset-input"
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm offset-btn"
                onClick={() => nudgeProfile(active.id, 0.5, 0)}
              >
                오른쪽 0.5
                <span className="sr-only"> mm 이동</span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="offset-row">
              <span className="offset-axis" aria-hidden="true">
                Y
              </span>
              <span className="offset-axis-label">세로</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm offset-btn"
                onClick={() => nudgeProfile(active.id, 0, -0.5)}
              >
                <ArrowUp size={16} aria-hidden="true" />
                위로 0.5
                <span className="sr-only"> mm 이동</span>
              </button>
              <label htmlFor="calib-offset-y" className="sr-only">
                세로 보정 Y (mm)
              </label>
              <NumberField
                id="calib-offset-y"
                value={active.offsetYmm}
                onValueChange={(value) => updateProfile(active.id, { offsetYmm: value })}
                min={-MAX_OFFSET_MM}
                max={MAX_OFFSET_MM}
                step={0.1}
                suffix="mm"
                className="offset-input"
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm offset-btn"
                onClick={() => nudgeProfile(active.id, 0, 0.5)}
              >
                아래로 0.5
                <span className="sr-only"> mm 이동</span>
                <ArrowDown size={16} aria-hidden="true" />
              </button>
            </div>
            <p className="field-hint">
              보정 범위는 −{MAX_OFFSET_MM} ~ +{MAX_OFFSET_MM}mm이며, 0.1mm 단위로 저장됩니다.
            </p>
            <div className="calib-test-row">{testPrintButton}</div>
          </section>

          <section className="calib-guide" aria-labelledby="calib-guide-title">
            <h3 id="calib-guide-title">맞추는 방향</h3>
            <ol>
              <li>출력한 테스트 페이지를 실제 라벨지 위에 겹쳐 빛에 비춰 봅니다.</li>
              <li>
                테스트 선이 실제 라벨보다 <strong>오른쪽</strong>에 있으면 <strong>왼쪽으로</strong>,{' '}
                <strong>왼쪽</strong>에 있으면 <strong>오른쪽으로</strong> 옮깁니다.
              </li>
              <li>
                테스트 선이 실제 라벨보다 <strong>아래</strong>에 있으면 <strong>위로</strong>,{' '}
                <strong>위</strong>에 있으면 <strong>아래로</strong> 옮깁니다.
              </li>
              <li>조정한 뒤 ‘정렬 테스트 인쇄’를 다시 눌러 외곽선이 맞는지 확인합니다.</li>
            </ol>
          </section>
        </div>
      ) : null}

      {step === 4 ? (
        <div className="calib-step-panel">
          <section className="calib-guide" aria-labelledby="calib-confirm-title">
            <h3 id="calib-confirm-title">3. 다시 출력해 확인하고 저장하세요</h3>
            <ol>
              <li>현재 보정값으로 정렬 테스트를 한 번 더 출력합니다.</li>
              <li>8칸(또는 규격의 모든 칸) 외곽선이 실제 라벨 절취선과 맞는지 확인합니다.</li>
              <li>맞으면 아래 확인란을 체크하고 ‘완료하고 저장’을 누릅니다.</li>
            </ol>
            <div className="calib-summary">
              <span className="chip chip-accent">{active.name}</span>
              {active.model ? <span className="chip">{active.model}</span> : null}
              <span className="chip">
                X {active.offsetXmm >= 0 ? '+' : ''}
                {active.offsetXmm.toFixed(1)}mm · Y {active.offsetYmm >= 0 ? '+' : ''}
                {active.offsetYmm.toFixed(1)}mm
              </span>
            </div>
            <div className="calib-test-row">{testPrintButton}</div>
          </section>
          <label className="checkbox-inline calib-confirm-check">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(event) => {
                setConfirmed(event.target.checked);
                setStepError('');
              }}
            />
            <span>테스트 외곽선이 실제 라벨과 맞습니다.</span>
          </label>
          {stepError ? (
            <p className="form-error" role="alert">
              {stepError}
            </p>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}
