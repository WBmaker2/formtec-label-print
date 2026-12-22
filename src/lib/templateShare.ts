import { createId } from './ids';
import { decodeBase64UrlText, encodeBase64UrlText } from './profileShare';
import { cloneLabel, hasPrintableContent } from './templates';
import { parseAssetRecord, parseLabelData } from './storage';
import type { AssetRecord, LabelData, UserTemplate } from './types';

export const TEMPLATE_SHARE_PREFIX = 'FT3114T-';

interface ShareAsset {
  id: string;
  name: string;
  mime: string;
  dataUrl: string;
  width: number;
  height: number;
  size: number;
  createdAt?: string;
}

function referencedAssetIds(label: LabelData): string[] {
  const ids = new Set<string>();
  for (const block of label.blocks) {
    if (block.kind === 'image' && block.assetId) ids.add(block.assetId);
  }
  return [...ids];
}

export function encodeTemplateShareCode(
  label: LabelData,
  name: string,
  assets: Record<string, AssetRecord> = {},
): string {
  const assetList: ShareAsset[] = referencedAssetIds(label)
    .map((id) => assets[id])
    .filter((asset): asset is AssetRecord => Boolean(asset))
    .map((asset) => ({
      id: asset.id,
      name: asset.name,
      mime: asset.mime,
      dataUrl: asset.dataUrl,
      width: asset.width,
      height: asset.height,
      size: asset.size,
    }));
  const payload = {
    v: 1,
    name: name.trim(),
    label,
    assets: assetList,
  };
  return `${TEMPLATE_SHARE_PREFIX}${encodeBase64UrlText(JSON.stringify(payload))}`;
}

export type TemplateShareResult =
  | { ok: true; template: UserTemplate; assets: AssetRecord[] }
  | { ok: false; error: string };

/** 공유 코드를 해독해 새 ID의 사용자 템플릿과 이미지 자산으로 변환한다. 값은 비워진다. */
export function decodeTemplateShareCode(input: string): TemplateShareResult {
  const code = input.trim().replace(/\s+/g, '');
  if (!code.startsWith(TEMPLATE_SHARE_PREFIX)) {
    return { ok: false, error: '템플릿 공유 코드가 아닙니다. FT3114T-로 시작해야 합니다.' };
  }
  if (code.length > 12_000_000) {
    return { ok: false, error: '공유 코드가 너무 깁니다.' };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(decodeBase64UrlText(code.slice(TEMPLATE_SHARE_PREFIX.length)));
  } catch {
    return { ok: false, error: '공유 코드를 해석하지 못했습니다. 코드가 잘리지 않았는지 확인해 주세요.' };
  }
  if (!raw || typeof raw !== 'object') return { ok: false, error: '공유 코드 형식이 올바르지 않습니다.' };
  const data = raw as Record<string, unknown>;
  const name = typeof data.name === 'string' ? data.name.trim().slice(0, 40) : '';
  if (!name) return { ok: false, error: '공유 코드에 템플릿 이름이 없습니다.' };

  let label: LabelData;
  try {
    label = parseLabelData(data.label);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : '템플릿 내용을 읽지 못했습니다.' };
  }

  const assets: AssetRecord[] = [];
  const assetIdMap = new Map<string, string>();
  if (Array.isArray(data.assets)) {
    for (const item of data.assets) {
      if (!item || typeof item !== 'object') continue;
      const rawAsset = item as Record<string, unknown>;
      const oldId = typeof rawAsset.id === 'string' ? rawAsset.id : '';
      const parsed = parseAssetRecord({
        ...rawAsset,
        id: createId('asset'),
        createdAt: new Date().toISOString(),
      });
      if (!oldId || !parsed) continue;
      assetIdMap.set(oldId, parsed.id);
      assets.push(parsed);
    }
  }

  const cleaned = cloneLabel(label, { clearValues: true });
  const id = createId('utpl');
  const template: UserTemplate = {
    id,
    name,
    createdAt: new Date().toISOString(),
    label: {
      ...cleaned,
      templateId: `user_${id}`,
      templateName: name,
      blocks: cleaned.blocks.map((block) =>
        block.kind === 'image'
          ? { ...block, assetId: block.assetId ? (assetIdMap.get(block.assetId) ?? '') : '' }
          : block,
      ),
    },
  };
  return { ok: true, template, assets };
}

export function parseSharedTemplateJson(text: string): TemplateShareResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'JSON 파일을 읽을 수 없습니다.' };
  }
  if (!raw || typeof raw !== 'object') return { ok: false, error: '템플릿 파일 형식이 올바르지 않습니다.' };
  const data = raw as Record<string, unknown>;
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  if (!name) return { ok: false, error: '템플릿 이름이 없습니다.' };
  const label = data.label;
  const assetList = Array.isArray(data.assets) ? data.assets : [];
  // JSON 파일도 공유 코드와 같은 검증 경로를 타도록 공유 코드로 변환한다.
  const code = `${TEMPLATE_SHARE_PREFIX}${encodeBase64UrlText(JSON.stringify({ v: 1, name, label, assets: assetList }))}`;
  return decodeTemplateShareCode(code);
}

export function buildTemplateExportJson(template: UserTemplate, assets: Record<string, AssetRecord>): string {
  const assetList = referencedAssetIds(template.label)
    .map((id) => assets[id])
    .filter((asset): asset is AssetRecord => Boolean(asset));
  return JSON.stringify(
    {
      app: 'formtec-label-print-template',
      version: 1,
      name: template.name,
      label: template.label,
      assets: assetList,
      exportedAt: new Date().toISOString(),
    },
    null,
    2,
  );
}

/** 공유/저장 전에 빈 값 여부와 관계없이 템플릿으로 쓸 수 있는지 확인 */
export function templateHasContent(template: UserTemplate): boolean {
  return hasPrintableContent(template.label);
}
