import { MAX_OFFSET_MM, clampOffsetMm } from './geometry';
import type { PrinterProfile, ProfileState } from './types';

export const PROFILE_SHARE_PREFIX = 'FT3114P-';

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function encodeBase64UrlText(text: string): string {
  return bytesToBase64Url(new TextEncoder().encode(text));
}

export function decodeBase64UrlText(code: string): string {
  return new TextDecoder().decode(base64UrlToBytes(code));
}

export interface SharedProfile {
  name: string;
  model?: string;
  note?: string;
  offsetXmm: number;
  offsetYmm: number;
}

export function encodeProfileShareCode(profile: PrinterProfile): string {
  const payload = {
    v: 1,
    name: profile.name,
    model: profile.model ?? '',
    note: profile.note ?? '',
    offsetXmm: profile.offsetXmm,
    offsetYmm: profile.offsetYmm,
  };
  return `${PROFILE_SHARE_PREFIX}${encodeBase64UrlText(JSON.stringify(payload))}`;
}

export function decodeProfileShareCode(input: string): SharedProfile {
  const code = input.trim().replace(/\s+/g, '');
  if (!code.startsWith(PROFILE_SHARE_PREFIX)) {
    throw new Error('프린터 프로필 공유 코드가 아닙니다.');
  }
  let raw: unknown;
  try {
    raw = JSON.parse(decodeBase64UrlText(code.slice(PROFILE_SHARE_PREFIX.length)));
  } catch {
    throw new Error('공유 코드를 해석하지 못했습니다. 코드가 잘리지 않았는지 확인해 주세요.');
  }
  if (!raw || typeof raw !== 'object') throw new Error('공유 코드 형식이 올바르지 않습니다.');
  const data = raw as Record<string, unknown>;
  const name = typeof data.name === 'string' ? data.name.trim().slice(0, 40) : '';
  if (!name) throw new Error('공유 코드에 프로필 이름이 없습니다.');
  const offsetXmm = clampOffsetMm(Number(data.offsetXmm));
  const offsetYmm = clampOffsetMm(Number(data.offsetYmm));
  return {
    name,
    model: typeof data.model === 'string' && data.model.trim() ? data.model.trim().slice(0, 60) : undefined,
    note: typeof data.note === 'string' && data.note.trim() ? data.note.trim().slice(0, 200) : undefined,
    offsetXmm: Number.isFinite(offsetXmm) ? Math.max(-MAX_OFFSET_MM, offsetXmm) : 0,
    offsetYmm: Number.isFinite(offsetYmm) ? Math.max(-MAX_OFFSET_MM, offsetYmm) : 0,
  };
}

export function parseProfilesImportJson(text: string): ProfileState {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('프로필 JSON을 읽을 수 없습니다.');
  }
  if (!raw || typeof raw !== 'object') throw new Error('프로필 파일 형식이 올바르지 않습니다.');
  const data = raw as Record<string, unknown>;
  const profileState = data.profilesState;
  const source = Array.isArray(data.profiles)
    ? data.profiles
    : profileState && typeof profileState === 'object' && Array.isArray((profileState as Record<string, unknown>).profiles)
      ? ((profileState as Record<string, unknown>).profiles as unknown[])
      : [];
  const profiles: PrinterProfile[] = [];
  for (const item of source) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Record<string, unknown>;
    const name = typeof entry.name === 'string' ? entry.name.trim().slice(0, 40) : '';
    if (!name) continue;
    profiles.push({
      id: `profile_${Math.random().toString(36).slice(2, 12)}`,
      name,
      model: typeof entry.model === 'string' && entry.model.trim() ? entry.model.trim().slice(0, 60) : undefined,
      note: typeof entry.note === 'string' && entry.note.trim() ? entry.note.trim().slice(0, 200) : undefined,
      offsetXmm: clampOffsetMm(Number(entry.offsetXmm)),
      offsetYmm: clampOffsetMm(Number(entry.offsetYmm)),
      calibratedAt: typeof entry.calibratedAt === 'string' ? entry.calibratedAt : undefined,
    });
  }
  if (profiles.length === 0) throw new Error('가져올 프린터 프로필이 없습니다.');
  return { profiles, activeProfileId: profiles[0].id };
}
