-- 국내 여행 지도: 처음 한 번 실행하는 전체 설정 (자동 생성 파일, 직접 고치지 말 것)
-- 만드는 법: npm run db:bundle (supabase/migrations/ 파일을 이름 순서대로 합침)
-- 포함: 20261214000000_profiles.sql, 20261214010000_visits_draws.sql, 20261214020000_draws_gu_code.sql, 20261214030000_reviews.sql, 20261214040000_review_photos.sql, 20261214050000_review_reports.sql

-- ===== 20261214000000_profiles.sql =====
-- 3단계: 프로필(닉네임)
-- 화면에는 닉네임만 보인다. 이메일 등 소셜 계정 정보는 auth.users에만 있고 여기에 복사하지 않는다.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- src/config/appConfig.js의 nickname 규칙과 같게
  constraint profiles_nickname_length check (char_length(nickname) between 2 and 12),
  constraint profiles_nickname_chars check (nickname ~ '^[가-힣A-Za-z0-9_]+( [가-힣A-Za-z0-9_]+)*$')
);

-- 닉네임은 대소문자 구분 없이 고유
create unique index profiles_nickname_key on public.profiles (lower(nickname));

create function public.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- RLS: 닉네임은 누구나 읽고(후기 작성자 표시), 쓰기와 수정은 본인만. 삭제는 탈퇴 때 auth.users 삭제로 함께 지워진다.
alter table public.profiles enable row level security;

create policy "profiles_select_all" on public.profiles
  for select to anon, authenticated
  using (true);

create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- ===== 20261214010000_visits_draws.sql =====
-- 4단계: 다녀온 곳(visits)과 뽑기 이력(draws)
-- 둘 다 본인만 읽고 쓴다. user_id는 기본값 auth.uid()라 클라이언트가 보내지 않아도 되고, 남의 id로는 정책에 막힌다.

create table public.visits (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  region_code text not null check (region_code ~ '^[0-9]{5}$'),
  visited_at timestamptz not null default now(),
  primary key (user_id, region_code)
);

alter table public.visits enable row level security;

create policy "visits_select_own" on public.visits
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "visits_insert_own" on public.visits
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "visits_delete_own" on public.visits
  for delete to authenticated
  using ((select auth.uid()) = user_id);

create table public.draws (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  region_code text not null check (region_code ~ '^[0-9]{5}$'),
  dong_code text check (dong_code ~ '^[0-9]{10}$'), -- 읍면동 뽑기면 행정동 코드
  method text not null check (char_length(method) <= 20),
  scope text not null check (char_length(scope) <= 20),
  created_at timestamptz not null default now()
);

create index draws_user_created_idx on public.draws (user_id, created_at desc);

alter table public.draws enable row level security;

create policy "draws_select_own" on public.draws
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "draws_insert_own" on public.draws
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- 이력 지우기(내 기록 화면에서)용
create policy "draws_delete_own" on public.draws
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ===== 20261214020000_draws_gu_code.sql =====
-- 광역시 2차 뽑기를 구 단위로 바꿈 (2026-12-14). draws.dong_code에 구 코드(시군구 5자리)도 들어간다.
-- 읍면동은 행정동 코드 10자리, 구는 5자리.
alter table public.draws drop constraint draws_dong_code_check;
alter table public.draws add constraint draws_dong_code_check check (dong_code ~ '^[0-9]{5}([0-9]{5})?$');
comment on column public.draws.dong_code is '2차 뽑기 결과: 읍면동 코드(10자리) 또는 광역시 구 코드(5자리)';

-- ===== 20261214030000_reviews.sql =====
-- 5단계: 후기 (사진은 6단계, 신고는 7단계에서 이 테이블에 이어 붙인다)
-- 누구나 읽고(숨김 제외), 쓰기, 고치기, 지우기는 본인만. 지역 이름은 저장하지 않고 코드만 (이름은 앱의 src/data에서).

create table public.reviews (
  id bigint generated always as identity primary key,
  -- profiles를 참조해야 목록에서 작성자 닉네임을 같이 불러올 수 있다 (profiles는 auth.users 삭제 때 함께 지워짐)
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  region_code text not null check (region_code ~ '^[0-9]{5}$'),
  -- 읍면동(10자리) 또는 광역시 구(5자리). 선택
  dong_code text check (dong_code ~ '^[0-9]{5}([0-9]{5})?$'),
  visited_on date not null check (visited_on >= date '1950-01-01' and visited_on <= current_date + 1),
  -- src/config/appConfig.js의 review.contentMin, contentMax와 같게
  content text not null check (char_length(btrim(content)) between 5 and 500),
  is_hidden boolean not null default false,
  report_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index reviews_region_created_idx on public.reviews (region_code, created_at desc) where not is_hidden;
create index reviews_author_created_idx on public.reviews (author_id, created_at desc);

-- 사용자가 직접 바꾸면 안 되는 칸(숨김, 신고 수, 작성자, 작성 시각)을 지키고, 너무 잦은 작성을 막는다.
-- 운영 함수(7단계, security definer)는 앱 역할(anon, authenticated)이 아니라서 이 제한을 받지 않는다.
create function public.reviews_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.is_hidden := false;
      new.report_count := 0;
      new.created_at := now();
      -- 작성 빈도 제한: 같은 사람이 30초 안에 또 쓰면 거절 (appConfig.review.rateLimitSeconds와 같게)
      if exists (
        select 1 from public.reviews
        where author_id = new.author_id and created_at > now() - interval '30 seconds'
      ) then
        raise exception 'rate_limited' using errcode = 'P0001';
      end if;
    else
      new.is_hidden := old.is_hidden;
      new.report_count := old.report_count;
      new.author_id := old.author_id;
      new.created_at := old.created_at;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger reviews_guard
  before insert or update on public.reviews
  for each row execute function public.reviews_guard();

alter table public.reviews enable row level security;

-- 숨김 글은 작성자 본인만 본다
create policy "reviews_select_visible" on public.reviews
  for select to anon, authenticated
  using (not is_hidden or (select auth.uid()) = author_id);

create policy "reviews_insert_own" on public.reviews
  for insert to authenticated
  with check ((select auth.uid()) = author_id);

create policy "reviews_update_own" on public.reviews
  for update to authenticated
  using ((select auth.uid()) = author_id)
  with check ((select auth.uid()) = author_id);

create policy "reviews_delete_own" on public.reviews
  for delete to authenticated
  using ((select auth.uid()) = author_id);

-- ===== 20261214040000_review_photos.sql =====
-- 6단계: 후기 사진
-- 파일은 Storage 버킷 review-photos에, 순서와 크기는 review_photos 테이블에 둔다.
-- 경로: {작성자 uid}/{후기 id}/{무작위}.webp (썸네일은 같은 폴더에 _t 붙여서)

create table public.review_photos (
  id bigint generated always as identity primary key,
  review_id bigint not null references public.reviews (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  path text not null,
  thumb_path text not null,
  width integer not null check (width between 1 and 4096),
  height integer not null check (height between 1 and 4096),
  sort smallint not null default 0 check (sort between 0 and 20),
  created_at timestamptz not null default now()
);

create index review_photos_review_idx on public.review_photos (review_id, sort);

-- 경로가 '작성자 uid/후기 id/'로 시작해야 한다 (남의 폴더나 다른 후기 폴더의 파일을 가리키지 못하게)
create function public.review_photo_path_ok(p text, author uuid, review bigint) returns boolean
language sql immutable
set search_path = ''
as $$
  select split_part(p, '/', 1) = author::text
     and split_part(p, '/', 2) = review::text
     and p ~ '^[0-9a-f-]{36}/[0-9]+/[A-Za-z0-9_-]+\.(webp|jpg)$';
$$;

alter table public.review_photos
  add constraint review_photos_path_check check (public.review_photo_path_ok(path, author_id, review_id)),
  add constraint review_photos_thumb_path_check check (public.review_photo_path_ok(thumb_path, author_id, review_id));

-- 장수 제한(appConfig.photo.maxCount와 같게)과 작성자, 경로 고정
create function public.review_photos_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.created_at := now();
      if (select count(*) from public.review_photos where review_id = new.review_id) >= 5 then
        raise exception 'too_many_photos' using errcode = 'P0001';
      end if;
    else
      -- 고칠 수 있는 것은 순서뿐
      new.review_id := old.review_id;
      new.author_id := old.author_id;
      new.path := old.path;
      new.thumb_path := old.thumb_path;
      new.width := old.width;
      new.height := old.height;
      new.created_at := old.created_at;
    end if;
  end if;
  return new;
end;
$$;

create trigger review_photos_guard
  before insert or update on public.review_photos
  for each row execute function public.review_photos_guard();

alter table public.review_photos enable row level security;

-- 후기를 볼 수 있으면 사진 목록도 본다 (숨김 후기의 사진은 작성자만)
create policy "review_photos_select_visible" on public.review_photos
  for select to anon, authenticated
  using (exists (
    select 1 from public.reviews r
    where r.id = review_id and (not r.is_hidden or r.author_id = (select auth.uid()))
  ));

-- 내 후기에만 붙인다
create policy "review_photos_insert_own" on public.review_photos
  for insert to authenticated
  with check (
    (select auth.uid()) = author_id
    and exists (select 1 from public.reviews r where r.id = review_id and r.author_id = (select auth.uid()))
  );

create policy "review_photos_update_own" on public.review_photos
  for update to authenticated
  using ((select auth.uid()) = author_id)
  with check ((select auth.uid()) = author_id);

create policy "review_photos_delete_own" on public.review_photos
  for delete to authenticated
  using ((select auth.uid()) = author_id);

-- Storage 버킷: 공개 읽기(주소에 무작위 이름이 들어가 짐작할 수 없음), 장당 2MB, WebP와 JPEG만
-- (appConfig.photo.maxBytes, types와 같게)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('review-photos', 'review-photos', true, 2097152, array['image/webp', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 올리기, 지우기는 첫 폴더가 내 uid인 경로만 (남의 폴더에 못 올림). 덮어쓰기(update)는 허용하지 않는다.
create policy "review_photos_storage_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'review-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 지우기 요청은 대상 파일을 먼저 조회하므로 내 폴더 조회 권한도 필요하다
create policy "review_photos_storage_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'review-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "review_photos_storage_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'review-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ===== 20261214050000_review_reports.sql =====
-- 7단계: 후기 신고와 자동 숨김
-- 신고는 한 계정당 글 하나에 한 번. 신고가 3번 쌓이면 글을 숨긴다 (appConfig.report.hideThreshold와 같게).
-- 숨긴 글은 작성자 본인만 본다 (reviews_select_visible 정책). 되살리기, 지우기는 운영자가 SQL로 (docs/OPERATIONS.md).

create table public.review_reports (
  id bigint generated always as identity primary key,
  review_id bigint not null references public.reviews (id) on delete cascade,
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- appConfig.report.reasons와 같게
  reason text not null check (reason in ('spam', 'abuse', 'privacy', 'inappropriate', 'other')),
  detail text check (char_length(detail) <= 200),
  created_at timestamptz not null default now(),
  unique (review_id, reporter_id)
);

create index review_reports_reporter_idx on public.review_reports (reporter_id, created_at desc);

-- 너무 잦은 신고 막기 (한 시간에 20번, appConfig.report.hourlyLimit과 같게)
create function public.review_reports_before() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.created_at := now();
    if (
      select count(*) from public.review_reports
      where reporter_id = new.reporter_id and created_at > now() - interval '1 hour'
    ) >= 20 then
      raise exception 'rate_limited' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

create trigger review_reports_before
  before insert on public.review_reports
  for each row execute function public.review_reports_before();

-- 신고 수를 세어 글에 적고, 기준을 넘으면 숨긴다.
-- 신고한 사람은 reviews를 고칠 권한이 없으므로 security definer(소유자 권한)로 실행한다.
create function public.review_reports_after() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  select count(*) into n from public.review_reports where review_id = new.review_id;
  update public.reviews
     set report_count = n,
         is_hidden = is_hidden or n >= 3
   where id = new.review_id;
  return null;
end;
$$;

revoke execute on function public.review_reports_after() from public, anon, authenticated;

create trigger review_reports_after
  after insert on public.review_reports
  for each row execute function public.review_reports_after();

-- 신고 수, 숨김이 바뀌어도 '고친 글'로 보이지 않게, updated_at은 글 내용이 바뀔 때만 바꾼다.
-- (20261214030000_reviews.sql의 reviews_guard를 바꿔 쓴다. 나머지 동작은 그대로)
create or replace function public.reviews_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.is_hidden := false;
      new.report_count := 0;
      new.created_at := now();
      -- 작성 빈도 제한: 같은 사람이 30초 안에 또 쓰면 거절 (appConfig.review.rateLimitSeconds와 같게)
      if exists (
        select 1 from public.reviews
        where author_id = new.author_id and created_at > now() - interval '30 seconds'
      ) then
        raise exception 'rate_limited' using errcode = 'P0001';
      end if;
    else
      new.is_hidden := old.is_hidden;
      new.report_count := old.report_count;
      new.author_id := old.author_id;
      new.created_at := old.created_at;
    end if;
  end if;
  if tg_op = 'INSERT' then
    new.updated_at := now();
  elsif (new.content, new.visited_on, new.dong_code) is distinct from (old.content, old.visited_on, old.dong_code) then
    new.updated_at := now();
  else
    new.updated_at := old.updated_at;
  end if;
  return new;
end;
$$;

alter table public.review_reports enable row level security;

-- 내가 한 신고만 본다 ('신고함' 표시용). 누가 신고했는지는 작성자도 모른다
create policy "review_reports_select_own" on public.review_reports
  for select to authenticated
  using ((select auth.uid()) = reporter_id);

-- 볼 수 있는(숨기지 않은) 남의 글만 신고한다. reviews 조회에도 RLS가 걸려 숨긴 글은 찾지 못한다
create policy "review_reports_insert_own" on public.review_reports
  for insert to authenticated
  with check (
    (select auth.uid()) = reporter_id
    and exists (
      select 1 from public.reviews r
      where r.id = review_id and r.author_id <> (select auth.uid()) and not r.is_hidden
    )
  );

-- 고치기, 지우기 정책은 두지 않는다 (신고 취소 없음)

-- 운영자용 신고 목록. API로 열리지 않는 admin 스키마에 두고 앱 역할에는 권한을 주지 않는다.
create schema if not exists admin;
revoke all on schema admin from public, anon, authenticated;

create view admin.report_queue as
select
  r.id as review_id,
  r.region_code,
  r.is_hidden,
  r.report_count,
  p.nickname as author,
  left(r.content, 80) as content_preview,
  r.created_at,
  (select string_agg(rr.reason, ', ' order by rr.created_at) from public.review_reports rr where rr.review_id = r.id) as reasons,
  (select max(rr.created_at) from public.review_reports rr where rr.review_id = r.id) as last_reported_at
from public.reviews r
join public.profiles p on p.id = r.author_id
where r.report_count > 0
order by r.is_hidden desc, last_reported_at desc;

revoke all on admin.report_queue from public, anon, authenticated;
