// 선택한 지역 정보 패널. 텍스트는 textContent로만 넣는다.
// drawn: 뽑기 결과로 열렸으면 '뽑기 결과' 표시와 '다시 뽑기' 버튼을 보인다.
export function createRegionPanel(container, { onClose = () => {}, onRedraw = () => {} } = {}) {
  container.hidden = true;
  const title = container.querySelector('[data-role="title"]');
  const sub = container.querySelector('[data-role="sub"]');
  const badge = container.querySelector('[data-role="badge"]');
  const redraw = container.querySelector('[data-role="redraw"]');
  container.querySelector('[data-role="close"]').addEventListener('click', onClose);
  redraw?.addEventListener('click', onRedraw);

  return {
    show(region, { drawn = false } = {}) {
      if (!region) {
        container.hidden = true;
        return;
      }
      title.textContent = region.label;
      sub.textContent = `${region.sidoName} · ${region.type}`;
      if (badge) badge.hidden = !drawn;
      if (redraw) redraw.hidden = !drawn;
      container.classList.toggle('is-drawn', drawn);
      container.hidden = false;
    },
  };
}
