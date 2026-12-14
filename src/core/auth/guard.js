// 로그인 가드: 로그인이 필요한 동작 앞에서 부른다.
// 로그인(과 닉네임 설정)이 돼 있으면 true. 아니면 하려던 동작을 적어 두고 로그인(또는 닉네임) 화면을 띄운 뒤 false.
// 로그인하러 다른 사이트에 갔다 돌아온 뒤 takePending()으로 그 동작을 꺼내 마저 한다.
// 동작(action)은 JSON으로 저장할 수 있는 값이어야 한다. 예: { type: 'visit', regionCode: '47130', on: true }

/**
 * @param {{
 *   isEnabled: () => boolean,        // 로그인 서버가 없으면(미리보기) 가드를 끄고 모두 허용
 *   getUser: () => object|null,
 *   hasProfile: () => boolean,
 *   askLogin: (action) => void,
 *   askProfile: (action) => void,
 *   storage: { getItem, setItem, removeItem },
 *   key: string, ttlMs: number, now?: () => number,
 * }} deps
 */
export function createGuard({ isEnabled, getUser, hasProfile, askLogin, askProfile, storage, key, ttlMs, now = Date.now }) {
  function savePending(action) {
    try {
      storage.setItem(key, JSON.stringify({ action, at: now() }));
    } catch {
      // 저장 실패는 무시 (돌아와서 이어 하기만 안 됨)
    }
  }

  return {
    requireLogin(action) {
      if (!isEnabled()) return true;
      if (getUser() && hasProfile()) return true;
      savePending(action);
      if (getUser()) askProfile(action);
      else askLogin(action);
      return false;
    },
    // 적어 둔 동작을 꺼내고 지운다. 오래됐으면 null
    takePending() {
      let item = null;
      try {
        item = JSON.parse(storage.getItem(key) ?? 'null');
        storage.removeItem(key);
      } catch {
        return null;
      }
      if (!item?.action || now() - item.at > ttlMs) return null;
      return item.action;
    },
    clearPending() {
      try {
        storage.removeItem(key);
      } catch {
        // 무시
      }
    },
  };
}
