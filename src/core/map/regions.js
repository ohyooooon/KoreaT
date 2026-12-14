// 지역 데이터 조회. DOM을 다루지 않는다.
// 지역은 이름이 아니라 행정구역 코드(시군구 5자리)로 식별한다.
import { feature, merge } from 'topojson-client';

export const TOPO_OBJECT = 'regions';

// 지역 목록 → code로 찾는 Map
export function indexRegions(regions) {
  return new Map(regions.map((r) => [r.code, r]));
}

// TopoJSON → GeoJSON Feature 배열 (properties.code 유지)
export function toFeatures(topology, objectName = TOPO_OBJECT) {
  const object = topology.objects[objectName];
  if (!object) throw new Error(`TopoJSON에 '${objectName}' 객체가 없습니다`);
  return feature(topology, object).features;
}

// 경계와 지역 목록이 서로 맞는지 검사. 빠진 코드를 돌려준다.
export function checkConsistency(features, regionIndex) {
  const featureCodes = new Set(features.map((f) => f.properties.code));
  return {
    missingInList: [...featureCodes].filter((c) => !regionIndex.has(c)),
    missingInMap: [...regionIndex.keys()].filter((c) => !featureCodes.has(c)),
  };
}

// 활성 유형에 속한 지역만 (탭, 뽑기 대상)
export function filterActive(regions, activeTypes) {
  const set = new Set(activeTypes);
  return regions.filter((r) => set.has(r.type));
}

// 뽑기 범위 키: 특별시와 광역시(세종 포함)는 도시마다 따로 (지역 코드 5자리), 나머지는 시도 코드 2자리
// (2026-12-14 사용자 결정: 서울, 인천, 대전… 각각 하나의 범위)
export function scopeKeyOf(region) {
  return region.metro ? region.code : region.sido;
}

// 범위별 외곽선: 같은 범위에 속한 지역 경계를 하나로 합친다 (범위 테두리용)
// 도 외곽선에서는 광역시가 빠져 구멍으로 남는다.
// → Map(범위 키 → GeoJSON Feature)
export function sidoOutlines(topology, regionIndex, objectName = TOPO_OBJECT) {
  const byKey = new Map();
  for (const g of topology.objects[objectName].geometries) {
    const region = regionIndex.get(g.properties.code);
    if (!region) continue;
    const key = scopeKeyOf(region);
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(g);
  }
  const out = new Map();
  for (const [key, geoms] of byKey) {
    out.set(key, { type: 'Feature', properties: { scope: key }, geometry: merge(topology, geoms) });
  }
  return out;
}
