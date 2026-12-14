// 후기 검사, 날짜 표시. DOM, 서버와 무관한 순수 함수.
import { appConfig } from '../../config/appConfig.js';

// 오늘 날짜 'YYYY-MM-DD' (기기 시간대 기준)
export function todayISO(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/**
 * @returns {{ ok: true, value: { content: string, visitedOn: string } } | { ok: false, field: 'content'|'visitedOn', reason: string }}
 */
export function validateReview({ content, visitedOn }, { today = todayISO(), cfg = appConfig.review } = {}) {
  const text = String(content ?? '').trim();
  const len = [...text].length;
  if (len < cfg.contentMin) return { ok: false, field: 'content', reason: 'short' };
  if (len > cfg.contentMax) return { ok: false, field: 'content', reason: 'long' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(visitedOn ?? '') || Number.isNaN(Date.parse(visitedOn))) {
    return { ok: false, field: 'visitedOn', reason: 'invalid' };
  }
  if (visitedOn > today) return { ok: false, field: 'visitedOn', reason: 'future' };
  if (visitedOn < cfg.minVisitDate) return { ok: false, field: 'visitedOn', reason: 'invalid' };
  return { ok: true, value: { content: text, visitedOn } };
}

// 방문 날짜 표시: 올해면 '12월 1일 방문', 아니면 '2025년 12월 1일 방문'
export function formatVisitDate(visitedOn, today = todayISO()) {
  const [y, m, d] = visitedOn.split('-').map(Number);
  const year = y === Number(today.slice(0, 4)) ? '' : `${y}년 `;
  return `${year}${m}월 ${d}일 방문`;
}

/**
 * 신고 입력 검사 (7단계). 기타 사유는 설명이 있어야 한다.
 * @returns {{ ok: true, value: { reason: string, detail: string|null } } | { ok: false, reason: 'noReason'|'detailNeeded'|'detailLong' }}
 */
export function validateReport({ reason, detail }, cfg = appConfig.report) {
  if (!cfg.reasons.includes(reason)) return { ok: false, reason: 'noReason' };
  const text = String(detail ?? '').trim();
  if ([...text].length > cfg.detailMax) return { ok: false, reason: 'detailLong' };
  if (reason === 'other' && !text) return { ok: false, reason: 'detailNeeded' };
  return { ok: true, value: { reason, detail: text || null } };
}
