// 행정동 경계(GeoJSON)를 지역 단위로 합쳐 TopoJSON과 지역 목록을 만든다.
// 지역 단위: 시군, 특별시, 광역시는 자치구, 군. 일반구(수원시 장안구 등)는 시 하나로 합친다.
// 사용: npm run data:map  (원본은 scripts/raw/에 내려받아 두고 커밋하지 않는다)
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mapshaper from 'mapshaper';
import { TRAVEL_AREAS } from './travelAreas.mjs';
import { SOURCE_URL, SOURCE_VERSION, SIMPLIFY_PERCENT, DONG_SIMPLIFY_PERCENT, EXCLUDE_AREAS, QUANTIZATION, SIDO_SHORT, SIDO_DISPLAY_NAME, GU_PREFIX, METRO_MODE, METRO_CITY } from './mapDataConfig.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rawDir = path.join(root, 'scripts/raw');
const rawFile = path.join(rawDir, `HangJeongDong_${SOURCE_VERSION}.geojson`);
const outDir = process.env.MAP_OUT_DIR ?? path.join(root, 'src/data');

const CITY_WITH_GU = /^(\S+?시)\S+구$/; // 예: 수원시장안구 → 수원시

async function loadRaw() {
  try {
    return JSON.parse(await fs.readFile(rawFile, 'utf8'));
  } catch {
    console.log(`원본 내려받는 중: ${SOURCE_URL}`);
    const res = await fetch(SOURCE_URL);
    if (!res.ok) throw new Error(`다운로드 실패: ${res.status}`);
    const text = await res.text();
    await fs.mkdir(rawDir, { recursive: true });
    await fs.writeFile(rawFile, text);
    return JSON.parse(text);
  }
}

// 행정동 속성 → 지역 정보
export function toRegion({ sgg, sggnm, sido, sidonm }, mode = METRO_MODE) {
  const m = sggnm.match(CITY_WITH_GU);
  const name = m ? m[1] : sggnm;
  const code = m ? `${sgg.slice(0, 4)}0` : sgg;
  const type = name.endsWith('군') ? '군' : name.endsWith('구') ? '구' : '시';
  const merge = mode === 'all' || mode === 'area' ? type !== '시' : mode === 'city' && type === '구';
  // 전남광주통합특별시(12)의 군은 옛 전라남도 군이므로 합치지 않는다
  if (merge && METRO_CITY[sido] && !(sido === '12' && type === '군')) {
    const c = METRO_CITY[sido];
    return { code: c.code, name: c.name, label: c.label, type: '시', sido, sidoName: c.sidoName ?? sidonm, sidoShort: c.sidoShort ?? SIDO_SHORT[sido], metro: true };
  }
  const prefix = type === '구' ? (GU_PREFIX[sido] ?? SIDO_SHORT[sido]) : null;
  const label = sido === '36' ? '세종' : prefix ? `${prefix} ${name}` : name;
  const r = { code, name, label, type, sido, sidoName: SIDO_DISPLAY_NAME[sido] ?? sidonm, sidoShort: SIDO_SHORT[sido] };
  if (sido === '36') r.metro = true; // 세종특별자치시도 특별시와 광역시 묶음에 넣는다
  return r;
}

// 행정동 속성 → 읍면동 정보 (2차 뽑기용). region은 이 동이 속한 지역.
// g: 일반구, 자치구 이름 (수원시 장안구, 서울 종로구 등). 없으면 ''.
export function toDong({ adm_cd2, adm_nm, sggnm }, region) {
  const m = sggnm.match(CITY_WITH_GU);
  const g = m ? sggnm.slice(m[1].length) : sggnm !== region.name && region.type === '시' && !region.name.startsWith(sggnm) ? sggnm : '';
  return { code: adm_cd2, r: region.code, n: adm_nm.split(' ').at(-1), g };
}

// 폴리곤 조각 중심이 잘라낼 범위 안인지
export function inExcludedArea([lon, lat], areas = EXCLUDE_AREAS) {
  return areas.some((a) =>
    (a.lonMin === undefined || lon >= a.lonMin) && (a.lonMax === undefined || lon <= a.lonMax)
    && (a.latMin === undefined || lat >= a.latMin) && (a.latMax === undefined || lat <= a.latMax));
}

// 먼 섬 조각을 뺀 geometry. 남는 조각이 없으면 null.
export function stripExcluded(geometry, areas = EXCLUDE_AREAS) {
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const kept = polys.filter((p) => {
    const ring = p[0];
    const c = ring.reduce(([x, y], [a, b]) => [x + a / ring.length, y + b / ring.length], [0, 0]);
    return !inExcludedArea(c, areas);
  });
  if (!kept.length) return null;
  return kept.length === 1 ? { type: 'Polygon', coordinates: kept[0] } : { type: 'MultiPolygon', coordinates: kept };
}

// 'area' 모드: 지역 코드 → 권역 정보
const areaOf = new Map();
for (const [name, codes] of TRAVEL_AREAS) for (const c of codes) areaOf.set(c, { code: codes[0], name, members: codes });

function toArea(r) {
  const a = areaOf.get(r.code);
  if (!a) throw new Error(`권역에 없는 지역: ${r.code} ${r.label}`);
  return { code: a.code, name: a.name, label: a.name, type: '권역', sido: r.sido, sidoName: r.sidoName, sidoShort: r.sidoShort };
}

async function main() {
  const raw = await loadRaw();
  raw.features = raw.features.filter((f) => (f.geometry = stripExcluded(f.geometry)));
  const regions = new Map();
  const dongs = [];
  for (const f of raw.features) {
    let r = toRegion(f.properties);
    if (METRO_MODE === 'area') r = toArea(r);
    regions.set(r.code, r);
    dongs.push({ type: 'Feature', geometry: f.geometry, properties: toDong(f.properties, r) });
    f.properties = { code: r.code };
  }

  // 읍면동 경계 + 이름 (앱에서 2차 뽑기 때 늦게 불러온다)
  // 시군 경계는 단순화한 읍면동을 합쳐서 만든다. 따로 단순화하면 두 경계가 어긋나
  // 읍면동 뽑기 때 시군 경계와 읍면동 사이에 틈(조각)이 보인다 (2026-12-14 수정).
  const metroCodes = Object.values(METRO_CITY).map((m) => m.code);
  const cmd = [
    '-i dongs.json',
    `-simplify ${DONG_SIMPLIFY_PERCENT} keep-shapes`,
    '-clean',
    '-rename-layers dongs',
    `-o dongs.topo.json target=dongs format=topojson quantization=${QUANTIZATION}`,
    '-dissolve r copy-fields=r + name=regions',
    '-rename-fields target=regions code=r',
    // 광역시 구 경계 (확대했을 때 구별 색, 2026-12-14). 같은 읍면동을 합쳐 경계가 시군과 정확히 맞는다.
    // 구 코드 = 행정동 코드 앞 5자리(시군구 코드)
    `-filter "${JSON.stringify(metroCodes).replaceAll('"', "'")}.indexOf(r) > -1 && g !== ''" target=dongs + name=gus`,
    '-each "code = code.substr(0, 5)" target=gus',
    '-dissolve code copy-fields=r,g target=gus',
    `-o korea.topo.json target=regions,gus format=topojson quantization=${QUANTIZATION}`,
  ].join(' ');
  const out = await mapshaper.applyCommands(cmd, { 'dongs.json': { type: 'FeatureCollection', features: dongs } });
  await fs.writeFile(path.join(outDir, 'dongs.topo.json'), out['dongs.topo.json']);
  console.log(`읍면동 ${dongs.length}개, dongs.topo.json ${(out['dongs.topo.json'].length / 1024).toFixed(0)}KB`);
  await fs.writeFile(path.join(outDir, 'korea.topo.json'), out['korea.topo.json']);

  const list = [...regions.values()].sort((a, b) => a.code.localeCompare(b.code));
  const meta = {
    source: `vuski/admdongkor ${SOURCE_VERSION} (통계청 SGIS 행정동 경계, 공공누리 제1유형 / CC BY 4.0)`,
    regions: list,
  };
  await fs.writeFile(path.join(outDir, 'regions.json'), JSON.stringify(meta, null, 1) + '\n');
  const size = (out['korea.topo.json'].length / 1024).toFixed(0);
  console.log(`지역 ${list.length}개, korea.topo.json ${size}KB`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
