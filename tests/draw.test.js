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

describe('특별시와 광역시 범위', () => {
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

describe('안 간 곳 우선 (weighted)', async () => {
  const { weighted, preferUnseen, pushRecent } = await import('../src/core/draw/weighted.js');
  const RS = [{ code: 'a' }, { code: 'b' }, { code: 'c' }];
  it('무게에 비례해 고른다', () => {
    const w = (r) => ({ a: 1, b: 0, c: 3 })[r.code];
    expect(weighted.pick(RS, { weightOf: w, random: () => 0 }).code).toBe('a');
    expect(weighted.pick(RS, { weightOf: w, random: () => 0.3 }).code).toBe('c'); // 0.3*4=1.2 → a(1) 지나 c
    expect(weighted.pick(RS, { weightOf: w, random: () => 0.9999 }).code).toBe('c');
  });
  it('무게가 모두 0이면 균등', () => {
    expect(weighted.pick(RS, { weightOf: () => 0, random: () => 0.5 }).code).toBe('b');
  });
  it('다녀온 곳, 최근 뽑힌 곳은 무게가 줄어든다', () => {
    const w = preferUnseen({ visited: new Set(['a']), recent: ['b'], weights: { visited: 0.2, recent: 0.1 } });
    expect([w({ code: 'a' }), w({ code: 'b' }), w({ code: 'c' })]).toEqual([0.2, 0.1, 1]);
  });
  it('실제로 다녀온 곳이 훨씬 덜 나온다', () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ code: String(i) }));
    const w = preferUnseen({ visited: new Set(['0', '1', '2', '3', '4']), weights: { visited: 0.1, recent: 1 } });
    let seed = 1;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    let hitVisited = 0;
    for (let i = 0; i < 2000; i++) if (Number(weighted.pick(many, { weightOf: w, random: rand }).code) < 5) hitVisited++;
    expect(hitVisited / 2000).toBeLessThan(0.15); // 균등이면 0.5, 기대값 약 0.09
  });
  it('최근 목록은 중복 없이 최대 개수만', () => {
    let r = [];
    for (const c of ['a', 'b', 'a', 'c', 'd']) r = pushRecent(r, c, 3);
    expect(r).toEqual(['a', 'c', 'd']);
  });
});

describe('draw pool', () => {
  it('pool은 직전 결과를 빼기 전 범위 크기', () => {
    const r = draw(R, { method: 'uniform', scope: '41', lastCode: '41110' });
    expect(r.pool).toHaveLength(2);
    expect(r.candidates).toHaveLength(1);
  });
});

describe('안 간 곳만 뽑기 (excludeCodes)', () => {
  it('다녀온 곳은 후보에서 빠진다', () => {
    for (let i = 0; i < 50; i++) {
      const { region } = draw(R, { method: 'weighted', scope: '41', excludeCodes: ['41110'] });
      expect(region.code).toBe('41130');
    }
  });
  it('범위 안을 모두 다녀왔으면 결과 없음', () => {
    const { region, pool } = draw(R, { method: 'weighted', scope: '41', excludeCodes: ['41110', '41130'] });
    expect(region).toBeNull();
    expect(pool).toHaveLength(0);
  });
});
