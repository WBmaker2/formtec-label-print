import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import readXlsxFile from 'read-excel-file/browser';
import { AlertCircle, FileSpreadsheet, FileUp, Save, Table2, Trash2, X } from 'lucide-react';
import { batchRequiredPages } from '../lib/batch';
import {
  detectHeaderLikely,
  normalizeRows,
  parseDelimitedText,
  parseTableText,
  suggestMapping,
  tableFromRows,
} from '../lib/csv';
import { MAX_PAGES } from '../lib/geometry';
import {
  applyMappingPreset,
  fieldSignature,
  generateSequenceRows,
  MAX_SEQUENCE_COUNT,
  validateCellValue,
  type SequenceOptions,
} from '../lib/mappingPresets';
import { getProjectPreset, slotCount } from '../lib/presets';
import { readFileAsText } from '../lib/storage';
import { getFillableFields, hasPrintableContent } from '../lib/templates';
import type { BatchStart, ColumnMapping, MappingField } from '../lib/types';
import { useAppStore } from '../store/useAppStore';
import { Modal } from './Modal';
import { NumberField } from './NumberField';

interface BatchModalProps {
  open: boolean;
  onClose: () => void;
}

const KIND_LABEL: Record<MappingField['kind'], string> = {
  text: '텍스트',
  qr: 'QR',
  barcode: '바코드',
};

const EMPTY_TABLE = { rows: [] as string[][], headerLikely: false, delimiterLabel: '파일' };
const GRID_PAGE_SIZE = 25;

interface XlsxSheet {
  name: string;
  rows: string[][];
}

export function BatchModal({ open, onClose }: BatchModalProps) {
  const project = useAppStore((state) => state.project);
  const currentPageIndex = useAppStore((state) => state.currentPageIndex);
  const selectedSlotIndex = useAppStore((state) => state.selectedSlotIndex);
  const applyBatch = useAppStore((state) => state.applyBatch);
  const showToast = useAppStore((state) => state.showToast);
  const mappingPresets = useAppStore((state) => state.mappingPresets);
  const saveMappingPreset = useAppStore((state) => state.saveMappingPreset);
  const deleteMappingPreset = useAppStore((state) => state.deleteMappingPreset);

  const page = project?.pages[currentPageIndex];
  const sourceLabel = page?.slots[selectedSlotIndex];
  const preset = project ? getProjectPreset(project) : getProjectPreset({ presetId: '3114' });
  const slotsPerPage = slotCount(preset);
  const fields = useMemo<MappingField[]>(
    () => (sourceLabel ? getFillableFields(sourceLabel) : []),
    [sourceLabel],
  );
  const signature = useMemo(() => fieldSignature(fields), [fields]);
  const matchingPresets = useMemo(
    () => mappingPresets.filter((item) => item.fieldSignature === signature),
    [mappingPresets, signature],
  );

  const [inputMode, setInputMode] = useState<'paste' | 'file' | 'sequence'>('paste');
  const [rawText, setRawText] = useState('');
  const [fileRows, setFileRows] = useState<string[][] | null>(null);
  const [xlsxSheets, setXlsxSheets] = useState<XlsxSheet[] | null>(null);
  const [selectedSheetIndex, setSelectedSheetIndex] = useState(0);
  const [fileName, setFileName] = useState('');
  const [fileError, setFileError] = useState('');
  const [readingFile, setReadingFile] = useState(false);
  const [headerRow, setHeaderRow] = useState(false);
  const [headerTouched, setHeaderTouched] = useState(false);
  const [mappings, setMappings] = useState<ColumnMapping[]>([]);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [presetName, setPresetName] = useState('');
  const [editedRows, setEditedRows] = useState<string[][] | null>(null);
  const [gridPage, setGridPage] = useState(0);
  const [sequence, setSequence] = useState<SequenceOptions>({
    prefix: 'BOX-',
    start: 1,
    count: 10,
    step: 1,
    digits: 3,
    suffix: '',
  });
  const [sequenceFieldKey, setSequenceFieldKey] = useState<string>(() => {
    const preferred = fields.find((field) => field.kind === 'barcode') ?? fields.find((field) => field.label.includes('코드')) ?? fields[0];
    return preferred?.key ?? '';
  });
  const initialEmptySlot = page ? page.slots.findIndex((label) => !hasPrintableContent(label)) : -1;
  const [startMode, setStartMode] = useState<'current' | 'newSheet'>(
    initialEmptySlot >= 0 ? 'current' : 'newSheet',
  );
  const [startSlot, setStartSlot] = useState<number>(initialEmptySlot >= 0 ? initialEmptySlot : 0);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const parsedPaste = useMemo(() => parseTableText(rawText), [rawText]);
  const parsedFile = useMemo(() => (fileRows ? tableFromRows(fileRows, '파일') : null), [fileRows]);
  const sequenceRows = useMemo(() => generateSequenceRows(sequence), [sequence]);
  const table =
    inputMode === 'sequence'
      ? { rows: sequenceRows, headerLikely: false, delimiterLabel: '시퀀스' }
      : inputMode === 'file'
        ? (parsedFile ?? EMPTY_TABLE)
        : parsedPaste;
  const rows = table.rows;
  const columnCount = rows[0]?.length ?? 0;
  const baseDataRows = useMemo(() => {
    if (inputMode === 'sequence') return sequenceRows;
    if (rows.length === 0) return [];
    return headerRow ? rows.slice(1) : rows;
  }, [inputMode, sequenceRows, rows, headerRow]);
  const headerValues = inputMode !== 'sequence' && headerRow && rows.length > 0 ? rows[0] : null;
  const dataRows = editedRows ?? baseDataRows;
  const effectiveMappings: ColumnMapping[] = useMemo(
    () =>
      inputMode === 'sequence'
        ? [{ colIndex: 0, fieldKey: sequenceFieldKey || null }]
        : mappings,
    [inputMode, sequenceFieldKey, mappings],
  );

  // 표·시트·입력 방식이 바뀌면 셀 편집 내용과 페이지를 초기화한다.
  useEffect(() => {
    setEditedRows(null);
    setGridPage(0);
  }, [rows, headerRow, inputMode, selectedSheetIndex]);

  // 데이터나 머리글 설정이 바뀌면 선택한 프리셋 또는 자동 제안으로 열 매핑을 다시 계산한다.
  useEffect(() => {
    if (inputMode === 'sequence') return;
    if (columnCount === 0 || fields.length === 0) {
      setMappings([]);
      return;
    }
    const presetMatch = activePresetId
      ? matchingPresets.find((item) => item.id === activePresetId)
      : undefined;
    if (activePresetId && !presetMatch) {
      setActivePresetId(null);
      return;
    }
    if (presetMatch) {
      setMappings(applyMappingPreset(presetMatch, fields, columnCount, headerValues));
    } else {
      setMappings(suggestMapping(columnCount, headerValues, fields));
    }
  }, [rows, headerRow, fields, columnCount, activePresetId, inputMode, matchingPresets, headerValues]);

  const mappedFields = useMemo(() => {
    const result: Array<{ colIndex: number; field: MappingField; sample: string }> = [];
    for (const mapping of effectiveMappings) {
      if (!mapping.fieldKey) continue;
      const field = fields.find((item) => item.key === mapping.fieldKey);
      if (!field) continue;
      const sample = dataRows.find((row) => (row[mapping.colIndex] ?? '').trim())?.[mapping.colIndex] ?? '';
      result.push({ colIndex: mapping.colIndex, field, sample });
    }
    return result;
  }, [effectiveMappings, fields, dataRows]);

  const cellErrors = useMemo(() => {
    const errors = new Map<string, string>();
    if (!sourceLabel) return errors;
    effectiveMappings.forEach((mapping) => {
      if (!mapping.fieldKey) return;
      const field = fields.find((item) => item.key === mapping.fieldKey);
      if (!field) return;
      dataRows.forEach((row, rowIndex) => {
        const message = validateCellValue(field.kind, row[mapping.colIndex] ?? '');
        if (message) errors.set(`${rowIndex}:${mapping.colIndex}`, message);
      });
    });
    return errors;
  }, [dataRows, effectiveMappings, fields, sourceLabel]);

  const mappedCount = mappedFields.length;
  const rowCount = dataRows.length;
  const start: BatchStart = startMode === 'current' ? { mode: 'current', slotIndex: startSlot } : { mode: 'newSheet' };
  const requiredPages = project
    ? batchRequiredPages(project.pages.length, currentPageIndex, rowCount, start, slotsPerPage)
    : 0;
  const pagesAdded = project ? Math.max(0, requiredPages - project.pages.length) : 0;
  const tooManyPages = requiredPages > MAX_PAGES;
  const gridPageCount = Math.max(1, Math.ceil(rowCount / GRID_PAGE_SIZE));
  const safeGridPage = Math.min(gridPage, gridPageCount - 1);
  const gridStart = safeGridPage * GRID_PAGE_SIZE;
  const gridEnd = Math.min(rowCount, gridStart + GRID_PAGE_SIZE);

  const handleRawTextChange = (value: string) => {
    setRawText(value);
    setError('');
    if (!headerTouched) setHeaderRow(parseTableText(value).headerLikely);
  };

  const handleHeaderToggle = (checked: boolean) => {
    setHeaderTouched(true);
    setHeaderRow(checked);
  };

  const switchMode = (mode: 'paste' | 'file' | 'sequence') => {
    setInputMode(mode);
    setError('');
    setFileError('');
    setHeaderTouched(false);
    if (mode === 'sequence') {
      setHeaderRow(false);
    } else if (mode === 'file' && parsedFile) {
      setHeaderRow(parsedFile.headerLikely);
    } else if (mode === 'paste') {
      setHeaderRow(parsedPaste.headerLikely);
    }
  };

  const applyLoadedSheet = (sheetRows: string[][]) => {
    setFileRows(sheetRows);
    setHeaderRow(detectHeaderLikely(sheetRows));
    setHeaderTouched(false);
    setEditedRows(null);
    setGridPage(0);
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setFileError('');
    setError('');
    setReadingFile(true);
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.xlsx')) {
        const sheets = await readXlsxFile(file);
        const parsedSheets: XlsxSheet[] = sheets
          .map((sheet) => ({ name: sheet.sheet, rows: normalizeRows(sheet.data as unknown[][]) }))
          .filter((sheet) => sheet.rows.length > 0);
        if (parsedSheets.length === 0) throw new Error('엑셀 파일에서 읽을 수 있는 데이터가 없습니다.');
        setXlsxSheets(parsedSheets);
        setSelectedSheetIndex(0);
        setFileName(file.name);
        applyLoadedSheet(parsedSheets[0].rows);
        setInputMode('file');
      } else if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
        const text = await readFileAsText(file);
        const nextRows = parseDelimitedText(text).rows;
        if (nextRows.length === 0) throw new Error('파일에서 읽을 수 있는 데이터가 없습니다.');
        setXlsxSheets(null);
        setSelectedSheetIndex(0);
        setFileName(file.name);
        applyLoadedSheet(nextRows);
        setInputMode('file');
      } else {
        throw new Error('CSV(.csv) 또는 엑셀(.xlsx) 파일만 불러올 수 있습니다.');
      }
    } catch (caught) {
      setFileError(caught instanceof Error ? caught.message : '파일을 읽지 못했습니다.');
    } finally {
      setReadingFile(false);
    }
  };

  const handleSheetChange = (index: number) => {
    if (!xlsxSheets || !xlsxSheets[index]) return;
    setSelectedSheetIndex(index);
    applyLoadedSheet(xlsxSheets[index].rows);
  };

  const handleMappingChange = (colIndex: number, fieldKey: string) => {
    const nextKey = fieldKey || null;
    setMappings((previous) =>
      previous.map((mapping) => {
        if (mapping.colIndex === colIndex) return { ...mapping, fieldKey: nextKey };
        if (nextKey && mapping.fieldKey === nextKey) return { ...mapping, fieldKey: null };
        return mapping;
      }),
    );
    setError('');
  };

  const handleCellEdit = (rowIndex: number, colIndex: number, value: string) => {
    setEditedRows((previous) => {
      const next = (previous ?? baseDataRows).map((row) => [...row]);
      while (next.length <= rowIndex) next.push([]);
      while (next[rowIndex].length <= colIndex) next[rowIndex].push('');
      next[rowIndex][colIndex] = value;
      return next;
    });
    setError('');
  };

  const handleSavePreset = () => {
    const saved = saveMappingPreset(presetName, fields, mappings, headerValues);
    if (saved) {
      setActivePresetId(saved.id);
      setPresetName('');
    }
  };

  const patchSequence = (patch: Partial<SequenceOptions>) => {
    setSequence((previous) => ({ ...previous, ...patch }));
    setError('');
  };

  const handleApply = () => {
    if (!project || !sourceLabel) return;
    if (fields.length === 0) {
      setError('이 라벨에는 채울 수 있는 텍스트·QR·바코드 블록이 없습니다.');
      return;
    }
    if (inputMode === 'sequence' && !sequenceFieldKey) {
      setError('시퀀스 값을 넣을 항목을 선택해 주세요.');
      return;
    }
    if (rowCount === 0) {
      setError('채울 데이터가 없습니다. 표를 붙여넣거나 파일을 불러와 주세요.');
      return;
    }
    if (mappedCount === 0) {
      setError('열을 하나 이상 라벨 항목에 연결해 주세요.');
      return;
    }
    if (cellErrors.size > 0) {
      setError(`데이터에 오류가 ${cellErrors.size}개 있습니다. 빨간색으로 표시된 셀을 고쳐 주세요.`);
      return;
    }
    if (tooManyPages) {
      setError(`시트가 ${requiredPages}장 필요합니다. 최대 ${MAX_PAGES}장까지 만들 수 있습니다.`);
      return;
    }
    const result = applyBatch(dataRows, effectiveMappings, start);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const added = result.result.pagesAdded;
    showToast(
      `${result.result.filled}개 라벨을 채웠습니다.${added > 0 ? ` 시트 ${added}장을 추가했습니다.` : ''}`,
      'success',
    );
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="일괄 입력"
      description="표 데이터를 붙여넣거나 CSV·XLSX 파일, 시퀀스로 여러 라벨을 한 번에 채웁니다. 선택한 라벨의 서식이 기준이 됩니다."
      size="xl"
      footer={
        <div className="modal-actions modal-actions-split">
          <p className="modal-foot-note" aria-live="polite">
            {rowCount > 0 && mappedCount > 0 && !tooManyPages
              ? `라벨 ${rowCount}개 · 시트 ${pagesAdded > 0 ? `${pagesAdded}장 추가` : '추가 없음'}${
                  cellErrors.size > 0 ? ` · 오류 ${cellErrors.size}개` : ''
                }`
              : '데이터를 불러오고 열을 연결하세요.'}
          </p>
          <div className="modal-actions-right">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              취소
            </button>
            <button type="button" className="btn btn-primary" onClick={handleApply}>
              <Table2 size={18} aria-hidden="true" />
              {rowCount > 0 ? `${rowCount}개 라벨 채우기` : '라벨 채우기'}
            </button>
          </div>
        </div>
      }
    >
      <div className="batch-source">
        <span className="batch-source-badge">기준 라벨</span>
        <span>
          시트 {currentPageIndex + 1} · {selectedSlotIndex + 1}번 라벨 · {sourceLabel?.templateName ?? '라벨'} ·{' '}
          {slotsPerPage}칸 규격
        </span>
        <span className="batch-source-fields">
          {fields.length > 0 ? fields.map((field) => field.label).join(' · ') : '채울 수 있는 항목 없음'}
        </span>
      </div>

      {fields.length === 0 ? (
        <p className="form-error" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          이 라벨에는 채울 수 있는 텍스트·2단·QR·바코드 블록이 없습니다. 편집 패널에서 블록을 표시하거나
          추가해 주세요.
        </p>
      ) : null}

      <div className="batch-input-head">
        <div className="segmented" role="group" aria-label="데이터 입력 방법">
          <button
            type="button"
            className={`segmented-btn${inputMode === 'paste' ? ' is-active' : ''}`}
            aria-pressed={inputMode === 'paste'}
            onClick={() => switchMode('paste')}
          >
            붙여넣기
          </button>
          <button
            type="button"
            className={`segmented-btn${inputMode === 'file' ? ' is-active' : ''}`}
            aria-pressed={inputMode === 'file'}
            onClick={() => switchMode('file')}
          >
            CSV·XLSX 파일
          </button>
          <button
            type="button"
            className={`segmented-btn${inputMode === 'sequence' ? ' is-active' : ''}`}
            aria-pressed={inputMode === 'sequence'}
            onClick={() => switchMode('sequence')}
          >
            시퀀스
          </button>
        </div>
        {inputMode !== 'sequence' ? (
          <label className="checkbox-inline">
            <input
              type="checkbox"
              checked={headerRow}
              onChange={(event) => handleHeaderToggle(event.target.checked)}
              disabled={rows.length === 0}
            />
            <span>첫 줄은 열 제목</span>
          </label>
        ) : null}
      </div>

      {inputMode === 'paste' ? (
        <div className="batch-paste">
          <label htmlFor="batch-textarea" className="field-label">
            표 데이터 붙여넣기
          </label>
          <textarea
            id="batch-textarea"
            className="textarea batch-textarea"
            rows={6}
            spellCheck={false}
            placeholder={'받는 분\t연락처\t주소\n김하늘\t010-0000-0000\t서울시 ...\n이바다\t010-1111-1111\t부산시 ...'}
            value={rawText}
            onChange={(event) => handleRawTextChange(event.target.value)}
          />
          <p className="field-hint">
            엑셀·스프레드시트에서 복사해 붙여넣으면 탭으로 구분됩니다. 쉼표(CSV)·세미콜론도 인식하며, 첫
            줄이 ‘받는 분·연락처·주소’ 같은 열 제목이면 자동으로 머리글로 인식합니다.
          </p>
        </div>
      ) : null}

      {inputMode === 'file' ? (
        <div className="batch-file">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv,.tsv,text/tab-separated-values,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            tabIndex={-1}
            aria-label="CSV 또는 XLSX 파일 선택"
            onChange={handleFile}
          />
          {fileRows && fileName ? (
            <div className="file-loaded">
              <FileSpreadsheet size={22} aria-hidden="true" />
              <div className="file-loaded-meta">
                <strong>{fileName}</strong>
                <span>
                  {rows.length}행 · {columnCount}열{readingFile ? ' · 읽는 중…' : ''}
                </span>
              </div>
              {xlsxSheets && xlsxSheets.length > 1 ? (
                <label className="file-sheet-select">
                  <span className="sr-only">엑셀 시트 선택</span>
                  <select
                    className="select select-sm"
                    value={selectedSheetIndex}
                    aria-label="엑셀 시트 선택"
                    onChange={(event) => handleSheetChange(Number(event.target.value))}
                  >
                    {xlsxSheets.map((sheet, index) => (
                      <option key={`${sheet.name}-${index}`} value={index}>
                        시트: {sheet.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fileInputRef.current?.click()}
              >
                다른 파일
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="file-drop"
              onClick={() => fileInputRef.current?.click()}
              disabled={readingFile}
            >
              <FileUp size={24} aria-hidden="true" />
              <span>{readingFile ? '파일을 읽는 중…' : 'CSV 또는 XLSX 파일 선택'}</span>
              <small>
                엑셀은 모든 시트를 읽어 시트를 골라 쓸 수 있습니다. CSV는 첫 줄이 열 제목이면 자동으로
                인식합니다.
              </small>
            </button>
          )}
          {fileError ? (
            <p className="form-error" role="alert">
              <AlertCircle size={17} aria-hidden="true" />
              {fileError}
            </p>
          ) : null}
        </div>
      ) : null}

      {inputMode === 'sequence' ? (
        <div className="sequence-panel">
          <div className="sequence-grid">
            <div className="field">
              <label htmlFor="seq-prefix" className="field-label">
                접두어
              </label>
              <input
                id="seq-prefix"
                type="text"
                className="input"
                placeholder="BOX-"
                value={sequence.prefix}
                onChange={(event) => patchSequence({ prefix: event.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="seq-start" className="field-label">
                시작 값
              </label>
              <NumberField
                id="seq-start"
                value={sequence.start}
                onValueChange={(value) => patchSequence({ start: Math.round(value) })}
                min={-99999}
                max={9999999}
                step={1}
                className="number-full"
              />
            </div>
            <div className="field">
              <label htmlFor="seq-count" className="field-label">
                개수
              </label>
              <NumberField
                id="seq-count"
                value={sequence.count}
                onValueChange={(value) => patchSequence({ count: Math.min(MAX_SEQUENCE_COUNT, Math.max(1, Math.round(value))) })}
                min={1}
                max={MAX_SEQUENCE_COUNT}
                step={1}
                suffix="개"
                className="number-full"
              />
            </div>
            <div className="field">
              <label htmlFor="seq-step" className="field-label">
                증가 간격
              </label>
              <NumberField
                id="seq-step"
                value={sequence.step}
                onValueChange={(value) => patchSequence({ step: Math.round(value) })}
                min={1}
                max={1000}
                step={1}
                className="number-full"
              />
            </div>
            <div className="field">
              <label htmlFor="seq-digits" className="field-label">
                자릿수 (0 채움)
              </label>
              <NumberField
                id="seq-digits"
                value={sequence.digits}
                onValueChange={(value) => patchSequence({ digits: Math.min(10, Math.max(1, Math.round(value))) })}
                min={1}
                max={10}
                step={1}
                suffix="자리"
                className="number-full"
              />
            </div>
            <div className="field">
              <label htmlFor="seq-suffix" className="field-label">
                접미어
              </label>
              <input
                id="seq-suffix"
                type="text"
                className="input"
                placeholder="(없음)"
                value={sequence.suffix}
                onChange={(event) => patchSequence({ suffix: event.target.value })}
              />
            </div>
            <div className="field sequence-target-field">
              <label htmlFor="seq-target" className="field-label">
                값을 넣을 라벨 항목
              </label>
              <select
                id="seq-target"
                className="select"
                value={sequenceFieldKey}
                onChange={(event) => setSequenceFieldKey(event.target.value)}
              >
                {fields.map((field) => (
                  <option key={field.key} value={field.key}>
                    {field.label} ({KIND_LABEL[field.kind]})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="field-hint">
            예: {sequenceRows[0]?.[0] ?? '—'}
            {sequenceRows.length > 1 ? `, ${sequenceRows[1][0]}` : ''}
            {sequenceRows.length > 2 ? `, ${sequenceRows[2][0]}` : ''} … 총 {sequenceRows.length}개. 같은
            서식의 다른 항목은 표 붙여넣기나 파일 가져오기로 함께 채울 수 있습니다.
          </p>
        </div>
      ) : null}

      {rows.length > 0 ? (
        <>
          {inputMode !== 'sequence' ? (
            <section className="batch-section" aria-labelledby="batch-mapping-title">
              <div className="batch-section-head">
                <h3 id="batch-mapping-title">열 연결</h3>
                <p>
                  데이터 {rowCount}행 · {columnCount}열
                  {inputMode === 'paste' ? ` · 구분자 ${table.delimiterLabel}` : ''}
                  {headerRow ? ' · 첫 줄은 열 제목' : ''}
                </p>
              </div>

              <div className="mapping-preset-row">
                <label htmlFor="mapping-preset-select" className="field-label">
                  매핑 프리셋
                </label>
                <select
                  id="mapping-preset-select"
                  className="select select-sm"
                  value={activePresetId ?? ''}
                  onChange={(event) => setActivePresetId(event.target.value || null)}
                >
                  <option value="">자동 제안 사용</option>
                  {matchingPresets.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
                {activePresetId ? (
                  <button
                    type="button"
                    className="icon-btn icon-btn-sm icon-btn-danger"
                    aria-label="선택한 매핑 프리셋 삭제"
                    title="선택한 매핑 프리셋 삭제"
                    onClick={() => {
                      deleteMappingPreset(activePresetId);
                      setActivePresetId(null);
                    }}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                ) : null}
                <span className="mapping-preset-spacer" />
                <label htmlFor="mapping-preset-name" className="sr-only">
                  새 매핑 프리셋 이름
                </label>
                <input
                  id="mapping-preset-name"
                  type="text"
                  className="input input-sm mapping-preset-name"
                  placeholder="프리셋 이름"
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
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleSavePreset}>
                  <Save size={15} aria-hidden="true" />
                  매핑 저장
                </button>
              </div>

              {columnCount > 0 ? (
                <div className="map-grid">
                  {Array.from({ length: columnCount }, (_, colIndex) => {
                    const current = mappings.find((mapping) => mapping.colIndex === colIndex)?.fieldKey ?? '';
                    const sample = dataRows.find((row) => (row[colIndex] ?? '').trim())?.[colIndex] ?? '';
                    return (
                      <div key={colIndex} className="map-col">
                        <div className="map-col-head">
                          <span className="map-col-title">열 {colIndex + 1}</span>
                          {headerRow && headerValues ? (
                            <span className="map-col-header">{headerValues[colIndex] || '(제목 없음)'}</span>
                          ) : null}
                        </div>
                        <p className="map-col-sample" title={sample}>
                          {sample || '(빈 값)'}
                        </p>
                        <label className="sr-only" htmlFor={`map-col-${colIndex}`}>
                          열 {colIndex + 1}을 연결할 라벨 항목
                        </label>
                        <select
                          id={`map-col-${colIndex}`}
                          className="select"
                          value={current}
                          onChange={(event) => handleMappingChange(colIndex, event.target.value)}
                        >
                          <option value="">연결 안 함</option>
                          {fields.map((field) => (
                            <option key={field.key} value={field.key}>
                              {field.label} ({KIND_LABEL[field.kind]})
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </section>
          ) : null}

          <section className="batch-section" aria-labelledby="batch-start-title">
            <div className="batch-section-head">
              <h3 id="batch-start-title">채우기 시작 위치</h3>
              <p>대상 칸의 기존 내용은 덮어써집니다. 실행 취소로 되돌릴 수 있습니다.</p>
            </div>
            <div className="batch-start-options">
              <div className={`radio-card${startMode === 'current' ? ' is-active' : ''}`}>
                <label className="radio-card-main">
                  <input
                    type="radio"
                    name="batch-start"
                    checked={startMode === 'current'}
                    onChange={() => setStartMode('current')}
                  />
                  <span className="radio-card-body">
                    <span className="radio-card-title">현재 시트 {currentPageIndex + 1}에서 시작</span>
                    <span className="radio-card-note">
                      {initialEmptySlot >= 0
                        ? `${initialEmptySlot + 1}번 라벨이 비어 있습니다.`
                        : '현재 시트가 가득 차 있으면 이후 칸은 새 시트로 이어집니다.'}
                    </span>
                  </span>
                </label>
                <div className="radio-card-row">
                  <label htmlFor="batch-start-slot" className="inline-label">
                    시작 칸
                  </label>
                  <select
                    id="batch-start-slot"
                    className="select select-sm"
                    value={startSlot}
                    onChange={(event) => {
                      setStartSlot(Number(event.target.value));
                      setStartMode('current');
                    }}
                  >
                    {Array.from({ length: slotsPerPage }, (_, index) => (
                      <option key={index} value={index}>
                        {index + 1}번 라벨
                      </option>
                    ))}
                  </select>
                  <span className="inline-note">칸이 부족하면 새 시트를 추가합니다.</span>
                </div>
              </div>
              <div className={`radio-card${startMode === 'newSheet' ? ' is-active' : ''}`}>
                <label className="radio-card-main">
                  <input
                    type="radio"
                    name="batch-start"
                    checked={startMode === 'newSheet'}
                    onChange={() => setStartMode('newSheet')}
                  />
                  <span className="radio-card-body">
                    <span className="radio-card-title">새 시트 1번 칸부터</span>
                    <span className="radio-card-note">현재 시트는 그대로 두고 새 시트를 추가해 채웁니다.</span>
                  </span>
                </label>
              </div>
            </div>
          </section>

          {mappedCount > 0 && rowCount > 0 ? (
            <section className="batch-section" aria-labelledby="batch-preview-title">
              <div className="batch-section-head">
                <h3 id="batch-preview-title">데이터 검수·미리보기</h3>
                <p>
                  {rowCount > GRID_PAGE_SIZE
                    ? `${gridStart + 1}–${gridEnd}행 / 전체 ${rowCount}행 · 셀을 직접 고칠 수 있습니다.`
                    : '셀을 직접 고칠 수 있습니다. 바코드·QR 오류는 빨간색으로 표시됩니다.'}
                </p>
              </div>
              <div className="table-scroll grid-scroll">
                <table className="preview-table batch-grid-table">
                  <caption className="sr-only">일괄 입력 데이터 검수 그리드</caption>
                  <thead>
                    <tr>
                      <th scope="col">행</th>
                      {mappedFields.map((item) => (
                        <th key={item.colIndex} scope="col">
                          {item.field.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: gridEnd - gridStart }, (_, offset) => {
                      const rowIndex = gridStart + offset;
                      const row = dataRows[rowIndex] ?? [];
                      return (
                        <tr key={rowIndex}>
                          <th scope="row">{rowIndex + 1}</th>
                          {mappedFields.map((item) => {
                            const cellKey = `${rowIndex}:${item.colIndex}`;
                            const cellError = cellErrors.get(cellKey);
                            return (
                              <td key={item.colIndex}>
                                <input
                                  type="text"
                                  className={`grid-cell-input${cellError ? ' has-error' : ''}`}
                                  value={row[item.colIndex] ?? ''}
                                  aria-label={`${item.field.label} ${rowIndex + 1}행`}
                                  aria-invalid={Boolean(cellError)}
                                  title={cellError ?? undefined}
                                  onChange={(event) => handleCellEdit(rowIndex, item.colIndex, event.target.value)}
                                />
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {gridPageCount > 1 ? (
                <div className="grid-pagination">
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    disabled={safeGridPage === 0}
                    onClick={() => setGridPage(safeGridPage - 1)}
                  >
                    이전 25행
                  </button>
                  <span>
                    {safeGridPage + 1} / {gridPageCount} 페이지
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    disabled={safeGridPage >= gridPageCount - 1}
                    onClick={() => setGridPage(safeGridPage + 1)}
                  >
                    다음 25행
                  </button>
                </div>
              ) : null}
              {cellErrors.size > 0 ? (
                <p className="form-error" role="alert">
                  <AlertCircle size={17} aria-hidden="true" />
                  셀 오류 {cellErrors.size}개:{' '}
                  {[...cellErrors.entries()]
                    .slice(0, 3)
                    .map(([key, message]) => {
                      const [rowIndex, colIndex] = key.split(':').map(Number);
                      const field = fields.find(
                        (item) => item.key === effectiveMappings.find((m) => m.colIndex === colIndex)?.fieldKey,
                      );
                      return `${rowIndex + 1}행 ${field?.label ?? ''} — ${message}`;
                    })
                    .join(' / ')}
                  {cellErrors.size > 3 ? ' …' : ''}
                </p>
              ) : null}
            </section>
          ) : null}

          {tooManyPages ? (
            <p className="form-error" role="alert">
              <AlertCircle size={17} aria-hidden="true" />
              시트가 {requiredPages}장 필요합니다. 한 프로젝트는 최대 {MAX_PAGES}장까지 만들 수 있습니다.
            </p>
          ) : null}
          {error ? (
            <p className="form-error" role="alert">
              <AlertCircle size={17} aria-hidden="true" />
              {error}
            </p>
          ) : null}
        </>
      ) : inputMode === 'file' && fileRows === null ? null : inputMode === 'sequence' ? null : (
        <p className="batch-empty">
          <X size={16} aria-hidden="true" />
          붙여넣은 데이터가 없습니다. 표를 붙여넣거나 파일을 불러오면 열 연결과 미리보기가 나타납니다.
        </p>
      )}
    </Modal>
  );
}
