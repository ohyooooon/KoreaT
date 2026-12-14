// 방문 체크 (다녀온 곳). ui는 이 함수들만 쓴다.
// 로그인하면 Supabase visits 테이블 (4단계, 2026-12-14).
// 로그인 서버 설정이 없을 때(claude.ai 미리보기)만 이 브라우저의 localStorage에 임시 저장한다.
// 배포 환경에서는 로그인 가드 때문에 로그아웃 상태로 체크할 수 없어 임시 저장을 쓰지 않는다.
import { supabase } from './client.js';
import { getUser } from '../auth/session.js';

const TEMP_KEY = 'koreat:visits:temp';

function serverMode() {
  return !!supabase && !!getUser();
}

function readTemp() {
  try {
    return new Set(JSON.parse(localStorage.getItem(TEMP_KEY) ?? '[]'));
  } catch {
    return new Set();
  }
}

function writeTemp(set) {
  try {
    localStorage.setItem(TEMP_KEY, JSON.stringify([...set]));
  } catch {
    // 저장 실패는 무시 (사생활 모드 등)
  }
}

/** @returns {Promise<Set<string>>} 다녀온 지역 코드. 서버 설정은 있는데 로그아웃 상태면 빈 Set */
export async function listVisits() {
  if (!supabase) return readTemp();
  if (!getUser()) return new Set();
  const { data, error } = await supabase.from('visits').select('region_code');
  if (error) throw error;
  return new Set(data.map((row) => row.region_code));
}

// 실패하면 예외 (화면은 먼저 바꾸고, 실패하면 되돌린다)
export async function setVisit(regionCode, visited) {
  if (!serverMode()) {
    const set = readTemp();
    if (visited) set.add(regionCode);
    else set.delete(regionCode);
    writeTemp(set);
    return;
  }
  const { error } = visited
    ? await supabase.from('visits').upsert({ region_code: regionCode }, { onConflict: 'user_id,region_code', ignoreDuplicates: true })
    : await supabase.from('visits').delete().eq('region_code', regionCode);
  if (error) throw error;
}
