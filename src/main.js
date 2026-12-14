import './style.css';
import { loadMapData } from './core/map/mapData.js';
import { createMapView } from './ui/map/mapView.js';
import { createRegionPanel } from './ui/map/regionPanel.js';
import { createDrawBar } from './ui/draw/drawBar.js';

const { features, regionIndex, activeRegions } = loadMapData();

let mapView;
let drawBar;
const panel = createRegionPanel(document.querySelector('#region-panel'), {
  onClose: () => mapView.select(null),
  onRedraw: () => drawBar.run(),
});

mapView = createMapView(document.querySelector('#map'), {
  features,
  regionIndex,
  activeCodes: new Set(activeRegions.map((r) => r.code)),
  onSelect: (region) => panel.show(region),
});

document.querySelector('#reset-zoom').addEventListener('click', () => mapView.resetZoom());
document.querySelector('#region-count').textContent = `${activeRegions.length}개 지역`;

drawBar = createDrawBar(document.querySelector('#draw-bar'), {
  regions: activeRegions,
  mapView,
  onResult: (region) => panel.show(region, { drawn: true }),
});
