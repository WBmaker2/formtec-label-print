import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Archive, Download, FileUp, RotateCcw, Save, Trash2 } from 'lucide-react';
import { listBackups, deleteBackup, type BackupRecord } from '../lib/workspace';
import { getProjectPreset, presetTitle, slotCount } from '../lib/presets';
import { countFilledLabels, projectFilledCount } from '../lib/projectOps';
import { readFileAsText } from '../lib/storage';
import { useAppStore } from '../store/useAppStore';
import { Modal } from './Modal';

interface ProjectMenuModalProps {
  open: boolean;
  onClose: () => void;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('ko-KR', {
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function ProjectMenuModal({ open, onClose }: ProjectMenuModalProps) {
  const project = useAppStore((state) => state.project);
  const renameProjectById = useAppStore((state) => state.renameProjectById);
  const createBackupNow = useAppStore((state) => state.createBackupNow);
  const restoreBackup = useAppStore((state) => state.restoreBackup);
  const exportActiveProject = useAppStore((state) => state.exportActiveProject);
  const exportWorkspaceBackup = useAppStore((state) => state.exportWorkspaceBackup);
  const importWorkspaceBackup = useAppStore((state) => state.importWorkspaceBackup);
  const openModal = useAppStore((state) => state.openModal);
  const goToStart = useAppStore((state) => state.goToStart);
  const showToast = useAppStore((state) => state.showToast);

  const [nameDraft, setNameDraft] = useState(project?.name ?? '');
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const reloadBackups = async () => {
    if (!project) return;
    setBackups(await listBackups(project.id));
  };

  useEffect(() => {
    setNameDraft(project?.name ?? '');
    void reloadBackups();
    // 프로젝트가 바뀔 때만 이름 입력값을 초기화한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id]);

  if (!project) return null;
  const preset = getProjectPreset(project);
  const filled = projectFilledCount(project);

  const handleRename = async () => {
    if (!nameDraft.trim()) {
      showToast('프로젝트 이름을 입력해 주세요.', 'error');
      return;
    }
    await renameProjectById(project.id, nameDraft);
    onClose();
  };

  const handleBackupNow = async () => {
    setBusy(true);
    await createBackupNow('수동 백업');
    await reloadBackups();
    setBusy(false);
  };

  const handleRestore = async (backup: BackupRecord) => {
    await restoreBackup(backup.id);
    onClose();
  };

  const handleDeleteBackup = async (backupId: string) => {
    await deleteBackup(backupId);
    await reloadBackups();
    showToast('백업을 삭제했습니다.', 'success');
  };

  const handleImportWorkspaceFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await readFileAsText(file);
      openModal({
        type: 'confirm',
        title: '전체 백업을 복원할까요?',
        message: '현재 저장된 모든 프로젝트·자산·템플릿·프린터 프로필·인쇄 이력이 백업 파일의 내용으로 바뀝니다.',
        confirmLabel: '전체 복원',
        cancelLabel: '취소',
        tone: 'danger',
        onConfirm: () => {
          void importWorkspaceBackup(text);
        },
      });
    } catch {
      showToast('백업 파일을 읽지 못했습니다.', 'error');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="프로젝트"
      description="프로젝트 이름을 바꾸고, 백업을 만들거나 복원하고, 작업 파일을 내보낼 수 있습니다."
      size="md"
      footer={
        <div className="modal-actions modal-actions-split">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              onClose();
              goToStart();
            }}
          >
            작업 목록으로
          </button>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            닫기
          </button>
        </div>
      }
    >
      <section className="project-menu-section" aria-labelledby="project-name-title">
        <h3 id="project-name-title">프로젝트 이름</h3>
        <div className="project-rename-row">
          <label htmlFor="project-name-input" className="sr-only">
            프로젝트 이름
          </label>
          <input
            id="project-name-input"
            type="text"
            className="input"
            maxLength={80}
            value={nameDraft}
            onChange={(event) => setNameDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void handleRename();
              }
            }}
          />
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleRename()}>
            <Save size={16} aria-hidden="true" />
            이름 저장
          </button>
        </div>
        <dl className="project-info-list">
          <div>
            <dt>규격</dt>
            <dd>
              {presetTitle(preset)} · {preset.cols}×{preset.rows} ({slotCount(preset)}칸) ·{' '}
              {preset.labelWidthMm}×{preset.labelHeightMm}mm
            </dd>
          </div>
          <div>
            <dt>내용</dt>
            <dd>
              시트 {project.pages.length}장 · 라벨 {filled}개
            </dd>
          </div>
          <div>
            <dt>수정</dt>
            <dd>{formatDateTime(project.updatedAt)}</dd>
          </div>
        </dl>
      </section>

      <section className="project-menu-section" aria-labelledby="project-backup-title">
        <div className="project-menu-head">
          <h3 id="project-backup-title">백업</h3>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void handleBackupNow()}
            disabled={busy}
          >
            <Archive size={16} aria-hidden="true" />
            지금 백업
          </button>
        </div>
        <p className="field-hint">
          작업은 자동 저장되며, 5분 이상 간격으로 최근 10개의 자동 백업이 남습니다. 주요 작업 전에도 백업이
          만들어집니다.
        </p>
        {backups.length === 0 ? (
          <p className="backup-empty">아직 백업이 없습니다. ‘지금 백업’을 눌러 현재 상태를 저장해 보세요.</p>
        ) : (
          <ul className="backup-list">
            {backups.map((backup) => (
              <li key={backup.id} className="backup-item">
                <div className="backup-meta">
                  <strong>{formatDateTime(backup.createdAt)}</strong>
                  <span>
                    {backup.reason} · 시트 {backup.project.pages.length}장 · 라벨{' '}
                    {backup.project.pages.reduce((total, page) => total + countFilledLabels(page), 0)}개
                  </span>
                </div>
                <div className="backup-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => void handleRestore(backup)}
                  >
                    <RotateCcw size={14} aria-hidden="true" />
                    복원
                  </button>
                  <button
                    type="button"
                    className="icon-btn icon-btn-sm icon-btn-danger"
                    aria-label={`${formatDateTime(backup.createdAt)} 백업 삭제`}
                    onClick={() => void handleDeleteBackup(backup.id)}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="project-menu-section" aria-labelledby="project-file-title">
        <h3 id="project-file-title">파일</h3>
        <div className="project-file-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={exportActiveProject}>
            <Download size={16} aria-hidden="true" />
            이 프로젝트 JSON 내보내기
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void exportWorkspaceBackup()}
          >
            <Download size={16} aria-hidden="true" />
            전체 백업 내보내기
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <FileUp size={16} aria-hidden="true" />
            전체 백업 가져오기
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            aria-label="전체 백업 파일 가져오기"
            onChange={handleImportWorkspaceFile}
          />
        </div>
        <p className="field-hint">
          프로젝트 JSON에는 라벨·시트·사용한 이미지가 포함됩니다. 전체 백업에는 모든 프로젝트, 사용자
          템플릿, 프린터 프로필, 매핑 프리셋, 인쇄 이력이 포함됩니다.
        </p>
      </section>
    </Modal>
  );
}
