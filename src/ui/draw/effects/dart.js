// 다트 연출: 조준경이 후보 지역 위를 흔들리며 돌다가 결과에 고정되고, 다트가 날아와 꽂힌다.
// 결과는 미리 정해져 있고(core/draw), 여기서는 보여 주기만 한다.
import { drawConfig } from '../../../config/drawConfig.js';

export const FLASH = 'is-flash';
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

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function div(className) {
  const el = document.createElement('div');
  el.className = className;
  return el;
}

// 위치는 transform이 아니라 translate 속성으로 둔다.
// transform에 두면 고정 효과(scale 애니메이션)가 이동 거리까지 키워서 조준경이 엉뚱한 곳으로 튄다 (2026-12-14 수정).
function moveTo(el, p, ms) {
  el.style.transition = `translate ${ms}ms ease-out`;
  el.style.translate = `${p.x}px ${p.y}px`;
}

const lerp = (a, b, t) => a + (b - a) * t;

// 조준 움직임 (requestAnimationFrame). 스프링으로 경유점을 따라가고, 떨림을 더한다.
function aim({ reticle, codes, point, setClass, targetPt, target, cfg, random }) {
  const pts = codes.map((code) => ({ code, p: point(code) })).filter((c) => c.p);
  const near = (pos) => [...pts].sort((a, b) => dist(a.p, pos) - dist(b.p, pos));
  // 범위 크기 (후보 위치들을 감싸는 상자의 대각선): 범위 전체를 훑을 때 기준 거리
  const xs = pts.map((c) => c.p.x);
  const ys = pts.map((c) => c.p.y);
  const span = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  return new Promise((resolve) => {
    const start = performance.now();
    let last = start;
    let pos = { ...pts[Math.floor(random() * pts.length)].p };
    let vel = { x: 0, y: 0 };
    let wp = pickNext(pos);
    let wpAt = start;
    let lit = null;
    reticle.style.transition = 'none';

    // 범위 전체에서 다음 경유점: 지금 위치에서 범위 크기의 일정 비율 이상 떨어진 후보 중 하나
    // (가까운 곳만 맴돌지 않고 범위 전체를 크게 훑는다. 이동은 스프링이라 순간 이동은 없다)
    function pickNext(from) {
      const far = pts.filter((c) => dist(c.p, from) >= span * cfg.aimHopMinDist);
      const pool = far.length ? far : pts;
      return { ...pool[Math.floor(random() * pool.length)].p };
    }

    function frame(now) {
      const t = Math.min(1, (now - start) / cfg.aimMs);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const approaching = t >= cfg.aimApproachAt;
      if (approaching) wp = targetPt;
      // 스프링: 처음엔 빠르게, 갈수록 느리게
      const k = lerp(cfg.aimStiffStart, cfg.aimStiffEnd, t);
      const c = 2 * Math.sqrt(k) * cfg.aimDamping; // 1보다 작으면 살짝 지나쳤다 돌아오며 곡선을 그린다
      vel.x += (k * (wp.x - pos.x) - c * vel.x) * dt;
      vel.y += (k * (wp.y - pos.y) - c * vel.y) * dt;
      pos.x += vel.x * dt;
      pos.y += vel.y * dt;
      // 경유점에 거의 닿았거나 너무 오래 걸리면 다음 경유점으로 (속도가 붙은 채로 방향이 바뀌어 곡선을 그린다)
      if (!approaching && (dist(pos, wp) < span * 0.08 || now - wpAt > cfg.aimHopMaxMs)) {
        wp = pickNext(pos);
        wpAt = now;
      }
      // 손떨림: 갈수록 작아진다
      const amp = lerp(cfg.tremorPx, cfg.tremorPx * 0.3, t);
      const ox = amp * (Math.sin(now / 83) + 0.6 * Math.sin(now / 37));
      const oy = amp * (Math.cos(now / 71) + 0.6 * Math.sin(now / 43));
      const shown = { x: pos.x + ox, y: pos.y + oy };
      reticle.style.translate = `${shown.x}px ${shown.y}px`;
      // 조준경 아래 후보 깜빡임
      const under = approaching && dist(shown, targetPt) < 14 ? target : near(shown)[0].code;
      if (under !== lit) {
        if (lit) setClass(lit, FLASH, false);
        setClass(under, FLASH, true);
        lit = under;
      }
      if (t < 1) requestAnimationFrame(frame);
      else {
        if (lit) setClass(lit, FLASH, false);
        resolve();
      }
    }
    requestAnimationFrame(frame);
  });
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * 1, 2단계: 조준하고 결과에 고정한다. 다트, 매직 연출이 함께 쓴다.
 * @returns {Promise<{ p: { x: number, y: number }, reticle: HTMLElement } | null>} 고정한 화면 좌표와 조준경. 좌표를 못 구하면 null
 */
export async function aimAndLock({ mapView, overlay, setClass, codes, target, sub = false, random = Math.random, cfg }) {
  const point = (code) => mapView.screenPointOf(code, { sub });

  await wait(cfg.settleMs); // 범위로 확대하는 애니메이션이 끝나기를 기다린다
  const reticle = div('fx-reticle');
  overlay.appendChild(reticle);

  // 1. 조준: 손으로 겨누듯 가까운 후보로 옮겨 다니며 떨리고, 점점 느려지다가 결과로 다가간다
  //    조준경 바로 아래(가장 가까운) 후보가 깜빡인다
  const targetPt = point(target);
  if (codes.length > 1 && targetPt) {
    await aim({ reticle, codes, point, setClass, targetPt, target, cfg, random });
  }

  // 2. 고정
  const p = point(target);
  if (!p) {
    reticle.remove();
    return null;
  }
  moveTo(reticle, p, cfg.lockMs);
  setClass(target, FLASH, true); // 조준이 끝나면 결과만 깜빡인 채로 고정
  await wait(cfg.lockMs);
  reticle.classList.add('is-locked');
  await wait(cfg.lockHoldMs);
  return { p, reticle };
}

/**
 * @param {{ mapView: object, overlay: HTMLElement, setClass: Function, codes: string[], target: string, sub?: boolean, random?: () => number }} args
 * @returns {Promise<void>} 다트가 꽂히고 나면 resolve
 */
export async function playDart({ mapView, overlay, setClass, codes, target, sub = false, random = Math.random }) {
  const cfg = drawConfig.dart;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const locked = await aimAndLock({ mapView, overlay, setClass, codes, target, sub, random, cfg });
  if (!locked) return;
  const { p, reticle } = locked;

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
