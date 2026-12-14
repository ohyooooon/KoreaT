import { describe, it, expect, vi } from 'vitest';
import { normalizeNickname, validateNickname, suggestNickname } from '../src/core/auth/nickname.js';
import { createGuard } from '../src/core/auth/guard.js';
import { returnUrlOf } from '../src/core/auth/session.js';
import { appConfig } from '../src/config/appConfig.js';

describe('닉네임', () => {
  it('공백을 다듬는다', () => {
    expect(normalizeNickname('  느긋한   수달 ')).toBe('느긋한 수달');
  });
  it('길이와 글자를 검사한다', () => {
    expect(validateNickname('가')).toEqual({ ok: false, reason: 'short' });
    expect(validateNickname('가'.repeat(13))).toEqual({ ok: false, reason: 'long' });
    expect(validateNickname('수달!')).toEqual({ ok: false, reason: 'chars' });
    expect(validateNickname('<b>수달</b>')).toEqual({ ok: false, reason: 'chars' });
    expect(validateNickname(' 여행 가자_7 ')).toEqual({ ok: true, value: '여행 가자_7' });
  });
  it('자동 제안은 항상 규칙을 통과한다', () => {
    for (let i = 0; i < 300; i++) expect(validateNickname(suggestNickname()).ok).toBe(true);
    expect(suggestNickname(() => 0)).toBe(`${appConfig.nickname.adjectives[0]} ${appConfig.nickname.animals[0]} 1000`);
  });
});

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
}

function makeGuard(over = {}) {
  const deps = {
    isEnabled: () => true,
    getUser: () => null,
    hasProfile: () => false,
    askLogin: vi.fn(),
    askProfile: vi.fn(),
    storage: memoryStorage(),
    key: 'k',
    ttlMs: 1000,
    now: () => 0,
    ...over,
  };
  return { guard: createGuard(deps), deps };
}

describe('로그인 가드', () => {
  const action = { type: 'visit', regionCode: '47130', on: true };

  it('로그인 서버가 없으면(미리보기) 모두 허용', () => {
    const { guard, deps } = makeGuard({ isEnabled: () => false });
    expect(guard.requireLogin(action)).toBe(true);
    expect(deps.askLogin).not.toHaveBeenCalled();
  });
  it('로그인, 닉네임까지 됐으면 허용', () => {
    const { guard } = makeGuard({ getUser: () => ({ id: 'u' }), hasProfile: () => true });
    expect(guard.requireLogin(action)).toBe(true);
  });
  it('로그아웃이면 로그인 창을 띄우고 동작을 적어 둔다', () => {
    const { guard, deps } = makeGuard();
    expect(guard.requireLogin(action)).toBe(false);
    expect(deps.askLogin).toHaveBeenCalledWith(action);
    expect(guard.takePending()).toEqual(action);
    expect(guard.takePending()).toBeNull(); // 한 번 꺼내면 지워짐
  });
  it('로그인했지만 닉네임이 없으면 닉네임 창', () => {
    const { guard, deps } = makeGuard({ getUser: () => ({ id: 'u' }) });
    expect(guard.requireLogin(action)).toBe(false);
    expect(deps.askProfile).toHaveBeenCalled();
    expect(deps.askLogin).not.toHaveBeenCalled();
  });
  it('오래된 동작과 취소한 동작은 버린다', () => {
    let t = 0;
    const { guard } = makeGuard({ now: () => t });
    guard.requireLogin(action);
    t = 5000;
    expect(guard.takePending()).toBeNull();
    guard.requireLogin(action);
    guard.clearPending();
    t = 5000;
    expect(guard.takePending()).toBeNull();
  });
});

describe('돌아올 주소', () => {
  it('쿼리와 해시를 뺀 지금 페이지', () => {
    expect(returnUrlOf({ origin: 'https://koreat.vercel.app', pathname: '/' })).toBe('https://koreat.vercel.app/');
  });
});
