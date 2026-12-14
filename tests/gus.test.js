import { describe, it, expect } from 'vitest';
import { neighbors } from 'topojson-client';
import topology from '../src/data/korea.topo.json';
import dongTopology from '../src/data/dongs.topo.json';
import { loadGus, guTints } from '../src/core/map/gus.js';
import { buildDongIndex } from '../src/core/map/dongs.js';
import { mapConfig } from '../src/config/mapConfig.js';
import { drawConfig } from '../src/config/drawConfig.js';

describe('광역시 구 경계', () => {
  const gus = loadGus(topology, mapConfig.guTints.length);
  it('구 뽑기 지역마다 구가 있다 (서울 25)', () => {
    for (const code of drawConfig.guDrawRegions) expect(gus.some((g) => g.regionCode === code)).toBe(true);
    expect(gus.filter((g) => g.regionCode === '11000')).toHaveLength(25);
  });
  it('맞닿은 구는 색 번호가 다르다', () => {
    const geoms = topology.objects.gus.geometries;
    const tints = guTints(geoms, mapConfig.guTints.length);
    const adj = neighbors(geoms);
    adj.forEach((ns, i) => ns.forEach((j) => expect(tints[i]).not.toBe(tints[j])));
  });
});

describe('2차 뽑기 구 항목', () => {
  const index = buildDongIndex(dongTopology);
  it('구 코드는 그 구 동 코드의 앞 5자리, 동은 모두 어느 구에 속한다', () => {
    const gus = index.guItemsOf('11000');
    expect(gus).toHaveLength(25);
    const dongs = index.itemsOf('11000');
    for (const d of dongs) expect(gus.some((g) => d.code.startsWith(g.code))).toBe(true);
    expect(gus.every((g) => g.level === 'gu' && /^\d{5}$/.test(g.code))).toBe(true);
  });
  it('구가 없는 세종은 빈 목록', () => {
    expect(index.guItemsOf('36110')).toEqual([]);
  });
});
