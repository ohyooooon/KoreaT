import { describe, it, expect } from 'vitest';
import { toDong, toRegion } from '../scripts/build-map-data.mjs';
import { toDongItem, buildDongIndex } from '../src/core/map/dongs.js';
import { listScopes } from '../src/core/draw/scope.js';
import { loadMapData } from '../src/core/map/mapData.js';
import topology from '../src/data/dongs.topo.json';

const dongOf = (p) => toDong(p, toRegion(p, 'all'));

describe('toDong (읍·면·동 속성)', () => {
  it('일반구가 있는 시는 구 이름을 g에 남긴다', () => {
    const d = dongOf({ adm_cd2: '4111156000', adm_nm: '경기도 수원시장안구 파장동', sgg: '41111', sggnm: '수원시장안구', sido: '41', sidonm: '경기도' });
    expect(d).toEqual({ code: '4111156000', r: '41110', n: '파장동', g: '장안구' });
  });
  it('광역시는 자치구·군 이름을 g에 남긴다', () => {
    expect(dongOf({ adm_cd2: '1111053000', adm_nm: '서울특별시 종로구 사직동', sgg: '11110', sggnm: '종로구', sido: '11', sidonm: '서울특별시' }))
      .toMatchObject({ r: '11000', g: '종로구', n: '사직동' });
  });
  it('구가 없는 시·세종은 g가 비어 있다', () => {
    expect(dongOf({ adm_cd2: '4167025000', adm_nm: '경기도 여주시 가남읍', sgg: '41670', sggnm: '여주시', sido: '41', sidonm: '경기도' }).g).toBe('');
    expect(dongOf({ adm_cd2: '3611031000', adm_nm: '세종특별자치시 세종시 장군면', sgg: '36110', sggnm: '세종시', sido: '36', sidonm: '세종특별자치시' }).g).toBe('');
  });
});

describe('dongs core', () => {
  it('표시 이름에 구를 붙인다', () => {
    expect(toDongItem({ code: '1', r: '41110', n: '파장동', g: '장안구' }).label).toBe('장안구 파장동');
    expect(toDongItem({ code: '2', r: '41670', n: '가남읍', g: '' }).label).toBe('가남읍');
  });
  it('실제 데이터: 활성 지역마다 읍·면·동이 있다', () => {
    const idx = buildDongIndex(topology);
    const { activeRegions } = loadMapData();
    const empty = activeRegions.filter((r) => idx.itemsOf(r.code).length === 0);
    expect(empty).toEqual([]);
    expect(idx.itemsOf('41110').every((d) => d.regionCode === '41110')).toBe(true);
    expect(idx.featuresOf('41110')).toHaveLength(idx.itemsOf('41110').length);
  });
  it('범위 목록은 시도 짧은 이름을 쓴다', () => {
    const { activeRegions } = loadMapData();
    expect(listScopes(activeRegions).find((s) => s.id === '51').label).toBe('강원');
  });
});
