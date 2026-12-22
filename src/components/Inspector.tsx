import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { countFilledLabels } from '../lib/projectOps';
import { hasPrintableContent } from '../lib/templates';
import { useAppStore } from '../store/useAppStore';
import { ContentTab } from './ContentTab';
import { SheetTab } from './SheetTab';

type InspectorTab = 'content' | 'sheet';

export function Inspector() {
  const project = useAppStore((state) => state.project);
  const currentPageIndex = useAppStore((state) => state.currentPageIndex);
  const selectedSlotIndex = useAppStore((state) => state.selectedSlotIndex);
  const updateLabel = useAppStore((state) => state.updateLabel);

  const [tab, setTab] = useState<InspectorTab>('content');
  const tabRefs = useRef<Record<InspectorTab, HTMLButtonElement | null>>({
    content: null,
    sheet: null,
  });

  useEffect(() => {
    setTab('content');
  }, [currentPageIndex, selectedSlotIndex]);

  const page = project?.pages[currentPageIndex];
  const label = page?.slots[selectedSlotIndex];
  if (!project || !page || !label) return null;

  const filled = hasPrintableContent(label);
  const filledCount = countFilledLabels(page);

  const selectTab = (next: InspectorTab, focus = false) => {
    setTab(next);
    if (focus) {
      window.requestAnimationFrame(() => tabRefs.current[next]?.focus());
    }
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, current: InspectorTab) => {
    let next: InspectorTab | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      next = current === 'content' ? 'sheet' : 'content';
    } else if (event.key === 'Home') {
      next = 'content';
    } else if (event.key === 'End') {
      next = 'sheet';
    }
    if (next) {
      event.preventDefault();
      selectTab(next, true);
    }
  };

  return (
    <aside className="inspector" aria-label="라벨 편집 패널">
      <div className="inspector-head">
        <div>
          <p className="inspector-eyebrow">선택한 라벨</p>
          <h2>{selectedSlotIndex + 1}번 라벨</h2>
        </div>
        <div className="inspector-badges">
          <span className="chip">{label.templateName}</span>
          <span className={`chip ${filled ? 'chip-accent' : 'chip-muted'}`}>
            {filled ? '내용 있음' : '빈 라벨'}
          </span>
        </div>
      </div>

      <div className="inspector-tabs" role="tablist" aria-label="라벨 편집 종류">
        <button
          ref={(element) => {
            tabRefs.current.content = element;
          }}
          type="button"
          role="tab"
          id="inspector-tab-content"
          className={`inspector-tab${tab === 'content' ? ' is-active' : ''}`}
          aria-selected={tab === 'content'}
          aria-controls="inspector-panel-content"
          tabIndex={tab === 'content' ? 0 : -1}
          onClick={() => selectTab('content')}
          onKeyDown={(event) => handleTabKeyDown(event, 'content')}
        >
          내용
        </button>
        <button
          ref={(element) => {
            tabRefs.current.sheet = element;
          }}
          type="button"
          role="tab"
          id="inspector-tab-sheet"
          className={`inspector-tab${tab === 'sheet' ? ' is-active' : ''}`}
          aria-selected={tab === 'sheet'}
          aria-controls="inspector-panel-sheet"
          tabIndex={tab === 'sheet' ? 0 : -1}
          onClick={() => selectTab('sheet')}
          onKeyDown={(event) => handleTabKeyDown(event, 'sheet')}
        >
          라벨·시트
        </button>
      </div>

      <div className="inspector-body">
        {tab === 'content' ? (
          <div
            role="tabpanel"
            id="inspector-panel-content"
            aria-labelledby="inspector-tab-content"
            tabIndex={0}
            className="tab-panel-wrap"
          >
            <ContentTab
              key={`${page.id}-${selectedSlotIndex}`}
              label={label}
              onUpdate={updateLabel}
            />
          </div>
        ) : (
          <div
            role="tabpanel"
            id="inspector-panel-sheet"
            aria-labelledby="inspector-tab-sheet"
            tabIndex={0}
            className="tab-panel-wrap"
          >
            <SheetTab
              label={label}
              page={page}
              pageIndex={currentPageIndex}
              pageCount={project.pages.length}
              selectedSlotIndex={selectedSlotIndex}
              filledCount={filledCount}
              onUpdate={updateLabel}
            />
          </div>
        )}
      </div>
    </aside>
  );
}
