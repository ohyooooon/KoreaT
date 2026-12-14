// 지도 표시 설정. 수치는 여기에서만 바꾼다.
export const mapConfig = {
  // SVG 좌표계 크기 (viewBox). 실제 표시 크기는 CSS가 정한다.
  width: 600,
  height: 800,
  // 지도 가장자리 여백 (viewBox 단위)
  padding: 12,
  // 확대 범위 (핀치·휠)
  minZoom: 1,
  maxZoom: 12,
  // 지역을 탭했을 때 그 지역으로 확대하는 배율 상한
  focusMaxZoom: 6,
  // 확대·이동 애니메이션 시간 (ms)
  transitionMs: 450,
  // 이 거리(px) 이상 움직이면 탭이 아니라 드래그로 본다
  tapTolerancePx: 6,
};
