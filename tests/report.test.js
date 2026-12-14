import { describe, it, expect } from 'vitest';
import { validateReport } from '../src/core/review/review.js';
import { mapReportError, AlreadyReportedError, NotReportableError, ReportRateLimitError } from '../src/core/api/reports.js';

const cfg = { reasons: ['spam', 'other'], detailMax: 10 };

describe('validateReport', () => {
  it('사유가 없거나 목록 밖이면 noReason', () => {
    expect(validateReport({ reason: undefined }, cfg)).toEqual({ ok: false, reason: 'noReason' });
    expect(validateReport({ reason: 'hack' }, cfg)).toEqual({ ok: false, reason: 'noReason' });
  });
  it('기타는 설명이 있어야 한다', () => {
    expect(validateReport({ reason: 'other', detail: '  ' }, cfg)).toEqual({ ok: false, reason: 'detailNeeded' });
    expect(validateReport({ reason: 'other', detail: ' 이상해요 ' }, cfg)).toEqual({ ok: true, value: { reason: 'other', detail: '이상해요' } });
  });
  it('설명은 선택이고 길이 제한이 있다', () => {
    expect(validateReport({ reason: 'spam', detail: '' }, cfg)).toEqual({ ok: true, value: { reason: 'spam', detail: null } });
    expect(validateReport({ reason: 'spam', detail: '가'.repeat(11) }, cfg)).toEqual({ ok: false, reason: 'detailLong' });
  });
});

describe('mapReportError', () => {
  it('중복 신고(unique 위반)', () => {
    expect(mapReportError({ code: '23505' })).toBeInstanceOf(AlreadyReportedError);
  });
  it('RLS 위반(숨김, 내 글)과 지워진 글', () => {
    expect(mapReportError({ code: '42501' })).toBeInstanceOf(NotReportableError);
    expect(mapReportError({ code: '23503' })).toBeInstanceOf(NotReportableError);
  });
  it('빈도 제한', () => {
    expect(mapReportError({ code: 'P0001', message: 'rate_limited' })).toBeInstanceOf(ReportRateLimitError);
  });
  it('나머지는 그대로', () => {
    const e = { code: '500', message: 'x' };
    expect(mapReportError(e)).toBe(e);
  });
});
