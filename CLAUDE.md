# CLAUDE.md — 대한민국 전국 여행 지도 웹

## 목적
대한민국 지도를 시 단위로 나누어 보여 주고, 여행 갈 지역을 랜덤으로 뽑은 뒤, 다녀온 지역의 후기(좋았던 점과 사진)를 남겨 모두가 함께 보는 웹 서비스.
- 모바일 웹을 우선해 반응형으로 만든다.
- 지도, 공개 후기 보기, 뽑기는 로그인 없이 쓸 수 있다. 방문 체크, 후기 작성, 신고는 로그인(카카오, 구글)해야 한다.
- 기능과 데이터 모델의 상세는 `docs/SPEC.md`에 있다. 기능을 만들기 전에 해당 부분을 읽는다.
- 진행 상황과 결정 대기 항목은 `TODO.md`에 있다. 작업을 시작할 때 먼저 읽는다.

## 기술 스택
- Vite + Vanilla JS (ES Modules). 프레임워크를 도입해야 할 것 같으면 먼저 사용자에게 묻는다.
- 지도: TopoJSON + d3-geo로 SVG 렌더링 (타일 지도 사용 안 함)
- 백엔드: Supabase (Auth: 카카오, 구글 OAuth, Postgres + RLS, Storage)
- 테스트: Vitest
- 배포: GitHub Pages (`main`에 올라오면 `.github/workflows/pages.yml`이 자동 배포, https://ohyooooon.github.io/KoreaT/)

## 명령어
```
npm install          # 의존성 설치
npm run data:map     # 행정구역 경계 → src/data/ 재생성 (METRO_MODE=gu|city|all)
npm run dev          # 로컬 개발 서버
npm run build        # 프로덕션 빌드
npm run build:single # HTML 파일 하나로 빌드 (dist-single/index.html, 서버 없이 바로 열림)
npm run test         # Vitest
npx supabase db push # supabase/migrations 적용
npm run db:bundle    # migrations를 supabase/setup-all.sql 하나로 합침 (SQL Editor에 한 번 붙여 넣기용)
```

## 폴더 구조
```
src/
  config/        # appConfig.js, drawConfig.js — 수치, 제한값
  data/          # regions.json, korea.topo.json — 행정구역
  core/
    auth/        # 세션, 로그인 가드
    api/         # profiles, visits, reviews, photos — Supabase 호출만
    draw/        # 뽑기 전략 (strategy 패턴)
    storage/     # localStorage — UI 설정만
  ui/            # map, draw, review, feed, mine, auth — 렌더링과 이벤트만
  main.js
supabase/migrations/  # DB 스키마와 RLS 정책 (SQL)
scripts/              # 지도 데이터 변환 등 1회성 스크립트
docs/SPEC.md          # 기획 명세
TODO.md               # 진행 상황
```

## 아키텍처 규칙
1. **계층 분리**: `ui/`는 Supabase를 직접 호출하지 않고 `core/api/`를 거친다. `core/`는 DOM을 다루지 않는다.
2. **설정 분리**: 사진 장수, 용량, 페이지 크기, 뽑기 옵션 같은 값은 `src/config/`에만 둔다. 하드코딩하지 않는다.
3. **지역 식별**: 지역은 이름이 아니라 행정구역 코드로 다룬다. 지역 목록과 이름은 `src/data/`에서만 읽는다.
4. **뽑기 교체 가능**: 뽑기 방식은 `pick(regions, options) → region` 인터페이스를 따르는 전략 모듈로 만든다. 연출(UI)과 선택 로직을 분리한다.
5. **사용자 데이터는 서버에만**: 방문 기록, 뽑기 이력, 후기는 Supabase에 저장한다. localStorage에는 UI 설정만 둔다.
6. **로그인 가드**: 로그인이 필요한 동작은 `core/auth/`의 가드를 거친다. 로그인 후 원래 화면으로 돌아오게 한다.

## 보안 규칙
- `.env.local`에 `VITE_SUPABASE_URL`과 `VITE_SUPABASE_ANON_KEY`(공개 키)만 둔다. **service_role 키는 프론트 코드나 저장소에 절대 넣지 않는다.**
- `.env*` 파일은 커밋하지 않는다. `.env.example`만 커밋한다.
- 권한은 프론트 검사에 의존하지 않고 RLS 정책으로 막는다. 테이블을 새로 만들면 같은 마이그레이션에 RLS를 켜고 정책을 넣는다.
- 사진은 업로드 전에 canvas로 다시 인코딩해 EXIF(GPS 위치)를 제거한다.
- 사용자 입력을 화면에 넣을 때 `innerHTML`을 쓰지 않는다. `textContent`나 이스케이프를 거친다.

## 디자인 규칙
- 빨강, 파랑 계열 색은 쓰지 않는다 (정치적 연상 방지, 2026-12-14). 이모지도 빨강, 파랑이 들어간 것은 피한다. 예외: 다트 그림은 원래 모양 그대로 둔다.
- 사용자가 정한 그림(다트 등)은 묻지 않고 바꾸지 않는다.
- 화면 문구와 문서에 가운뎃점(·)을 쓰지 않는다. '읍면동', '시군'처럼 붙여 쓰거나 쉼표, 띄어쓰기로 쓴다 (2026-12-14).
- 전남과 광주는 묶지 않고 따로 보인다.

## 작업 방식
1. 코드를 쓰기 전에 무엇을 바꿀지 1~2줄로 요약한다.
2. 인사말, 사과, 부연 설명 없이 바로 본론으로 들어간다.
3. 요청하지 않은 기존 코드와 주석을 지우거나 축약하지 않는다.
4. 한 번에 한 단계(TODO.md 기준)씩 진행한다. 범위를 벗어나는 수정이 필요하면 먼저 묻는다.
5. DB 스키마 변경은 항상 `supabase/migrations/`에 새 SQL 파일로 만든다. 기존 마이그레이션은 고치지 않는다.
6. 패키지를 추가하기 전에 이유를 한 줄로 밝힌다.

## 완료 확인
작업을 끝냈다고 보고하기 전에:
- `npm run build`가 오류 없이 통과하는지 확인한다.
- 로직을 바꿨으면 관련 테스트를 추가하거나 고치고 `npm run test`를 돌린다.
- UI를 바꿨으면 화면 폭 360px에서 깨지지 않는지, 터치 영역이 44px 이상인지 확인한다.
- `TODO.md`의 구현 완료, 진행 예정, 알려진 버그를 갱신한다.
- 단계가 끝나면 커밋 메시지 초안을 제안한다. 커밋은 사용자가 요청할 때만 한다.
