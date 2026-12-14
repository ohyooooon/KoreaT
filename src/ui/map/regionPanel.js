// 선택한 지역 정보 패널. 텍스트는 textContent로만 넣는다.
// mode
//  'select': 지도에서 탭해서 고름
//  'drawn' : 시 뽑기 결과 → '뽑기 결과' 표시와 '시 다시 뽑기' 버튼
//  'sub'   : 읍·면·동 2차 뽑기 결과 → 제목이 읍·면·동 이름
const BADGE = { select: '', drawn: '뽑기 결과', sub: '읍·면·동 뽑기 결과' };

export function createRegionPanel(container, { onClose = () => {}, onRedraw = () => {}, onSubDraw = () => {}, onToggleVisit = () => {} } = {}) {
  container.hidden = true;
  const $ = (role) => container.querySelector(`[data-role="${role}"]`);
  const title = $('title');
  const sub = $('sub');
  const badge = $('badge');
  const redraw = $('redraw');
  const subDraw = $('sub-draw');
  const visit = $('visit');

  let current = null;
  let visited = false;

  $('close').addEventListener('click', onClose);
  redraw.addEventListener('click', onRedraw);
  subDraw.addEventListener('click', () => current && onSubDraw(current));
  visit.addEventListener('click', () => current && onToggleVisit(current, !visited));

  function renderVisit() {
    visit.textContent = visited ? '★ 다녀왔어요' : '☆ 다녀왔어요';
    visit.setAttribute('aria-pressed', String(visited));
    visit.classList.toggle('is-on', visited);
  }

  return {
    show(region, { mode = 'select', dong = null, isVisited = false } = {}) {
      if (!region) {
        current = null;
        container.hidden = true;
        return;
      }
      current = region;
      visited = isVisited;
      if (mode === 'sub' && dong) {
        title.textContent = dong.name;
        sub.textContent = `${region.label}${dong.gu ? ` ${dong.gu}` : ''} · ${region.sidoName}`;
      } else {
        title.textContent = region.label;
        sub.textContent = `${region.sidoName} · ${region.type}`;
      }
      badge.textContent = BADGE[mode];
      badge.hidden = !BADGE[mode];
      redraw.hidden = mode === 'select';
      subDraw.textContent = mode === 'sub' ? '읍·면·동 다시' : '읍·면·동 뽑기';
      container.classList.toggle('is-drawn', mode !== 'select');
      renderVisit();
      container.hidden = false;
    },
    setVisited(on) {
      visited = on;
      renderVisit();
    },
    current: () => current,
  };
}
