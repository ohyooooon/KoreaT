// 뽑기 범위 필터. DOM을 다루지 않는다. 시도 목록은 지역 데이터에서 만든다.
export const SCOPE_ALL = 'all';

// 범위 선택지: 전국 + 지역이 minSize개 이상인 시도 (order 순, 없으면 코드 순)
export function listScopes(regions, { minSize = 1, order = [] } = {}) {
  const bySido = new Map();
  for (const r of regions) {
    const s = bySido.get(r.sido) ?? { id: r.sido, label: r.sidoShort ?? r.sidoName, count: 0 };
    s.count += 1;
    bySido.set(r.sido, s);
  }
  const sidos = [...bySido.values()]
    .filter((s) => s.count >= minSize)
    .sort((a, b) => {
      const ia = order.indexOf(a.id);
      const ib = order.indexOf(b.id);
      if (ia !== ib) return (ia === -1 ? Infinity : ia) - (ib === -1 ? Infinity : ib);
      return a.id.localeCompare(b.id);
    });
  return [{ id: SCOPE_ALL, label: '전국', count: regions.length }, ...sidos];
}

// 범위와 제외 코드로 후보를 거른다
export function filterCandidates(regions, { scope = SCOPE_ALL, excludeCodes = [] } = {}) {
  const exclude = new Set(excludeCodes);
  return regions.filter(
    (r) => (scope === SCOPE_ALL || r.sido === scope) && !exclude.has(r.code),
  );
}
