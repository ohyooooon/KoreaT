// 뽑기 설정. 수치는 여기에서만 바꾼다.
export const drawConfig = {
  // 기본 뽑기 전략 (core/draw/index.js의 strategies 키)
  defaultMethod: 'uniform',
  // 범위 필터: 지역이 이 개수 미만인 시도는 목록에서 뺀다 (서울처럼 1칸이면 뽑기 의미가 없음)
  minScopeSize: 2,
  // 같은 결과가 연달아 나오지 않게 직전 결과를 제외할지
  avoidRepeat: true,
  // 연출: 후보 지역을 깜빡이며 훑는 시간 (ms)
  shuffleMs: 1400,
  // 연출: 첫 깜빡임 간격과 마지막 간격 (ms). 점점 느려진다.
  shuffleStartIntervalMs: 60,
  shuffleEndIntervalMs: 220,
  // 2차 뽑기(시 → 읍·면·동) 연출 시간 (ms)
  subShuffleMs: 1200,
};
