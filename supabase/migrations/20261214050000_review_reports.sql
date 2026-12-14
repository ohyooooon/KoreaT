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
