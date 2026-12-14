// 로그인, 닉네임, 내 계정 시트 (<dialog>). 렌더링과 이벤트만, 서버 호출은 하지 않는다.
// 사용자 입력(닉네임)은 textContent, value로만 넣는다.

const PROVIDER_LABEL = { kakao: '카카오로 시작하기', google: 'Google로 시작하기' };

// 로그인 창 위 안내 문구: 하려던 동작에 따라
const REASON = {
  visit: '로그인하면 다녀온 곳이 계정에 저장돼요. 휴대폰과 PC에서 같이 볼 수 있어요.',
  review: '후기는 로그인하고 남길 수 있어요. 화면에는 닉네임만 보여요.',
  report: '신고는 로그인하고 할 수 있어요. 누가 신고했는지는 작성자에게 보이지 않아요.',
  default: '로그인하고 다녀온 곳을 계정에 모아 보세요.',
};

const NICKNAME_ERROR = {
  short: (cfg) => `${cfg.minLength}자 이상으로 지어 주세요`,
  long: (cfg) => `${cfg.maxLength}자까지 쓸 수 있어요`,
  chars: () => '한글, 영문, 숫자, 밑줄(_)과 띄어쓰기만 쓸 수 있어요',
  taken: () => '이미 누가 쓰고 있어요. 다른 닉네임을 골라 주세요',
  failed: () => '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요',
};

/**
 * @param {{
 *   providers: string[], nicknameCfg: object,
 *   onSignIn: (provider) => Promise<boolean>, onCancelLogin: () => void,
 *   onSubmitNickname: (value) => Promise<{ ok: true } | { ok: false, reason: string }>,
 *   onCancelNickname: () => void, suggest: () => string, onSignOut: () => void,
 * }} opts
 */
export function createAuthSheets(root, { providers, nicknameCfg, onSignIn, onCancelLogin, onSubmitNickname, onCancelNickname, suggest, onSignOut }) {
  const login = root.querySelector('#login-sheet');
  const nick = root.querySelector('#nickname-sheet');
  const account = root.querySelector('#account-sheet');
  const $ = (dlg, role) => dlg.querySelector(`[data-role="${role}"]`);

  // 바깥(어두운 배경)을 누르면 닫기
  for (const dlg of [login, nick, account]) {
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close('cancel');
    });
  }

  // 로그인
  const list = $(login, 'providers');
  const icon = (id) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#logo-${id}`);
    svg.appendChild(use);
    return svg;
  };
  for (const id of providers) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `btn btn-provider btn-${id}`;
    btn.append(icon(id));
    const label = document.createElement('span');
    label.textContent = PROVIDER_LABEL[id] ?? id;
    btn.append(label);
    btn.addEventListener('click', async () => {
      for (const b of list.children) b.disabled = true;
      label.textContent = '이동하는 중…';
      login.returnValue = 'go'; // 로그인 페이지로 넘어가는 중에는 '취소'로 치지 않는다
      const ok = await onSignIn(id);
      if (!ok) {
        // 이동하지 못했으면 다시 누를 수 있게
        login.returnValue = '';
        for (const b of list.children) b.disabled = false;
        label.textContent = PROVIDER_LABEL[id] ?? id;
      }
    });
    list.appendChild(btn);
  }
  login.addEventListener('close', () => {
    if (login.returnValue !== 'go') onCancelLogin();
  });

  // 닉네임
  const form = $(nick, 'form');
  const input = $(nick, 'input');
  const error = $(nick, 'error');
  const submit = $(nick, 'submit');
  input.maxLength = nicknameCfg.maxLength + 4; // 앞뒤 공백 여유. 길이 검사는 저장 때
  const showError = (reason) => {
    error.textContent = reason ? NICKNAME_ERROR[reason](nicknameCfg) : '';
    error.hidden = !reason;
    input.setAttribute('aria-invalid', String(!!reason));
  };
  $(nick, 'suggest').addEventListener('click', () => {
    input.value = suggest();
    showError(null);
  });
  input.addEventListener('input', () => showError(null));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submit.disabled = true;
    const res = await onSubmitNickname(input.value);
    submit.disabled = false;
    if (res.ok) {
      nick.returnValue = 'saved';
      nick.close('saved');
    } else showError(res.reason);
  });
  nick.addEventListener('close', () => {
    if (nick.returnValue !== 'saved') onCancelNickname();
  });

  // 내 계정
  $(account, 'signout').addEventListener('click', () => {
    account.close();
    onSignOut();
  });
  $(account, 'rename').addEventListener('click', () => {
    const current = $(account, 'nickname').textContent;
    account.close();
    openNickname({ initial: current, first: false });
  });

  function openNickname({ initial, first }) {
    $(nick, 'title').textContent = first ? '닉네임을 정해 주세요' : '닉네임 바꾸기';
    $(nick, 'desc').textContent = first ? '후기에는 닉네임만 보여요. 나중에 바꿀 수 있어요.' : '후기에 보이는 이름이 바뀌어요.';
    submit.textContent = first ? '시작하기' : '저장';
    input.value = initial;
    showError(null);
    nick.returnValue = '';
    nick.showModal();
  }

  return {
    askLogin(action) {
      $(login, 'reason').textContent = REASON[action?.type] ?? REASON.default;
      for (const b of list.children) b.disabled = false;
      list.querySelectorAll('span').forEach((s, i) => {
        s.textContent = PROVIDER_LABEL[providers[i]] ?? providers[i];
      });
      login.returnValue = '';
      login.showModal();
    },
    askNickname: openNickname,
    openAccount(nickname) {
      $(account, 'nickname').textContent = nickname;
      account.showModal();
    },
  };
}
