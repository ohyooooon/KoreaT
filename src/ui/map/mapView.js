// 지도 SVG 렌더링과 터치, 클릭 이벤트만 담당한다.
import { geoMercator, geoPath, geoArea } from 'd3-geo';
import { select } from 'd3-selection';
import { zoom, zoomIdentity } from 'd3-zoom';
import 'd3-transition';
import { mapConfig } from '../../config/mapConfig.js';
import { labelPoint } from '../../core/map/labelPoint.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, className) {
  const el = document.createElementNS(SVG_NS, tag);
  if (className) el.setAttribute('class', className);
  return el;
}

// 라벨 위치: 섬이 많은 지역도 본토 가운데에 오도록 가장 큰 폴리곤의 중심을 쓴다
function largestPart(f) {
  const g = f.geometry;
  if (g.type !== 'MultiPolygon') return f;
  let best = null;
  let bestArea = -1;
  for (const coordinates of g.coordinates) {
    const part = { type: 'Feature', geometry: { type: 'Polygon', coordinates } };
    const a = geoArea(part);
    if (a > bestArea) [best, bestArea] = [part, a];
  }
  return best;
}

/**
 * @param {HTMLElement} container
 * @param {{ features: object[], regionIndex: Map, activeCodes: Set<string>, outlines?: Map<string, object>, gus?: object[], onSelect?: (region|null) => void, canTap?: (code: string) => boolean }} opts
 *   outlines: 범위 키(시도 코드 또는 광역시 지역 코드) → 외곽선 Feature (범위 테두리)
 */
export function createMapView(container, { features, regionIndex, activeCodes, outlines = new Map(), gus = [], onSelect = () => {}, canTap = () => false }) {
  const { width, height, padding } = mapConfig;
  const projection = geoMercator().fitExtent(
    [[padding, padding], [width - padding, height - padding]],
    { type: 'FeatureCollection', features },
  );
  const path = geoPath(projection);
  // 라벨, 다녀온 곳 표시, 조준경이 함께 쓰는 자리 (도형 안쪽 가장 깊은 점). 못 구하면 예전처럼 가장 큰 폴리곤의 중심
  const anchorOf = (feature) => labelPoint(feature, projection, mapConfig.labelPrecision) ?? path.centroid(largestPart(feature));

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
    const sido = regionIndex.get(code)?.sido;
    el.style.setProperty('--fill', mapConfig.regionColors[code] ?? mapConfig.sidoColors[sido] ?? mapConfig.defaultFill);
    el.dataset.code = code;
    const title = document.createElementNS(SVG_NS, 'title');
    title.textContent = regionIndex.get(code)?.label ?? code;
    el.appendChild(title);
    layer.appendChild(el);
    pathByCode.set(code, { el, feature: f });
  }
  // 광역시 구 층: 확대하면(mapConfig.guMinZoom) 광역시 위에 구별로 얇은 색 막과 경계를 덮는다.
  // 막이 반투명이라 아래 시군 상태(선택, 다녀온 곳, 반투명)가 그대로 비친다. 탭은 아래 시 층이 받는다.
  const guLayer = svgEl('g', 'gu-layer');
  layer.appendChild(guLayer);
  const guEls = new Map(); // 광역시 코드 → 구 path 목록
  for (const gu of gus) {
    const el = svgEl('path', 'gu-area');
    el.setAttribute('d', path(gu.feature));
    el.style.fill = mapConfig.guTints[gu.tint] ?? 'none';
    guLayer.appendChild(el);
    if (!guEls.has(gu.regionCode)) guEls.set(gu.regionCode, []);
    guEls.get(gu.regionCode).push(el);
  }

  // 읍면동 층 (2차 뽑기 때만 채운다). 탭은 아래 시 층이 받는다.
  const subLayer = svgEl('g', 'sub-layer');
  layer.appendChild(subLayer);
  const subByCode = new Map();

  // 뽑기 범위(도) 테두리 층
  const outlineEl = svgEl('path', 'scope-outline');
  outlineEl.style.display = 'none';
  layer.appendChild(outlineEl);

  // 시 이름 라벨 층. 겹치는 라벨은 확대 정도에 따라 숨긴다.
  const labelLayer = svgEl('g', 'label-layer');
  layer.appendChild(labelLayer);
  const labels = [];
  for (const { el, feature } of pathByCode.values()) {
    const code = el.dataset.code;
    if (!activeCodes.has(code)) continue;
    const [x, y] = anchorOf(feature);
    if (!Number.isFinite(x)) continue;
    const text = svgEl('text', 'region-label');
    text.setAttribute('x', x);
    text.setAttribute('y', y);
    const name = svgEl('tspan', 'label-name');
    name.textContent = regionIndex.get(code)?.label ?? code;
    text.append(name);
    labelLayer.appendChild(text);
    labels.push({ code, x, y, el: text, flag: null, chars: name.textContent.length, area: path.area(feature) });
  }
  // 구 이름 라벨 (구 나눠 보기 때만). parent: 광역시 코드. 이때 광역시 이름 라벨은 숨긴다.
  for (const gu of gus) {
    const [x, y] = anchorOf(gu.feature);
    if (!Number.isFinite(x)) continue;
    const text = svgEl('text', 'region-label gu-label is-hidden');
    text.setAttribute('x', x);
    text.setAttribute('y', y);
    text.textContent = gu.name;
    labelLayer.appendChild(text);
    labels.push({ code: gu.code, parent: gu.regionCode, x, y, el: text, flag: null, chars: gu.name.length, area: path.area(gu.feature) });
  }

  // 다녀온 곳 표시: 페이지에 하나 있는 <symbol id="visit-mark">(초록 체크)를 쓴다.
  // 버튼, 헤더는 깃발(#flag)이지만, 지도에선 깃발이 선택 지역 색과 겹쳐 안 보여서 따로 쓴다 (2026-12-14 사용자 요청).
  // 바깥 g는 위치(transform 속성), 안쪽 use는 꽂는 효과(CSS 애니메이션)를 맡는다.
  const flagLayer = svgEl('g', 'flag-layer');
  labelLayer.appendChild(flagLayer);
  function flagOf(l) {
    if (!l.flag) {
      const g = svgEl('g', 'flag-mark');
      g.dataset.code = l.code; // 체크 표시를 눌러도 그 지역이 열린다
      const use = svgEl('use', 'visit-mark');
      use.setAttribute('href', '#visit-mark');
      use.setAttribute('width', 24);
      use.setAttribute('height', 24);
      g.appendChild(use);
      flagLayer.appendChild(g);
      l.flag = g;
    }
    return l.flag;
  }
  // 표시의 가운데가 (px, py)에 오도록 놓는다
  function placeFlag(l, px, py, size) {
    const g = flagOf(l);
    g.setAttribute('transform', `translate(${px - size / 2},${py - size / 2}) scale(${size / 24})`);
    g.classList.remove('is-hidden');
  }
  // SVG 요소는 hidden 속성이 없어서 클래스로 숨긴다
  const subLabel = svgEl('text', 'region-label sub-label is-hidden');
  let subLabelOn = false;
  labelLayer.appendChild(subLabel);

  container.appendChild(svg);

  let zoomK = 1;
  let currentTransform = zoomIdentity;
  let selected = null;
  const visited = new Set();

  // 화면 1px이 viewBox에서 몇 단위인지 (preserveAspectRatio: meet)
  function unitsPerPx() {
    const s = Math.min(svg.clientWidth / width, svg.clientHeight / height);
    return s > 0 ? 1 / s : 1;
  }

  // 라벨 크기를 화면 기준으로 맞추고, 겹치는 라벨은 중요도 순으로 숨긴다
  function updateLabels() {
    const fs = (mapConfig.labelPx * unitsPerPx()) / zoomK;
    labelLayer.setAttribute('font-size', fs);
    labelLayer.style.setProperty('--halo', `${fs * 0.28}px`);
    for (const l of labels) {
      l.flag?.classList.add('is-hidden');
      l.el.classList.toggle('is-current', l.code === selected || (!!selected && l.parent === selected)); // 반투명 강조에서 제외 (뽑힌 광역시의 구 이름 포함)
    }
    // 전체 화면: 이름은 숨기고 다녀온 곳 깃발만 (겹침 검사 없음)
    const overview = zoomK < mapConfig.labelMinZoom;
    labelLayer.classList.toggle('is-overview', overview);
    if (overview) {
      const size = fs * mapConfig.flagScaleOverview;
      for (const l of labels) {
        l.el.classList.add('is-hidden');
        if (visited.has(l.code)) placeFlag(l, l.x, l.y, size);
      }
      return;
    }
    // 구 나눠 보기: 확대 배율이 넘고, 2차 뽑기로 동네 경계를 보이는 중이 아닐 때
    const showGu = zoomK >= mapConfig.guMinZoom && subByCode.size === 0;
    svg.classList.toggle('show-gu', showGu);
    const flagSize = fs * mapConfig.flagScale;
    const gap = fs * mapConfig.labelGap;
    const rank = (l) => (l.code === selected ? 2 : 0) + (visited.has(l.code) ? 1 : 0);
    const order = [...labels].sort((a, b) => rank(b) - rank(a) || b.area - a.area);
    const placed = [];
    for (const l of order) {
      // 구 라벨은 구 나눠 보기 때만, 그때 구가 있는 광역시 라벨은 숨김 (다녀온 표시만 가운데에)
      if (l.parent && !showGu) {
        l.el.classList.add('is-hidden');
        continue;
      }
      if (showGu && guEls.has(l.code)) {
        l.el.classList.add('is-hidden');
        if (visited.has(l.code)) placeFlag(l, l.x, l.y, flagSize);
        continue;
      }
      const isVisited = visited.has(l.code);
      const textW = l.chars * fs * 0.95;
      // 다녀온 표시는 이름 오른쪽 위에 배지처럼 (이름 글자에 가리지 않게)
      const markX = l.x + textW / 2 + flagSize * 0.15;
      const markY = l.y - fs * 0.6;
      const right = isVisited ? markX + flagSize / 2 : l.x + textW / 2;
      const top = isVisited ? Math.min(l.y - fs * 0.6, markY - flagSize / 2) : l.y - fs * 0.6;
      const box = [l.x - textW / 2 - gap, top - gap, right + gap, l.y + fs * 0.6 + gap];
      const hit = subLabelOn && l.code === selected; // 2차 결과 표시 중엔 그 시 라벨을 숨긴다
      const overlap = hit || placed.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]);
      l.el.classList.toggle('is-hidden', overlap);
      if (!overlap) placed.push(box);
      if (!overlap && isVisited) placeFlag(l, markX, markY, flagSize);
    }
  }
  new ResizeObserver(updateLabels).observe(svg);

  // 확대, 이동 (핀치, 드래그, 휠)
  const zoomBehavior = zoom()
    .scaleExtent([mapConfig.minZoom, mapConfig.maxZoom])
    .translateExtent([[0, 0], [width, height]])
    .clickDistance(mapConfig.tapTolerancePx)
    .on('zoom', (event) => {
      layer.setAttribute('transform', event.transform.toString());
      svg.style.setProperty('--zoom-k', event.transform.k);
      zoomK = event.transform.k;
      currentTransform = event.transform;
      updateLabels();
    });
  const svgSel = select(svg).call(zoomBehavior);

  function setSelected(code) {
    if (code && !activeCodes.has(code)) code = null;
    if (selected) pathByCode.get(selected)?.el.classList.remove('is-selected');
    selected = code;
    const entry = code ? pathByCode.get(code) : null;
    for (const [r, els] of guEls) for (const el of els) el.classList.toggle('in-selected', r === code);
    if (entry) {
      entry.el.classList.add('is-selected');
      layer.insertBefore(entry.el, subLayer); // 테두리가 이웃에 가려지지 않게 시 층 맨 위로
    }
    clearSubAreas();
    updateLabels();
    onSelect(code ? regionIndex.get(code) ?? null : null);
  }

  function focus(code, opts) {
    focusMany([code], opts);
  }

  // 여러 지역을 감싸는 범위로 확대 (뽑기 범위 보여 주기 등)
  // opts.maxZoom: 확대 상한, opts.fill: 화면에서 차지할 비율, opts.sub: 읍면동 코드면 true
  function focusMany(codes, { maxZoom = mapConfig.focusMaxZoom, fill = 0.8, sub = false } = {}) {
    const entries = codes.map((c) => (sub ? subByCode : pathByCode).get(c)).filter(Boolean);
    if (!entries.length) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const { feature } of entries) {
      const [[a, b], [c, d]] = path.bounds(feature);
      x0 = Math.min(x0, a); y0 = Math.min(y0, b);
      x1 = Math.max(x1, c); y1 = Math.max(y1, d);
    }
    const k = Math.min(maxZoom, fill / Math.max((x1 - x0) / width, (y1 - y0) / height));
    const t = zoomIdentity
      .translate(width / 2, height / 2)
      .scale(Math.max(mapConfig.minZoom, k))
      .translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
    svgSel.transition().duration(mapConfig.transitionMs).call(zoomBehavior.transform, t);
  }

  // 2차 뽑기: 한 시 안의 읍면동 경계를 그린다
  function showSubAreas(features) {
    clearSubAreas();
    // 시군 바탕을 동네 바탕과 같은 색으로 (경계 단순화 차이로 생기는 틈이 튀지 않게)
    if (selected) pathByCode.get(selected)?.el.classList.add('has-sub');
    for (const f of features) {
      const el = svgEl('path', 'sub-area');
      el.setAttribute('d', path(f));
      subLayer.appendChild(el);
      subByCode.set(f.properties.code, { el, feature: f });
    }
    updateLabels();
  }

  function clearSubAreas() {
    for (const { el } of pathByCode.values()) el.classList.remove('has-sub');
    subLayer.replaceChildren();
    subByCode.clear();
    subLabelOn = false;
    subLabel.classList.add('is-hidden');
  }

  // 뽑힌 읍면동 하나에 이름을 띄운다 (text는 textContent로만)
  function showSubLabel(code, text) {
    const entry = subByCode.get(code);
    if (!entry) return;
    const [x, y] = anchorOf(entry.feature);
    subLabel.setAttribute('x', x);
    subLabel.setAttribute('y', y);
    subLabel.textContent = text;
    subLabelOn = true;
    subLabel.classList.remove('is-hidden');
    subLayer.appendChild(entry.el);
    updateLabels();
  }

  // 지역(또는 읍면동) 라벨 위치의 화면 좌표 (지도 컨테이너 기준 px). 연출용.
  function screenPointOf(code, { sub = false } = {}) {
    const entry = sub ? subByCode.get(code) : pathByCode.get(code);
    if (!entry) return null;
    entry.anchor ??= anchorOf(entry.feature);
    const [x, y] = currentTransform.apply(entry.anchor);
    const cw = svg.clientWidth;
    const ch = svg.clientHeight;
    const s = Math.min(cw / width, ch / height);
    return { x: (cw - width * s) / 2 + x * s, y: (ch - height * s) / 2 + y * s };
  }

  // 지도를 직접 탭해서 고르는 기능은 쓰지 않는다 (2026-12-14 사용자 결정: 지역은 뽑기로만 정한다).
  // 확대, 이동(핀치, 드래그)은 그대로.
  // 예외: canTap이 허락한 지역(다녀온 곳)은 눌러서 열 수 있다. 잘못 체크한 곳을 취소하려면 열어야 해서 (2026-12-14).
  // 드래그 뒤의 click은 d3-zoom이 clickDistance로 걸러 준다.
  svg.addEventListener('click', (event) => {
    const code = event.target.closest?.('[data-code]')?.dataset.code;
    if (!code || !activeCodes.has(code) || !canTap(code)) return;
    setSelected(code);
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
    // 다녀온 곳: 진하게 칠하고 깃발. animate면 버튼과 같은 꽂는 효과
    setVisited(code, on, { animate = false } = {}) {
      if (on) visited.add(code);
      else visited.delete(code);
      pathByCode.get(code)?.el.classList.toggle('is-visited', on);
      const l = labels.find((x) => x.code === code);
      l?.el.classList.toggle('is-visited', on);
      updateLabels();
      if (on && animate && l?.flag) {
        const use = l.flag.firstChild;
        use.classList.remove('is-planting');
        requestAnimationFrame(() => use.classList.add('is-planting'));
      }
    },
    showSubAreas,
    clearSubAreas,
    screenPointOf,
    // 뽑기 결과 강조: 선택한 지역 말고는 반투명하게
    setDim(on) {
      svg.classList.toggle('is-dim', on);
    },
    // 범위 테두리: 범위 키, 없으면 숨김
    setScopeOutline(scope) {
      const f = scope ? outlines.get(scope) : null;
      if (f) outlineEl.setAttribute('d', path(f));
      outlineEl.style.display = f ? '' : 'none';
    },
    showSubLabel,
    setSubClass(code, className, on) {
      subByCode.get(code)?.el.classList.toggle(className, on);
    },
  };
}
