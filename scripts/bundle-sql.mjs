// supabase/migrations/의 SQL을 이름 순서대로 이어 붙여 supabase/setup-all.sql 하나로 만든다.
// Supabase SQL Editor에 한 번만 붙여 넣으면 테이블, 권한(RLS), 사진 저장소까지 모두 만들어진다.
// 마이그레이션을 추가하면 `npm run db:bundle`로 다시 만든다. (이미 적용한 DB에는 새 마이그레이션 파일만 따로 실행)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = 'supabase/migrations';
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const parts = files.map((f) => `-- ===== ${f} =====\n${readFileSync(join(dir, f), 'utf8').trim()}\n`);
const head = [
  '-- 국내 여행 지도: 처음 한 번 실행하는 전체 설정 (자동 생성 파일, 직접 고치지 말 것)',
  '-- 만드는 법: npm run db:bundle (supabase/migrations/ 파일을 이름 순서대로 합침)',
  `-- 포함: ${files.join(', ')}`,
  '',
].join('\n');
writeFileSync('supabase/setup-all.sql', `${head}\n${parts.join('\n')}`);
console.log(`supabase/setup-all.sql: ${files.length}개 파일`);
