import { describe, it, expect } from 'vitest';
import { recentFromHistory } from '../src/core/draw/weighted.js';

describe('서버 이력 → 최근 목록', () => {
  it('최신이 앞인 이력을 최신이 뒤인 목록으로, 시군과 읍면동을 나눠 담는다', () => {
    const history = [
      { regionCode: '47130', dongCode: '4713025000' }, // 가장 최근
      { regionCode: '47130', dongCode: null },
      { regionCode: '11000', dongCode: null },
      { regionCode: '47130', dongCode: '4713011000' },
      { regionCode: '50110', dongCode: null },
    ];
    const { recent, subRecent } = recentFromHistory(history, { size: 12, subSize: 8 });
    expect(recent).toEqual(['50110', '11000', '47130']);
    expect(subRecent.get('47130')).toEqual(['4713011000', '4713025000']);
  });
  it('개수 상한과 중복 제거', () => {
    const history = ['a', 'b', 'a', 'c', 'd'].map((c) => ({ regionCode: c, dongCode: null }));
    expect(recentFromHistory(history, { size: 3, subSize: 8 }).recent).toEqual(['c', 'b', 'a']);
  });
});
