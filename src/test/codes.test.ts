import { describe, expect, it } from 'vitest';
import { buildBarcodeArt } from '../lib/barcode';
import { buildQrMatrix, qrViewBox } from '../lib/qr';

describe('QR 코드 생성', () => {
  it('한글·영문·숫자 내용으로 모듈 행렬을 만든다', () => {
    const matrix = buildQrMatrix('한글 QR 테스트 3114', 'M');
    expect(matrix).not.toBeNull();
    expect(matrix!.count).toBeGreaterThanOrEqual(21);
    expect(matrix!.path.length).toBeGreaterThan(100);
    expect(matrix!.path.startsWith('M')).toBe(true);
    expect(qrViewBox(matrix!.count)).toBe(`-4 -4 ${matrix!.count + 8} ${matrix!.count + 8}`);
  });

  it('같은 내용은 같은 행렬을, 빈 값은 null을 반환한다', () => {
    const first = buildQrMatrix('https://example.com/box/1');
    const second = buildQrMatrix('https://example.com/box/1');
    expect(first).toEqual(second);
    expect(buildQrMatrix('   ')).toBeNull();
  });

  it('담을 수 없을 만큼 긴 내용은 오류 대신 null을 반환한다', () => {
    expect(buildQrMatrix('가'.repeat(5000))).toBeNull();
  });
});

describe('CODE128 바코드 생성', () => {
  it('ASCII 값을 SVG와 가로세로 비율로 만든다', () => {
    const art = buildBarcodeArt('BOX-A01-003', 10);
    expect(art).not.toBeNull();
    expect(art!.svg).toContain('<svg');
    expect(art!.svg).toContain('viewBox=');
    expect(art!.ratio).toBeGreaterThan(1);
    // 숫자 표시는 라벨 폰트로 따로 그리므로 막대 SVG에는 텍스트가 없어야 한다.
    expect(art!.svg).not.toContain('<text');
  });

  it('한글이나 빈 값은 바코드로 만들지 않는다', () => {
    expect(buildBarcodeArt('한글코드', 10)).toBeNull();
    expect(buildBarcodeArt('', 10)).toBeNull();
  });

  it('높이를 바꾸면 비율도 바뀐다', () => {
    const short = buildBarcodeArt('BOX-001', 8);
    const tall = buildBarcodeArt('BOX-001', 18);
    expect(short).not.toBeNull();
    expect(tall).not.toBeNull();
    expect(short!.ratio).not.toBeCloseTo(tall!.ratio, 2);
  });
});
