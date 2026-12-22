import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './styles/tokens.css';
import './styles/app.css';
import './styles/print.css';
import App from './App';
import { loadWorkspace } from './lib/workspace';
import { defaultProfileState } from './lib/storage';
import { useAppStore, type InstallPromptEvent } from './store/useAppStore';

const rootElement = document.getElementById('root')!;
const root = createRoot(rootElement);

async function boot(): Promise<void> {
  try {
    const data = await loadWorkspace();
    useAppStore.getState().hydrateWorkspace(data);
  } catch (error) {
    console.error('작업 공간을 불러오지 못했습니다.', error);
    useAppStore.getState().hydrateWorkspace({
      projects: [],
      summaries: [],
      assets: {},
      settings: {
        activeProjectId: null,
        profilesState: defaultProfileState(),
        presets: [],
        mappingPresets: [],
        printHistory: [],
        uiPrefs: { onboardingDismissed: false },
      },
    });
  }

  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );

  // 설치 안내·온라인 상태
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    useAppStore.getState().setInstallPrompt(event as InstallPromptEvent);
  });
  window.addEventListener('appinstalled', () => {
    useAppStore.getState().setInstallPrompt(null);
  });
  window.addEventListener('online', () => useAppStore.getState().setOnlineStatus(true));
  window.addEventListener('offline', () => useAppStore.getState().setOnlineStatus(false));

  // 프로덕션 빌드에서만 서비스 워커를 등록해 오프라인(PWA)을 지원한다.
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // 첫 설치가 아니라 새 버전으로 바뀐 경우에만 새로고침 배너를 띄운다.
      if (hadController) useAppStore.getState().setPwaUpdateReady(true);
    });
    void import('virtual:pwa-register').then(({ registerSW }) => {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          useAppStore.getState().setPwaUpdateReady(true);
        },
        onOfflineReady() {
          useAppStore.getState().setPwaOfflineReady(true);
        },
      });
      useAppStore.getState().setSwUpdateFn(updateSW);
    });
  }
}

void boot();
