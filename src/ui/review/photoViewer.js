// 후기 사진 크게 보기 (6단계). 옆으로 넘겨 본다 (scroll-snap). 렌더링과 이벤트만.

export function createPhotoViewer() {
  const dlg = document.querySelector('#photo-viewer');
  const track = dlg.querySelector('[data-role="track"]');
  const counter = dlg.querySelector('[data-role="counter"]');
  const prev = dlg.querySelector('[data-role="prev"]');
  const next = dlg.querySelector('[data-role="next"]');
  let total = 0;

  const current = () => Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
  function update() {
    const i = current();
    counter.textContent = `${i + 1} / ${total}`;
    prev.disabled = i <= 0;
    next.disabled = i >= total - 1;
  }
  const go = (d) => track.scrollTo({ left: (current() + d) * track.clientWidth, behavior: 'smooth' });
  prev.addEventListener('click', () => go(-1));
  next.addEventListener('click', () => go(1));
  track.addEventListener('scroll', update, { passive: true });
  dlg.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') go(-1);
    if (e.key === 'ArrowRight') go(1);
  });
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg || e.target === track) dlg.close();
  });

  return {
    /** @param {{ url: string, width: number, height: number }[]} photos */
    open(photos, index = 0) {
      total = photos.length;
      track.replaceChildren(
        ...photos.map((p, i) => {
          const slide = document.createElement('div');
          slide.className = 'viewer-slide';
          const img = document.createElement('img');
          img.src = p.url;
          img.width = p.width;
          img.height = p.height;
          img.alt = `사진 ${i + 1}`;
          img.decoding = 'async';
          slide.appendChild(img);
          return slide;
        }),
      );
      dlg.showModal();
      track.scrollLeft = index * track.clientWidth;
      update();
    },
  };
}
