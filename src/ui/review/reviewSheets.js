// 후기 목록, 쓰기(고치기), 지우기 확인 시트 (<dialog>). 렌더링과 이벤트만.
// 서버 호출은 core/api/reviews.js. 사용자 글은 textContent로만 넣는다 (innerHTML 금지).
import { appConfig } from '../../config/appConfig.js';
import { listReviews, deleteReview, isMine, isPreviewStore, RateLimitError } from '../../core/api/reviews.js';
import { PhotoUploadError, PhotoMetadataError } from '../../core/api/photos.js';
import { saveReview } from '../../core/review/save.js';
import { createPhotoPicker } from './photoPicker.js';
import { createPhotoViewer } from './photoViewer.js';
import { listMyReported } from '../../core/api/reports.js';
import { createReportSheet } from './reportSheet.js';
import { validateReview, formatVisitDate, todayISO } from '../../core/review/review.js';

const ERROR = {
  short: () => `${appConfig.review.contentMin}자 이상 적어 주세요`,
  long: () => `${appConfig.review.contentMax}자까지 쓸 수 있어요`,
  future: () => '오늘 이후 날짜는 고를 수 없어요',
  invalid: () => '방문 날짜를 골라 주세요',
  rate: () => `조금 뒤에 다시 올려 주세요 (${appConfig.review.rateLimitSeconds}초에 한 번)`,
  failed: () => '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요',
  busy: () => '사진을 줄이는 중이에요. 잠시만 기다려 주세요',
  photo: () => '사진을 올리지 못했어요. 잠시 뒤 다시 시도해 주세요',
  metadata: () => '사진에서 위치 정보를 지우지 못해 올리지 않았어요. 다른 사진으로 해 주세요',
};

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

/**
 * @param {{
 *   requireLogin: (action) => boolean,     // 로그인 가드
 *   dongName: (regionCode, dongCode) => Promise<string>, // 읍면동(구) 코드 → '성동구 응봉동' (없으면 '')
 *   onChanged: (regionCode, change) => void, // 글이 생기거나 지워짐 → 개수 갱신 등. change: 'created'|'updated'|'deleted'|'hidden'(신고했더니 이미 가려진 글)
 *   showToast: (msg) => void,
 * }} deps
 */
export function createReviewSheets({ requireLogin, dongName, onChanged, showToast }) {
  const listDlg = document.querySelector('#review-list-sheet');
  const formDlg = document.querySelector('#review-form-sheet');
  const confirmDlg = document.querySelector('#confirm-sheet');
  const $ = (dlg, role) => dlg.querySelector(`[data-role="${role}"]`);
  for (const dlg of [listDlg, formDlg, confirmDlg]) {
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close('cancel');
    });
  }

  const viewer = createPhotoViewer();
  const reportSheet = createReportSheet({ showToast });
  const loaded = new Map(); // 지금 목록에 있는 후기 id → 후기 (로그인하고 돌아와 신고 이어 하기용)

  // ---- 목록 ----
  const listEl = $(listDlg, 'list');
  const moreBtn = $(listDlg, 'more');
  const emptyEl = $(listDlg, 'empty');
  let ctx = null; // { region, dong } 지금 목록의 지역과 (있으면) 뽑힌 읍면동
  let page = 0;

  $(listDlg, 'write').addEventListener('click', () => {
    if (!ctx) return;
    if (!requireLogin({ type: 'review', regionCode: ctx.region.code, dongCode: ctx.dong?.code ?? null })) return;
    openForm({ region: ctx.region, dongCode: ctx.dong?.code ?? null });
  });
  moreBtn.addEventListener('click', () => loadPage(page + 1));

  // 내가 신고한 남의 후기: 내용 없이 접어 둔다
  function renderReportedCard() {
    const card = el('article', 'review-card is-reported');
    card.append(el('p', 'review-reported', '신고한 후기라 가렸어요'));
    return card;
  }

  async function startReport(review, card) {
    if (!requireLogin({ type: 'report', regionCode: review.regionCode, reviewId: review.id })) return;
    const result = await reportSheet.open(review);
    if (result === 'reported' || result === 'already') card.replaceWith(renderReportedCard());
    if (result === 'gone') {
      card.remove();
      if (!listEl.children.length) emptyEl.hidden = false;
      onChanged(review.regionCode, 'hidden');
    }
  }

  async function renderCard(review, reported = false) {
    if (reported) return renderReportedCard();
    const card = el('article', 'review-card');
    const head = el('div', 'review-head');
    head.append(el('strong', 'review-author', review.nickname), el('span', 'review-date', formatVisitDate(review.visitedOn, todayISO())));
    card.append(head);
    if (review.dongCode) {
      const place = el('p', 'review-place', '');
      card.append(place);
      dongName(review.regionCode, review.dongCode).then((name) => {
        place.textContent = name;
        place.hidden = !name;
      });
    }
    if (review.photos.length) card.append(renderPhotoStrip(review.photos));
    card.append(el('p', 'review-content', review.content));
    if (review.edited) card.append(el('p', 'review-edited', '고친 글'));
    // 내 글이 신고로 숨겨졌을 때 (나에게만 보임)
    if (review.hidden) card.append(el('p', 'review-hidden-note', '신고가 쌓여 다른 사람에게는 가려진 후기예요'));
    if (!isMine(review)) {
      const actions = el('div', 'review-actions');
      const report = el('button', 'btn btn-small btn-report', '신고');
      report.type = 'button';
      report.setAttribute('aria-label', `${review.nickname}님의 후기 신고`);
      report.addEventListener('click', () => startReport(review, card));
      actions.append(report);
      card.append(actions);
    }
    if (isMine(review)) {
      const actions = el('div', 'review-actions');
      const edit = el('button', 'btn btn-small', '고치기');
      edit.type = 'button';
      edit.addEventListener('click', () => openForm({ region: ctx.region, review }));
      const del = el('button', 'btn btn-small', '지우기');
      del.type = 'button';
      del.addEventListener('click', async () => {
        if (!(await confirm('이 후기를 지울까요?', '지우기'))) return;
        try {
          await deleteReview(review.id, review.photos);
          card.remove();
          if (!listEl.children.length) emptyEl.hidden = false;
          onChanged(review.regionCode, 'deleted');
          showToast('후기를 지웠어요');
        } catch {
          showToast('지우지 못했어요. 잠시 뒤 다시 시도해 주세요');
        }
      });
      actions.append(edit, del);
      card.append(actions);
    }
    return card;
  }

  // 썸네일 줄: 누르면 크게 보기
  function renderPhotoStrip(photos) {
    const strip = el('div', 'review-photos');
    photos.forEach((photo, i) => {
      const btn = el('button', 'review-photo');
      btn.type = 'button';
      btn.setAttribute('aria-label', `사진 ${i + 1} 크게 보기`);
      const img = el('img');
      img.src = photo.thumbUrl;
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      btn.appendChild(img);
      btn.addEventListener('click', () => viewer.open(photos, i));
      strip.appendChild(btn);
    });
    return strip;
  }

  async function loadPage(p) {
    page = p;
    moreBtn.disabled = true;
    try {
      const { items, hasMore } = await listReviews(ctx.region.code, { page: p, pageSize: appConfig.review.pageSize });
      if (p === 0) {
        listEl.replaceChildren();
        loaded.clear();
      }
      // 신고 여부를 못 읽어도 목록은 보인다
      const reported = await listMyReported(items.filter((r) => !isMine(r)).map((r) => r.id)).catch(() => new Set());
      for (const r of items) {
        loaded.set(r.id, r);
        const card = await renderCard(r, reported.has(r.id));
        card.dataset.reviewId = r.id;
        listEl.appendChild(card);
      }
      emptyEl.hidden = listEl.children.length > 0;
      moreBtn.hidden = !hasMore;
    } catch {
      showToast('후기를 불러오지 못했어요');
    } finally {
      moreBtn.disabled = false;
    }
  }

  function openList(region, dong = null) {
    ctx = { region, dong };
    $(listDlg, 'title').textContent = `${region.label} 후기`;
    $(listDlg, 'preview-note').hidden = !isPreviewStore();
    listEl.replaceChildren();
    emptyEl.hidden = true;
    moreBtn.hidden = true;
    if (!listDlg.open) listDlg.showModal();
    return loadPage(0);
  }

  // 로그인하고 돌아와서 신고 이어 하기: 목록을 열고 그 후기가 첫 쪽에 있으면 신고 시트를 연다
  async function resumeReport(region, reviewId) {
    await openList(region);
    const review = loaded.get(reviewId);
    const card = listEl.querySelector(`[data-review-id="${reviewId}"]`);
    if (review && card && !card.classList.contains('is-reported') && !isMine(review)) startReport(review, card);
  }

  // ---- 쓰기, 고치기 ----
  const form = $(formDlg, 'form');
  const dateInput = $(formDlg, 'date');
  const textArea = $(formDlg, 'content');
  const counter = $(formDlg, 'counter');
  const placeRow = $(formDlg, 'place-row');
  const placeText = $(formDlg, 'place');
  const errorEl = $(formDlg, 'error');
  const submit = $(formDlg, 'submit');
  let formCtx = null; // { region, review?, dongCode }
  const picker = createPhotoPicker($(formDlg, 'photos'), { showToast });

  textArea.maxLength = appConfig.review.contentMax;
  dateInput.min = appConfig.review.minVisitDate;
  const updateCounter = () => {
    counter.textContent = `${[...textArea.value].length}/${appConfig.review.contentMax}`;
  };
  textArea.addEventListener('input', () => {
    updateCounter();
    showError(null);
  });
  dateInput.addEventListener('input', () => showError(null));
  $(formDlg, 'place-clear').addEventListener('click', () => {
    formCtx.dongCode = null;
    placeRow.hidden = true;
  });

  function showError(reason) {
    errorEl.textContent = reason ? ERROR[reason]() : '';
    errorEl.hidden = !reason;
  }

  async function openForm({ region, review = null, dongCode = null }) {
    formCtx = { region, review, dongCode: review ? review.dongCode : dongCode };
    $(formDlg, 'title').textContent = review ? '후기 고치기' : '후기 남기기';
    $(formDlg, 'region').textContent = region.label;
    submit.textContent = review ? '저장' : '올리기';
    dateInput.max = todayISO();
    dateInput.value = review?.visitedOn ?? todayISO();
    textArea.value = review?.content ?? '';
    updateCounter();
    picker.reset(review?.photos ?? []);
    showError(null);
    placeRow.hidden = !formCtx.dongCode;
    placeText.textContent = '';
    if (formCtx.dongCode) placeText.textContent = await dongName(region.code, formCtx.dongCode);
    formDlg.showModal();
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = validateReview({ content: textArea.value, visitedOn: dateInput.value });
    if (!v.ok) {
      showError(v.reason);
      (v.field === 'content' ? textArea : dateInput).focus();
      return;
    }
    if (picker.isBusy()) {
      showError('busy');
      return;
    }
    submit.disabled = true;
    submit.setAttribute('aria-busy', 'true');
    try {
      const data = { ...v.value, dongCode: formCtx.dongCode };
      await saveReview({ review: formCtx.review, regionCode: formCtx.region.code, data, photos: picker.value() });
      formDlg.close('saved');
      showToast(formCtx.review ? '후기를 고쳤어요' : '후기를 올렸어요');
      onChanged(formCtx.region.code, formCtx.review ? 'updated' : 'created');
      openList(formCtx.region, ctx?.region.code === formCtx.region.code ? ctx.dong : null);
    } catch (err) {
      if (err instanceof RateLimitError) showError('rate');
      else if (err instanceof PhotoMetadataError) showError('metadata');
      else if (err instanceof PhotoUploadError) showError('photo');
      else showError('failed');
    } finally {
      submit.disabled = false;
      submit.removeAttribute('aria-busy');
    }
  });

  // ---- 확인 ----
  function confirm(message, okText) {
    $(confirmDlg, 'message').textContent = message;
    $(confirmDlg, 'ok').textContent = okText;
    confirmDlg.returnValue = '';
    confirmDlg.showModal();
    return new Promise((resolve) => {
      confirmDlg.addEventListener('close', () => resolve(confirmDlg.returnValue === 'ok'), { once: true });
    });
  }

  return {
    openList,
    // 로그인하고 돌아와서 이어 쓰기
    openForm,
    resumeReport,
  };
}
