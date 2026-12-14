import { drawConfig } from '../../config/drawConfig.js';

// 선택한 지역 정보 패널. 텍스트는 textContent로만 넣는다.
// mode
//  'select': 지도에서 탭해서 고름 (다녀온 곳만 가능, 체크 취소용)
//  'drawn' : 시군 뽑기 결과 → '뽑기 결과' 표시
//  'sub'   : 읍면동 2차 뽑기 결과 → 제목이 읍면동 이름
// 다른 지역 다시 뽑기는 바로 아래 뽑기 바의 버튼이 맡는다 (같은 일을 하는 버튼을 두 개 두지 않음).
const BADGE = { select: '', drawn: '뽑기 결과', sub: '읍면동 뽑기 결과', gu: '구 뽑기 결과' };

export function createRegionPanel(container, { onClose = () => {}, onSubDraw = () => {}, onToggleVisit = () => {} } = {}) {
  container.hidden = true;
  const $ = (role) => container.querySelector(`[data-role="${role}"]`);
  const title = $('title');
  const sub = $('sub');
  const badge = $('badge');
  const subDraw = $('sub-draw');
  const subDrawText = $('sub-draw-text');
  const subRedraw = $('sub-redraw');
  const visit = $('visit'); // 깃발 토글: 꽂으면 다녀온 곳

  let current = null;
  let visited = false;
  // 광역시: 지금 보이는 구 (구 결과, 또는 구 안에서 뽑은 동의 구). 있으면 '동 뽑기'는 이 구 안에서
  let currentGu = null;

  $('close').addEventListener('click', onClose);
  subDraw.addEventListener('click', () => current && onSubDraw(current, currentGu));
  subRedraw.addEventListener('click', () => current && onSubDraw(current, null));
  visit.addEventListener('click', () => {
    if (!current) return;
    onToggleVisit(current, !visited);
    // 꽂는 효과는 실제로 체크됐을 때 setVisited에서 (로그인이 필요해 막히면 효과 없음)
  });

  function renderVisit() {
    visit.setAttribute('aria-pressed', String(visited));
    visit.setAttribute('aria-label', `${current?.label ?? ''} ${visited ? '다녀온 곳에서 빼기' : '다녀온 곳으로 체크'}`);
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
      // 부제는 주소처럼 위 단위부터: '강원특별자치도', '서울특별시 송파구', '경기도 수원시 장안구'
      if (mode === 'sub' && dong) {
        title.textContent = dong.name;
        const gu = dong.gu ? ` ${dong.gu}` : '';
        sub.textContent = region.metro ? `${region.sidoName}${gu}` : `${region.sidoName} ${region.label}${gu}`;
      } else {
        title.textContent = region.label;
        sub.textContent = region.sidoName;
      }
      const badgeKey = mode === 'sub' && dong?.level === 'gu' ? 'gu' : mode;
      badge.textContent = BADGE[badgeKey];
      badge.hidden = !BADGE[badgeKey];
      // 광역시는 구 → (원하면) 그 구 안에서 동 (drawConfig.guDrawRegions)
      const byGu = drawConfig.guDrawRegions.includes(region.code);
      currentGu = null;
      if (byGu && mode === 'sub' && dong) {
        currentGu = dong.level === 'gu' ? dong : { code: dong.code.slice(0, 5), name: dong.gu, level: 'gu' };
      }
      subRedraw.hidden = !currentGu;
      subRedraw.textContent = '구 다시 뽑기';
      if (currentGu) {
        subDrawText.textContent = dong.level === 'gu' ? `${currentGu.name} 동 뽑기` : `${currentGu.name} 안에서 다시 뽑기`;
      } else if (mode === 'sub') {
        subDrawText.textContent = `${region.label} 안에서 다시 뽑기`;
      } else {
        subDrawText.textContent = byGu ? '구까지 뽑기' : '읍면동까지 뽑기';
      }
      container.classList.toggle('is-drawn', mode !== 'select');
      renderVisit();
      container.hidden = false;
    },
    setVisited(on) {
      // 깃발을 꽂을 때 지도 깃발과 같은 효과 (CSS .is-planting, 움직임 줄이기 설정이면 꺼짐)
      const icon = visit.querySelector('svg');
      icon.classList.remove('is-planting');
      if (on && !visited) requestAnimationFrame(() => icon.classList.add('is-planting'));
      visited = on;
      renderVisit();
    },
    current: () => current,
  };
}
