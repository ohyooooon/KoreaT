// 광역시 구 경계 (확대했을 때 구별로 색을 나눠 보여 준다). DOM을 다루지 않는다.
// 데이터: korea.topo.json의 'gus' 객체 {code(구 코드 5자리), r(광역시 지역 코드), g(구 이름)}
import { feature, neighbors } from 'topojson-client';

export const GU_OBJECT = 'gus';

// 맞닿은 구끼리 다른 번호가 되도록 0..count-1 번호를 매긴다 (많이 맞닿은 구부터 작은 번호)
export function guTints(geometries, count) {
  const adj = neighbors(geometries);
  const order = geometries.map((_, i) => i).sort((a, b) => adj[b].length - adj[a].length);
  const tint = new Array(geometries.length).fill(-1);
  for (const i of order) {
    const used = new Set(adj[i].map((j) => tint[j]));
    let t = 0;
    while (used.has(t) && t < count - 1) t++;
    tint[i] = t;
  }
  return tint;
}

/** @returns {{ code: string, regionCode: string, name: string, feature: object, tint: number }[]} */
export function loadGus(topology, tintCount) {
  const object = topology.objects[GU_OBJECT];
  if (!object) return [];
  const tints = guTints(object.geometries, tintCount);
  return feature(topology, object).features.map((f, i) => ({
    code: f.properties.code,
    regionCode: f.properties.r,
    name: f.properties.g,
    feature: f,
    tint: tints[i],
  }));
}
