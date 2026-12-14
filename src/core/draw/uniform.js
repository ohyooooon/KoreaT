// 균등 랜덤 전략: 후보 중 하나를 같은 확률로 고른다.
// 인터페이스: pick(regions, options) → region | null
export const uniform = {
  id: 'uniform',
  label: '완전 랜덤',
  /**
   * @param {object[]} regions 후보 지역
   * @param {{ random?: () => number }} [options] random은 테스트용으로 주입
   */
  pick(regions, { random = Math.random } = {}) {
    if (!regions.length) return null;
    const i = Math.min(regions.length - 1, Math.floor(random() * regions.length));
    return regions[i];
  },
};
