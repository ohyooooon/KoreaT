// 로그인 세션. 화면(DOM)은 다루지 않는다.
import { supabase } from '../api/client.js';

let currentUser = null;
const listeners = new Set();

export function getUser() {
  return currentUser;
}

// 다른 사용자로 바뀌거나 로그아웃할 때만 알린다 (토큰 갱신은 알리지 않음)
export function onUserChange(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

// 앱 시작 때 한 번. OAuth에서 돌아온 경우 주소의 code를 세션으로 바꾸는 것까지 끝난 뒤 돌아온다.
export async function initSession() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  currentUser = data.session?.user ?? null;
  supabase.auth.onAuthStateChange((_event, session) => {
    const next = session?.user ?? null;
    const changed = next?.id !== currentUser?.id;
    currentUser = next;
    if (changed) for (const cb of listeners) cb(currentUser);
  });
  return currentUser;
}

// 로그인 뒤 돌아올 주소: 지금 페이지 (쿼리, 해시 제외)
export function returnUrlOf({ origin, pathname }) {
  return origin + pathname;
}

// 소셜 로그인 페이지로 이동한다 (이 함수 뒤의 코드는 보통 실행되지 않음)
export async function signIn(provider, redirectTo) {
  if (!supabase) throw new Error('로그인 서버가 설정되지 않았습니다');
  const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo } });
  if (error) throw error;
}

export async function signOut() {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}
