// 방문 체크.
// 임시: 3, 4단계(Supabase 로그인, 방문 저장) 전까지 이 브라우저의 localStorage에만 저장한다.
// 4단계에서 같은 함수 이름으로 Supabase 호출로 바꾼다 (ui는 그대로).
const TEMP_KEY = 'koreat:visits:temp';

function read() {
  try {
    return new Set(JSON.parse(localStorage.getItem(TEMP_KEY) ?? '[]'));
  } catch {
    return new Set();
  }
}

export async function listVisits() {
  return read();
}

export async function setVisit(regionCode, visited) {
  const set = read();
  if (visited) set.add(regionCode);
  else set.delete(regionCode);
  try {
    localStorage.setItem(TEMP_KEY, JSON.stringify([...set]));
  } catch {
    // 저장 실패는 무시 (사생활 모드 등)
  }
  return set;
}
