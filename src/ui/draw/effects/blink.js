// 뽑기 연출: 후보 지역을 깜빡이며 훑다가 결과에서 멈춘다.
// 결과는 미리 정해져 있고(core/draw), 여기서는 보여 주기만 한다.
import { drawConfig } from '../../../config/drawConfig.js';

const FLASH = 'is-flash';

/**
 * @param {(code: string, className: string, on: boolean) => void} setClass 시는 mapView.setRegionClass, 읍·면·동은 mapView.setSubClass
 * @param {string[]} codes 깜빡일 후보 코드
 * @param {{ durationMs?: number, random?: () => number }} [opts]
 * @returns {Promise<void>} 연출이 끝나면 resolve
 */
export function playShuffle(setClass, codes, { durationMs = drawConfig.shuffleMs, random = Math.random } = {}) {
  const shuffleMs = durationMs;
  const { shuffleStartIntervalMs: a, shuffleEndIntervalMs: b } = drawConfig;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reduced || codes.length < 2 || shuffleMs <= 0) return Promise.resolve();

  return new Promise((resolve) => {
    const start = performance.now();
    let prev = null;
    const step = () => {
      if (prev) setClass(prev, FLASH, false);
      const elapsed = performance.now() - start;
      if (elapsed >= shuffleMs) {
        resolve();
        return;
      }
      let next;
      do next = codes[Math.floor(random() * codes.length)];
      while (next === prev);
      setClass(next, FLASH, true);
      prev = next;
      const t = elapsed / shuffleMs;
      setTimeout(step, a + (b - a) * t * t);
    };
    step();
  });
}
