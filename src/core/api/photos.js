// 후기 사진 (Storage 버킷과 review_photos 테이블). Supabase 호출만.
// 서버 설정이 없을 때(claude.ai 미리보기)는 메모리와 blob 주소에만 둔다: 새로고침하면 사라진다.
import { supabase } from './client.js';
import { getUser } from '../auth/session.js';
import { appConfig } from '../../config/appConfig.js';
import { hasMetadata } from '../photos/metadata.js';

export class PhotoUploadError extends Error {
  constructor(cause) {
    super('사진을 올리지 못함');
    this.name = 'PhotoUploadError';
    this.cause = cause;
  }
}

// 다시 인코딩했는데도 위치 같은 메타데이터가 남은 경우. 올리지 않는다.
export class PhotoMetadataError extends Error {
  constructor() {
    super('사진에 메타데이터가 남아 있음');
    this.name = 'PhotoMetadataError';
  }
}

export const PHOTO_COLUMNS = 'id, path, thumb_path, width, height, sort';

const EXT = { 'image/webp': 'webp', 'image/jpeg': 'jpg' };
const bucket = () => supabase.storage.from(appConfig.photo.bucket);

function photoUrl(path) {
  if (!supabase) return path; // 미리보기: path가 곧 blob 주소
  return bucket().getPublicUrl(path).data.publicUrl;
}

/** DB 행 → 앱 항목 */
export function toPhoto(row) {
  return {
    id: row.id,
    path: row.path,
    thumbPath: row.thumb_path,
    width: row.width,
    height: row.height,
    sort: row.sort,
    url: photoUrl(row.path),
    thumbUrl: photoUrl(row.thumb_path),
  };
}

/** 후기에 딸려 온 사진 행들 → 순서대로 정렬한 항목 */
export function toPhotos(rows) {
  return (rows ?? []).map(toPhoto).sort((a, b) => a.sort - b.sort || a.id - b.id);
}

// ---- 미리보기 메모리 ----
const memory = { rows: [], nextId: 1 };

export function previewPhotoRows(reviewId) {
  return memory.rows.filter((r) => r.review_id === reviewId);
}

async function assertClean(blob) {
  if (hasMetadata(new Uint8Array(await blob.arrayBuffer()))) throw new PhotoMetadataError();
}

// 동시에 limit개씩 처리
async function runPool(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

async function removeFiles(paths) {
  if (!paths.length) return;
  if (!supabase) {
    for (const p of paths) URL.revokeObjectURL(p);
    return;
  }
  // 파일 지우기가 실패해도 글 처리는 이어 간다 (남은 파일은 무작위 이름이라 찾을 수 없음)
  await bucket().remove(paths).catch(() => {});
}

/** 사진 항목들의 원본, 썸네일 파일을 지운다 (DB 행은 후기를 지우면 같이 지워짐) */
export function removePhotoFiles(photos) {
  return removeFiles(photos.flatMap((p) => [p.path, p.thumbPath]));
}

async function uploadOne(reviewId, encoded) {
  const { main, thumb } = encoded;
  if (!supabase) {
    return { path: URL.createObjectURL(main.blob), thumb_path: URL.createObjectURL(thumb.blob), width: main.width, height: main.height };
  }
  const uid = getUser()?.id;
  const name = crypto.randomUUID();
  const path = `${uid}/${reviewId}/${name}.${EXT[main.type]}`;
  const thumbPath = `${uid}/${reviewId}/${name}_t.${EXT[thumb.type]}`;
  const opts = (type) => ({ contentType: type, cacheControl: '31536000', upsert: false });
  const a = await bucket().upload(path, main.blob, opts(main.type));
  if (a.error) throw a.error;
  const b = await bucket().upload(thumbPath, thumb.blob, opts(thumb.type));
  if (b.error) {
    await removeFiles([path]);
    throw b.error;
  }
  return { path, thumb_path: thumbPath, width: main.width, height: main.height };
}

/**
 * 후기의 사진을 화면에서 정한 상태로 맞춘다.
 * @param {number} reviewId
 * @param {{
 *   items: Array<{ photo: object } | { encoded: { main: object, thumb: object } }>, // 화면 순서대로 (기존 사진 또는 새로 고른 사진)
 *   removed: object[],                                                              // 빠진 기존 사진
 * }} change
 * @returns {Promise<object[]>} 저장된 사진 항목 (순서대로)
 */
export async function syncPhotos(reviewId, { items, removed }) {
  const added = items.map((it, sort) => ({ ...it, sort })).filter((it) => it.encoded);
  // 올리기 전에 전부 검사: 하나라도 메타데이터가 있으면 아무것도 올리지 않는다
  for (const it of added) {
    await assertClean(it.encoded.main.blob);
    await assertClean(it.encoded.thumb.blob);
  }

  // 빠진 사진부터 지운다 (장수 상한에 걸리지 않게)
  if (removed.length) {
    if (!supabase) memory.rows = memory.rows.filter((r) => !removed.some((p) => p.id === r.id));
    else {
      const { error } = await supabase.from('review_photos').delete().in('id', removed.map((p) => p.id));
      if (error) throw new PhotoUploadError(error);
    }
    await removePhotoFiles(removed);
  }

  // 새 사진 올리기. 하나라도 실패하면 이번에 올린 파일을 지운다
  const uploaded = [];
  try {
    await runPool(added, appConfig.photo.uploadConcurrency, async (it) => {
      const file = await uploadOne(reviewId, it.encoded);
      uploaded.push(file.path, file.thumb_path);
      it.row = { review_id: reviewId, sort: it.sort, ...file };
    });
    if (!supabase) {
      for (const it of added) memory.rows.push({ id: memory.nextId++, ...it.row });
    } else if (added.length) {
      const { error } = await supabase.from('review_photos').insert(added.map((it) => it.row));
      if (error) throw error;
    }
  } catch (err) {
    await removeFiles(uploaded);
    throw new PhotoUploadError(err);
  }

  // 기존 사진 순서 맞추기
  const moved = items.map((it, sort) => ({ ...it, sort })).filter((it) => it.photo && it.photo.sort !== it.sort);
  for (const it of moved) {
    if (!supabase) {
      const row = memory.rows.find((r) => r.id === it.photo.id);
      if (row) row.sort = it.sort;
      continue;
    }
    const { error } = await supabase.from('review_photos').update({ sort: it.sort }).eq('id', it.photo.id);
    if (error) throw new PhotoUploadError(error);
  }

  if (!supabase) return toPhotos(previewPhotoRows(reviewId));
  const { data, error } = await supabase.from('review_photos').select(PHOTO_COLUMNS).eq('review_id', reviewId);
  if (error) throw new PhotoUploadError(error);
  return toPhotos(data);
}
