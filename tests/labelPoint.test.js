import { describe, it, expect } from 'vitest';
import { labelPoint } from '../src/core/map/labelPoint.js';

const id = (p) => p;
// ㄷ자 (오른쪽이 열린 모양): 무게중심은 빈 곳에 찍힌다
const cShape = {
  type: 'Feature',
  geometry: { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 2], [2, 2], [2, 8], [10, 8], [10, 10], [0, 10], [0, 0]]] },
};

function inside([x, y], ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

describe('labelPoint', () => {
  it('오목한 도형에서도 도형 안의 점을 준다', () => {
    const p = labelPoint(cShape, id);
    expect(inside(p, cShape.geometry.coordinates[0])).toBe(true);
  });

  it('MultiPolygon은 가장 큰 폴리곤 안에 둔다', () => {
    const f = {
      type: 'Feature',
      geometry: {
        type: 'MultiPolygon',
        coordinates: [
          [[[100, 100], [101, 100], [101, 101], [100, 101], [100, 100]]],
          [[[0, 0], [20, 0], [20, 20], [0, 20], [0, 0]]],
        ],
      },
    };
    const [x, y] = labelPoint(f, id);
    expect(x).toBeCloseTo(10, 0);
    expect(y).toBeCloseTo(10, 0);
  });

  it('투영 함수를 거친 좌표로 계산한다', () => {
    const p = labelPoint(cShape, ([x, y]) => [x * 2, y * 3]);
    expect(inside([p[0] / 2, p[1] / 3], cShape.geometry.coordinates[0])).toBe(true);
  });

  it('도형이 없으면 null', () => {
    expect(labelPoint({ type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] } }, id)).toBeNull();
  });
});
