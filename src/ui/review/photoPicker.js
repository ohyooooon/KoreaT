// 후기 쓰기 시트의 사진 고르기 (6단계). 렌더링과 이벤트만.
// 고르자마자 줄이고 다시 인코딩(core/photos/encode.js)해서 미리 보여 준다. 올리기는 저장할 때 core/review/save.js가 한다.
import { appConfig } from '../../config/appConfig.js';
import { encodePhoto, remainingSlots, PhotoTooLargeError } from '../../core/photos/encode.js';

const makeCanvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

/**
 * @param {HTMLElement} root  data-role="photos" 영역
 * @param {{ showToast: (msg) => void }} deps
 */
export function createPhotoPicker(root, { showToast }) {
  const cfg = appConfig.photo;
  const grid = root.querySelector('[data-role="photo-grid"]');
  const addBtn = root.querySelector('[data-role="photo-add"]');
  const input = root.querySelector('[data-role="photo-input"]');
  const countEl = root.querySelector('[data-role="photo-count"]');

  // 화면 순서대로: { photo } 기존 사진 | { encoded, url } 새 사진 | { pending: true } 줄이는 중
  let items = [];
  let removed = [];

  function revoke(it) {
    if (it.url) URL.revokeObjectURL(it.url);
  }

  function render() {
    grid.replaceChildren();
    items.forEach((it, i) => {
      const tile = document.createElement('div');
      tile.className = 'photo-tile';
      if (it.pending) {
        tile.classList.add('is-pending');
        tile.textContent = '줄이는 중';
        grid.appendChild(tile);
        return;
      }
      const main = document.createElement('button');
      main.type = 'button';
      main.className = 'photo-main';
      main.setAttribute('aria-label', i === 0 ? `대표 사진` : `사진 ${i + 1}, 누르면 대표 사진으로`);
      const img = document.createElement('img');
      img.src = it.photo ? it.photo.thumbUrl : it.url;
      img.alt = '';
      main.appendChild(img);
      if (i === 0) {
        const badge = document.createElement('span');
        badge.className = 'photo-badge';
        badge.textContent = '대표';
        main.appendChild(badge);
      }
      // 누르면 맨 앞(대표)으로
      main.addEventListener('click', () => {
        if (i === 0) return;
        items.unshift(...items.splice(i, 1));
        render();
      });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'photo-remove';
      remove.setAttribute('aria-label', `사진 ${i + 1} 빼기`);
      remove.textContent = '✕';
      remove.addEventListener('click', () => {
        const [out] = items.splice(i, 1);
        if (out.photo) removed.push(out.photo);
        revoke(out);
        render();
      });
      tile.append(main, remove);
      grid.appendChild(tile);
    });
    const left = remainingSlots(items.length, cfg.maxCount);
    countEl.textContent = `${items.length}/${cfg.maxCount}`;
    addBtn.disabled = left === 0;
    addBtn.hidden = left === 0;
  }

  addBtn.addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const files = [...input.files];
    input.value = '';
    const left = remainingSlots(items.length, cfg.maxCount);
    if (files.length > left) showToast(`사진은 ${cfg.maxCount}장까지 붙일 수 있어요`);
    const picked = files.slice(0, left);
    const slots = picked.map(() => ({ pending: true }));
    items.push(...slots);
    render();
    let failed = 0;
    let tooLarge = 0;
    for (const [k, file] of picked.entries()) {
      const slot = slots[k];
      try {
        const encoded = await encodePhoto(file, cfg, { makeCanvas });
        // 줄이는 동안 시트를 닫고 다시 열었으면 버린다
        if (!items.includes(slot)) continue;
        Object.assign(slot, { pending: false, encoded, url: URL.createObjectURL(encoded.thumb.blob) });
      } catch (err) {
        items = items.filter((x) => x !== slot);
        if (err instanceof PhotoTooLargeError) tooLarge++;
        else failed++;
      }
      render();
    }
    if (tooLarge) showToast('너무 큰 사진은 뺐어요');
    else if (failed) showToast('읽을 수 없는 사진은 뺐어요');
  });

  return {
    // 시트를 열 때: 기존 사진으로 채운다
    reset(photos = []) {
      items.forEach(revoke);
      items = photos.map((photo) => ({ photo }));
      removed = [];
      render();
    },
    isBusy: () => items.some((it) => it.pending),
    // core/api/photos.js syncPhotos에 넘길 모양
    value: () => ({
      items: items.map((it) => (it.photo ? { photo: it.photo } : { encoded: it.encoded })),
      removed: [...removed],
    }),
  };
}
