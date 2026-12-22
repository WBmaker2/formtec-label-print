import { useState } from 'react';
import { Check, Plus, Save, Trash2 } from 'lucide-react';
import { BUILTIN_TEMPLATES, templateFromUser } from '../lib/templates';
import type { TemplateDef } from '../lib/types';
import { useAppStore } from '../store/useAppStore';
import { LabelView } from './LabelView';
import { Modal } from './Modal';

interface TemplateModalProps {
  open: boolean;
  onClose: () => void;
}

export function TemplateModal({ open, onClose }: TemplateModalProps) {
  const project = useAppStore((state) => state.project);
  const currentPageIndex = useAppStore((state) => state.currentPageIndex);
  const selectedSlotIndex = useAppStore((state) => state.selectedSlotIndex);
  const presets = useAppStore((state) => state.presets);
  const applyTemplateToCurrent = useAppStore((state) => state.applyTemplateToCurrent);
  const saveCurrentAsPreset = useAppStore((state) => state.saveCurrentAsPreset);
  const deletePreset = useAppStore((state) => state.deletePreset);

  const currentLabel = project?.pages[currentPageIndex]?.slots[selectedSlotIndex];
  const [selectedId, setSelectedId] = useState<string>(() => {
    const id = currentLabel?.templateId ?? 'shipping';
    if (BUILTIN_TEMPLATES.some((template) => template.id === id)) return id;
    const preset = presets.find((item) => item.id === id || `user_${item.id}` === id);
    return preset ? preset.id : 'shipping';
  });
  const [target, setTarget] = useState<'slot' | 'page'>('slot');
  const [presetName, setPresetName] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const templates: TemplateDef[] = [...BUILTIN_TEMPLATES, ...presets.map(templateFromUser)];
  const selectedTemplate = templates.find((template) => template.id === selectedId) ?? BUILTIN_TEMPLATES[0];

  const handleSavePreset = () => {
    const name = presetName.trim();
    if (!saveCurrentAsPreset(name)) return;
    setPresetName('');
    const created = useAppStore.getState().presets.find((preset) => preset.name === name.slice(0, 40));
    if (created) setSelectedId(created.id);
  };

  const handleDeletePreset = (presetId: string) => {
    deletePreset(presetId);
    setPendingDeleteId(null);
    if (selectedId === presetId) setSelectedId('shipping');
  };

  const handleApply = () => {
    applyTemplateToCurrent(selectedTemplate, target);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="템플릿"
      description="템플릿을 고르고 적용할 범위를 선택하세요. 적용하면 대상 라벨의 기존 내용과 서식이 템플릿으로 바뀌며, 실행 취소로 되돌릴 수 있습니다."
      size="lg"
      footer={
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            취소
          </button>
          <button type="button" className="btn btn-primary" onClick={handleApply}>
            <Check size={18} aria-hidden="true" />
            {target === 'page' ? '현재 시트 전체에 적용' : `${selectedSlotIndex + 1}번 라벨에 적용`}
          </button>
        </div>
      }
    >
      <fieldset className="target-fieldset">
        <legend>적용 범위</legend>
        <div className="segmented" role="presentation">
          <label className={`segmented-option${target === 'slot' ? ' is-active' : ''}`}>
            <input
              type="radio"
              name="template-target"
              value="slot"
              checked={target === 'slot'}
              onChange={() => setTarget('slot')}
            />
            <span>선택한 라벨 ({selectedSlotIndex + 1}번)</span>
          </label>
          <label className={`segmented-option${target === 'page' ? ' is-active' : ''}`}>
            <input
              type="radio"
              name="template-target"
              value="page"
              checked={target === 'page'}
              onChange={() => setTarget('page')}
            />
            <span>현재 시트 전체 (8칸)</span>
          </label>
        </div>
      </fieldset>

      <div className="template-options" role="group" aria-label="템플릿 선택">
        {templates.map((template) => {
          const isPreset = presets.some((preset) => preset.id === template.id);
          const active = template.id === selectedId;
          return (
            <div key={template.id} className={`template-option${active ? ' is-active' : ''}`}>
              <button
                type="button"
                className="template-choice"
                aria-pressed={active}
                onClick={() => setSelectedId(template.id)}
              >
                <span className="template-preview" aria-hidden="true">
                  <span className="template-preview-inner">
                    <LabelView label={template.label} mode="screen" selected />
                  </span>
                </span>
                <span className="template-option-meta">
                  <span className="template-option-name">
                    {template.name}
                    {active ? <Check size={16} aria-hidden="true" /> : null}
                  </span>
                  <span className="template-option-desc">{template.description}</span>
                  <span className="template-option-kind">{isPreset ? '내 템플릿' : '기본 템플릿'}</span>
                </span>
              </button>
              {isPreset ? (
                pendingDeleteId === template.id ? (
                  <div className="template-delete-confirm" role="group" aria-label="템플릿 삭제 확인">
                    <span>삭제할까요?</span>
                    <button
                      type="button"
                      className="btn btn-danger btn-xs"
                      onClick={() => handleDeletePreset(template.id)}
                    >
                      삭제
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => setPendingDeleteId(null)}
                    >
                      취소
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="icon-btn template-delete-btn"
                    aria-label={`${template.name} 사용자 템플릿 삭제`}
                    onClick={() => setPendingDeleteId(template.id)}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                )
              ) : null}
            </div>
          );
        })}
      </div>

      <section className="preset-save" aria-labelledby="preset-save-title">
        <div className="preset-save-copy">
          <h3 id="preset-save-title">
            <Save size={17} aria-hidden="true" />
            현재 라벨을 내 템플릿으로 저장
          </h3>
          <p>지금 라벨의 블록 구성과 서식을 입력값 없이 저장합니다. 같은 이름이 있으면 덮어씁니다.</p>
        </div>
        <div className="preset-save-form">
          <label htmlFor="preset-name-input" className="sr-only">
            템플릿 이름
          </label>
          <input
            id="preset-name-input"
            type="text"
            className="input"
            placeholder="예: 우리 창고 박스 라벨"
            maxLength={40}
            value={presetName}
            onChange={(event) => setPresetName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                handleSavePreset();
              }
            }}
          />
          <button type="button" className="btn btn-secondary" onClick={handleSavePreset}>
            <Plus size={17} aria-hidden="true" />
            템플릿 저장
          </button>
        </div>
      </section>
    </Modal>
  );
}
