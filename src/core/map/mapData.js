// 지도 데이터 로드. 지역 목록과 경계는 src/data/에서만 읽는다.
import topology from '../../data/korea.topo.json';
import regionData from '../../data/regions.json';
import { indexRegions, toFeatures } from './regions.js';

export function loadMapData() {
  const regions = regionData.regions;
  return {
    regions,
    regionIndex: indexRegions(regions),
    features: toFeatures(topology),
    source: regionData.source,
  };
}
