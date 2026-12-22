import CODE128AutoImport from 'jsbarcode/bin/barcodes/CODE128/CODE128_AUTO.js';
import { isValidBarcodeValue } from './templates';

interface CODE128Encoder {
  encode(): { text: string; data: string };
}
type CODE128EncoderCtor = new (data: string, options?: Record<string, unknown>) => CODE128Encoder;

// CommonJS 모듈을 ESM으로 불러올 때 환경에 따라 default가 한 겹 더 감싸질 수 있다.
const CODE128Auto: CODE128EncoderCtor =
  (CODE128AutoImport as unknown as { default?: CODE128EncoderCtor }).default ??
  (CODE128AutoImport as unknown as CODE128EncoderCtor);

export interface BarcodeArt {
  /** viewBox가 포함된 완성 SVG 문자열 */
  svg: string;
  /** 가로/세로 비율 (width / height) */
  ratio: number;
}

/** CODE128 최소 권장 X-dimension에 가까운 1모듈 폭 (mm) */
const MODULE_WIDTH_MM = 0.33;
/** 좌우 정적 영역(quiet zone) 10모듈 */
const QUIET_MODULES = 10;

const cache = new Map<string, BarcodeArt | null>();
const CACHE_LIMIT = 240;

/**
 * CODE128 바코드를 SVG 막대로 만든다.
 * - JsBarcode의 CODE128 자동 코드셋 선택기(숫자열은 C, 문자는 B 등)만 사용해
 *   작은 번들로 정확한 CODE128 비트열을 얻는다.
 * - 숫자 표시는 라벨 폰트로 따로 그리므로 여기서는 막대와 흰 배경만 생성한다.
 */
export function buildBarcodeArt(value: string, heightMm: number): BarcodeArt | null {
  const text = value.trim();
  if (!isValidBarcodeValue(text)) return null;
  const safeHeight = Math.min(20, Math.max(6, heightMm));
  const key = `${safeHeight}|${text}`;
  if (cache.has(key)) return cache.get(key) ?? null;

  let art: BarcodeArt | null = null;
  try {
    const encoded = new CODE128Auto(text, {}).encode();
    const bits = encoded.data;
    if (!/^[01]+$/.test(bits)) throw new Error('invalid CODE128 bits');

    const totalModules = bits.length + QUIET_MODULES * 2;
    const heightUnits = safeHeight / MODULE_WIDTH_MM;
    let bars = '';
    let index = 0;
    while (index < bits.length) {
      if (bits[index] === '1') {
        let end = index;
        while (end < bits.length && bits[end] === '1') end += 1;
        const x = QUIET_MODULES + index;
        bars += `<rect x="${x}" y="0" width="${end - index}" height="${heightUnits.toFixed(2)}"/>`;
        index = end;
      } else {
        index += 1;
      }
    }
    const heightText = heightUnits.toFixed(2);
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalModules} ${heightText}" shape-rendering="crispEdges">` +
      `<rect width="${totalModules}" height="${heightText}" fill="#ffffff"/>` +
      `<g fill="#000000">${bars}</g>` +
      `</svg>`;
    art = {
      svg,
      ratio: (totalModules * MODULE_WIDTH_MM) / safeHeight,
    };
  } catch {
    art = null;
  }

  if (cache.size >= CACHE_LIMIT) {
    const firstKey = cache.keys().next().value;
    if (firstKey !== undefined) cache.delete(firstKey);
  }
  cache.set(key, art);
  return art;
}
