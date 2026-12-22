import qrcode from 'qrcode-generator';
import type { QrBlock } from './types';

// 한글·UTF-8 QR 내용이 깨지지 않도록 UTF-8 바이트로 인코딩한다.
// (qrcode-generator 2.x 기본 인코더는 charCode 하위 8비트만 사용한다.)
const encoder = new TextEncoder();
qrcode.stringToBytes = (value: string) => Array.from(encoder.encode(value));

export interface QrMatrix {
  count: number;
  /** 0,0 기준 모듈 경로. 바깥 여백(4모듈)은 viewBox에서 처리한다. */
  path: string;
}

const cache = new Map<string, QrMatrix | null>();
const CACHE_LIMIT = 240;

export function buildQrMatrix(value: string, errorCorrection: QrBlock['errorCorrection'] = 'M'): QrMatrix | null {
  const text = value.trim();
  if (!text) return null;
  const key = `${errorCorrection}|${text}`;
  if (cache.has(key)) return cache.get(key) ?? null;

  let result: QrMatrix | null = null;
  try {
    const qr = qrcode(0, errorCorrection);
    qr.addData(text);
    qr.make();
    const count = qr.getModuleCount();
    let path = '';
    for (let row = 0; row < count; row += 1) {
      for (let col = 0; col < count; col += 1) {
        if (qr.isDark(row, col)) {
          path += `M${col} ${row}h1v1h-1z`;
        }
      }
    }
    result = { count, path };
  } catch {
    result = null;
  }

  if (cache.size >= CACHE_LIMIT) {
    const firstKey = cache.keys().next().value;
    if (firstKey !== undefined) cache.delete(firstKey);
  }
  cache.set(key, result);
  return result;
}

export function qrViewBox(count: number): string {
  // QR 규격의 4모듈 quiet zone을 포함한다.
  return `-4 -4 ${count + 8} ${count + 8}`;
}
