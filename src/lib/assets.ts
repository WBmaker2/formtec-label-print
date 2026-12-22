import { createId } from './ids';
import type { AssetRecord } from './types';

export const MAX_ASSET_BYTES = 3 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

export function validateImageFile(file: File): string | null {
  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return 'PNG, JPEG, WebP 이미지만 사용할 수 있습니다. (SVG는 보안상 지원하지 않습니다)';
  }
  if (file.size > MAX_ASSET_BYTES) {
    return '이미지 파일은 3MB 이하만 사용할 수 있습니다.';
  }
  return null;
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('이미지 파일을 읽지 못했습니다.'));
    reader.readAsDataURL(file);
  });
}

export function getImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth || 1, height: image.naturalHeight || 1 });
    image.onerror = () => reject(new Error('이미지를 해석하지 못했습니다.'));
    image.src = dataUrl;
  });
}

export async function createAssetRecordFromFile(file: File): Promise<AssetRecord> {
  const error = validateImageFile(file);
  if (error) throw new Error(error);
  const dataUrl = await readFileAsDataUrl(file);
  const { width, height } = await getImageDimensions(dataUrl);
  return {
    id: createId('asset'),
    name: file.name.slice(0, 80) || '이미지',
    mime: file.type,
    dataUrl,
    width,
    height,
    size: file.size,
    createdAt: new Date().toISOString(),
  };
}
