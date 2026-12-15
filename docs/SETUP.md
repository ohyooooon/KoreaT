# 로그인과 배포 설정 (Supabase, 카카오, 구글, GitHub Pages)

코드는 준비돼 있고, 아래 설정은 각 서비스 사이트에서 직접 해야 한다. 순서대로 하면 된다.
`<도메인>`은 웹 주소의 도메인 `ohyooooon.github.io`, `<앱 주소>`는 `https://ohyooooon.github.io/KoreaT/`,
`<ref>`는 Supabase 프로젝트 주소의 앞부분(예: `abcdxyz`)이다.
(2026-12-15 배포를 Vercel 대신 GitHub Pages로 정함. Vercel을 쓰게 되면 4-1의 Vercel 메모 참고)

## 1. Supabase 프로젝트
1. https://supabase.com → New project. Region은 **Northeast Asia (Seoul)**.
2. Project Settings → API (또는 Data API)에서 두 값을 복사한다.
   - Project URL → `VITE_SUPABASE_URL`
   - anon / public 키 → `VITE_SUPABASE_ANON_KEY`
   - **service_role 키는 어디에도 넣지 않는다.**
3. 테이블 만들기: SQL Editor에 **`supabase/setup-all.sql` 하나를 통째로** 붙여 넣고 Run. 아래 6개 파일을 순서대로 합친 것이다 (`npm run db:bundle`로 만듦).
   나중에 마이그레이션이 추가되면 처음 설정을 이미 한 DB에는 새 파일만 따로 실행한다.
   - `20261214000000_profiles.sql` (닉네임)
   - `20261214010000_visits_draws.sql` (다녀온 곳, 뽑기 이력)
   - `20261214020000_draws_gu_code.sql` (광역시 구 뽑기 이력)
   - `20261214030000_reviews.sql` (후기)
   - `20261214040000_review_photos.sql` (후기 사진, Storage 버킷 `review-photos`와 업로드 권한까지 만든다)
   - `20261214050000_review_reports.sql` (신고와 자동 숨김. 신고 처리 방법은 `docs/OPERATIONS.md`)
   (CLI를 쓰면 `npx supabase link --project-ref <ref>` 뒤 `npx supabase db push`)
4. Authentication → URL Configuration
   - Site URL: `<앱 주소>` (`https://ohyooooon.github.io/KoreaT/`)
   - Redirect URLs에 추가: `https://ohyooooon.github.io/KoreaT/**`, `http://localhost:5173/**`

## 2. 카카오 로그인
1. https://developers.kakao.com → 내 애플리케이션 → 애플리케이션 추가 (앱 이름: 국내 여행 지도).
2. 앱 키의 **REST API 키**를 복사한다 (Supabase의 Client ID).
3. 카카오 로그인 → 활성화 ON, Redirect URI에 `https://<ref>.supabase.co/auth/v1/callback` 추가.
4. 카카오 로그인 → 보안 → Client Secret 코드 생성, 활성화 상태 '사용함'. 이 값이 Supabase의 Client Secret.
5. 동의항목: Supabase가 카카오에 **닉네임, 프로필 사진, 카카오계정(이메일)** 세 가지를 기본으로 요청한다. 세 항목을 모두 설정해야 로그인 오류(KOE205)가 나지 않는다.
   - 이메일 항목은 비즈 앱이어야 열린다. 앱 설정 → 비즈니스에서 **개인 개발자 비즈 앱**으로 전환(본인 인증만으로 가능).
   - 받은 카카오 닉네임, 사진, 이메일은 앱 화면에 쓰지 않는다. 화면에는 우리 앱에서 정한 닉네임만 보인다.
6. Supabase → Authentication → Sign In / Providers → Kakao: 켜고 REST API 키, Client Secret 입력.

## 3. 구글 로그인
1. https://console.cloud.google.com → 새 프로젝트.
2. Google 인증 플랫폼(OAuth 동의 화면): 외부(External), 앱 이름, 지원 이메일, 승인된 도메인에 `<도메인>`과 `supabase.co`.
3. 클라이언트 → 클라이언트 만들기 → 웹 애플리케이션
   - 승인된 JavaScript 원본: `https://ohyooooon.github.io`, `http://localhost:5173`
   - 승인된 리디렉션 URI: `https://<ref>.supabase.co/auth/v1/callback`
4. 받은 클라이언트 ID, 보안 비밀을 Supabase → Providers → Google에 입력하고 켠다.
5. 테스트 중에는 동의 화면의 '테스트 사용자'만 로그인된다. 모두 쓰게 하려면 '앱 게시'.

## 4. 웹 주소에 로그인 켜기 (GitHub Pages)
`main`에 올라오면 `.github/workflows/pages.yml`이 빌드해서 `<앱 주소>`에 올린다. 두 값을 넣으면 로그인이 켜진다.
1. GitHub 저장소 → Settings → Secrets and variables → Actions → **Variables** 탭 → New repository variable
   - `VITE_SUPABASE_URL` = Project URL
   - `VITE_SUPABASE_ANON_KEY` = anon / public 키 (공개용 키라 Variables에 둬도 된다. **service_role 키는 넣지 않는다**)
2. Actions → Deploy to GitHub Pages → Run workflow (또는 main에 아무 변경이나 올라오면 자동)

### 4-1. Vercel 메모 (지금은 쓰지 않음)
1. https://vercel.com → Add New → Project → GitHub의 `ohyooooon/KoreaT` 가져오기 (Vercel GitHub 앱 권한 허용).
2. Framework Preset은 **Vite**로 자동 인식된다. Build Command `npm run build`, Output Directory `dist` (기본값 그대로).
3. Environment Variables에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` 추가 (Production, Preview 둘 다).
4. Deploy. 지금 작업 브랜치(`claude/great-mayer-p0ljuk`)는 미리보기 주소로 배포된다. 정식 주소(`<도메인>`)는 기본 브랜치(main)에 합쳐진 코드로 배포된다.
5. 배포 주소가 정해지면 1-4, 3-3의 `<도메인>`을 그 주소로 채운다.

## 5. 내 컴퓨터에서 실행
```
cp .env.example .env.local   # 두 값을 채운다
npm install
npm run dev                  # http://localhost:5173
```
환경 변수가 없으면 로그인 버튼이 숨겨지고 로그인 없이 지금처럼 동작한다 (claude.ai 미리보기도 이 상태).

## 확인
- 헤더 오른쪽 사람 버튼 → 카카오, 구글로 로그인 → 닉네임 정하기 → 버튼에 닉네임 첫 글자.
- 로그아웃 상태에서 깃발 → 로그인 창 → 로그인하고 돌아오면 그 지역이 열리고 깃발이 꽂힌다.
- 깃발을 꽂으면 `visits`에, 뽑기를 하면 `draws`에 행이 생긴다. 다른 기기에서 같은 계정으로 로그인하면 같은 곳이 체크돼 있다.
- Supabase Table Editor의 `profiles`에 닉네임이 생긴다. 다른 계정으로 같은 닉네임을 쓰면 '이미 누가 쓰고 있어요'.
