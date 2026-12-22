import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages 프로젝트 경로: https://<user>.github.io/formtec-label-print/
export default defineConfig({
  base: '/formtec-label-print/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: '3114 라벨프린트',
        short_name: '3114 라벨',
        description:
          '폼텍 3114(A4 8칸) 라벨지에 맞춰 입력하고 실제 프린터로 인쇄하는 로컬 우선 라벨 도구',
        lang: 'ko',
        dir: 'ltr',
        theme_color: '#0d5c4d',
        background_color: '#f2efe7',
        display: 'standalone',
        orientation: 'any',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,woff,ttf}'],
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
        // 정적 규격 안내 페이지(/specs/...)는 SPA fallback 대신 네트워크에서 직접 받는다.
        navigateFallbackDenylist: [/\/specs\//],
        // 새 서비스 워커가 대기하지 않고 바로 활성화되어, 이전 버전(v1) 사용자도 다음 로드에서 최신 앱을 받는다.
        // 앱은 controllerchange 이벤트를 감지해 '새 버전이 준비되었습니다' 배너를 띄운다.
        skipWaiting: true,
        clientsClaim: true,
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/test/**/*.test.ts'],
  },
});
