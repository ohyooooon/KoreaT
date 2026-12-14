// 뽑기 바: 범위 선택 + 뽑기 버튼. 선택 로직은 core/draw, 연출은 effects/.
import { drawConfig } from '../../config/drawConfig.js';
import { draw } from '../../core/draw/index.js';
import { preferUnseen, pushRecent } from '../../core/draw/weighted.js';
import { listScopes, SCOPE_ALL, SCOPE_GROUPS } from '../../core/draw/scope.js';
import { loadSetting, saveSetting } from '../../core/storage/local.js';
import { loadDongs } from '../../core/map/dongs.js';
import { getEffect } from './effects/index.js';
import { createScopePicker } from './scopePicker.js';

const SCOPE_KEY = 'drawScope';
const ONLY_UNVISITED_KEY = 'drawOnlyUnvisited';

/**
 * @param {HTMLElement} container #draw-bar
 * @param {{ regions: object[], mapView: object, overlay: HTMLElement, getVisited?: () => Set<string>, onResult: (region) => void, onSubResult?: (region, dong) => void, onDraw?: (draw) => void, onEmpty?: (scopeLabel) => void }} opts
 *   overlay: 연출(다트 등)을 그릴 지도 위 레이어
 *   getVisited: 다녀온 지역 코드 (안 간 곳 우선 뽑기용)
 *   onEmpty: '안 간 곳만'인데 범위 안이 모두 다녀온 곳일 때
 *   onDraw: 뽑기 하나가 끝날 때마다 { regionCode, dongCode, method, scope } (이력 저장용)
 */
export function createDrawBar(container, { regions, mapView, overlay, getVisited = () => new Set(), onResult, onSubResult = () => {}, onDraw = () => {}, onEmpty = () => {} }) {
  const button = container.querySelector('[data-role="draw"]');
  const buttonText = container.querySelector('[data-role="draw-text"]');
  const onlyUnvisited = container.querySelector('[data-role="only-unvisited"]');
  // 안 간 곳만 뽑기 (UI 설정이라 localStorage에 기억)
  onlyUnvisited.checked = loadSetting(ONLY_UNVISITED_KEY, drawConfig.onlyUnvisitedDefault);
  onlyUnvisited.addEventListener('change', () => saveSetting(ONLY_UNVISITED_KEY, onlyUnvisited.checked));

  const scopes = listScopes(regions, { minSize: drawConfig.minScopeSize, order: drawConfig.scopeOrder });
  // 전체 / 도 / 광역시 묶음별로 시트에서 고른다 (scopePicker.js)
  const saved = loadSetting(SCOPE_KEY, SCOPE_ALL);
  // 고른 도를 지도에 테두리로 보여 준다
  const showScope = () => mapView.setScopeOutline(picker.value === SCOPE_ALL ? null : picker.value);
  const picker = createScopePicker({
    trigger: container.querySelector('[data-role="scope"]'),
    dialog: document.querySelector('#scope-sheet'),
    scopes,
    groupLabels: SCOPE_GROUPS,
    value: scopes.some((s) => s.id === saved) ? saved : SCOPE_ALL,
    onChange: (id) => {
      saveSetting(SCOPE_KEY, id);
      showScope();
    },
  });
  showScope();

  let lastCode = null;
  let lastSubCode = null;
  // 최근 뽑힌 곳 (중복 줄이기). 메모리에만 두고, 로그인하면 서버 이력으로 채운다 (setHistory).
  // 이력 저장은 onDraw로 바깥(core/api/draws)에 맡긴다.
  let recent = [];
  let subRecent = new Map(); // 시군 코드 → 최근 뽑힌 읍면동
  let busy = false;

  function setBusy(on) {
    busy = on;
    button.disabled = on;
    picker.setDisabled(on);
    onlyUnvisited.disabled = on;
  }

  async function run() {
    if (busy) return;
    const { region, candidates, pool } = draw(regions, {
      method: drawConfig.defaultMethod,
      scope: picker.value,
      excludeCodes: onlyUnvisited.checked ? [...getVisited()] : [],
      lastCode,
      avoidRepeat: drawConfig.avoidRepeat,
      weightOf: preferUnseen({ visited: getVisited(), recent, weights: drawConfig.weights }),
    });
    if (!region) {
      if (onlyUnvisited.checked) onEmpty(picker.label);
      return;
    }
    // 서울처럼 한 칸뿐인 범위: 같은 곳만 나오므로 바로 읍면동 뽑기
    if (pool.length === 1) {
      lastCode = region.code;
      onDraw({ regionCode: region.code, dongCode: null, method: drawConfig.defaultMethod, scope: picker.value });
      onResult(region);
      await runSub(region);
      return;
    }
    setBusy(true);
    mapView.select(null);
    if (picker.value === SCOPE_ALL) mapView.resetZoom();
    else mapView.focusMany(candidates.map((r) => r.code));
    try {
      await getEffect(drawConfig.effect)({
        mapView,
        overlay,
        setClass: mapView.setRegionClass,
        codes: candidates.map((r) => r.code),
        target: region.code,
        durationMs: drawConfig.shuffleMs,
      });
    } finally {
      setBusy(false);
    }
    lastCode = region.code;
    lastSubCode = null;
    recent = pushRecent(recent, region.code, drawConfig.recentSize);
    onDraw({ regionCode: region.code, dongCode: null, method: drawConfig.defaultMethod, scope: picker.value });
    mapView.select(region.code, { zoomTo: true });
    onResult(region);
  }

  // 2차 뽑기: 뽑힌(또는 고른) 시 안에서 읍면동 하나 (광역시는 구 하나)
  // gu: 광역시에서 구를 정해 두고 그 안의 동을 뽑을 때 ({ code: 구 코드 5자리, name })
  async function runSub(region, gu = null) {
    if (busy || !region) return;
    setBusy(true);
    try {
      const dongs = await loadDongs();
      // 광역시는 구 단위, 나머지는 읍면동 (drawConfig.guDrawRegions). 구가 정해져 있으면 그 구의 동
      const byGu = !gu && drawConfig.guDrawRegions.includes(region.code) && dongs.guItemsOf(region.code).length > 0;
      const inGu = (d) => !gu || d.code.startsWith(gu.code);
      const items = byGu ? dongs.guItemsOf(region.code) : dongs.itemsOf(region.code).filter(inGu);
      const { region: dong, candidates } = draw(items, {
        method: drawConfig.defaultMethod,
        lastCode: lastSubCode,
        avoidRepeat: drawConfig.avoidRepeat,
        weightOf: preferUnseen({ recent: subRecent.get(region.code) ?? [], weights: drawConfig.weights }),
      });
      if (!dong) return;
      mapView.select(region.code);
      mapView.showSubAreas(byGu ? dongs.guFeaturesOf(region.code) : dongs.featuresOf(region.code).filter((f) => inGu(f.properties)));
      // 시군(또는 정한 구)을 화면에 꽉 차게
      if (gu) mapView.focusMany(items.map((d) => d.code), { ...drawConfig.guDongFocus, sub: true });
      else mapView.focus(region.code, drawConfig.subFocus);
      await getEffect(drawConfig.subEffect)({
        mapView,
        overlay,
        setClass: mapView.setSubClass,
        codes: candidates.map((d) => d.code),
        target: dong.code,
        sub: true,
        durationMs: drawConfig.subShuffleMs,
      });
      lastSubCode = dong.code;
      subRecent.set(region.code, pushRecent(subRecent.get(region.code) ?? [], dong.code, drawConfig.subRecentSize));
      onDraw({ regionCode: region.code, dongCode: dong.code, method: drawConfig.defaultMethod, scope: 'sub' });
      mapView.setSubClass(dong.code, 'is-picked', true);
      mapView.showSubLabel(dong.code, dong.name);
      mapView.focusMany([dong.code], { ...drawConfig.subResultFocus, sub: true }); // 뽑힌 동네로 더 확대
      onSubResult(region, dong);
    } finally {
      setBusy(false);
    }
  }

  // 결과가 떠 있으면 버튼이 '다시 뽑기'가 된다
  function setRetry(on) {
    if (buttonText) buttonText.textContent = on ? '다시 뽑기' : '여행지 뽑기';
  }

  // 로그인, 로그아웃 때 최근 목록을 바꾼다 (서버 이력 또는 빈 목록)
  function setHistory(next) {
    recent = next.recent;
    subRecent = next.subRecent;
  }

  button.addEventListener('click', run);
  return { run, runSub, setRetry, setHistory, isBusy: () => busy };
}
