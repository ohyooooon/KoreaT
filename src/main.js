import './style.css';
import { loadMapData } from './core/map/mapData.js';
import { listVisits, setVisit } from './core/api/visits.js';
import { createMapView } from './ui/map/mapView.js';
import { createRegionPanel } from './ui/map/regionPanel.js';
import { createDrawBar } from './ui/draw/drawBar.js';
import { createAuthController } from './ui/auth/authController.js';
import { createToast } from './ui/common/toast.js';

const { features, regionIndex, activeRegions, outlines } = loadMapData();
const activeCodes = new Set(activeRegions.map((r) => r.code));
let visits = new Set();

let mapView;
let drawBar;
const showToast = createToast(document.querySelector('#toast'));

async function applyVisit(region, on) {
  visits = await setVisit(region.code, on);
  mapView.setVisited(region.code, on, { animate: true });
  if (panel.current()?.code === region.code) panel.setVisited(on);
  updateCount();
}

// 로그인 (3단계). 로그인 서버 설정이 없으면(미리보기) 가드가 꺼져 모든 동작이 그대로 된다.
const auth = createAuthController({
  accountButton: document.querySelector('#account'),
  showToast,
  // 로그인 전에 하려던 동작을 돌아와서 마저 한다
  onResume: (action) => {
    if (action.type === 'visit' && activeCodes.has(action.regionCode)) {
      const region = regionIndex.get(action.regionCode);
      mapView.select(region.code, { zoomTo: true });
      applyVisit(region, action.on);
    }
  },
});

const panel = createRegionPanel(document.querySelector('#region-panel'), {
  onClose: () => mapView.select(null),
  onSubDraw: (region) => drawBar.runSub(region),
  onToggleVisit: (region, on) => {
    // 방문 체크는 로그인 필요 (SPEC 5-1). 막히면 로그인 창이 뜨고, 돌아와서 onResume으로 이어 한다.
    if (!auth.guard.requireLogin({ type: 'visit', regionCode: region.code, on })) return;
    applyVisit(region, on);
  },
});

mapView = createMapView(document.querySelector('#map'), {
  features,
  regionIndex,
  activeCodes,
  outlines,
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
listVisits()
  .then((set) => {
    visits = set;
    for (const code of visits) mapView.setVisited(code, true);
    updateCount();
  })
  .then(() => auth.start()); // 다녀온 곳을 먼저 그린 뒤 로그인 확인 (이어 할 동작이 그 위에서 돌도록)
