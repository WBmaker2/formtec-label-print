let fallbackCounter = 0;

/** 충돌하지 않는 짧은 ID를 만든다. (블록·라벨·시트마다 새로 발급) */
export function createId(prefix = 'id'): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return `${prefix}_${cryptoApi.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }
  fallbackCounter += 1;
  return `${prefix}_${Date.now().toString(36)}${fallbackCounter.toString(36)}${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}
