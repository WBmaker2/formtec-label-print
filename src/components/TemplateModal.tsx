import { useRef, useState, type ChangeEvent } from 'react';
import { Check, Download, Plus, Save, Share2, Trash2, Upload } from 'lucide-react';
import { downloadTextFile, readFileAsText } from '../lib/storage';
import {
  BASIC_TEMPLATES,
  PACK_TEMPLATES,
  templateCategoryLabel,
  templateFromUser,
} from '../lib/templates';
import { buildTemplateExportJson, encodeTemplateShareCode } from '../lib/templateShare';
import type { TemplateDef, UserTemplate } from '../lib/types';
import { useAppStore } from '../store/useAppStore';
import { LabelView } from './LabelView';
import { Modal } from './Modal';

interface TemplateModalProps {
  open: boolean;
  onClose: () => void;
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 아래 대체 방법 시도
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

export function TemplateModal({ open, onClose }: TemplateModalProps) {
  const project = useAppStore((state) => state.project);
  const currentPageIndex = useAppStore((state) => state.currentPageIndex);
  const selectedSlotIndex = useAppStore((state) => state.selectedSlotIndex);
  const presets = useAppStore((state) => state.presets);
  const assets = useAppStore((state) => state.assets);
  const applyTemplateToCurrent = useAppStore((state) => state.applyTemplateToCurrent);
  const saveCurrentAsPreset = useAppStore((state) => state.saveCurrentAsPreset);
  const deletePreset = useAppStore((state) => state.deletePreset);
  const importSharedTemplate = useAppStore((state) => state.importSharedTemplate);
  const showToast = useAppStore((state) => state.showToast);

  const currentLabel = project?.pages[currentPageIndex]?.slots[selectedSlotIndex];
  const [selectedId, setSelectedId] = useState<string>(() => {
    const id = currentLabel?.templateId ?? 'shipping';
    if ([...BASIC_TEMPLATES, ...PACK_TEMPLATES].some((template) => template.id === id)) return id;
    const preset = presets.find((item) => item.id === id || `user_${item.id}` === id);
    return preset ? preset.id : 'shipping';
  });
  const [target, setTarget] = useState<'slot' | 'page'>('slot');
  const [presetName, setPresetName] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [importText, setImportText] = useState('');
  const importFileRef = useRef<HTMLInputElement>(null);

  const allBuiltin = [...BASIC_TEMPLATES, ...PACK_TEMPLATES];
  const userTemplates = presets.map(templateFromUser);
  const templates: TemplateDef[] = [...allBuiltin, ...userTemplates];
  const selectedTemplate = templates.find((template) => template.id === selectedId) ?? BASIC_TEMPLATES[0];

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

  const handleSharePreset = async (preset: UserTemplate) => {
    try {
      const code = encodeTemplateShareCode(preset.label, preset.name, assets);
      const ok = await copyToClipboard(code);
      if (ok) {
        showToast('공유 코드를 클립보드에 복사했습니다. 다른 사람에게 붙여넣어 전달하세요.', 'success');
      } else {
        setImportText(code);
        showToast('클립보드에 복사하지 못했습니다. 아래 입력란에 코드를 표시했습니다.', 'error');
      }
    } catch {
      showToast('공유 코드를 만들지 못했습니다.', 'error');
    }
  };

  const handleExportPreset = (preset: UserTemplate) => {
    const safeName = preset.name.replace(/[\\/:*?"<>|]+/g, '_').slice(0, 40) || 'template';
    downloadTextFile(`${safeName}.template.json`, buildTemplateExportJson(preset, assets), 'application/json');
    showToast('템플릿 JSON을 내보냈습니다.', 'success');
  };

  const finishImport = (text: string, mode: 'code' | 'json') => {
    const result = importSharedTemplate(text, mode);
    if (!result.ok) return;
    setImportText('');
    const created = useAppStore.getState().presets.find((preset) => preset.name === result.name);
    if (created) setSelectedId(created.id);
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await readFileAsText(file);
      finishImport(text, 'json');
    } catch {
      showToast('템플릿 파일을 읽지 못했습니다.', 'error');
    }
  };

  const handleApply = () => {
    applyTemplateToCurrent(selectedTemplate, target);
    onClose();
  };

  const renderOption = (template: TemplateDef, preset?: UserTemplate) => {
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
            <span className="template-option-kind">
              {preset ? '내 템플릿' : templateCategoryLabel(template.category)}
            </span>
          </span>
        </button>
        {preset ? (
          pendingDeleteId === preset.id ? (
            <div className="template-delete-confirm" role="group" aria-label="템플릿 삭제 확인">
              <span>삭제할까요?</span>
              <button type="button" className="btn btn-danger btn-xs" onClick={() => handleDeletePreset(preset.id)}>
                삭제
              </button>
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => setPendingDeleteId(null)}>
                취소
              </button>
            </div>
          ) : (
            <div className="template-option-actions">
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label={`${preset.name} 공유 코드 복사`}
                title="공유 코드 복사"
                onClick={() => void handleSharePreset(preset)}
              >
                <Share2 size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label={`${preset.name} 템플릿 JSON 내보내기`}
                title="템플릿 JSON 내보내기"
                onClick={() => handleExportPreset(preset)}
              >
                <Download size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="icon-btn icon-btn-sm icon-btn-danger"
                aria-label={`${preset.name} 사용자 템플릿 삭제`}
                title="삭제"
                onClick={() => setPendingDeleteId(preset.id)}
              >
                <Trash2 size={15} aria-hidden="true" />
              </button>
            </div>
          )
        ) : null}
      </div>
    );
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
            <span>현재 시트 전체</span>
          </label>
        </div>
      </fieldset>

      <div className="template-options" role="group" aria-label="템플릿 선택">
        {BASIC_TEMPLATES.map((template) => renderOption(template))}
        {PACK_TEMPLATES.map((template) => renderOption(template))}
        {presets.map((preset) => renderOption(templateFromUser(preset), preset))}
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

      <section className="preset-save" aria-labelledby="preset-import-title">
        <div className="preset-save-copy">
          <h3 id="preset-import-title">
            <Upload size={17} aria-hidden="true" />
            공유 코드·JSON으로 템플릿 가져오기
          </h3>
          <p>
            받은 공유 코드를 붙여넣거나 템플릿 JSON 파일을 선택하세요. 이미지가 포함된 템플릿도 이미지와
            함께 가져옵니다.
          </p>
        </div>
        <div className="preset-save-form">
          <label htmlFor="preset-import-input" className="sr-only">
            템플릿 공유 코드
          </label>
          <input
            id="preset-import-input"
            type="text"
            className="input"
            placeholder="FT3114T-로 시작하는 공유 코드"
            value={importText}
            onChange={(event) => setImportText(event.target.value)}
          />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => finishImport(importText, 'code')}
          >
            코드로 가져오기
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => importFileRef.current?.click()}
          >
            JSON 파일
          </button>
          <input
            ref={importFileRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            aria-label="템플릿 JSON 파일 가져오기"
            onChange={handleImportFile}
          />
        </div>
      </section>
    </Modal>
  );
}
