import './style.css';
import { loadMapData } from './core/map/mapData.js';
import { listVisits, setVisit } from './core/api/visits.js';
import { recordDraw, listRecentDraws } from './core/api/draws.js';
import { recentFromHistory } from './core/draw/weighted.js';
import { drawConfig } from './config/drawConfig.js';
import { createMapView } from './ui/map/mapView.js';
import { createRegionPanel } from './ui/map/regionPanel.js';
import { createDrawBar } from './ui/draw/drawBar.js';
import { createAuthController } from './ui/auth/authController.js';
import { createToast } from './ui/common/toast.js';
import { createReviewSheets } from './ui/review/reviewSheets.js';
import { countReviews } from './core/api/reviews.js';
import { loadDongs } from './core/map/dongs.js';

const { features, regionIndex, activeRegions, outlines, gus } = loadMapData();
const activeCodes = new Set(activeRegions.map((r) => r.code));
let visits = new Set();

let mapView;
let drawBar;
const showToast = createToast(document.querySelector('#toast'));

// 다녀온 곳 화면 갱신 (지도, 패널, 헤더 수)
function showVisited(code, on, animate) {
  if (on) visits.add(code);
  else visits.delete(code);
  mapView.setVisited(code, on, { animate });
  if (panel.current()?.code === code) panel.setVisited(on);
  updateCount();
}

// 화면을 먼저 바꾸고 서버에 저장. 실패하면 되돌린다.
async function applyVisit(region, on) {
  showVisited(region.code, on, true);
  try {
    await setVisit(region.code, on);
  } catch {
    showVisited(region.code, !on, false);
    showToast('저장하지 못했어요. 잠시 뒤 다시 시도해 주세요');
  }
}

// 로그인, 로그아웃 때 다녀온 곳과 최근 뽑기 이력을 그 계정 것으로 바꾼다
async function reloadUserData() {
  const [next, history] = await Promise.all([listVisits(), listRecentDraws(drawConfig.historyLimit)]);
  for (const code of visits) if (!next.has(code)) mapView.setVisited(code, false);
  for (const code of next) if (!visits.has(code)) mapView.setVisited(code, true);
  visits = next;
  const current = panel.current();
  if (current) panel.setVisited(visits.has(current.code));
  updateCount();
  drawBar.setHistory(recentFromHistory(history, { size: drawConfig.recentSize, subSize: drawConfig.subRecentSize }));
}

// 로그인 (3단계). 로그인 서버 설정이 없으면(미리보기) 가드가 꺼져 모든 동작이 그대로 된다.
const auth = createAuthController({
  accountButton: document.querySelector('#account'),
  showToast,
  onSessionChange: reloadUserData,
  // 로그인 전에 하려던 동작을 돌아와서 마저 한다
  onResume: (action) => {
    if (!activeCodes.has(action.regionCode)) return;
    const region = regionIndex.get(action.regionCode);
    mapView.select(region.code, { zoomTo: true });
    if (action.type === 'visit') applyVisit(region, action.on);
    if (action.type === 'review') reviewSheets.openForm({ region, dongCode: action.dongCode ?? null });
    if (action.type === 'report') reviewSheets.resumeReport(region, action.reviewId);
  },
});

// 후기 (5단계). 쓰기는 로그인 필요, 보기는 누구나
const reviewSheets = createReviewSheets({
  requireLogin: (action) => auth.guard.requireLogin(action),
  // 읍면동(10자리) 또는 광역시 구(5자리) 코드 → '성동구 응봉동', '성동구'
  dongName: async (regionCode, code) => {
    const dongs = await loadDongs();
    const items = code.length === 5 ? dongs.guItemsOf(regionCode) : dongs.itemsOf(regionCode);
    return items.find((d) => d.code === code)?.label ?? '';
  },
  onChanged: (regionCode, change) => {
    refreshReviewCount(regionCode);
    // 후기를 남긴 곳은 다녀온 곳으로 체크 (아직이면)
    if (change === 'created' && !visits.has(regionCode)) applyVisit(regionIndex.get(regionCode), true);
  },
  showToast,
});

function refreshReviewCount(code) {
  countReviews(code)
    .then((n) => panel.setReviewCount(code, n))
    .catch(() => {});
}

const panel = createRegionPanel(document.querySelector('#region-panel'), {
  onClose: () => mapView.select(null),
  onSubDraw: (region, gu) => drawBar.runSub(region, gu),
  onOpenReviews: (region, dong) => reviewSheets.openList(region, dong),
  onShow: (region) => refreshReviewCount(region.code),
  onToggleVisit: (region, on) => {
    // 방문 체크는 로그인 필요 (SPEC 5-1). 막히면 로그인 창이 뜨고, 돌아와서 onResume으로 이어 한다.
    if (!auth.guard.requireLogin({ type: 'visit', regionCode: region.code, on })) return;
    applyVisit(region, on);
  },
});

// 스크립트가 돌면 '불러오지 못했어요' 안내를 지운다 (index.html)
document.querySelector('.boot-fallback')?.remove();
mapView = createMapView(document.querySelector('#map'), {
  features,
  regionIndex,
  activeCodes,
  outlines,
  gus,
  // 다녀온 곳만 눌러서 열 수 있다 (체크 취소용). 뽑는 중에는 막는다.
  canTap: (code) => visits.has(code) && !drawBar?.isBusy(),
  onSelect: (region) => {
    panel.show(region, { isVisited: !!region && visits.has(region.code) });
    drawBar?.setRetry(false);
    mapView?.setDim(false);
  },
});

drawBar = createDrawBar(document.querySelector('#draw-bar'), {
  regions: activeRegions,
  mapView,
  overlay: document.querySelector('#fx'),
  getVisited: () => visits,
  onResult: (region) => {
    panel.show(region, { mode: 'drawn', isVisited: visits.has(region.code) });
    drawBar.setRetry(true);
    mapView.setDim(true);
  },
  onEmpty: (scopeLabel) => showToast(`${scopeLabel} 지역은 모두 다녀왔어요. 스위치를 끄면 다시 뽑을 수 있어요`),
  // 뽑기 이력 저장 (로그인했을 때만 실제로 남음). 실패해도 뽑기는 그대로
  onDraw: (draw) => {
    recordDraw(draw).catch(() => {});
  },
  onSubResult: (region, dong) => {
    panel.show(region, { mode: 'sub', dong, isVisited: visits.has(region.code) });
    drawBar.setRetry(true);
    mapView.setDim(true);
  },
});

function updateCount() {
  const n = [...visits].filter((c) => activeCodes.has(c)).length;
  document.querySelector('.header-count [data-role="visited"]').textContent = `${n}곳 방문`;
}

document.querySelector('#reset-zoom').addEventListener('click', () => mapView.resetZoom());
updateCount();
// 로그인 확인 → 그 계정의 다녀온 곳, 이력 불러오기(reloadUserData) → 로그인 전에 하려던 동작 이어 하기
auth.start();
