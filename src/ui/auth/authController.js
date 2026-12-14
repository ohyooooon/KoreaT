// 로그인 흐름 묶음: 세션 시작, 프로필(닉네임) 확인, 로그인 가드, 돌아와서 이어 하기, 헤더 계정 버튼.
// 서버 호출은 core/auth, core/api를 거친다.
import { appConfig } from '../../config/appConfig.js';
import { isBackendReady } from '../../core/api/client.js';
import { getMyProfile, saveNickname, NicknameTakenError } from '../../core/api/profiles.js';
import { initSession, getUser, onUserChange, signIn, signOut, returnUrlOf } from '../../core/auth/session.js';
import { createGuard } from '../../core/auth/guard.js';
import { validateNickname, suggestNickname } from '../../core/auth/nickname.js';
import { createAuthSheets } from './authSheets.js';

/**
 * @param {{ accountButton: HTMLElement, showToast: (msg) => void, onResume: (action) => void, onSessionChange?: () => Promise<void>|void }} opts
 *   onResume: 로그인 전에 하려던 동작을 이어서 한다 (예: 깃발 꽂기)
 *   onSessionChange: 시작할 때와 로그인, 로그아웃 때. 사용자 데이터(다녀온 곳, 이력)를 다시 불러온다.
 *     하려던 동작(onResume)은 이게 끝난 뒤에 이어 한다 (다시 불러오기가 방금 한 체크를 덮지 않게).
 */
export function createAuthController({ accountButton, showToast, onResume, onSessionChange = () => {} }) {
  let profile = null;

  const sheets = createAuthSheets(document, {
    providers: appConfig.auth.providers,
    nicknameCfg: appConfig.nickname,
    onSignIn: async (provider) => {
      try {
        await signIn(provider, returnUrlOf(location));
        return true;
      } catch {
        showToast('로그인 페이지를 열지 못했어요. 잠시 뒤 다시 시도해 주세요');
        return false;
      }
    },
    onCancelLogin: () => guard.clearPending(),
    onSubmitNickname: async (raw) => {
      const v = validateNickname(raw);
      if (!v.ok) return v;
      try {
        const first = !profile;
        profile = await saveNickname(getUser().id, v.value);
        renderAccount();
        if (first) resumePending();
        else showToast('닉네임을 바꿨어요');
        return { ok: true };
      } catch (e) {
        return { ok: false, reason: e instanceof NicknameTakenError ? 'taken' : 'failed' };
      }
    },
    onCancelNickname: () => guard.clearPending(),
    suggest: () => suggestNickname(),
    onSignOut: async () => {
      try {
        await signOut();
        showToast('로그아웃했어요');
      } catch {
        showToast('로그아웃하지 못했어요');
      }
    },
  });

  const guard = createGuard({
    isEnabled: isBackendReady,
    getUser,
    hasProfile: () => !!profile,
    askLogin: (action) => sheets.askLogin(action),
    askProfile: () => sheets.askNickname({ initial: suggestNickname(), first: true }),
    storage: sessionStorage,
    key: appConfig.auth.pendingKey,
    ttlMs: appConfig.auth.pendingTtlMs,
  });

  function resumePending() {
    const action = guard.takePending();
    if (action) onResume(action);
  }

  function renderAccount() {
    const user = getUser();
    accountButton.hidden = !isBackendReady();
    const initial = accountButton.querySelector('[data-role="initial"]');
    const person = accountButton.querySelector('svg');
    if (user && profile) {
      initial.textContent = [...profile.nickname][0];
      accountButton.setAttribute('aria-label', `내 계정 (${profile.nickname})`);
    } else {
      initial.textContent = '';
      accountButton.setAttribute('aria-label', '로그인');
    }
    person.hidden = !!(user && profile);
    accountButton.classList.toggle('is-signed-in', !!(user && profile));
  }

  // 로그인한 사용자의 닉네임을 불러온다. 불러오지 못하면 false (닉네임이 없는 것과 구분)
  async function loadProfile() {
    profile = null;
    const user = getUser();
    if (!user) return true;
    try {
      profile = await getMyProfile(user.id);
      return true;
    } catch {
      showToast('계정 정보를 불러오지 못했어요');
      return false;
    }
  }

  // 세션이 정해질 때마다: 닉네임 → 사용자 데이터 → (닉네임이 있으면) 하려던 동작, (없으면) 닉네임 정하기
  async function settle() {
    const loaded = await loadProfile();
    renderAccount();
    try {
      await onSessionChange();
    } catch {
      showToast('기록을 불러오지 못했어요');
    }
    if (!getUser() || !loaded) return;
    if (profile) resumePending();
    else sheets.askNickname({ initial: suggestNickname(), first: true });
  }

  accountButton.addEventListener('click', () => {
    if (getUser() && profile) sheets.openAccount(profile.nickname);
    else if (getUser()) sheets.askNickname({ initial: suggestNickname(), first: true });
    else sheets.askLogin(null);
  });

  // OAuth에서 돌아온 주소의 ?code=, ?error= 를 지운다 (새로고침, 공유 때 남지 않게)
  function cleanReturnUrl() {
    const params = new URLSearchParams(location.search);
    const failed = params.has('error') || params.has('error_description');
    if (params.has('code') || failed) history.replaceState(history.state, '', location.pathname + location.hash);
    if (failed) {
      guard.clearPending();
      showToast('로그인하지 못했어요. 다시 시도해 주세요');
    }
  }

  return {
    guard,
    async start() {
      renderAccount();
      if (!isBackendReady()) {
        await onSessionChange(); // 미리보기: 이 브라우저의 임시 기록
        return;
      }
      try {
        await initSession();
      } catch {
        showToast('로그인 상태를 확인하지 못했어요');
      }
      cleanReturnUrl();
      await settle();
      onUserChange(settle);
    },
    isSignedIn: () => !!(getUser() && profile),
  };
}
