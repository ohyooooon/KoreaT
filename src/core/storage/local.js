// localStorage: UI 설정만 저장한다 (사용자 데이터 금지).
const PREFIX = 'koreat:';

export function loadSetting(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function saveSetting(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // 사생활 모드 등에서 저장 실패는 무시
  }
}
