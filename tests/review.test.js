import { describe, it, expect } from 'vitest';
import { validateReview, formatVisitDate, todayISO } from '../src/core/review/review.js';

describe('후기 검사', () => {
  const today = '2026-12-14';
  it('내용 길이', () => {
    expect(validateReview({ content: ' 좋아 ', visitedOn: today }, { today })).toMatchObject({ ok: false, reason: 'short' });
    expect(validateReview({ content: '가'.repeat(501), visitedOn: today }, { today })).toMatchObject({ ok: false, reason: 'long' });
    expect(validateReview({ content: '  바다가 예뻐요  ', visitedOn: today }, { today })).toEqual({ ok: true, value: { content: '바다가 예뻐요', visitedOn: today } });
  });
  it('방문 날짜: 빈 값, 미래, 너무 옛날', () => {
    const content = '바다가 예뻐요';
    expect(validateReview({ content, visitedOn: '' }, { today })).toMatchObject({ ok: false, field: 'visitedOn', reason: 'invalid' });
    expect(validateReview({ content, visitedOn: '2026-12-15' }, { today })).toMatchObject({ ok: false, reason: 'future' });
    expect(validateReview({ content, visitedOn: '1949-12-31' }, { today })).toMatchObject({ ok: false, reason: 'invalid' });
  });
  it('날짜 표시: 올해는 연도 생략', () => {
    expect(formatVisitDate('2026-12-01', '2026-12-14')).toBe('12월 1일 방문');
    expect(formatVisitDate('2025-03-09', '2026-12-14')).toBe('2025년 3월 9일 방문');
  });
  it('오늘 날짜 형식', () => {
    expect(todayISO(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});
