// 선택한 지역 정보 패널. 텍스트는 textContent로만 넣는다.
export function createRegionPanel(container, { onClose = () => {} } = {}) {
  container.hidden = true;
  const title = container.querySelector('[data-role="title"]');
  const sub = container.querySelector('[data-role="sub"]');
  container.querySelector('[data-role="close"]').addEventListener('click', onClose);

  return {
    show(region) {
      if (!region) {
        container.hidden = true;
        return;
      }
      title.textContent = region.label;
      sub.textContent = `${region.sidoName} · ${region.type}`;
      container.hidden = false;
    },
  };
}
