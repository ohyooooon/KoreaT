// 후기 글과 사진을 한 번에 저장한다 (6단계). 서버 호출은 core/api를 거친다.
// 순서: 글 저장 → 사진 올리기 → 사진 행 추가. 새 글에서 사진이 실패하면 방금 쓴 글도 지운다.
import { createReview, updateReview, deleteReview } from '../api/reviews.js';
import { syncPhotos } from '../api/photos.js';

/**
 * @param {{
 *   review?: object|null,  // 고칠 때 원래 후기
 *   regionCode: string,
 *   data: { dongCode: string|null, visitedOn: string, content: string },
 *   photos: { items: object[], removed: object[] },  // syncPhotos와 같은 모양
 * }} input
 * @param {{ createReview, updateReview, deleteReview, syncPhotos }} [api] 테스트용
 */
export async function saveReview({ review = null, regionCode, data, photos }, api = { createReview, updateReview, deleteReview, syncPhotos }) {
  const changed = photos.removed.length > 0 || photos.items.some((it, i) => it.encoded || it.photo.sort !== i);
  if (review) {
    const saved = await api.updateReview(review.id, data);
    if (changed) saved.photos = await api.syncPhotos(review.id, photos);
    return saved;
  }
  const saved = await api.createReview({ ...data, regionCode });
  if (!photos.items.length) return saved;
  try {
    saved.photos = await api.syncPhotos(saved.id, photos);
  } catch (err) {
    await api.deleteReview(saved.id).catch(() => {});
    throw err;
  }
  return saved;
}
