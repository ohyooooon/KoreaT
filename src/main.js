import './style.css';
import { loadMapData } from './core/map/mapData.js';
import { createMapView } from './ui/map/mapView.js';
import { createRegionPanel } from './ui/map/regionPanel.js';

const { features, regionIndex, regions } = loadMapData();

let mapView;
const panel = createRegionPanel(document.querySelector('#region-panel'), {
  onClose: () => mapView.select(null),
});

mapView = createMapView(document.querySelector('#map'), {
  features,
  regionIndex,
  onSelect: (region) => panel.show(region),
});

document.querySelector('#reset-zoom').addEventListener('click', () => mapView.resetZoom());
document.querySelector('#region-count').textContent = `${regions.length}개 지역`;
