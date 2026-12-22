import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { readSheet } from 'read-excel-file/browser';
import { AlertCircle, FileSpreadsheet, FileUp, Table2, X } from 'lucide-react';
import { batchRequiredPages } from '../lib/batch';
import {
  detectHeaderLikely,
  normalizeRows,
  parseDelimitedText,
  parseTableText,
  suggestMapping,
  tableFromRows,
  type MappingField,
} from '../lib/csv';
import { MAX_PAGES, SLOT_COUNT } from '../lib/geometry';
import { readFileAsText } from '../lib/storage';
import { getFillableBlocks, hasPrintableContent } from '../lib/templates';
import type { BatchStart, ColumnMapping } from '../lib/types';
import { useAppStore } from '../store/useAppStore';
import { Modal } from './Modal';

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

export function BatchModal({ open, onClose }: BatchModalProps) {
  const project = useAppStore((state) => state.project);
  const currentPageIndex = useAppStore((state) => state.currentPageIndex);
  const selectedSlotIndex = useAppStore((state) => state.selectedSlotIndex);
  const applyBatch = useAppStore((state) => state.applyBatch);
  const showToast = useAppStore((state) => state.showToast);

  const page = project?.pages[currentPageIndex];
  const sourceLabel = page?.slots[selectedSlotIndex];
  const fields = useMemo<MappingField[]>(
    () =>
      sourceLabel
        ? getFillableBlocks(sourceLabel).map((block) => ({
            blockId: block.id,
            label: block.label,
            kind: block.kind,
          }))
        : [],
    [sourceLabel],
  );

  const [inputMode, setInputMode] = useState<'paste' | 'file'>('paste');
  const [rawText, setRawText] = useState('');
  const [fileRows, setFileRows] = useState<string[][] | null>(null);
  const [fileName, setFileName] = useState('');
  const [fileError, setFileError] = useState('');
  const [readingFile, setReadingFile] = useState(false);
  const [headerRow, setHeaderRow] = useState(false);
  const [headerTouched, setHeaderTouched] = useState(false);
  const [mappings, setMappings] = useState<ColumnMapping[]>([]);
  const initialEmptySlot = page ? page.slots.findIndex((label) => !hasPrintableContent(label)) : -1;
  const [startMode, setStartMode] = useState<'current' | 'newSheet'>(
    initialEmptySlot >= 0 ? 'current' : 'newSheet',
  );
  const [startSlot, setStartSlot] = useState<number>(initialEmptySlot >= 0 ? initialEmptySlot : 0);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const parsedPaste = useMemo(() => parseTableText(rawText), [rawText]);
  const parsedFile = useMemo(
    () => (fileRows ? tableFromRows(fileRows, '파일') : null),
    [fileRows],
  );
  const table = inputMode === 'file' ? (parsedFile ?? EMPTY_TABLE) : parsedPaste;
  const rows = table.rows;
  const columnCount = rows[0]?.length ?? 0;
  const dataRows = useMemo(() => {
    if (rows.length === 0) return [];
    return headerRow ? rows.slice(1) : rows;
  }, [rows, headerRow]);
  const headerValues = headerRow && rows.length > 0 ? rows[0] : null;

  // 데이터나 머리글 설정이 바뀌면 열 매핑을 자동으로 다시 제안한다.
  useEffect(() => {
    if (columnCount === 0 || fields.length === 0) {
      setMappings([]);
      return;
    }
    setMappings(suggestMapping(columnCount, headerValues, fields));
  }, [rows, headerRow, fields, columnCount]); // headerValues는 rows·headerRow에서 파생된다.

  const mappedFields = useMemo(() => {
    const result: Array<{ colIndex: number; field: MappingField; sample: string }> = [];
    for (const mapping of mappings) {
      if (!mapping.blockId) continue;
      const field = fields.find((item) => item.blockId === mapping.blockId);
      if (!field) continue;
      const sample = dataRows.find((row) => (row[mapping.colIndex] ?? '').trim())?.[mapping.colIndex] ?? '';
      result.push({ colIndex: mapping.colIndex, field, sample });
    }
    return result;
  }, [mappings, fields, dataRows]);

  const mappedCount = mappedFields.length;
  const rowCount = dataRows.length;
  const start: BatchStart = startMode === 'current' ? { mode: 'current', slotIndex: startSlot } : { mode: 'newSheet' };
  const requiredPages = project ? batchRequiredPages(project.pages.length, currentPageIndex, rowCount, start) : 0;
  const pagesAdded = project ? Math.max(0, requiredPages - project.pages.length) : 0;
  const tooManyPages = requiredPages > MAX_PAGES;

  const handleRawTextChange = (value: string) => {
    setRawText(value);
    setError('');
    if (!headerTouched) setHeaderRow(parseTableText(value).headerLikely);
  };

  const handleHeaderToggle = (checked: boolean) => {
    setHeaderTouched(true);
    setHeaderRow(checked);
  };

  const switchMode = (mode: 'paste' | 'file') => {
    setInputMode(mode);
    setError('');
    setFileError('');
    setHeaderTouched(false);
    if (mode === 'file' && parsedFile) setHeaderRow(parsedFile.headerLikely);
    if (mode === 'paste') setHeaderRow(parsedPaste.headerLikely);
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
      let nextRows: string[][];
      if (lower.endsWith('.xlsx')) {
        const xlsxRows = await readSheet(file);
        nextRows = normalizeRows(xlsxRows);
      } else if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
        const text = await readFileAsText(file);
        nextRows = parseDelimitedText(text).rows;
      } else {
        throw new Error('CSV(.csv) 또는 엑셀(.xlsx) 파일만 불러올 수 있습니다.');
      }
      if (nextRows.length === 0) {
        throw new Error('파일에서 읽을 수 있는 데이터가 없습니다.');
      }
      setFileRows(nextRows);
      setFileName(file.name);
      setHeaderRow(detectHeaderLikely(nextRows));
      setHeaderTouched(false);
      setInputMode('file');
    } catch (caught) {
      setFileError(caught instanceof Error ? caught.message : '파일을 읽지 못했습니다.');
    } finally {
      setReadingFile(false);
    }
  };

  const handleMappingChange = (colIndex: number, blockId: string) => {
    const nextBlockId = blockId || null;
    setMappings((previous) =>
      previous.map((mapping) => {
        if (mapping.colIndex === colIndex) return { ...mapping, blockId: nextBlockId };
        if (nextBlockId && mapping.blockId === nextBlockId) return { ...mapping, blockId: null };
        return mapping;
      }),
    );
    setError('');
  };

  const handleApply = () => {
    if (!project || !sourceLabel) return;
    if (fields.length === 0) {
      setError('이 라벨에는 채울 수 있는 텍스트·QR·바코드 블록이 없습니다.');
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
    if (tooManyPages) {
      setError(`시트가 ${requiredPages}장 필요합니다. 최대 ${MAX_PAGES}장까지 만들 수 있습니다.`);
      return;
    }
    const result = applyBatch(dataRows, mappings, start);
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
      description="표 데이터를 붙여넣거나 CSV·XLSX 파일을 불러와 여러 라벨을 한 번에 채웁니다. 선택한 라벨의 서식이 기준이 됩니다."
      size="xl"
      footer={
        <div className="modal-actions modal-actions-split">
          <p className="modal-foot-note" aria-live="polite">
            {rowCount > 0 && mappedCount > 0 && !tooManyPages
              ? `라벨 ${rowCount}개 · 시트 ${pagesAdded > 0 ? `${pagesAdded}장 추가` : '추가 없음'}`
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
          시트 {currentPageIndex + 1} · {selectedSlotIndex + 1}번 라벨 · {sourceLabel?.templateName ?? '라벨'}
        </span>
        <span className="batch-source-fields">
          {fields.length > 0 ? fields.map((field) => field.label).join(' · ') : '채울 수 있는 항목 없음'}
        </span>
      </div>

      {fields.length === 0 ? (
        <p className="form-error" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          이 라벨에는 채울 수 있는 텍스트·QR·바코드 블록이 없습니다. 편집 패널에서 블록을 표시하거나 추가해 주세요.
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
        </div>
        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={headerRow}
            onChange={(event) => handleHeaderToggle(event.target.checked)}
            disabled={rows.length === 0}
          />
          <span>첫 줄은 열 제목</span>
        </label>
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
      ) : (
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
              <small>첫 번째 시트의 데이터를 불러옵니다. 엑셀에서 다른 이름으로 저장 → CSV도 가능합니다.</small>
            </button>
          )}
          {fileError ? (
            <p className="form-error" role="alert">
              <AlertCircle size={17} aria-hidden="true" />
              {fileError}
            </p>
          ) : null}
        </div>
      )}

      {rows.length > 0 ? (
        <>
          <section className="batch-section" aria-labelledby="batch-mapping-title">
            <div className="batch-section-head">
              <h3 id="batch-mapping-title">열 연결</h3>
              <p>
                데이터 {rowCount}행 · {columnCount}열
                {inputMode === 'paste' ? ` · 구분자 ${table.delimiterLabel}` : ''}
                {headerRow ? ' · 첫 줄은 열 제목' : ''}
              </p>
            </div>
            {columnCount > 0 ? (
              <div className="map-grid">
                {Array.from({ length: columnCount }, (_, colIndex) => {
                  const current = mappings.find((mapping) => mapping.colIndex === colIndex)?.blockId ?? '';
                  const sample =
                    dataRows.find((row) => (row[colIndex] ?? '').trim())?.[colIndex] ?? '';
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
                          <option key={field.blockId} value={field.blockId}>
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
                    {Array.from({ length: SLOT_COUNT }, (_, index) => (
                      <option key={index} value={index}>
                        {index + 1}번 라벨
                      </option>
                    ))}
                  </select>
                  <span className="inline-note">이후 칸이 부족하면 새 시트를 추가합니다.</span>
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

          {mappedCount > 0 && dataRows.length > 0 ? (
            <section className="batch-section" aria-labelledby="batch-preview-title">
              <div className="batch-section-head">
                <h3 id="batch-preview-title">미리보기</h3>
                <p>앞부분 {Math.min(4, dataRows.length)}행만 표시합니다.</p>
              </div>
              <div className="table-scroll">
                <table className="preview-table">
                  <caption className="sr-only">일괄 입력 매핑 미리보기</caption>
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
                    {dataRows.slice(0, 4).map((row, rowIndex) => (
                      <tr key={rowIndex}>
                        <th scope="row">{rowIndex + 1}</th>
                        {mappedFields.map((item) => (
                          <td key={item.colIndex}>{row[item.colIndex] || <span className="cell-empty">—</span>}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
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
      ) : inputMode === 'file' && fileRows === null ? null : (
        <p className="batch-empty">
          <X size={16} aria-hidden="true" />
          붙여넣은 데이터가 없습니다. 표를 붙여넣거나 파일을 불러오면 열 연결과 미리보기가 나타납니다.
        </p>
      )}
    </Modal>
  );
}
