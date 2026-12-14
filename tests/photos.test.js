import { describe, it, expect, vi } from 'vitest';
import { hasMetadata } from '../src/core/photos/metadata.js';
import { fitSize, remainingSlots, encodeAt, encodePhoto, PhotoTooLargeError, PhotoReadError } from '../src/core/photos/encode.js';
import { saveReview } from '../src/core/review/save.js';

const bytes = (...parts) => Uint8Array.from(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)));
const le32 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255];

describe('hasMetadata', () => {
  const sos = [0xff, 0xda, 0x00, 0x02];
  it('EXIF(APP1)가 있는 JPEG는 true', () => {
    expect(hasMetadata(bytes([0xff, 0xd8], [0xff, 0xe1, 0x00, 0x08], 'Exif', [0, 0], sos))).toBe(true);
  });
  it('XMP가 있는 JPEG는 true', () => {
    expect(hasMetadata(bytes([0xff, 0xd8], [0xff, 0xe1, 0x00, 0x1d], 'http://ns.adobe.com/xap/1.0/', [0], sos))).toBe(true);
  });
  it('JFIF만 있는 JPEG(canvas가 만든 것)는 false', () => {
    expect(hasMetadata(bytes([0xff, 0xd8], [0xff, 0xe0, 0x00, 0x07], 'JFIF', [0], sos, [0xff, 0xe1]))).toBe(false);
  });
  it('EXIF 청크가 있는 WebP는 true', () => {
    expect(hasMetadata(bytes('RIFF', le32(20), 'WEBP', 'VP8 ', le32(2), [0, 0], 'EXIF', le32(2), [0, 0]))).toBe(true);
  });
  it('VP8X에 EXIF 표시가 있는 WebP는 true', () => {
    expect(hasMetadata(bytes('RIFF', le32(22), 'WEBP', 'VP8X', le32(10), [0x08, 0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe(true);
  });
  it('메타데이터 없는 WebP는 false', () => {
    expect(hasMetadata(bytes('RIFF', le32(14), 'WEBP', 'VP8 ', le32(2), [0, 0]))).toBe(false);
  });
  it('모르는 형식은 올리지 않게 true', () => {
    expect(hasMetadata(bytes([0x89], 'PNG'))).toBe(true);
  });
});

describe('fitSize, remainingSlots', () => {
  it('긴 변을 줄이고 비율을 지킨다', () => {
    expect(fitSize(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitSize(3000, 4000, 480)).toEqual({ width: 360, height: 480 });
  });
  it('작은 사진은 키우지 않는다', () => {
    expect(fitSize(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });
  it('남은 장수', () => {
    expect(remainingSlots(3, 5)).toBe(2);
    expect(remainingSlots(7, 5)).toBe(0);
  });
});

// 가짜 canvas: 형식과 품질에 따라 정해진 크기의 Blob을 돌려준다
function fakeCanvas({ supports = ['image/webp', 'image/jpeg'], sizeOf = () => 100 } = {}) {
  return (w, h) => ({
    width: w,
    height: h,
    getContext: () => ({ fillRect() {}, drawImage() {}, set fillStyle(_) {} }),
    convertToBlob: async ({ type, quality }) => {
      const t = supports.includes(type) ? type : 'image/png';
      return { type: t, size: sizeOf(t, quality, w, h) };
    },
  });
}
const cfg = { maxEdge: 1600, thumbEdge: 480, maxBytes: 1000, qualities: [0.8, 0.6, 0.4], types: ['image/webp', 'image/jpeg'] };
const bitmap = { width: 4000, height: 2000, close: vi.fn() };

describe('encodeAt', () => {
  it('WebP를 못 만들면 JPEG로', async () => {
    const r = await encodeAt(bitmap, 1600, cfg, fakeCanvas({ supports: ['image/jpeg'] }));
    expect(r.type).toBe('image/jpeg');
    expect([r.width, r.height]).toEqual([1600, 800]);
  });
  it('상한을 넘으면 품질을 낮춘다', async () => {
    const qs = [];
    const r = await encodeAt(bitmap, 1600, cfg, fakeCanvas({ sizeOf: (t, q) => (qs.push(q), q > 0.5 ? 2000 : 900) }));
    expect(qs).toEqual([0.8, 0.6, 0.4]);
    expect(r.blob.size).toBe(900);
  });
  it('가장 낮은 품질도 넘으면 PhotoTooLargeError', async () => {
    await expect(encodeAt(bitmap, 1600, cfg, fakeCanvas({ sizeOf: () => 5000 }))).rejects.toBeInstanceOf(PhotoTooLargeError);
  });
});

describe('encodePhoto', () => {
  it('원본과 썸네일을 만들고 비트맵을 닫는다', async () => {
    const bmp = { width: 3000, height: 4000, close: vi.fn() };
    const create = vi.fn(async () => bmp);
    const r = await encodePhoto({}, cfg, { makeCanvas: fakeCanvas(), createImageBitmap: create });
    expect(create.mock.calls[0][1]).toEqual({ imageOrientation: 'from-image' });
    expect([r.main.width, r.main.height]).toEqual([1200, 1600]);
    expect([r.thumb.width, r.thumb.height]).toEqual([360, 480]);
    expect(bmp.close).toHaveBeenCalled();
  });
  it('읽지 못하면 PhotoReadError', async () => {
    const create = async () => {
      throw new Error('bad');
    };
    await expect(encodePhoto({}, cfg, { makeCanvas: fakeCanvas(), createImageBitmap: create })).rejects.toBeInstanceOf(PhotoReadError);
  });
});

describe('saveReview', () => {
  const data = { dongCode: null, visitedOn: '2026-12-01', content: '좋았어요 정말' };
  const api = (over = {}) => ({
    createReview: vi.fn(async () => ({ id: 7, photos: [] })),
    updateReview: vi.fn(async (id) => ({ id, photos: [] })),
    deleteReview: vi.fn(async () => {}),
    syncPhotos: vi.fn(async () => [{ id: 1 }]),
    ...over,
  });
  const newPhoto = { encoded: { main: {}, thumb: {} } };

  it('새 글: 글 저장 뒤 사진을 붙인다', async () => {
    const a = api();
    const r = await saveReview({ regionCode: '11000', data, photos: { items: [newPhoto], removed: [] } }, a);
    expect(a.createReview).toHaveBeenCalledWith({ ...data, regionCode: '11000' });
    expect(a.syncPhotos).toHaveBeenCalledWith(7, { items: [newPhoto], removed: [] });
    expect(r.photos).toEqual([{ id: 1 }]);
  });
  it('새 글: 사진이 실패하면 방금 쓴 글을 지운다', async () => {
    const a = api({ syncPhotos: vi.fn(async () => { throw new Error('x'); }) });
    await expect(saveReview({ regionCode: '11000', data, photos: { items: [newPhoto], removed: [] } }, a)).rejects.toThrow('x');
    expect(a.deleteReview).toHaveBeenCalledWith(7);
  });
  it('새 글: 사진이 없으면 사진 처리를 안 한다', async () => {
    const a = api();
    await saveReview({ regionCode: '11000', data, photos: { items: [], removed: [] } }, a);
    expect(a.syncPhotos).not.toHaveBeenCalled();
  });
  it('고치기: 사진이 그대로면 사진 처리를 안 한다', async () => {
    const a = api();
    const photo = { id: 3, sort: 0 };
    await saveReview({ review: { id: 5 }, regionCode: '11000', data, photos: { items: [{ photo }], removed: [] } }, a);
    expect(a.updateReview).toHaveBeenCalledWith(5, data);
    expect(a.syncPhotos).not.toHaveBeenCalled();
  });
  it('고치기: 순서가 바뀌면 사진을 맞춘다', async () => {
    const a = api();
    const items = [{ photo: { id: 4, sort: 1 } }, { photo: { id: 3, sort: 0 } }];
    await saveReview({ review: { id: 5 }, regionCode: '11000', data, photos: { items, removed: [] } }, a);
    expect(a.syncPhotos).toHaveBeenCalled();
  });
});
