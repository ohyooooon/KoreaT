// profiles 테이블 (닉네임). Supabase 호출만.
import { supabase } from './client.js';

export class NicknameTakenError extends Error {
  constructor() {
    super('이미 쓰는 닉네임');
    this.name = 'NicknameTakenError';
  }
}

/** @returns {Promise<{ id: string, nickname: string } | null>} 아직 닉네임을 안 정했으면 null */
export async function getMyProfile(userId) {
  const { data, error } = await supabase.from('profiles').select('id, nickname').eq('id', userId).maybeSingle();
  if (error) throw error;
  return data;
}

// 처음 정하기와 바꾸기 모두. 닉네임 중복은 DB 고유 인덱스가 막는다.
export async function saveNickname(userId, nickname) {
  const { data, error } = await supabase
    .from('profiles')
    .upsert({ id: userId, nickname }, { onConflict: 'id' })
    .select('id, nickname')
    .single();
  if (error?.code === '23505') throw new NicknameTakenError();
  if (error) throw error;
  return data;
}
