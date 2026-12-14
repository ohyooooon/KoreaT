// 후기 신고 시트 (7단계). 렌더링과 이벤트만. 서버 호출은 core/api/reports.js
import { appConfig } from '../../config/appConfig.js';
import { reportReview, AlreadyReportedError, NotReportableError, ReportRateLimitError } from '../../core/api/reports.js';
import { validateReport } from '../../core/review/review.js';

// 사유 문구 (키는 appConfig.report.reasons, DB check와 같게)
const REASON_TEXT = {
  spam: '광고, 홍보',
  abuse: '욕설, 비방, 혐오',
  privacy: '개인정보 노출',
  inappropriate: '부적절한 사진이나 내용',
  other: '기타',
};

const ERROR = {
  noReason: () => '신고 사유를 골라 주세요',
  detailNeeded: () => '기타 사유를 적어 주세요',
  detailLong: () => `${appConfig.report.detailMax}자까지 쓸 수 있어요`,
  failed: () => '신고하지 못했어요. 잠시 뒤 다시 시도해 주세요',
};

/**
 * @param {{ showToast: (msg) => void }} deps
 * @returns {{ open: (review) => Promise<'reported'|'already'|'gone'|null> }} 결과: 신고함, 이미 신고함, 신고할 수 없는 글(숨김, 지워짐), 취소
 */
export function createReportSheet({ showToast }) {
  const dlg = document.querySelector('#report-sheet');
  const $ = (role) => dlg.querySelector(`[data-role="${role}"]`);
  const form = $('form');
  const list = $('reasons');
  const detail = $('detail');
  const errorEl = $('error');
  const submit = $('submit');
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close('cancel');
  });

  // 사유 목록 (고정 문구라 textContent로 만든다)
  for (const key of appConfig.report.reasons) {
    const label = document.createElement('label');
    label.className = 'report-reason';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'report-reason';
    input.value = key;
    const text = document.createElement('span');
    text.textContent = REASON_TEXT[key] ?? key;
    label.append(input, text);
    list.appendChild(label);
  }
  detail.maxLength = appConfig.report.detailMax;
  list.addEventListener('change', () => showError(null));
  detail.addEventListener('input', () => showError(null));

  function showError(key) {
    errorEl.textContent = key ? ERROR[key]() : '';
    errorEl.hidden = !key;
  }

  let current = null; // { review, resolve }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const reason = form.querySelector('input[name="report-reason"]:checked')?.value;
    const v = validateReport({ reason, detail: detail.value });
    if (!v.ok) {
      showError(v.reason);
      (v.reason === 'noReason' ? list.querySelector('input') : detail).focus();
      return;
    }
    submit.disabled = true;
    try {
      await reportReview(current.review.id, v.value);
      finish('reported');
      showToast('신고했어요. 확인해서 처리할게요');
    } catch (err) {
      if (err instanceof AlreadyReportedError) {
        finish('already');
        showToast('이미 신고한 후기예요');
      } else if (err instanceof NotReportableError) {
        finish('gone');
        showToast('이미 가려졌거나 지워진 후기예요');
      } else if (err instanceof ReportRateLimitError) {
        showToast('신고가 너무 잦아요. 잠시 뒤 다시 해 주세요');
      } else {
        showError('failed');
      }
    } finally {
      submit.disabled = false;
    }
  });

  function finish(result) {
    const c = current;
    current = null;
    dlg.close('done');
    c?.resolve(result);
  }
  dlg.addEventListener('close', () => {
    if (current) finish(null);
  });

  return {
    open(review) {
      form.reset();
      showError(null);
      $('author').textContent = `${review.nickname}님의 후기`;
      dlg.showModal();
      return new Promise((resolve) => {
        current = { review, resolve };
      });
    },
  };
}
