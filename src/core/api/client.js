// Supabase 클라이언트. 공개 키(anon)만 쓴다. service_role 키는 절대 여기 두지 않는다.
// 환경 변수가 없으면(claude.ai 미리보기, 막 받은 저장소) null: 앱은 로그인 없이 돌아간다.
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// 로그인 세션 토큰은 supabase-js가 localStorage에 둔다 (사용자 데이터가 아니라 인증 정보).
export const supabase = url && anonKey
  ? createClient(url, anonKey, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true } })
  : null;

export function isBackendReady() {
  return supabase !== null;
}
