// 뽑기 범위 고르기: 버튼을 누르면 아래에서 시트가 올라오고, 묶음(전체 / 도 / 광역시)별 선택 버튼을 가운데 정렬로 보여 준다.
// 기본 <select> 목록은 모양을 바꿀 수 없어서 직접 만든다 (2026-12-14 사용자 요청).

/**
 * @param {{ trigger: HTMLButtonElement, dialog: HTMLDialogElement, scopes: {id, label, group}[], groupLabels: object, value: string, onChange: (id) => void }} opts
 */
export function createScopePicker({ trigger, dialog, scopes, groupLabels, value, onChange }) {
  const labelEl = trigger.querySelector('[data-role="scope-label"]');
  const groupsEl = dialog.querySelector('[data-role="groups"]');
  const buttons = new Map();
  let current = value;

  // 묶음 순서는 scopes에 처음 나온 순서
  const groups = new Map();
  for (const s of scopes) {
    if (!groups.has(s.group)) groups.set(s.group, []);
    groups.get(s.group).push(s);
  }
  for (const [group, items] of groups) {
    const section = document.createElement('section');
    section.className = 'scope-group';
    const title = document.createElement('h3');
    title.textContent = groupLabels[group] ?? '';
    const grid = document.createElement('div');
    grid.className = 'scope-grid';
    for (const s of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'scope-chip';
      btn.textContent = s.label;
      btn.addEventListener('click', () => {
        set(s.id);
        dialog.close();
        onChange(s.id);
      });
      buttons.set(s.id, btn);
      grid.appendChild(btn);
    }
    section.append(title, grid);
    groupsEl.appendChild(section);
  }

  function set(id) {
    current = id;
    for (const [sid, btn] of buttons) btn.setAttribute('aria-pressed', String(sid === id));
    const label = scopes.find((s) => s.id === id)?.label ?? '';
    labelEl.textContent = label;
    trigger.setAttribute('aria-label', `뽑기 범위: ${label}`);
  }
  set(current);

  trigger.addEventListener('click', () => {
    dialog.showModal();
    buttons.get(current)?.focus();
  });
  // 바깥(어두운 배경)을 누르면 닫기
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });

  return {
    get value() {
      return current;
    },
    get label() {
      return labelEl.textContent;
    },
    setDisabled(on) {
      trigger.disabled = on;
    },
  };
}
