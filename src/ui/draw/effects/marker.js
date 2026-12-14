// 유성매직 연출 (2026-12-14 사용자 제안: 예전에 지도에 유성매직을 던져서 여행지를 정하던 놀이).
// 조준과 고정은 다트와 같고(aimAndLock), 매직이 빙글빙글 돌며 날아와 촉이 결과 지역에 닿으면 잉크 자국이 남고 매직이 옆으로 쓰러진다.
// 결과는 미리 정해져 있고(core/draw), 여기서는 보여 주기만 한다. 색은 검정, 흰색, 회색만 쓴다 (디자인 규칙: 빨강, 파랑 없음).
import { drawConfig } from '../../../config/drawConfig.js';
import { aimAndLock, FLASH, wait, div } from './dart.js';

const PX = drawConfig.marker.sizePx; // 화면에 그리는 매직 그림 크기
const TIP = (6 * PX) / 72; // 그림에서 촉 끝의 위치 (72px 그림 기준 6)
// 고정 그림이라 innerHTML로 넣는다 (사용자 입력 없음). 촉이 왼쪽 위, 몸통이 오른쪽 아래로 45도
const MARKER_SVG = `<svg viewBox="0 0 72 72" width="${PX}" height="${PX}" aria-hidden="true">
  <g transform="translate(6 6) rotate(45)">
    <path d="M0 0 L7.5 -2.8 L7.5 2.8 Z" fill="#111"/>
    <path d="M7.5 -3.6 L15 -6.6 L15 6.6 L7.5 3.6 Z" fill="#e7e5e0" stroke="#8b8b8b" stroke-width="0.8"/>
    <rect x="15" y="-7" width="42" height="14" rx="2" fill="#23262b"/>
    <rect x="23" y="-7" width="24" height="14" fill="#f4f2ec"/>
    <rect x="26.5" y="-1.6" width="17" height="3.2" rx="1" fill="#23262b"/>
    <rect x="15" y="-7" width="42" height="3" fill="#fff" opacity="0.12"/>
    <rect x="57" y="-8" width="23" height="16" rx="3" fill="#111"/>
    <rect x="60" y="-10.5" width="16" height="3.2" rx="1.6" fill="#111"/>
  </g>
</svg>`;
// 잉크 자국: 가운데 번진 점과 튄 방울
const INK_SVG = `<svg viewBox="-12 -12 24 24" width="24" height="24" aria-hidden="true">
  <path d="M-4.6 -2.8 C-3.6 -5.4 0.8 -5.6 3.2 -4.2 C5.6 -2.8 5.4 0.4 4.4 2.6 C3.2 5 -0.4 5.4 -2.8 4.2 C-5.2 3 -5.8 -0.4 -4.6 -2.8 Z" fill="#141414"/>
  <circle cx="7.6" cy="-5.4" r="1.3" fill="#141414"/>
  <circle cx="-7.4" cy="4.6" r="1" fill="#141414"/>
  <circle cx="6.2" cy="6.4" r="0.8" fill="#141414"/>
</svg>`;

/**
 * @param {{ mapView: object, overlay: HTMLElement, setClass: Function, codes: string[], target: string, sub?: boolean, random?: () => number }} args
 * @returns {Promise<void>} 매직이 떨어지고 나면 resolve
 */
export async function playMarker({ mapView, overlay, setClass, codes, target, sub = false, random = Math.random }) {
  // 조준 수치는 다트와 같이 쓰고, 던지기 수치만 매직 것
  const cfg = { ...drawConfig.dart, ...drawConfig.marker };
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const locked = await aimAndLock({ mapView, overlay, setClass, codes, target, sub, random, cfg });
  if (!locked) return;
  const { p, reticle } = locked;

  // 3. 던지기: 화면 오른쪽 아래(엄지 쪽)에서 끝과 끝이 뒤집히며 빙글빙글 날아온다 (촉 끝을 축으로 돈다)
  const marker = div('fx-marker');
  marker.innerHTML = MARKER_SVG;
  marker.style.left = `${p.x - TIP}px`;
  marker.style.top = `${p.y - TIP}px`;
  marker.style.transformOrigin = `${TIP}px ${TIP}px`;
  overlay.appendChild(marker);
  const dx = overlay.clientWidth - p.x + 60;
  const dy = overlay.clientHeight - p.y + 90;
  const spin = -360 * cfg.spinTurns;
  await marker.animate(
    [
      { transform: `translate(${dx}px, ${dy}px) scale(2.4) rotate(${spin}deg)`, opacity: 0.7 },
      { transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 30}px) scale(1.6) rotate(${spin * 0.3}deg)`, opacity: 1, offset: 0.6 },
      { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1 },
    ],
    { duration: cfg.flyMs, easing: 'cubic-bezier(0.3, 0, 0.75, 0.6)' },
  ).finished;
  setClass(target, FLASH, false);
  reticle.remove();

  // 4. 닿음: 촉 자리에 잉크가 번지고, 매직은 툭 튀었다가 옆으로 쓰러진다
  const ink = div('fx-ink');
  ink.innerHTML = INK_SVG;
  ink.style.left = `${p.x}px`;
  ink.style.top = `${p.y}px`;
  overlay.insertBefore(ink, marker); // 매직 아래에
  ink.animate(
    [
      { transform: 'translate(-50%, -50%) scale(0.2)', opacity: 0.4 },
      { transform: 'translate(-50%, -50%) scale(1.15)', opacity: 0.95, offset: 0.7 },
      { transform: 'translate(-50%, -50%) scale(1)', opacity: 0.9 },
    ],
    { duration: cfg.inkMs, easing: 'ease-out', fill: 'forwards' },
  );
  await marker.animate(
    [
      { transform: 'translate(0, 0) rotate(0deg)' },
      { transform: 'translate(2px, -5px) rotate(-8deg)', offset: 0.35 },
      { transform: `translate(3px, 1px) rotate(${cfg.restDeg + 6}deg)`, offset: 0.75 },
      { transform: `translate(3px, 0) rotate(${cfg.restDeg}deg)` },
    ],
    { duration: cfg.rollMs, easing: 'ease-out', fill: 'forwards' },
  ).finished;
  await wait(cfg.holdMs);

  // 결과 지역으로 확대할 때 매직과 잉크가 엉뚱한 곳에 남지 않게 사라진다
  for (const el of [marker, ink]) {
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: cfg.fadeMs, fill: 'forwards' }).finished.then(() => el.remove());
  }
}
