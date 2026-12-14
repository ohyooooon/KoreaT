import { describe, it, expect, vi, beforeEach } from 'vitest';

// Supabase 호출을 흉내 낸다: 어떤 테이블에 무엇을 보냈는지 기록
const calls = [];
let rows = [];
function builder(table) {
  const q = {
    select: (cols) => (calls.push([table, 'select', cols]), Promise.resolve({ data: rows, error: null })),
    upsert: (v, o) => (calls.push([table, 'upsert', v, o]), Promise.resolve({ error: null })),
    delete: () => ({ eq: (k, v) => (calls.push([table, 'delete', k, v]), Promise.resolve({ error: null })) }),
  };
  return q;
}
let user = null;
vi.mock('../src/core/api/client.js', () => ({ supabase: { from: (t) => builder(t) }, isBackendReady: () => true }));
vi.mock('../src/core/auth/session.js', () => ({ getUser: () => user }));

const { listVisits, setVisit } = await import('../src/core/api/visits.js');

describe('방문 체크 서버 저장', () => {
  beforeEach(() => {
    calls.length = 0;
    rows = [];
  });
  it('로그아웃이면 빈 목록, 서버를 부르지 않음', async () => {
    user = null;
    expect([...(await listVisits())]).toEqual([]);
    expect(calls).toEqual([]);
  });
  it('로그인하면 visits 테이블에서 읽는다', async () => {
    user = { id: 'u1' };
    rows = [{ region_code: '47130' }, { region_code: '50110' }];
    expect([...(await listVisits())]).toEqual(['47130', '50110']);
  });
  it('체크는 upsert(중복 무시), 취소는 delete. user_id는 보내지 않는다 (DB 기본값 auth.uid())', async () => {
    user = { id: 'u1' };
    await setVisit('47130', true);
    await setVisit('47130', false);
    expect(calls[0]).toEqual(['visits', 'upsert', { region_code: '47130' }, { onConflict: 'user_id,region_code', ignoreDuplicates: true }]);
    expect(calls[1]).toEqual(['visits', 'delete', 'region_code', '47130']);
  });
});
