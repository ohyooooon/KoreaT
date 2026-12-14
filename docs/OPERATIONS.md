# 운영 (신고 처리)

Supabase 대시보드의 **SQL Editor**에서 실행한다. 대시보드는 관리자 권한이라 RLS와 앱 제한을 받지 않는다.
앱(브라우저)에서는 이 작업을 할 수 없다.

## 신고 목록 보기
```sql
select * from admin.report_queue;
```
- `is_hidden = true`: 신고가 3번 쌓여 자동으로 숨긴 글 (작성자 본인에게만 보임)
- `reasons`: 신고 사유 (spam 광고, abuse 욕설, privacy 개인정보, inappropriate 부적절한 사진, other 기타)

신고에 적힌 설명까지 보려면:
```sql
select reason, detail, created_at from public.review_reports where review_id = 123 order by created_at;
```

## 숨기기 (신고 수와 관계없이)
```sql
update public.reviews set is_hidden = true where id = 123;
```

## 되살리기 (잘못된 신고일 때)
신고 기록을 지우고 숫자를 0으로 돌린다. 지우지 않으면 다음 신고 한 번에 다시 숨겨진다.
```sql
delete from public.review_reports where review_id = 123;
update public.reviews set is_hidden = false, report_count = 0 where id = 123;
```

## 지우기
글을 지우면 사진 행과 신고 기록도 같이 지워진다. 사진 파일은 Storage에서 따로 지운다.
```sql
-- 1. 지울 사진 파일 경로 확인
select path, thumb_path from public.review_photos where review_id = 123;
-- 2. 글 지우기
delete from public.reviews where id = 123;
```
그다음 Storage, review-photos 버킷에서 1번의 파일(폴더 `{작성자 uid}/123/`)을 지운다.
