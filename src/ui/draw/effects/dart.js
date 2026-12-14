// 다트 연출: 조준경이 후보 지역 위를 흔들리며 돌다가 결과에 고정되고, 다트가 날아와 꽂힌다.
// 결과는 미리 정해져 있고(core/draw), 여기서는 보여 주기만 한다.
import { drawConfig } from '../../../config/drawConfig.js';

const FLASH = 'is-flash';
const DART_PX = drawConfig.dart.sizePx; // 화면에 그리는 다트 크기
const TIP = (6 * DART_PX) / 72; // 다트 그림에서 끝(촉)의 위치 (px, 72px 그림 기준 6)
// 고정 그림이라 innerHTML로 넣는다 (사용자 입력 없음)
const DART_SVG = `<svg viewBox="0 0 72 72" width="${DART_PX}" height="${DART_PX}" aria-hidden="true">
  <path d="M6 6 L17 12 L12 17 Z" fill="#4b5563"/>
  <path d="M12 12 L28 28" stroke="#9ca3af" stroke-width="3" stroke-linecap="round"/>
  <path d="M23.2 28.8 L28.8 23.2 L46.8 41.2 L41.2 46.8 Z" fill="#ff8a3d" stroke="#b45309" stroke-width="1"/>
  <path d="M44 44 L55 55" stroke="#374151" stroke-width="2.5" stroke-linecap="round"/>
  <path d="M52 52 L69 47 L60 60 Z M52 52 L47 69 L60 60 Z" fill="#2563eb" stroke="#1e3a8a" stroke-width="1"/>
</svg>`;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function div(className) {
  const el = document.createElement('div');
  el.className = className;
  return el;
}

function moveTo(el, p, ms) {
  el.style.transition = `transform ${ms}ms ease-out`;
  el.style.transform = `translate(${p.x}px, ${p.y}px)`;
}

/**
 * @param {{ mapView: object, overlay: HTMLElement, setClass: Function, codes: string[], target: string, sub?: boolean, random?: () => number }} args
 * @returns {Promise<void>} 다트가 꽂히고 나면 resolve
 */
export async function playDart({ mapView, overlay, setClass, codes, target, sub = false, random = Math.random }) {
  const cfg = drawConfig.dart;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const point = (code) => mapView.screenPointOf(code, { sub });

  await wait(cfg.settleMs); // 범위로 확대하는 애니메이션이 끝나기를 기다린다
  const reticle = div('fx-reticle');
  overlay.appendChild(reticle);

  // 1. 조준: 후보 위를 돌며 점점 느려진다
  let prev = null;
  if (codes.length > 1) {
    const start = performance.now();
    let elapsed = 0;
    while (elapsed < cfg.aimMs) {
      let next;
      do next = codes[Math.floor(random() * codes.length)];
      while (next === prev);
      if (prev) setClass(prev, FLASH, false);
      setClass(next, FLASH, true);
      const t = elapsed / cfg.aimMs;
      const interval = cfg.aimStartIntervalMs + (cfg.aimEndIntervalMs - cfg.aimStartIntervalMs) * t * t;
      const p = point(next);
      if (p) moveTo(reticle, p, prev ? interval * 0.85 : 0);
      prev = next;
      await wait(interval);
      elapsed = performance.now() - start;
    }
    if (prev) setClass(prev, FLASH, false);
  }

  // 2. 고정
  const p = point(target);
  if (!p) {
    reticle.remove();
    return;
  }
  moveTo(reticle, p, cfg.lockMs);
  setClass(target, FLASH, true);
  await wait(cfg.lockMs);
  reticle.classList.add('is-locked');
  await wait(cfg.lockHoldMs);

  // 3. 던지기: 화면 오른쪽 아래(엄지 쪽)에서 날아온다
  const dart = div('fx-dart');
  dart.innerHTML = DART_SVG;
  dart.style.left = `${p.x - TIP}px`;
  dart.style.top = `${p.y - TIP}px`;
  dart.style.transformOrigin = `${TIP}px ${TIP}px`;
  overlay.appendChild(dart);
  const dx = overlay.clientWidth - p.x + 40;
  const dy = overlay.clientHeight - p.y + 80;
  await dart.animate(
    [
      { transform: `translate(${dx}px, ${dy}px) scale(2.6) rotate(10deg)`, opacity: 0.6 },
      { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1 },
    ],
    { duration: cfg.flyMs, easing: 'cubic-bezier(0.45, 0, 0.9, 0.55)' },
  ).finished;
  setClass(target, FLASH, false);
  reticle.remove();

  // 4. 꽂힘: 파문 + 다트 떨림
  const ripple = div('fx-ripple');
  ripple.style.left = `${p.x}px`;
  ripple.style.top = `${p.y}px`;
  overlay.appendChild(ripple);
  ripple
    .animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.2)', opacity: 0.9 },
        { transform: 'translate(-50%, -50%) scale(2.4)', opacity: 0 },
      ],
      { duration: cfg.rippleMs, easing: 'ease-out' },
    )
    .finished.then(() => ripple.remove());
  await dart.animate(
    [{ transform: 'rotate(0deg)' }, { transform: 'rotate(-7deg)' }, { transform: 'rotate(5deg)' }, { transform: 'rotate(-2deg)' }, { transform: 'rotate(0deg)' }],
    { duration: cfg.wobbleMs, easing: 'ease-out' },
  ).finished;
  await wait(cfg.holdMs);

  // 결과 지역으로 확대할 때 다트가 엉뚱한 곳에 남지 않게 사라진다
  dart.animate([{ opacity: 1 }, { opacity: 0 }], { duration: cfg.fadeMs }).finished.then(() => dart.remove());
}
