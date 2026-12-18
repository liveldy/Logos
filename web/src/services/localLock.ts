import { storagePrefix } from '../config/edition';
import type { LockDescriptor } from '../types';

export const LOCAL_UNLOCK_COOLDOWN_MS = 60 * 60 * 1000;

const COOLDOWN_KEY = () => storagePrefix('logos_local_lock_cooldowns_v1');

export class LogosLockError extends Error {
  readonly locked = true;
  readonly lock: LockDescriptor;

  constructor(message: string, lock: LockDescriptor) {
    super(message || '资源已设置密码锁定，请先输入密码解锁');
    this.name = 'LogosLockError';
    this.lock = lock;
  }
}

export function isLogosLockError(err: unknown): err is LogosLockError {
  if (!err || typeof err !== 'object') return false;
  return err instanceof LogosLockError || ((err as any).locked === true && !!(err as any).lock);
}

/**
 * Parses lock markers produced either by HTTP 423 responses (`LogosLockError`)
 * or by Wails desktop Go methods (`[LOGOS_LOCKED|<target_type>|<target_id>|<title>] ...`).
 */
export function parseLockError(
  err: unknown,
  defaultStorage: 'cloud' | 'local' = 'cloud',
): LockDescriptor | null {
  if (isLogosLockError(err)) {
    return {
      ...err.lock,
      storage: err.lock.storage || defaultStorage,
    };
  }
  const msg = typeof err === 'string' ? err : err instanceof Error ? err.message : '';
  const m = /\[LOGOS_LOCKED\|([^|\]]+)\|([^|\]]*)\|([^\]]*)\]/.exec(msg);
  if (m) {
    return {
      target_type: (m[1] as LockDescriptor['target_type']) || 'doc',
      target_id: m[2] || '',
      title: m[3] || m[2] || '',
      storage: 'local',
    };
  }
  return null;
}

export function throwIfLockErrorMsg(rawErr: unknown, defaultStorage: 'cloud' | 'local' = 'local'): never {
  const lock = parseLockError(rawErr, defaultStorage);
  const msg = typeof rawErr === 'string' ? rawErr : rawErr instanceof Error ? rawErr.message : String(rawErr || '操作失败');
  const cleanMsg = msg.replace(/^\[LOGOS_LOCKED\|[^\]]+\]\s*/, '').trim() || msg;
  if (lock) {
    throw new LogosLockError(cleanMsg, lock);
  }
  throw rawErr instanceof Error ? rawErr : new Error(cleanMsg);
}

async function derivePbkdf2Hex(password: string, saltBytes: Uint8Array, iter = 80000): Promise<string> {
  const subtle = window.crypto?.subtle;
  if (subtle) {
    const enc = new TextEncoder();
    const key = await subtle.importKey('raw', enc.encode(password), { name: 'PBKDF2' }, false, ['deriveBits']);
    const saltBuf = new Uint8Array(saltBytes).buffer;
    const bits = await subtle.deriveBits(
      { name: 'PBKDF2', salt: saltBuf, iterations: iter, hash: 'SHA-256' },
      key,
      256,
    );
    return Array.from(new Uint8Array(bits))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback for non-secure http:// contexts lacking crypto.subtle
  let acc = 0x811c9dc5;
  const saltHex = Array.from(saltBytes).map((b) => b.toString(16).padStart(2, '0')).join('');
  const combo = `${saltHex}:${password}`;
  for (let round = 0; round < 512; round++) {
    for (let i = 0; i < combo.length; i++) {
      acc ^= combo.charCodeAt(i) + round;
      acc = Math.imul(acc, 0x01000193) >>> 0;
    }
  }
  return acc.toString(16).padStart(16, '0');
}

export async function hashBrowserLocalPassword(password: string): Promise<string> {
  if (!password.trim()) {
    throw new Error('密码不能为空');
  }
  const salt = new Uint8Array(16);
  if (window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(salt);
  } else {
    for (let i = 0; i < 16; i++) salt[i] = Math.floor(Math.random() * 256);
  }
  const saltHex = Array.from(salt).map((b) => b.toString(16).padStart(2, '0')).join('');
  const dk = await derivePbkdf2Hex(password, salt, 80000);
  return `pbkdf2$80000$${saltHex}$${dk}`;
}

export async function verifyBrowserLocalPassword(password: string, stored: string): Promise<boolean> {
  const parts = (stored || '').split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iter = Number(parts[1]) || 80000;
  const saltHex = parts[2];
  const wantHex = parts[3];
  const saltBytes = new Uint8Array(saltHex.length / 2);
  for (let i = 0; i < saltBytes.length; i++) {
    saltBytes[i] = parseInt(saltHex.slice(i * 2, i * 2 + 2), 16);
  }
  const gotHex = await derivePbkdf2Hex(password, saltBytes, iter);
  if (gotHex.length !== wantHex.length) return false;
  let diff = 0;
  for (let i = 0; i < gotHex.length; i++) {
    diff |= gotHex.charCodeAt(i) ^ wantHex.charCodeAt(i);
  }
  return diff === 0;
}

function readCooldowns(): Record<string, number> {
  try {
    const raw = localStorage.getItem(COOLDOWN_KEY());
    const parsed = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    const now = Date.now();
    const active: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && v > now) active[k] = v;
    }
    return active;
  } catch {
    return {};
  }
}

function writeCooldowns(map: Record<string, number>) {
  try {
    localStorage.setItem(COOLDOWN_KEY(), JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function getBrowserLocalCooldownUntil(kind: 'collection' | 'book' | 'doc', id: string): number {
  if (!id) return 0;
  const cd = readCooldowns();
  const u = cd[`${kind}:${id}`] || 0;
  return u > Date.now() ? u : 0;
}

export function grantBrowserLocalCooldown(kind: 'collection' | 'book' | 'doc', id: string, nowMs = Date.now()): number {
  const cd = readCooldowns();
  const until = nowMs + LOCAL_UNLOCK_COOLDOWN_MS;
  cd[`${kind}:${id}`] = until;
  writeCooldowns(cd);
  return until;
}

export function revokeBrowserLocalCooldown(kind: 'collection' | 'book' | 'doc', id: string) {
  const cd = readCooldowns();
  delete cd[`${kind}:${id}`];
  writeCooldowns(cd);
}

export function formatCooldownRemaining(unlockedUntil?: number): string {
  if (!unlockedUntil || unlockedUntil <= Date.now()) return '';
  const mins = Math.max(1, Math.ceil((unlockedUntil - Date.now()) / 60000));
  return mins >= 60 ? '约 1 小时后自动锁定' : `${mins} 分钟后自动锁定`;
}
