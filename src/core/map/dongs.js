// 읍·면·동 데이터 (2차 뽑기용). DOM을 다루지 않는다.
// 파일이 커서(약 800KB) 처음 필요할 때 늦게 불러온다.
import { feature } from 'topojson-client';

export const DONG_OBJECT = 'dongs';

// TopoJSON 속성 {code, r, n, g} → 뽑기·표시용 항목
export function toDongItem({ code, r, n, g }) {
  return { code, name: n, gu: g, regionCode: r, label: g ? `${g} ${n}` : n };
}

// 지역 코드별로 묶는다: code → [{ item, feature }]
export function buildDongIndex(topology) {
  const byRegion = new Map();
  for (const f of feature(topology, topology.objects[DONG_OBJECT]).features) {
    const item = toDongItem(f.properties);
    if (!byRegion.has(item.regionCode)) byRegion.set(item.regionCode, []);
    byRegion.get(item.regionCode).push({ item, feature: f });
  }
  return {
    itemsOf: (regionCode) => (byRegion.get(regionCode) ?? []).map((d) => d.item),
    featuresOf: (regionCode) => (byRegion.get(regionCode) ?? []).map((d) => d.feature),
  };
}

let cache = null;
export function loadDongs() {
  cache ??= import('../../data/dongs.topo.json').then((m) => buildDongIndex(m.default));
  return cache;
}
