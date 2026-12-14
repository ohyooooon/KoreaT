// 가중치 랜덤 전략: 후보마다 무게를 매겨 무게에 비례한 확률로 고른다.
// 인터페이스: pick(regions, options) → region | null
// options.weightOf(region) → 0 이상 숫자. 없으면 모두 1 (균등).
export const weighted = {
  id: 'weighted',
  label: '안 간 곳 우선',
  pick(regions, { random = Math.random, weightOf = () => 1 } = {}) {
    if (!regions.length) return null;
    const ws = regions.map((r) => Math.max(0, weightOf(r)));
    const total = ws.reduce((a, b) => a + b, 0);
    if (total <= 0) return regions[Math.min(regions.length - 1, Math.floor(random() * regions.length))];
    let x = random() * total;
    for (let i = 0; i < regions.length; i++) {
      x -= ws[i];
      if (x < 0) return regions[i];
    }
    return regions[regions.length - 1];
  },
};

// 안 간 곳, 최근에 안 뽑힌 곳을 우선하는 무게 함수
// visited: 다녀온 코드 Set, recent: 최근 뽑힌 코드 배열 (최신이 뒤)
// weights: { visited, recent } — 다녀온 곳, 최근 뽑힌 곳에 곱하는 배수 (0~1)
export function preferUnseen({ visited = new Set(), recent = [], weights }) {
  const recentSet = new Set(recent);
  return (r) => (visited.has(r.code) ? weights.visited : 1) * (recentSet.has(r.code) ? weights.recent : 1);
}

// 최근 뽑힌 코드 목록에 추가 (최대 size개, 오래된 것부터 버림)
export function pushRecent(recent, code, size) {
  const next = recent.filter((c) => c !== code);
  next.push(code);
  return next.slice(-size);
}

// 서버 뽑기 이력(최신이 앞)으로 최근 목록을 만든다 (로그인 후 다른 기기에서 뽑은 것도 중복 줄이기에 반영)
// 시군은 시군 뽑기 결과만, 읍면동은 시군별로 모은다. 결과 배열은 pushRecent와 같이 최신이 뒤.
export function recentFromHistory(history, { size, subSize }) {
  const recent = [];
  const subRecent = new Map();
  for (const { regionCode, dongCode } of [...history].reverse()) {
    if (dongCode) {
      subRecent.set(regionCode, pushRecent(subRecent.get(regionCode) ?? [], dongCode, subSize));
    } else {
      recent.splice(0, recent.length, ...pushRecent(recent, regionCode, size));
    }
  }
  return { recent, subRecent };
}
