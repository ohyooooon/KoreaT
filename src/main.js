import './style.css';
import { loadMapData } from './core/map/mapData.js';
import { listVisits, setVisit } from './core/api/visits.js';
import { createMapView } from './ui/map/mapView.js';
import { createRegionPanel } from './ui/map/regionPanel.js';
import { createDrawBar } from './ui/draw/drawBar.js';

const { features, regionIndex, activeRegions, outlines } = loadMapData();
const activeCodes = new Set(activeRegions.map((r) => r.code));
let visits = new Set();

let mapView;
let drawBar;
const panel = createRegionPanel(document.querySelector('#region-panel'), {
  onClose: () => mapView.select(null),
  onSubDraw: (region) => drawBar.runSub(region),
  onToggleVisit: async (region, on) => {
    visits = await setVisit(region.code, on);
    mapView.setVisited(region.code, on, { animate: true });
    panel.setVisited(on);
    updateCount();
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
listVisits().then((set) => {
  visits = set;
  for (const code of visits) mapView.setVisited(code, true);
  updateCount();
});
