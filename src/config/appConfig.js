// 앱 전반의 수치와 제한값 (로그인, 닉네임 등). 화면 문구는 ui/에 둔다.
export const appConfig = {
  auth: {
    // 로그인 버튼 순서. id는 Supabase Auth의 provider 이름
    providers: ['kakao', 'google'],
    // 로그인하러 갔다가 돌아와서 이어 할 동작을 적어 두는 sessionStorage 키와 유효 시간
    pendingKey: 'koreat:auth:pending',
    pendingTtlMs: 10 * 60 * 1000,
  },
  // 닉네임 규칙. supabase/migrations의 profiles 제약 조건과 같게 맞춘다.
  nickname: {
    minLength: 2,
    maxLength: 12,
    // 한글, 영문, 숫자, 밑줄. 단어 사이 띄어쓰기 한 칸 허용
    pattern: /^[가-힣A-Za-z0-9_]+( [가-힣A-Za-z0-9_]+)*$/,
    // 자동 제안: '형용사 동물 숫자' (예: 느긋한 수달 4821)
    // 형용사, 동물은 3글자 이하 (3+1+3+1+4 = 12자 상한)
    adjectives: ['느긋한', '설레는', '반가운', '배고픈', '용감한', '졸린', '신난', '조용한', '씩씩한', '꼼꼼한', '행복한', '든든한'],
    animals: ['수달', '고래', '두루미', '너구리', '다람쥐', '고양이', '펭귄', '여우', '부엉이', '거북이', '판다', '알파카'],
    suffixDigits: 4,
  },
  // 후기 (5단계). 글자 수와 작성 빈도는 supabase/migrations의 reviews 제약, 트리거와 같게 맞춘다.
  review: {
    contentMin: 5,
    contentMax: 500,
    pageSize: 20,
    rateLimitSeconds: 30,
    // 방문 날짜로 고를 수 있는 가장 이른 날
    minVisitDate: '1950-01-01',
  },
  // 신고 (7단계). DB 마이그레이션 20261214050000_review_reports.sql의 값과 같게
  report: {
    hideThreshold: 3, // 이만큼 신고가 쌓이면 글을 숨김
    // 신고 사유 (DB check 목록과 같게). 화면 문구는 ui/review/reportSheet.js
    reasons: ['spam', 'abuse', 'privacy', 'inappropriate', 'other'],
    detailMax: 200, // 덧붙이는 설명 길이
    hourlyLimit: 20, // 한 사람이 한 시간에 할 수 있는 신고 수
  },
  // 후기 사진 (6단계). DB 마이그레이션 20261214040000_review_photos.sql의 상한과 같게
  photo: {
    maxCount: 5, // 후기 하나에 붙일 수 있는 장수
    maxEdge: 1600, // 원본을 줄일 긴 변(px)
    thumbEdge: 480, // 목록용 썸네일 긴 변(px)
    maxBytes: 2 * 1024 * 1024, // 장당 상한 (Storage 버킷 file_size_limit과 같게)
    // 이 순서로 품질을 낮춰 가며 상한 안에 들 때까지 인코딩
    qualities: [0.82, 0.7, 0.55],
    // 먼저 시도할 형식. 브라우저가 못 만들면 다음 형식으로 (Safari는 WebP 인코딩 미지원)
    types: ['image/webp', 'image/jpeg'],
    bucket: 'review-photos',
    // 한 번에 동시에 올리는 파일 수
    uploadConcurrency: 2,
  },
};
