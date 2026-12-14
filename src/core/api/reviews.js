// 후기 (reviews 테이블). Supabase 호출만.
// 로그인 서버 설정이 없을 때(claude.ai 미리보기)는 메모리에만 둔다: 새로고침하면 사라진다 (저장소 규칙 5를 지키려고 localStorage에 넣지 않음).
import { supabase } from './client.js';
import { getUser } from '../auth/session.js';
import { PHOTO_COLUMNS, toPhotos, previewPhotoRows, removePhotoFiles } from './photos.js';

export class RateLimitError extends Error {
  constructor() {
    super('너무 자주 작성함');
    this.name = 'RateLimitError';
  }
}

const COLUMNS = `id, region_code, dong_code, visited_on, content, created_at, updated_at, is_hidden, author_id, author:profiles(nickname), photos:review_photos(${PHOTO_COLUMNS})`;

// DB 행 → 앱 항목
function toReview(row) {
  return {
    id: row.id,
    regionCode: row.region_code,
    dongCode: row.dong_code,
    visitedOn: row.visited_on,
    content: row.content,
    createdAt: row.created_at,
    edited: row.updated_at !== row.created_at,
    // 신고가 쌓여 숨겨짐 (7단계). 목록에는 작성자 본인에게만 온다
    hidden: !!row.is_hidden,
    authorId: row.author_id,
    nickname: row.author?.nickname ?? '알 수 없음',
    // 사진 (6단계). 미리보기는 메모리 저장소에서
    photos: toPhotos(supabase ? row.photos : previewPhotoRows(row.id)),
  };
}

function mapError(error) {
  if (String(error.message ?? '').includes('rate_limited')) return new RateLimitError();
  return error;
}

// 미리보기용 메모리 저장소
const memory = { rows: [], nextId: 1 };
const PREVIEW_AUTHOR = 'preview';

export function isPreviewStore() {
  return !supabase;
}

// 지금 사용자가 쓴 글인지
export function isMine(review) {
  if (!supabase) return review.authorId === PREVIEW_AUTHOR;
  return !!getUser() && review.authorId === getUser().id;
}

/** 최신순 한 쪽. @returns {Promise<{ items: object[], hasMore: boolean }>} */
export async function listReviews(regionCode, { page = 0, pageSize }) {
  if (!supabase) {
    const all = memory.rows.filter((r) => r.region_code === regionCode).sort((a, b) => b.id - a.id);
    const items = all.slice(page * pageSize, (page + 1) * pageSize).map(toReview);
    return { items, hasMore: all.length > (page + 1) * pageSize };
  }
  const from = page * pageSize;
  // 한 개 더 불러와 다음 쪽이 있는지 안다
  const { data, error } = await supabase
    .from('reviews')
    .select(COLUMNS)
    .eq('region_code', regionCode)
    .order('created_at', { ascending: false })
    .range(from, from + pageSize);
  if (error) throw error;
  return { items: data.slice(0, pageSize).map(toReview), hasMore: data.length > pageSize };
}

export async function countReviews(regionCode) {
  if (!supabase) return memory.rows.filter((r) => r.region_code === regionCode).length;
  const { count, error } = await supabase.from('reviews').select('id', { count: 'exact', head: true }).eq('region_code', regionCode);
  if (error) throw error;
  return count ?? 0;
}

/** @param {{ regionCode: string, dongCode?: string|null, visitedOn: string, content: string }} review */
export async function createReview({ regionCode, dongCode = null, visitedOn, content }) {
  if (!supabase) {
    const now = new Date().toISOString();
    const row = { id: memory.nextId++, region_code: regionCode, dong_code: dongCode, visited_on: visitedOn, content, created_at: now, updated_at: now, author_id: PREVIEW_AUTHOR, author: { nickname: '미리보기' } };
    memory.rows.push(row);
    return toReview(row);
  }
  const { data, error } = await supabase
    .from('reviews')
    .insert({ region_code: regionCode, dong_code: dongCode, visited_on: visitedOn, content })
    .select(COLUMNS)
    .single();
  if (error) throw mapError(error);
  return toReview(data);
}

// 고칠 수 있는 것: 방문 날짜, 내용, 읍면동 (지역은 그대로)
export async function updateReview(id, { dongCode = null, visitedOn, content }) {
  if (!supabase) {
    const row = memory.rows.find((r) => r.id === id);
    Object.assign(row, { dong_code: dongCode, visited_on: visitedOn, content, updated_at: new Date().toISOString() });
    return toReview(row);
  }
  const { data, error } = await supabase
    .from('reviews')
    .update({ dong_code: dongCode, visited_on: visitedOn, content })
    .eq('id', id)
    .select(COLUMNS)
    .single();
  if (error) throw mapError(error);
  return toReview(data);
}

// photos: 이 후기의 사진. 글을 지우면 사진 행은 같이 지워지고, Storage 파일은 여기서 지운다
export async function deleteReview(id, photos = []) {
  if (!supabase) {
    memory.rows = memory.rows.filter((r) => r.id !== id);
    await removePhotoFiles(photos);
    return;
  }
  const { error } = await supabase.from('reviews').delete().eq('id', id);
  if (error) throw error;
  await removePhotoFiles(photos);
}
