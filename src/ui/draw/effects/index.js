// 뽑기 연출 모음. 모두 play(args) → Promise 형태이고, 선택 로직(core/draw)과는 무관하다.
// args: { mapView, overlay, setClass, codes(후보), target(결과 코드), sub(읍면동이면 true), durationMs }
import { playShuffle } from './blink.js';
import { playDart } from './dart.js';
import { playMarker } from './marker.js';

export const effects = {
  blink: ({ setClass, codes, durationMs }) => playShuffle(setClass, codes, { durationMs }),
  dart: playDart,
  // 유성매직 던지기 (2026-12-14 사용자 제안)
  marker: playMarker,
};

export function getEffect(name) {
  const e = effects[name];
  if (!e) throw new Error(`알 수 없는 연출: ${name}`);
  return e;
}
