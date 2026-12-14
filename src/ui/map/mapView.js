// 지도 SVG 렌더링과 터치·클릭 이벤트만 담당한다.
import { geoMercator, geoPath } from 'd3-geo';
import { select } from 'd3-selection';
import { zoom, zoomIdentity } from 'd3-zoom';
import 'd3-transition';
import { mapConfig } from '../../config/mapConfig.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * @param {HTMLElement} container
 * @param {{ features: object[], regionIndex: Map, activeCodes: Set<string>, onSelect?: (region|null) => void }} opts
 */
export function createMapView(container, { features, regionIndex, activeCodes, onSelect = () => {} }) {
  const { width, height, padding } = mapConfig;
  const projection = geoMercator().fitExtent(
    [[padding, padding], [width - padding, height - padding]],
    { type: 'FeatureCollection', features },
  );
  const path = geoPath(projection);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('class', 'map-svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', '대한민국 지역 지도');
  const layer = document.createElementNS(SVG_NS, 'g');
  svg.appendChild(layer);

  const pathByCode = new Map();
  for (const f of features) {
    const code = f.properties.code;
    const el = document.createElementNS(SVG_NS, 'path');
    el.setAttribute('d', path(f));
    const active = activeCodes.has(code);
    el.setAttribute('class', active ? 'region' : 'region is-inactive');
    el.dataset.code = code;
    const title = document.createElementNS(SVG_NS, 'title');
    title.textContent = regionIndex.get(code)?.label ?? code;
    el.appendChild(title);
    layer.appendChild(el);
    pathByCode.set(code, { el, feature: f });
  }
  container.appendChild(svg);

  // 확대·이동 (핀치, 드래그, 휠)
  const zoomBehavior = zoom()
    .scaleExtent([mapConfig.minZoom, mapConfig.maxZoom])
    .translateExtent([[0, 0], [width, height]])
    .clickDistance(mapConfig.tapTolerancePx)
    .on('zoom', (event) => {
      layer.setAttribute('transform', event.transform.toString());
      svg.style.setProperty('--zoom-k', event.transform.k);
    });
  const svgSel = select(svg).call(zoomBehavior);

  let selected = null;

  function setSelected(code) {
    if (code && !activeCodes.has(code)) code = null;
    if (selected) pathByCode.get(selected)?.el.classList.remove('is-selected');
    selected = code;
    const entry = code ? pathByCode.get(code) : null;
    if (entry) {
      entry.el.classList.add('is-selected');
      layer.appendChild(entry.el); // 테두리가 이웃에 가려지지 않게 맨 위로
    }
    onSelect(code ? regionIndex.get(code) ?? null : null);
  }

  function focus(code) {
    focusMany([code]);
  }

  // 여러 지역을 감싸는 범위로 확대 (뽑기 범위 보여 주기 등)
  function focusMany(codes) {
    const entries = codes.map((c) => pathByCode.get(c)).filter(Boolean);
    if (!entries.length) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const { feature } of entries) {
      const [[a, b], [c, d]] = path.bounds(feature);
      x0 = Math.min(x0, a); y0 = Math.min(y0, b);
      x1 = Math.max(x1, c); y1 = Math.max(y1, d);
    }
    const k = Math.min(
      mapConfig.focusMaxZoom,
      0.8 / Math.max((x1 - x0) / width, (y1 - y0) / height),
    );
    const t = zoomIdentity
      .translate(width / 2, height / 2)
      .scale(Math.max(mapConfig.minZoom, k))
      .translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
    svgSel.transition().duration(mapConfig.transitionMs).call(zoomBehavior.transform, t);
  }

  svg.addEventListener('click', (e) => {
    const code = e.target.closest?.('.region:not(.is-inactive)')?.dataset.code ?? null;
    setSelected(code === selected ? null : code);
  });

  return {
    select(code, { zoomTo = false } = {}) {
      setSelected(code);
      if (zoomTo && code) focus(code);
    },
    focus,
    focusMany,
    resetZoom() {
      svgSel.transition().duration(mapConfig.transitionMs).call(zoomBehavior.transform, zoomIdentity);
    },
    // 방문한 지역 색칠 등에 쓸 클래스 토글
    setRegionClass(code, className, on) {
      pathByCode.get(code)?.el.classList.toggle(className, on);
    },
  };
}
