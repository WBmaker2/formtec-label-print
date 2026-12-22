import { useState, type FormEvent } from 'react';
import { validateCustomPreset } from '../lib/presets';
import { BUILTIN_TEMPLATES, getBuiltinTemplate } from '../lib/templates';
import { useAppStore } from '../store/useAppStore';
import { Modal } from './Modal';
import { NumberField } from './NumberField';

interface NewProjectModalProps {
  open: boolean;
  onClose: () => void;
}

const INITIAL = {
  name: '내 라벨 규격',
  cols: 2,
  rows: 4,
  labelWidthMm: 99.1,
  labelHeightMm: 67.7,
  marginLeftMm: 4.7,
  marginTopMm: 13,
  pitchXMm: 101.6,
  pitchYMm: 67.7,
};

export function NewProjectModal({ open, onClose }: NewProjectModalProps) {
  const startNewProject = useAppStore((state) => state.startNewProject);
  const showToast = useAppStore((state) => state.showToast);
  const [form, setForm] = useState(INITIAL);
  const [projectName, setProjectName] = useState('');
  const [templateId, setTemplateId] = useState('shipping');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const patch = (key: keyof typeof INITIAL, value: string | number) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => {
      if (!previous[key]) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
  };

  const slots = Math.max(0, Math.round(form.cols)) * Math.max(0, Math.round(form.rows));
  const lastRight = form.marginLeftMm + (Math.round(form.cols) - 1) * form.pitchXMm + form.labelWidthMm;
  const lastBottom = form.marginTopMm + (Math.round(form.rows) - 1) * form.pitchYMm + form.labelHeightMm;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const result = validateCustomPreset(form);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setSubmitting(true);
    try {
      const template = getBuiltinTemplate(templateId);
      await startNewProject(template, result.preset, projectName.trim() || undefined);
      showToast(`'${result.preset.name}' 규격으로 새 프로젝트를 시작했습니다.`, 'success');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="사용자 지정 규격으로 새 프로젝트"
      description="A4 용지에 맞는 라벨 크기·여백·간격을 직접 정합니다. 마지막 칸이 A4 안에 들어오는지 자동으로 확인합니다."
      size="lg"
      footer={
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            취소
          </button>
          <button type="submit" form="new-project-form" className="btn btn-primary" disabled={submitting}>
            이 규격으로 시작
          </button>
        </div>
      }
    >
      <form id="new-project-form" className="custom-preset-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
        <div className="field-row">
          <div className="field">
            <label htmlFor="custom-name" className="field-label">
              규격 이름
            </label>
            <input
              id="custom-name"
              type="text"
              className="input"
              maxLength={30}
              value={form.name}
              aria-invalid={Boolean(errors.name)}
              onChange={(event) => patch('name', event.target.value)}
            />
            {errors.name ? <p className="field-error">{errors.name}</p> : null}
          </div>
          <div className="field">
            <label htmlFor="custom-project-name" className="field-label">
              프로젝트 이름 <span className="field-optional">(선택)</span>
            </label>
            <input
              id="custom-project-name"
              type="text"
              className="input"
              maxLength={80}
              placeholder="비워 두면 자동으로 정해집니다"
              value={projectName}
              onChange={(event) => setProjectName(event.target.value)}
            />
          </div>
        </div>

        <div className="custom-preset-grid">
          <div className="field">
            <label htmlFor="custom-cols" className="field-label">
              열 수
            </label>
            <NumberField id="custom-cols" value={form.cols} onValueChange={(value) => patch('cols', value)} min={1} max={10} step={1} suffix="열" />
            {errors.cols ? <p className="field-error">{errors.cols}</p> : null}
          </div>
          <div className="field">
            <label htmlFor="custom-rows" className="field-label">
              행 수
            </label>
            <NumberField id="custom-rows" value={form.rows} onValueChange={(value) => patch('rows', value)} min={1} max={20} step={1} suffix="행" />
            {errors.rows ? <p className="field-error">{errors.rows}</p> : null}
          </div>
          <div className="field">
            <label htmlFor="custom-label-w" className="field-label">
              라벨 가로
            </label>
            <NumberField id="custom-label-w" value={form.labelWidthMm} onValueChange={(value) => patch('labelWidthMm', value)} min={20} max={210} step={0.1} suffix="mm" />
            {errors.labelWidthMm ? <p className="field-error">{errors.labelWidthMm}</p> : null}
          </div>
          <div className="field">
            <label htmlFor="custom-label-h" className="field-label">
              라벨 세로
            </label>
            <NumberField id="custom-label-h" value={form.labelHeightMm} onValueChange={(value) => patch('labelHeightMm', value)} min={20} max={297} step={0.1} suffix="mm" />
            {errors.labelHeightMm ? <p className="field-error">{errors.labelHeightMm}</p> : null}
          </div>
          <div className="field">
            <label htmlFor="custom-margin-l" className="field-label">
              왼쪽 여백
            </label>
            <NumberField id="custom-margin-l" value={form.marginLeftMm} onValueChange={(value) => patch('marginLeftMm', value)} min={0} max={50} step={0.1} suffix="mm" />
            {errors.marginLeftMm ? <p className="field-error">{errors.marginLeftMm}</p> : null}
          </div>
          <div className="field">
            <label htmlFor="custom-margin-t" className="field-label">
              위 여백
            </label>
            <NumberField id="custom-margin-t" value={form.marginTopMm} onValueChange={(value) => patch('marginTopMm', value)} min={0} max={50} step={0.1} suffix="mm" />
            {errors.marginTopMm ? <p className="field-error">{errors.marginTopMm}</p> : null}
          </div>
          <div className="field">
            <label htmlFor="custom-pitch-x" className="field-label">
              가로 간격 (칸 시작점 기준)
            </label>
            <NumberField id="custom-pitch-x" value={form.pitchXMm} onValueChange={(value) => patch('pitchXMm', value)} min={20} max={210} step={0.1} suffix="mm" />
            {errors.pitchXMm ? <p className="field-error">{errors.pitchXMm}</p> : null}
          </div>
          <div className="field">
            <label htmlFor="custom-pitch-y" className="field-label">
              세로 간격 (칸 시작점 기준)
            </label>
            <NumberField id="custom-pitch-y" value={form.pitchYMm} onValueChange={(value) => patch('pitchYMm', value)} min={20} max={297} step={0.1} suffix="mm" />
            {errors.pitchYMm ? <p className="field-error">{errors.pitchYMm}</p> : null}
          </div>
        </div>

        <div className="custom-preset-preview" aria-live="polite">
          <span className="chip">A4 210 × 297mm</span>
          <span className="chip">총 {slots}칸</span>
          <span className={`chip ${lastRight > 210.05 || lastBottom > 297.05 ? 'chip-danger' : 'chip-accent'}`}>
            오른쪽 끝 {Number.isFinite(lastRight) ? lastRight.toFixed(1) : '—'}mm · 아래 끝{' '}
            {Number.isFinite(lastBottom) ? lastBottom.toFixed(1) : '—'}mm
          </span>
        </div>

        <div className="field">
          <label htmlFor="custom-template" className="field-label">
            시작 템플릿
          </label>
          <select
            id="custom-template"
            className="select"
            value={templateId}
            onChange={(event) => setTemplateId(event.target.value)}
          >
            <optgroup label="기본 템플릿">
              {BUILTIN_TEMPLATES.filter((template) => template.category === 'basic').map((template) => (
                <option key={template.id} value={template.id}>
                  {template.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="템플릿 팩">
              {BUILTIN_TEMPLATES.filter((template) => template.category === 'pack').map((template) => (
                <option key={template.id} value={template.id}>
                  {template.name}
                </option>
              ))}
            </optgroup>
          </select>
        </div>
      </form>
    </Modal>
  );
}
