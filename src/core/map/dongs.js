// 읍면동 데이터 (2차 뽑기용). DOM을 다루지 않는다.
// 파일이 커서(약 800KB) 처음 필요할 때 늦게 불러온다.
import { feature, merge } from 'topojson-client';

export const DONG_OBJECT = 'dongs';

// TopoJSON 속성 {code, r, n, g} → 뽑기, 표시용 항목
// 공식 동 이름의 가운뎃점(종로1·2·3·4가동)은 화면에서 쉼표로 보인다 (2026-12-14 사용자 결정)
export function toDongItem({ code, r, n, g }) {
  const name = n.replaceAll('\u00b7', ',');
  return { code, name, gu: g, regionCode: r, label: g ? `${g} ${name}` : name };
}

// 구 단위 항목: 같은 구의 동 경계를 합친 모양. 구 코드는 행정동 코드 앞 5자리 (시군구 코드)
// 광역시 2차 뽑기용 (2026-12-14 사용자 결정: 동이 너무 많아 광역시는 구까지만)
export function toGuItem(regionCode, guName, dongCode) {
  return { code: dongCode.slice(0, 5), name: guName, gu: '', regionCode, label: guName, level: 'gu' };
}

// 지역 코드별로 묶는다: code → [{ item, feature }]
export function buildDongIndex(topology) {
  const byRegion = new Map();
  const geomsByRegion = new Map(); // 구 합치기용 원본 geometry
  for (const g of topology.objects[DONG_OBJECT].geometries) {
    const r = g.properties.r;
    if (!geomsByRegion.has(r)) geomsByRegion.set(r, []);
    geomsByRegion.get(r).push(g);
  }
  for (const f of feature(topology, topology.objects[DONG_OBJECT]).features) {
    const item = toDongItem(f.properties);
    if (!byRegion.has(item.regionCode)) byRegion.set(item.regionCode, []);
    byRegion.get(item.regionCode).push({ item, feature: f });
  }

  // 구 목록은 처음 요청할 때 합쳐서 기억한다. 구가 없으면(세종 등) 빈 배열
  const guCache = new Map();
  function gusOf(regionCode) {
    if (guCache.has(regionCode)) return guCache.get(regionCode);
    const byGu = new Map();
    for (const g of geomsByRegion.get(regionCode) ?? []) {
      if (!g.properties.g) continue;
      if (!byGu.has(g.properties.g)) byGu.set(g.properties.g, []);
      byGu.get(g.properties.g).push(g);
    }
    const list = [...byGu].map(([name, geoms]) => {
      const item = toGuItem(regionCode, name, geoms[0].properties.code);
      const geometry = merge(topology, geoms);
      return { item, feature: { type: 'Feature', properties: { code: item.code }, geometry } };
    });
    guCache.set(regionCode, list);
    return list;
  }

  return {
    itemsOf: (regionCode) => (byRegion.get(regionCode) ?? []).map((d) => d.item),
    featuresOf: (regionCode) => (byRegion.get(regionCode) ?? []).map((d) => d.feature),
    guItemsOf: (regionCode) => gusOf(regionCode).map((d) => d.item),
    guFeaturesOf: (regionCode) => gusOf(regionCode).map((d) => d.feature),
  };
}

let cache = null;
export function loadDongs() {
  cache ??= import('../../data/dongs.topo.json').then((m) => buildDongIndex(m.default));
  return cache;
}
