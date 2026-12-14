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
};
