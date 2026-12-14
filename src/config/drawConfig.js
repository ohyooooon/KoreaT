// 뽑기 설정. 수치는 여기에서만 바꾼다.
export const drawConfig = {
  // 기본 뽑기 전략 (core/draw/index.js의 strategies 키): 'weighted'(안 간 곳 우선) | 'uniform'(완전 랜덤)
  defaultMethod: 'weighted',
  // 안 간 곳 우선 무게 (1이 보통). 작을수록 덜 나온다.
  weights: {
    visited: 0.15, // 깃발 꽂은(다녀온) 곳
    recent: 0.1, // 최근에 뽑힌 곳
  },
  // 최근에 뽑힌 곳으로 기억할 개수 (시군 / 읍면동). 화면을 열어 둔 동안 기억하고, 로그인하면 서버 이력에서 채운다.
  recentSize: 12,
  // 로그인하면 서버 뽑기 이력에서 최근 목록을 채운다. 불러올 이력 개수 (시군, 읍면동 합쳐서)
  historyLimit: 80,
  subRecentSize: 8,
  // 범위 필터: 지역이 이 개수 미만인 범위는 목록에서 뺀다.
  // 1: 서울처럼 한 칸뿐인 광역시도 넣는다 (그 범위로 뽑으면 바로 읍면동 뽑기)
  minScopeSize: 1,
  // 범위 목록 순서 (도는 시도 코드, 광역시는 지역 코드, 북→남). 없는 코드는 뒤에 코드 순으로.
  scopeOrder: [
    '41', '51', '43', '44', '52', '12', '47', '48', '50',
    '11000', '28000', '30000', '36110', '27000', '12200', '31000', '26000',
  ],
  // '안 간 곳만' 스위치 처음 상태 (켜면 다녀온 곳은 후보에서 아예 뺀다. 끄면 안 간 곳 우선 무게만)
  onlyUnvisitedDefault: false,
  // 2차 뽑기를 구 단위로 할 지역 (지역 코드). 동이 너무 많은 광역시 (2026-12-14 사용자 결정: 우선 구까지만)
  // 세종은 구가 없어 읍면동 그대로. 나머지 시군도 읍면동.
  guDrawRegions: ['11000', '26000', '27000', '28000', '12200', '30000', '31000'],
  // 같은 결과가 연달아 나오지 않게 직전 결과를 제외할지
  avoidRepeat: true,
  // 연출: 후보 지역을 깜빡이며 훑는 시간 (ms)
  shuffleMs: 1400,
  // 연출: 첫 깜빡임 간격과 마지막 간격 (ms). 점점 느려진다.
  shuffleStartIntervalMs: 60,
  shuffleEndIntervalMs: 220,
  // 2차 뽑기(시 → 읍면동) 연출 시간 (ms)
  subShuffleMs: 1200,
  // 2차 뽑기 확대: 시군을 화면에 꽉 차게 (fill = 화면에서 차지할 비율)
  subFocus: { maxZoom: 30, fill: 0.94 },
  // 2차 뽑기 결과: 뽑힌 읍면동으로 한 번 더 확대 (주변이 조금 보이게)
  subResultFocus: { maxZoom: 90, fill: 0.45 },
  // 광역시 구 안에서 동 뽑기: 그 구를 화면에 꽉 차게 (서울 구는 작아서 많이 확대)
  guDongFocus: { maxZoom: 90, fill: 0.94 },
  // 연출 종류 (ui/draw/effects의 키): 'marker' | 'dart' | 'blink'
  // 2026-12-14 사용자 제안으로 다트 → 유성매직. 다트로 돌리려면 'dart'
  effect: 'marker',
  subEffect: 'marker',
  // 유성매직 던지기 (조준, 고정 수치는 아래 dart 것을 같이 씀)
  marker: {
    sizePx: 60, // 매직 그림 크기 (화면 px)
    flyMs: 560, // 날아오는 시간
    spinTurns: 1.5, // 날아오며 도는 바퀴 수
    inkMs: 240, // 잉크가 번지는 시간
    rollMs: 420, // 닿고 나서 튀었다가 쓰러지는 시간
    restDeg: 22, // 쓰러진 뒤 기울기 (도)
    holdMs: 500, // 떨어진 뒤 결과로 확대하기 전 멈춤
    fadeMs: 300,
  },
  // 다트 연출 (ms)
  dart: {
    sizePx: 44, // 다트 그림 크기 (화면 px)
    settleMs: 500, // 범위로 확대하는 애니메이션을 기다리는 시간
    aimMs: 1900, // 조준경이 후보 위를 도는 시간
    aimHopMinDist: 0.35, // 다음 경유점은 범위 크기의 이 비율 이상 떨어진 곳 (클수록 크게 훑음)
    aimHopMaxMs: 380, // 한 경유점을 향해 가는 최대 시간
    aimApproachAt: 0.68, // 이 비율이 지나면 결과로 다가간다
    aimStiffStart: 120, // 스프링 세기: 처음 (클수록 빠르게 따라감)
    aimStiffEnd: 30, // 스프링 세기: 끝
    aimDamping: 0.6, // 스프링 감쇠 (1이면 직선, 작을수록 크게 휘어 돈다)
    tremorPx: 2.5, // 손떨림 크기 (px)
    lockMs: 260, // 결과로 조준경이 옮겨 가는 시간
    lockHoldMs: 220, // 고정된 뒤 던지기 전 멈춤
    flyMs: 380,
    rippleMs: 550,
    wobbleMs: 380,
    holdMs: 450, // 꽂힌 뒤 결과로 확대하기 전 멈춤
    fadeMs: 300,
  },
};
