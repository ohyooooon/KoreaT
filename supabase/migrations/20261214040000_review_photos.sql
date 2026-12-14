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
