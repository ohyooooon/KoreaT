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
