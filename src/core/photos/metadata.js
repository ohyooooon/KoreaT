// 파일에 위치 같은 메타데이터(EXIF, XMP)가 남아 있는지 검사한다 (6단계).
// 다시 인코딩하면 사라지지만, 올리기 직전에 한 번 더 확인해서 하나라도 있으면 올리지 않는다.

const ascii = (bytes, at, s) => [...s].every((c, i) => bytes[at + i] === c.charCodeAt(0));

function jpegHasMetadata(b) {
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return false;
    const marker = b[i + 1];
    // 화상 데이터 시작(SOS) 또는 끝(EOI): 그 뒤에는 메타데이터 세그먼트가 없다
    if (marker === 0xda || marker === 0xd9) return false;
    const len = (b[i + 2] << 8) | b[i + 3];
    // APP1: Exif 또는 XMP
    if (marker === 0xe1 && (ascii(b, i + 4, 'Exif') || ascii(b, i + 4, 'http://ns.adobe.com/xap'))) return true;
    i += 2 + len;
  }
  return false;
}

function webpHasMetadata(b) {
  // VP8X 확장 헤더의 EXIF, XMP 표시와 실제 청크 둘 다 본다
  let i = 12;
  while (i + 8 <= b.length) {
    const id = String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
    const size = b[i + 4] | (b[i + 5] << 8) | (b[i + 6] << 16) | (b[i + 7] << 24);
    if (id === 'EXIF' || id === 'XMP ') return true;
    if (id === 'VP8X' && (b[i + 8] & 0b1100) !== 0) return true;
    i += 8 + size + (size & 1);
  }
  return false;
}

/** @param {Uint8Array} bytes */
export function hasMetadata(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return jpegHasMetadata(bytes);
  if (ascii(bytes, 0, 'RIFF') && ascii(bytes, 8, 'WEBP')) return webpHasMetadata(bytes);
  // 우리가 만드는 형식이 아니면 올리지 않는다
  return true;
}
