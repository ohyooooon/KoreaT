import { describe, it, expect } from 'vitest';
import { uniform } from '../src/core/draw/uniform.js';
import { listScopes, filterCandidates, SCOPE_ALL } from '../src/core/draw/scope.js';
import { draw, getStrategy } from '../src/core/draw/index.js';
import { drawConfig } from '../src/config/drawConfig.js';
import { loadMapData } from '../src/core/map/mapData.js';

const R = [
  { code: '11000', sido: '11', sidoName: '서울특별시' },
  { code: '41110', sido: '41', sidoName: '경기도' },
  { code: '41130', sido: '41', sidoName: '경기도' },
  { code: '44130', sido: '44', sidoName: '충청남도' },
];

describe('uniform 전략', () => {
  it('random 값에 따라 고른다 (경계값 포함)', () => {
    expect(uniform.pick(R, { random: () => 0 })).toBe(R[0]);
    expect(uniform.pick(R, { random: () => 0.5 })).toBe(R[2]);
    expect(uniform.pick(R, { random: () => 0.9999999 })).toBe(R[3]);
    expect(uniform.pick(R, { random: () => 1 })).toBe(R[3]);
  });
  it('후보가 없으면 null', () => {
    expect(uniform.pick([])).toBeNull();
  });
});

describe('범위 필터', () => {
  it('전국 + 시도 목록, minSize 미만 시도는 뺀다', () => {
    const s = listScopes(R, { minSize: 2 });
    expect(s.map((x) => x.id)).toEqual([SCOPE_ALL, '41']);
    expect(s[1].group).toBe('province');
    expect(s[0].count).toBe(4);
    expect(s[1]).toMatchObject({ label: '경기도', count: 2 });
  });
  it('시도와 제외 코드로 거른다', () => {
    expect(filterCandidates(R, { scope: '41' }).map((r) => r.code)).toEqual(['41110', '41130']);
    expect(filterCandidates(R, { excludeCodes: ['11000', '41110'] })).toHaveLength(2);
    expect(filterCandidates(R)).toHaveLength(4);
  });
});

describe('draw', () => {
  it('직전 결과는 후보가 2개 이상일 때 뺀다', () => {
    for (let i = 0; i < 20; i++) {
      const { region } = draw(R, { method: 'uniform', scope: '41', lastCode: '41110' });
      expect(region.code).toBe('41130');
    }
  });
  it('후보가 1개면 직전 결과라도 뽑는다', () => {
    const { region } = draw(R, { method: 'uniform', scope: '44', lastCode: '44130' });
    expect(region.code).toBe('44130');
  });
  it('후보가 없으면 null', () => {
    expect(draw(R, { method: 'uniform', scope: '99' }).region).toBeNull();
  });
  it('모르는 방식이면 오류', () => {
    expect(() => getStrategy('nope')).toThrow();
  });
  it('실제 데이터: 기본 방식으로 활성 지역 안에서만 뽑는다', () => {
    const { activeRegions } = loadMapData();
    const codes = new Set(activeRegions.map((r) => r.code));
    for (let i = 0; i < 50; i++) {
      const { region } = draw(activeRegions, { method: drawConfig.defaultMethod });
      expect(codes.has(region.code)).toBe(true);
    }
  });
});

describe('범위 순서', () => {
  it('order에 적힌 순서, 없는 시도는 뒤에 코드 순', () => {
    const rs = [
      { code: 'a', sido: '12', sidoName: 'A' }, { code: 'b', sido: '41', sidoName: 'B' },
      { code: 'c', sido: '50', sidoName: 'C' }, { code: 'd', sido: '30', sidoName: 'D' },
    ];
    expect(listScopes(rs, { order: ['41', '12'] }).map((s) => s.id)).toEqual([SCOPE_ALL, '41', '12', '30', '50']);
  });
});

describe('특별·광역시 범위', () => {
  it('실제 데이터: 광역시는 하나씩 따로, 도 범위에서는 빠진다', () => {
    const { activeRegions } = loadMapData();
    const scopes = listScopes(activeRegions, { minSize: drawConfig.minScopeSize, order: drawConfig.scopeOrder });
    const metros = scopes.filter((s) => s.group === 'metro');
    expect(metros.map((s) => s.label)).toEqual(['서울', '인천', '대전', '세종', '대구', '광주', '울산', '부산']);
    expect(metros.every((s) => s.count === 1)).toBe(true);
    expect(filterCandidates(activeRegions, { scope: '12' }).map((r) => r.label)).not.toContain('광주');
    expect(filterCandidates(activeRegions, { scope: '12200' }).map((r) => r.label)).toEqual(['광주']);
  });
});
