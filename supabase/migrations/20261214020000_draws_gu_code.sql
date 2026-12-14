-- 광역시 2차 뽑기를 구 단위로 바꿈 (2026-12-14). draws.dong_code에 구 코드(시군구 5자리)도 들어간다.
-- 읍면동은 행정동 코드 10자리, 구는 5자리.
alter table public.draws drop constraint draws_dong_code_check;
alter table public.draws add constraint draws_dong_code_check check (dong_code ~ '^[0-9]{5}([0-9]{5})?$');
comment on column public.draws.dong_code is '2차 뽑기 결과: 읍면동 코드(10자리) 또는 광역시 구 코드(5자리)';
