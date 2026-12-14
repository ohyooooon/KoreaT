// 지도 데이터 로드. 지역 목록과 경계는 src/data/에서만 읽는다.
import topology from '../../data/korea.topo.json';
import regionData from '../../data/regions.json';
import { indexRegions, toFeatures, filterActive, sidoOutlines } from './regions.js';
import { mapConfig } from '../../config/mapConfig.js';
import { loadGus } from './gus.js';

export function loadMapData() {
  const regions = regionData.regions;
  const regionIndex = indexRegions(regions);
  return {
    regions,
    regionIndex,
    outlines: sidoOutlines(topology, regionIndex),
    activeRegions: filterActive(regions, mapConfig.activeTypes),
    features: toFeatures(topology),
    gus: loadGus(topology, mapConfig.guTints.length),
    source: regionData.source,
  };
}
