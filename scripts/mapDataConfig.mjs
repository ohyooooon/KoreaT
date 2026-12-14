// 지도 데이터 변환 설정 (scripts/build-map-data.mjs 전용)
// 원본: vuski/admdongkor 행정동 경계 (SGIS 공공누리 제1유형 + CC BY 4.0)
export const SOURCE_VERSION = 'ver20261001';
export const SOURCE_URL = `https://raw.githubusercontent.com/vuski/admdongkor/master/${SOURCE_VERSION}/HangJeongDong_${SOURCE_VERSION}.geojson`;

// 경계 단순화 비율 (남길 점의 비율). 낮을수록 파일이 작고 경계가 거칠어진다.
export const SIMPLIFY_PERCENT = '4%'; // 현재 미사용: 시군 경계는 단순화한 읍면동을 합쳐 만든다 (DONG_SIMPLIFY_PERCENT를 따름)
// 지도에서 잘라낼 먼 섬 (폴리곤 조각의 중심이 범위 안이면 뺀다). 경계가 모두 빠진 지역은 목록에서도 빠진다.
// 2026-12-14 사용자 결정: 지도를 크게 보이게 하려고 서해 북쪽 섬과 동해 섬을 뺀다
export const EXCLUDE_AREAS = [
  { name: '서해 북쪽 섬 (백령, 대청, 연평)', lonMax: 126.0, latMin: 37.4 },
  { name: '동해 섬 (울릉, 독도)', lonMin: 130.5 },
];

// 읍면동 경계(2차 뽑기용) 단순화 비율
export const DONG_SIMPLIFY_PERCENT = '3%';
// TopoJSON 좌표 양자화 정밀도
export const QUANTIZATION = 1e5;

// 시도 코드 → 짧은 이름 (지도 라벨, 표시용)
export const SIDO_SHORT = {
  '11': '서울', '26': '부산', '27': '대구', '28': '인천', '12': '전남',
  '30': '대전', '31': '울산', '36': '세종', '41': '경기', '51': '강원',
  '43': '충북', '44': '충남', '47': '경북', '48': '경남', '50': '제주', '52': '전북',
};

// 화면에 보일 시도 이름 (원본 이름 대신). 2026-12-14 사용자 결정: 전남과 광주는 묶지 않고 따로 보인다.
// 전남광주통합특별시(12)의 시군은 '전라남도'로, 옛 광주는 METRO_CITY의 sidoName으로.
export const SIDO_DISPLAY_NAME = { '12': '전라남도' };

// 자치구의 표시 이름 앞에 붙일 도시 이름. 지정하지 않으면 SIDO_SHORT를 쓴다.
// 전남광주통합특별시의 자치구는 옛 광주광역시 구역이므로 '광주'로 표시한다.
export const GU_PREFIX = { '12': '광주' };

// 특별시, 광역시 처리 방식
//  'gu'   : 자치구, 군을 각각 한 지역으로 (약 230칸)
//  'city' : 자치구는 도시 하나로 합치고, 군(강화, 기장, 달성 등)은 따로 (약 170칸)
//  'all'  : 자치구와 군을 모두 도시 하나로 (약 160칸)
//  'area' : 'all' 기준 지역을 여행 권역으로 묶음 (scripts/travelAreas.mjs)
export const METRO_MODE = process.env.METRO_MODE ?? 'all'; // 2026-12-14 사용자 결정: 시만(군은 회색) → 'all' 데이터 + 앱에서 시만 활성
// 'city', 'all' 모드에서 자치구를 합친 지역의 코드와 이름. 시도 코드 기준.
export const METRO_CITY = {
  '11': { code: '11000', name: '서울특별시', label: '서울' },
  '26': { code: '26000', name: '부산광역시', label: '부산' },
  '27': { code: '27000', name: '대구광역시', label: '대구' },
  '28': { code: '28000', name: '인천광역시', label: '인천' },
  '12': { code: '12200', name: '광주', label: '광주', sidoName: '광주광역시', sidoShort: '광주' }, // 전남광주통합특별시의 옛 광주광역시 구역
  '30': { code: '30000', name: '대전광역시', label: '대전' },
  '31': { code: '31000', name: '울산광역시', label: '울산' },
};
