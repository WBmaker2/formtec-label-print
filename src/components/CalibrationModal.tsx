import { useEffect, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Crosshair, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { MAX_OFFSET_MM } from '../lib/geometry';
import { useAppStore } from '../store/useAppStore';
import { Modal } from './Modal';
import { NumberField } from './NumberField';

interface CalibrationModalProps {
  open: boolean;
  onClose: () => void;
}

export function CalibrationModal({ open, onClose }: CalibrationModalProps) {
  const profilesState = useAppStore((state) => state.profilesState);
  const setActiveProfile = useAppStore((state) => state.setActiveProfile);
  const addProfile = useAppStore((state) => state.addProfile);
  const updateProfile = useAppStore((state) => state.updateProfile);
  const nudgeProfile = useAppStore((state) => state.nudgeProfile);
  const deleteProfile = useAppStore((state) => state.deleteProfile);
  const startTestPrint = useAppStore((state) => state.startTestPrint);

  const active =
    profilesState.profiles.find((profile) => profile.id === profilesState.activeProfileId) ??
    profilesState.profiles[0];

  const [nameDraft, setNameDraft] = useState(active?.name ?? '');
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [pendingDelete, setPendingDelete] = useState(false);

  useEffect(() => {
    setNameDraft(active?.name ?? '');
    setPendingDelete(false);
    // 프로필을 바꿀 때만 이름 입력값을 초기화한다. (입력 중 공백이 사라지지 않도록)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id]);

  if (!active) return null;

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

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="프린터 보정"
      description="정렬 테스트 페이지를 실제 라벨지와 겹쳐 보고, 프린터별 위치 오차를 저장합니다. 보정값은 인쇄에만 적용됩니다."
      size="lg"
      footer={
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            닫기
          </button>
          <button type="button" className="btn btn-primary btn-pulse" onClick={startTestPrint}>
            <Crosshair size={18} aria-hidden="true" />
            정렬 테스트 인쇄
          </button>
        </div>
      }
    >
      <section className="calib-profile" aria-labelledby="calib-profile-title">
        <div className="calib-profile-head">
          <h3 id="calib-profile-title">프린터 프로필</h3>
          <div className="calib-profile-actions">
            {!showAdd ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowAdd(true)}
              >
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
              onBlur={() => {
                const trimmed = nameDraft.trim();
                if (trimmed) {
                  updateProfile(active.id, { name: trimmed });
                  setNameDraft(trimmed);
                } else {
                  setNameDraft(active.name);
                }
              }}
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
      </section>

      <section className="calib-offsets" aria-labelledby="calib-offset-title">
        <div className="calib-offset-head">
          <h3 id="calib-offset-title">위치 보정값</h3>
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
        <p className="field-hint">보정 범위는 −{MAX_OFFSET_MM} ~ +{MAX_OFFSET_MM}mm이며, 0.1mm 단위로 저장됩니다.</p>
      </section>

      <section className="calib-guide" aria-labelledby="calib-guide-title">
        <h3 id="calib-guide-title">맞추는 순서</h3>
        <ol>
          <li>
            <strong>정렬 테스트 인쇄</strong>를 눌러 일반 A4에 100% 실제 크기로 출력합니다.
          </li>
          <li>출력한 종이를 3114 라벨지 위에 겹쳐 빛에 비춰 봅니다.</li>
          <li>
            테스트 선이 실제 라벨보다 <strong>오른쪽</strong>에 있으면 <strong>왼쪽으로</strong>,{' '}
            <strong>왼쪽</strong>에 있으면 <strong>오른쪽으로</strong> 옮겨 외곽선을 맞춥니다.
          </li>
          <li>
            테스트 선이 실제 라벨보다 <strong>아래</strong>에 있으면 <strong>위로</strong>,{' '}
            <strong>위</strong>에 있으면 <strong>아래로</strong> 옮깁니다.
          </li>
          <li>맞춘 뒤 테스트 페이지를 다시 출력해 확인하고, 실제 라벨지에 인쇄합니다.</li>
        </ol>
        <p className="calib-scale-note">
          100mm 자가 실제보다 짧거나 길면 위치 보정으로 해결되지 않습니다. 인쇄 대화상자에서 ‘페이지에
          맞춤’을 끄고 배율을 100%로 두세요.
        </p>
      </section>
    </Modal>
  );
}
