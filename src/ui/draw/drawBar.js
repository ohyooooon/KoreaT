// 뽑기 바: 범위 선택 + 뽑기 버튼. 선택 로직은 core/draw, 연출은 shuffle.js.
import { drawConfig } from '../../config/drawConfig.js';
import { draw } from '../../core/draw/index.js';
import { listScopes, SCOPE_ALL } from '../../core/draw/scope.js';
import { loadSetting, saveSetting } from '../../core/storage/local.js';
import { playShuffle } from './shuffle.js';

const SCOPE_KEY = 'drawScope';

/**
 * @param {HTMLElement} container #draw-bar
 * @param {{ regions: object[], mapView: object, onResult: (region) => void }} opts
 */
export function createDrawBar(container, { regions, mapView, onResult }) {
  const selectEl = container.querySelector('[data-role="scope"]');
  const button = container.querySelector('[data-role="draw"]');

  const scopes = listScopes(regions, { minSize: drawConfig.minScopeSize });
  for (const s of scopes) {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = `${s.label} (${s.count})`;
    selectEl.appendChild(opt);
  }
  const saved = loadSetting(SCOPE_KEY, SCOPE_ALL);
  selectEl.value = scopes.some((s) => s.id === saved) ? saved : SCOPE_ALL;
  selectEl.addEventListener('change', () => saveSetting(SCOPE_KEY, selectEl.value));

  let lastCode = null;
  let busy = false;

  async function run() {
    if (busy) return;
    const { region, candidates } = draw(regions, {
      method: drawConfig.defaultMethod,
      scope: selectEl.value,
      lastCode,
      avoidRepeat: drawConfig.avoidRepeat,
    });
    if (!region) return;
    busy = true;
    button.disabled = true;
    selectEl.disabled = true;
    mapView.select(null);
    if (selectEl.value === SCOPE_ALL) mapView.resetZoom();
    else mapView.focusMany(candidates.map((r) => r.code));
    try {
      await playShuffle(mapView, candidates.map((r) => r.code));
    } finally {
      busy = false;
      button.disabled = false;
      selectEl.disabled = false;
    }
    lastCode = region.code;
    mapView.select(region.code, { zoomTo: true });
    onResult(region);
  }

  button.addEventListener('click', run);
  return { run };
}
