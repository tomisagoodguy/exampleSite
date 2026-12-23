/**
 * 懶人包分頁的「📝 週末去了嗎？」回饋卡：補答 LINE 週一問過的出遊回饋、看最近的回饋。
 * 哪些要答、怎麼列、選項都用 feedback-core.ts（LINE 週一推播和「回饋」同一份），寫入是同一支 RPC。
 * 手機優先：按鈕兩欄、至少 44px 高；過去的回饋收在可展開的區塊。用到才動態載入
 */
import {
  FEEDBACK_OPTIONS,
  feedbackDate,
  feedbackEmoji,
  feedbackWho,
  type FeedbackHistoryItem,
  type FeedbackItem,
  type FeedbackRating,
} from '../../../supabase/functions/line-webhook/feedback-core';

export interface FeedbackView {
  /** 目前身分還沒回答的上週末推薦；沒設身分時是空的 */
  pending: FeedbackItem[];
  history: FeedbackHistoryItem[];
  /** 沒設身分時提示先選身分 */
  needIdentity: boolean;
}

/** 回 true 表示記好了，卡片會重讀；false 是取消或失敗（呼叫端自己跳提示） */
export type AnswerFeedback = (item: FeedbackItem, rating: FeedbackRating) => Promise<boolean>;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

function pendingHTML(item: FeedbackItem): string {
  const buttons = FEEDBACK_OPTIONS.map(
    (o) =>
      `<button type="button" class="adv-feedback__btn" data-fb-log="${item.log_id}" data-fb-rating="${o.rating}">${esc(o.label)}</button>`
  ).join('');
  return `
    <li class="adv-feedback__item">
      <div class="adv-feedback__title">${esc(item.title)}</div>
      <div class="adv-feedback__meta">${feedbackDate(item.target_date)}・${item.kind === 'weekly' ? '每週推薦' : '去哪玩'}</div>
      <div class="adv-feedback__btns" role="group" aria-label="${esc(item.title)} 喜不喜歡">${buttons}</div>
    </li>`;
}

function historyHTML(items: FeedbackHistoryItem[]): string {
  if (!items.length) return '<p class="adv-feedback__empty">還沒有回饋。週末去玩之後，週一 LINE 會問，也可以在這裡答。</p>';
  return `<ul class="adv-feedback__history">${items
    .map(
      (h) => `
      <li>
        <span class="adv-feedback__emoji" aria-hidden="true">${feedbackEmoji(h.feedback)}</span>
        <span class="adv-feedback__htext"><b>${esc(h.title)}</b><small>${feedbackDate(h.target_date)}${h.feedback_by ? `・${esc(feedbackWho(h.feedback_by))}` : ''}</small></span>
      </li>`
    )
    .join('')}</ul>`;
}

const PANEL_KEY = 'adv_panel_open_feedback';

function isPanelOpen(): boolean {
  try {
    return localStorage.getItem(PANEL_KEY) === '1';
  } catch {
    return false;
  }
}

function savePanelOpen(open: boolean): void {
  try {
    localStorage.setItem(PANEL_KEY, open ? '1' : '0');
  } catch {
    // 無痕或儲存空間受限時忽略
  }
}

export function renderFeedbackCard(mount: HTMLElement, view: FeedbackView, answer: AnswerFeedback): void {
  if (!view.pending.length && !view.history.length && !view.needIdentity) {
    mount.hidden = true;
    mount.innerHTML = '';
    return;
  }
  mount.hidden = false;
  const head = view.pending.length ? '📝 週末去了嗎？' : '📝 出遊回饋';
  const summaryRight = view.pending.length
    ? `<span class="adv-panel__badge">待答 ${view.pending.length}</span>`
    : `<span class="adv-feedback__sub">跟 LINE 週一問的同一份</span>`;
  mount.innerHTML = `
    <details class="adv-feedback adv-panel" aria-label="出遊回饋"${isPanelOpen() ? ' open' : ''}>
      <summary class="adv-panel__summary adv-feedback__head">
        <span class="adv-panel__title">${head}</span>
        ${summaryRight}
      </summary>
      <div class="adv-panel__body adv-feedback__body">
        ${view.needIdentity ? '<p class="adv-feedback__empty">先點右上角「設定身份」，就能在這裡回答週末那條喜不喜歡。</p>' : ''}
        ${view.pending.length ? `<ul class="adv-feedback__list">${view.pending.map(pendingHTML).join('')}</ul>` : ''}
        ${view.history.length || view.pending.length ? `
        <details class="adv-feedback__more" ${view.pending.length ? '' : 'open'}>
          <summary>最近的回饋（${view.history.length}）</summary>
          ${historyHTML(view.history)}
        </details>` : ''}
      </div>
    </details>`;

  const details = mount.querySelector<HTMLDetailsElement>('details.adv-panel');
  details?.addEventListener('toggle', () => savePanelOpen(details.open));

  mount.querySelectorAll<HTMLButtonElement>('[data-fb-log]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const item = view.pending.find((p) => String(p.log_id) === btn.dataset.fbLog);
      const rating = btn.dataset.fbRating as FeedbackRating;
      if (!item) return;
      const group = btn.closest('.adv-feedback__btns');
      group?.querySelectorAll('button').forEach((b) => (b.disabled = true));
      btn.classList.add('is-active');
      const ok = await answer(item, rating);
      if (!ok) {
        group?.querySelectorAll('button').forEach((b) => (b.disabled = false));
        btn.classList.remove('is-active');
      }
    });
  });
}
