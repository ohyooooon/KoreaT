// 라벨, 조준경 자리: 도형 안에서 경계와 가장 먼 점 (pole of inaccessibility).
// 무게중심(centroid)은 ㄷ자, 초승달처럼 오목한 지역에서 도형 밖에 찍혀 글자가 이웃 지역에 걸친다 (2026-12-14 사용자 제보: 장암면).
// DOM 없이 좌표만 다룬다. project는 [경도, 위도] → [x, y] (지도 투영). 화면 좌표에서 구해야 투영 왜곡 없이 정확하다.
import polylabel from 'polylabel';

function ringArea(ring) {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  return Math.abs(a) / 2;
}

/** Polygon, MultiPolygon → 투영한 폴리곤 목록 (각 폴리곤은 [바깥 고리, 구멍...]) */
function projectedPolygons(geometry, project) {
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.type === 'MultiPolygon' ? geometry.coordinates : [];
  return polys.map((rings) => rings.map((ring) => ring.map(project)));
}

/**
 * @param {object} feature GeoJSON Feature (Polygon, MultiPolygon)
 * @param {(lonLat: number[]) => number[]} project
 * @param {number} precisionRatio 정밀도: 도형 크기(가로세로 중 긴 쪽)에 대한 비율
 * @returns {number[]|null} [x, y]
 */
export function labelPoint(feature, project, precisionRatio = 0.01) {
  // 섬이 많은 지역도 본토에 오도록 가장 큰 폴리곤만 쓴다 (구멍은 뺀 넓이)
  let best = null;
  let bestArea = -1;
  for (const rings of projectedPolygons(feature.geometry, project)) {
    const a = ringArea(rings[0]) - rings.slice(1).reduce((s, r) => s + ringArea(r), 0);
    if (a > bestArea) [best, bestArea] = [rings, a];
  }
  if (!best) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of best[0]) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  const precision = Math.max(maxX - minX, maxY - minY) * precisionRatio || 1e-6;
  const p = polylabel(best, precision);
  return Number.isFinite(p[0]) ? [p[0], p[1]] : null;
}
