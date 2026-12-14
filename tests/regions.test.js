import { describe, it, expect } from 'vitest';
import { indexRegions, toFeatures, checkConsistency, filterActive } from '../src/core/map/regions.js';
import { toRegion } from '../scripts/build-map-data.mjs';
import { loadMapData } from '../src/core/map/mapData.js';

describe('toRegion (일반구 병합)', () => {
  it('일반구는 시 하나로 합친다', () => {
    const r = toRegion({ sgg: '41113', sggnm: '수원시권선구', sido: '41', sidonm: '경기도' });
    expect(r).toMatchObject({ code: '41110', name: '수원시', type: '시', label: '수원시' });
  });
  it('군은 그대로 둔다', () => {
    const r = toRegion({ sgg: '51830', sggnm: '양양군', sido: '51', sidonm: '강원특별자치도' });
    expect(r).toMatchObject({ code: '51830', type: '군' });
  });
  const gwangjuDong = { sgg: '12210', sggnm: '동구', sido: '12', sidonm: '전남광주통합특별시' };
  it('gu 모드: 자치구 라벨에 도시 이름을 붙인다', () => {
    expect(toRegion(gwangjuDong, 'gu').label).toBe('광주 동구');
  });
  it('all 모드: 자치구와 광역시 군은 도시 하나로, 옛 전남 군은 그대로', () => {
    expect(toRegion(gwangjuDong, 'all')).toMatchObject({ code: '12200', label: '광주', type: '시' });
    expect(toRegion({ sgg: '28710', sggnm: '강화군', sido: '28', sidonm: '인천광역시' }, 'all').code).toBe('28000');
    expect(toRegion({ sgg: '12710', sggnm: '담양군', sido: '12', sidonm: '전남광주통합특별시' }, 'all').code).toBe('12710');
  });
});

describe('regions core', () => {
  const topo = {
    type: 'Topology',
    arcs: [[[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]],
    objects: { regions: { type: 'GeometryCollection', geometries: [{ type: 'Polygon', arcs: [[0]], properties: { code: '11110' } }] } },
  };
  it('TopoJSON을 Feature로 바꾸고 코드를 유지한다', () => {
    const fs = toFeatures(topo);
    expect(fs).toHaveLength(1);
    expect(fs[0].properties.code).toBe('11110');
  });
  it('없는 객체 이름이면 오류', () => {
    expect(() => toFeatures(topo, 'nope')).toThrow();
  });
  it('불일치 코드를 찾는다', () => {
    const idx = indexRegions([{ code: '11110' }, { code: '99999' }]);
    expect(checkConsistency(toFeatures(topo), idx)).toEqual({ missingInList: [], missingInMap: ['99999'] });
  });
});

describe('filterActive', () => {
  it('활성 유형만 남긴다', () => {
    const rs = [{ code: '1', type: '시' }, { code: '2', type: '군' }];
    expect(filterActive(rs, ['시']).map((r) => r.code)).toEqual(['1']);
  });
});

describe('실제 지도 데이터', () => {
  it('시군 활성: 160개 (울릉군 제외, 2026-12-14)', () => {
    const { activeRegions } = loadMapData();
    expect(activeRegions).toHaveLength(160);
    expect(activeRegions.filter((r) => r.type === '시')).toHaveLength(85);
  });
  it('경계와 지역 목록 코드가 모두 일치하고 중복이 없다', () => {
    const { features, regionIndex, regions } = loadMapData();
    expect(regionIndex.size).toBe(regions.length);
    expect(features.length).toBe(regions.length);
    expect(checkConsistency(features, regionIndex)).toEqual({ missingInList: [], missingInMap: [] });
  });
});

describe('sidoOutlines', () => {
  it('실제 데이터: 범위(도 9개 + 광역시 8개)마다 외곽선 하나', async () => {
    const { outlines } = loadMapData();
    expect(outlines.size).toBe(17);
    expect(outlines.has('11000')).toBe(true);
    expect(outlines.get('51').geometry.type).toBe('MultiPolygon');
    expect(outlines.get('51').geometry.coordinates.length).toBeGreaterThan(0);
  });
});

describe('전남과 광주 분리 표시', () => {
  it('전남 시군은 전라남도, 광주는 광주광역시', () => {
    const { regionIndex } = loadMapData();
    expect(regionIndex.get('12110')).toMatchObject({ sidoName: '전라남도', sidoShort: '전남' });
    expect(regionIndex.get('12200')).toMatchObject({ sidoName: '광주광역시', sidoShort: '광주', label: '광주' });
  });
});
