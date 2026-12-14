// 화면 아래 잠깐 뜨는 알림. 문구는 textContent로만 넣는다.
export function createToast(el, { durationMs = 2600 } = {}) {
  let timer = 0;
  return function showToast(message) {
    el.textContent = message;
    el.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => {
      el.hidden = true;
    }, durationMs);
  };
}
