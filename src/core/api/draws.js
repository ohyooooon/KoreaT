// 뽑기 이력 (draws 테이블). 로그인했을 때만 남긴다. 로그아웃이면 아무것도 안 함.
import { supabase } from './client.js';
import { getUser } from '../auth/session.js';

/** @param {{ regionCode: string, dongCode?: string|null, method: string, scope: string }} draw */
export async function recordDraw({ regionCode, dongCode = null, method, scope }) {
  if (!supabase || !getUser()) return;
  const { error } = await supabase.from('draws').insert({ region_code: regionCode, dong_code: dongCode, method, scope });
  if (error) throw error;
}

/** 최근 뽑기 이력, 최신이 앞. @returns {Promise<{ regionCode: string, dongCode: string|null }[]>} */
export async function listRecentDraws(limit) {
  if (!supabase || !getUser()) return [];
  const { data, error } = await supabase
    .from('draws')
    .select('region_code, dong_code')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data.map((row) => ({ regionCode: row.region_code, dongCode: row.dong_code }));
}
