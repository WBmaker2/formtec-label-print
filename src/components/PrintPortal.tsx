import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { getBuiltinPreset, getProjectPreset } from '../lib/presets';
import { useAppStore } from '../store/useAppStore';
import { PrintTestSheet } from './PrintTestSheet';
import { SheetSurface } from './SheetSurface';

/**
 * 인쇄 전용 DOM. 화면의 #root와 분리된 #print-root에 렌더링하고,
 * @media print에서만 보이게 한다. printJob이 생기면 폰트 로딩을 기다린 뒤
 * 운영체제 인쇄 대화상자(window.print)를 연다.
 */
export function PrintPortal() {
  const project = useAppStore((state) => state.project);
  const printJob = useAppStore((state) => state.printJob);
  const profilesState = useAppStore((state) => state.profilesState);
  const finishPrintJob = useAppStore((state) => state.finishPrintJob);

  useEffect(() => {
    if (!printJob) return undefined;
    let cancelled = false;

    const run = async () => {
      try {
        if (typeof document !== 'undefined' && document.fonts) {
          await document.fonts.ready;
        }
      } catch {
        // 폰트 로딩 확인 실패는 인쇄를 막지 않는다.
      }
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
      if (cancelled) return;
      try {
        window.print();
      } catch {
        finishPrintJob();
      }
    };
    void run();

    const handleAfterPrint = () => finishPrintJob();
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      cancelled = true;
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, [printJob, finishPrintJob]);

  if (!printJob) return null;
  const target = document.getElementById('print-root');
  if (!target) return null;

  const activeProfile =
    profilesState.profiles.find((profile) => profile.id === profilesState.activeProfileId) ??
    profilesState.profiles[0];

  if (printJob.kind === 'test') {
    const preset = project ? getProjectPreset(project) : getBuiltinPreset(printJob.presetCode);
    return createPortal(
      <PrintTestSheet
        preset={preset}
        offset={printJob.offset}
        profileName={activeProfile?.name ?? printJob.profileName}
      />,
      target,
    );
  }

  if (!project) return null;
  const preset = getProjectPreset(project);
  const pages = printJob.pageIndices
    .map((index) => project.pages[index])
    .filter((page): page is NonNullable<typeof page> => Boolean(page));

  return createPortal(
    <>
      {pages.map((page, index) => (
        <SheetSurface
          key={`${page.id}-${index}`}
          preset={preset}
          page={page}
          mode="print"
          offset={printJob.offset}
          showGuides={false}
        />
      ))}
    </>,
    target,
  );
}
