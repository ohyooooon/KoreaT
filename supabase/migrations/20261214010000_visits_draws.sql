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
