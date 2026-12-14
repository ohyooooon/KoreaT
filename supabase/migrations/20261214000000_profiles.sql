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
