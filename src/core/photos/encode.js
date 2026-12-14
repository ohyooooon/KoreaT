// 사진 줄이기와 다시 인코딩 (6단계). DOM 없이 비트맵과 canvas만 다룬다.
// canvas에 다시 그려 새로 인코딩하면 EXIF(GPS 위치, 촬영 기기 등)는 따라오지 않는다.
// canvas는 호출하는 쪽이 makeCanvas로 넘긴다 (ui는 <canvas>, 테스트는 가짜).

export class PhotoReadError extends Error {
  constructor(cause) {
    super('사진을 읽지 못함');
    this.name = 'PhotoReadError';
    this.cause = cause;
  }
}

export class PhotoTooLargeError extends Error {
  constructor() {
    super('줄여도 용량 상한을 넘음');
    this.name = 'PhotoTooLargeError';
  }
}

/** 긴 변이 maxEdge를 넘지 않게 비율대로 줄인 크기. 작은 사진은 키우지 않는다. */
export function fitSize(width, height, maxEdge) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** 지금 몇 장 더 붙일 수 있는지 */
export function remainingSlots(current, maxCount) {
  return Math.max(0, maxCount - current);
}

function canvasToBlob(canvas, type, quality) {
  if (typeof canvas.convertToBlob === 'function') return canvas.convertToBlob({ type, quality });
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('인코딩 실패'))), type, quality);
  });
}

/**
 * 비트맵 하나를 긴 변 edge로 줄여 인코딩한다.
 * 형식은 cfg.types 순서로 시도하고(브라우저가 요청과 다른 형식을 돌려주면 다음 형식), 품질은 cfg.qualities 순서로 낮춘다.
 * @returns {Promise<{ blob: Blob, type: string, width: number, height: number }>}
 */
export async function encodeAt(bitmap, edge, cfg, makeCanvas) {
  const { width, height } = fitSize(bitmap.width, bitmap.height, edge);
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  // 투명한 PNG가 JPEG에서 검게 나오지 않게 흰 바탕
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);

  for (const type of cfg.types) {
    let supported = true;
    for (const quality of cfg.qualities) {
      const blob = await canvasToBlob(canvas, type, quality);
      if (blob.type !== type) {
        supported = false;
        break;
      }
      if (blob.size <= cfg.maxBytes) return { blob, type, width, height };
    }
    // 형식은 되는데 상한을 못 맞추면 다른 형식으로 해도 비슷하다
    if (supported) break;
  }
  throw new PhotoTooLargeError();
}

/**
 * 고른 파일 → 올릴 원본과 썸네일.
 * @param {Blob} file
 * @param {object} cfg appConfig.photo
 * @param {{ makeCanvas: (w: number, h: number) => any, createImageBitmap?: Function }} env
 */
export async function encodePhoto(file, cfg, env) {
  const create = env.createImageBitmap ?? globalThis.createImageBitmap;
  let bitmap;
  try {
    // 세로로 찍은 사진이 눕지 않게 EXIF 방향을 반영해 읽는다 (방향만 쓰고 EXIF는 버림)
    bitmap = await create(file, { imageOrientation: 'from-image' });
  } catch (err) {
    throw new PhotoReadError(err);
  }
  try {
    const main = await encodeAt(bitmap, cfg.maxEdge, cfg, env.makeCanvas);
    const thumb = await encodeAt(bitmap, cfg.thumbEdge, cfg, env.makeCanvas);
    return { main, thumb };
  } finally {
    bitmap.close?.();
  }
}
