/**
 * 懶人包分頁頂部的「🕵️ 寶寶偏好偵探」卡（動態載入的分包）。
 * 資料由 index.ts 讀 view dating_map_taste_person 後傳進來；
 * 摘要（特徵、升溫、比較不愛、盲點、線索文字）直接用 LINE 的 supabase/functions/line-webhook/taste.ts summarize，
 * 跟 LINE「寶寶喜歡什麼」同一套，這裡只排版
 */
import type { TastePersonRow } from './supabase';
import {
  evidenceText,
  SOURCE_SHORT,
  summarize,
  traitLabel,
  type TastePersonRow as LineTasteRow,
} from '../../../supabase/functions/line-webhook/taste';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface TasteCardOptions {
  /** 畫面上的稱呼，例如「寶寶」 */
  name: string;
}

const PANEL_KEY = 'adv_panel_open_taste';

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

/** 畫在 mount 裡；rows 為空（還沒有任何線索）時顯示邀請玩二選一 */
export function renderTasteCard(mount: HTMLElement, rows: TastePersonRow[], opts: TasteCardOptions): void {
  const s = summarize(rows as LineTasteRow[]);
  const { events, sources, stars, traits, trending, dislike, blind, confident } = s;
  const name = escapeHtml(opts.name);

  const srcText = Object.entries(sources)
    .filter(([, n]) => Number(n) > 0)
    .map(([src, n]) => `${SOURCE_SHORT[src] ?? src} ${n}`)
    .join('・');

  const traitItems = traits
    .map((t) => {
      const ev = evidenceText(t);
      return `<li class="adv-taste-trait"><span class="adv-taste-trait__label">${escapeHtml(traitLabel(t.key, t.weight))}</span>${
        ev ? `<span class="adv-taste-trait__ev">${escapeHtml(ev)}</span>` : ''
      }</li>`;
    })
    .join('');

  const lines: string[] = [];
  if (confident && trending) lines.push(`📈 最近升溫：${escapeHtml(traitLabel(trending.key, trending.recent))}`);
  if (dislike) lines.push(`🙅 比較不愛：${escapeHtml(traitLabel(dislike.key, 1))}`);
  if (blind) lines.push(`🙈 盲點：還不知道「${escapeHtml(`${blind.a.label} vs ${blind.b.label}`)}」`);

  const body = confident
    ? `<ul class="adv-taste-traits">${traitItems}</ul>`
    : `<p class="adv-taste-thin">線索只有 ${events} 條，偵探還不敢下結論 🧐${
        traits.length ? `<br>目前隱約看到：${escapeHtml(traitLabel(traits[0].key, traits[0].weight))}` : ''
      }</p>`;

  const hint = !confident || blind
    ? `<p class="adv-taste-hint">💡 請${name}在 LINE 傳「二選一」玩 5 題，馬上多 5 條線索；傳「寶寶喜歡什麼」看完整報告</p>`
    : '';

  mount.hidden = false;
  mount.innerHTML = `<details class="adv-taste adv-panel" aria-label="${name}偏好偵探"${isPanelOpen() ? ' open' : ''}>
      <summary class="adv-panel__summary adv-taste-head">
        <span class="adv-taste-title">🕵️ ${name}偏好偵探</span>
        <span class="adv-taste-conf" title="可信度：線索越多越準">${stars}</span>
      </summary>
      <div class="adv-panel__body adv-taste__body">
        <p class="adv-taste-meta">線索 ${events} 條${srcText ? `（${escapeHtml(srcText)}）` : ''}・越近期的越算數</p>
        ${body}
        ${lines.length ? `<p class="adv-taste-lines">${lines.join('<br>')}</p>` : ''}
        ${hint}
      </div>
    </details>`;

  const details = mount.querySelector<HTMLDetailsElement>('details.adv-panel');
  details?.addEventListener('toggle', () => savePanelOpen(details.open));
}
