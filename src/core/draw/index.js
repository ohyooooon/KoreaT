// 뽑기 진입점. 전략은 pick(regions, options) → region 인터페이스를 따른다.
// 새 방식(가중치 등)은 전략 모듈을 만들어 strategies에 등록한다.
import { uniform } from './uniform.js';
import { filterCandidates } from './scope.js';

export const strategies = { [uniform.id]: uniform };

export function getStrategy(method) {
  const s = strategies[method];
  if (!s) throw new Error(`알 수 없는 뽑기 방식: ${method}`);
  return s;
}

/**
 * 범위를 적용해 하나를 뽑는다.
 * 직전 결과(lastCode)는 후보가 2개 이상일 때만 뺀다.
 * @returns {{ region: object|null, candidates: object[] }}
 */
export function draw(regions, { method, scope, excludeCodes = [], lastCode = null, avoidRepeat = true, random } = {}) {
  let candidates = filterCandidates(regions, { scope, excludeCodes });
  if (avoidRepeat && lastCode && candidates.length > 1) {
    candidates = candidates.filter((r) => r.code !== lastCode);
  }
  const region = getStrategy(method).pick(candidates, { random });
  return { region, candidates };
}
