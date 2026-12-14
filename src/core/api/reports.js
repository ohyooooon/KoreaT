// 후기 신고 (review_reports 테이블). Supabase 호출만.
// 서버 설정이 없을 때(claude.ai 미리보기)는 메모리에만 둔다. 미리보기 글은 모두 내 글이라 실제로는 신고할 일이 없다.
import { supabase } from './client.js';
import { getUser } from '../auth/session.js';

export class AlreadyReportedError extends Error {
  constructor() {
    super('이미 신고함');
    this.name = 'AlreadyReportedError';
  }
}

// 숨겨졌거나 지워진 글, 내 글 (RLS 정책에 걸림)
export class NotReportableError extends Error {
  constructor() {
    super('신고할 수 없는 글');
    this.name = 'NotReportableError';
  }
}

export class ReportRateLimitError extends Error {
  constructor() {
    super('너무 자주 신고함');
    this.name = 'ReportRateLimitError';
  }
}

/** Postgres 오류 → 앱 오류 (테스트용으로 내보냄) */
export function mapReportError(error) {
  if (error?.code === '23505') return new AlreadyReportedError();
  if (error?.code === '42501' || error?.code === '23503') return new NotReportableError();
  if (String(error?.message ?? '').includes('rate_limited')) return new ReportRateLimitError();
  return error;
}

const memory = new Set(); // 미리보기: 신고한 글 id

/** @param {number} reviewId @param {{ reason: string, detail?: string|null }} report */
export async function reportReview(reviewId, { reason, detail = null }) {
  if (!supabase) {
    if (memory.has(reviewId)) throw new AlreadyReportedError();
    memory.add(reviewId);
    return;
  }
  // 응답 본문은 받지 않는다 (내 신고만 읽을 수 있어 select가 붙으면 불필요한 조회)
  const { error } = await supabase.from('review_reports').insert({ review_id: reviewId, reason, detail: detail || null });
  if (error) throw mapReportError(error);
}

/** 이 글들 중 내가 신고한 글 id. 로그인 안 했으면 빈 집합 */
export async function listMyReported(reviewIds) {
  if (!reviewIds.length) return new Set();
  if (!supabase) return new Set(reviewIds.filter((id) => memory.has(id)));
  if (!getUser()) return new Set();
  const { data, error } = await supabase.from('review_reports').select('review_id').in('review_id', reviewIds);
  if (error) throw error;
  return new Set(data.map((r) => r.review_id));
}
