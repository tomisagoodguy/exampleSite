/**
 * 懶人包分頁頂部的「🕵️ 寶寶偏好偵探」卡（動態載入的分包）。
 * 資料由 index.ts 讀 view dating_map_taste_person 後傳進來；這裡只算摘要與排版，不 import 主 bundle。
 * 摘要規則與 LINE 的 supabase/functions/line-webhook/taste.ts summarize 相同，改一邊要兩邊一起改
 */
import type { TastePersonRow } from './supabase';

const TRAIT_LABEL: Record<string, { pos: string; neg?: string }> = {
  food: { pos: '🍜 吃美食' },
  cafe: { pos: '☕ 咖啡甜點' },
  shop: { pos: '🛍️ 逛街' },
  walk: { pos: '🚶 城市散步' },
  museum: { pos: '🖼️ 看展文化' },
  diy: { pos: '🎨 體驗玩樂' },
  scenery: { pos: '🌄 自然風景' },
  stay: { pos: '🛏️ 住宿' },
  quest: { pos: '🎯 破關任務' },
  mountain: { pos: '⛰️ 山' },
  sea: { pos: '🌊 海邊' },
  city: { pos: '🏙️ 城市' },
  indoor: { pos: '🏠 室內', neg: '🌿 戶外' },
  cheap: { pos: '🆓 免費行程', neg: '💳 花錢也行' },
  near: { pos: '🚇 近近的', neg: '🚗 跑遠一點' },
  quiet: { pos: '🤫 安靜', neg: '🎉 熱鬧' },
};

/** 二選一的六種題目（只用來找盲點），keys 與 LINE 的 AXES 相同 */
const AXES: { label: string; keys: string[] }[] = [
  { label: '⛰️ 山 vs 🏙️ 城市', keys: ['mountain', 'city'] },
  { label: '🏠 室內 vs 🌿 戶外', keys: ['indoor'] },
  { label: '🤫 安靜 vs 🎉 熱鬧', keys: ['quiet'] },
  { label: '🍜 吃 vs 🛍️ 逛', keys: ['food', 'cafe', 'shop', 'walk', 'museum'] },
  { label: '🚇 近 vs 🚗 遠', keys: ['near'] },
  { label: '🆓 免費 vs 💳 花錢', keys: ['cheap'] },
];

const SOURCE_WORD: Record<string, (n: number) => string> = {
  vote: (n) => `二選一選了 ${n} 次`,
  like: (n) => `按讚 ${n} 個地點`,
  proposal: (n) => `自己提案 ${n} 個`,
  feedback: (n) => `回饋 ${n} 次`,
  swap: (n) => `換掉 ${n} 次`,
};
const SOURCE_SHORT: Record<string, string> = { vote: '二選一', like: '按讚', proposal: '提案', feedback: '回饋', swap: '換掉' };

const CONFIDENT_EVENTS = 4;
const STRONG_EVENTS = 12;
const TRAIT_MIN = 0.08;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function traitLabel(key: string, weight: number): string {
  const l = TRAIT_LABEL[key];
  if (!l) return key;
  return weight < 0 && l.neg ? l.neg : l.pos;
}

function evidenceText(row: TastePersonRow): string {
  const idx = row.raw >= 0 ? 0 : 1;
  return ['vote', 'like', 'proposal', 'feedback', 'swap']
    .flatMap((src) => {
      if (src === 'swap' && idx === 0) return [];
      const n = Number(row.evidence?.[src]?.[idx] ?? 0);
      return n > 0 ? [SOURCE_WORD[src](n)] : [];
    })
    .join('、');
}

export interface TasteCardOptions {
  /** 畫面上的稱呼，例如「寶寶」 */
  name: string;
}

/** 畫在 mount 裡；rows 為空（還沒有任何線索）時顯示邀請玩二選一 */
export function renderTasteCard(mount: HTMLElement, rows: TastePersonRow[], opts: TasteCardOptions): void {
  const known = rows.filter((r) => r.key in TRAIT_LABEL);
  const events = known[0]?.person_events ?? 0;
  const sources = known[0]?.person_sources ?? {};
  const stars = events >= STRONG_EVENTS ? '★★★' : events >= CONFIDENT_EVENTS ? '★★☆' : '★☆☆';
  const traits = known
    .filter((r) => r.evidence_n > 0 && (r.kind === 'axis' ? Math.abs(r.weight) : r.weight) >= TRAIT_MIN)
    .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight))
    .slice(0, 3);
  const confident = events >= CONFIDENT_EVENTS && traits.length > 0;
  const trending =
    known
      .filter((r) => Math.abs(r.recent) >= 1 && Math.abs(r.recent) * 2 >= Math.abs(r.raw) && (r.kind === 'axis' || r.recent > 0))
      .sort((a, b) => Math.abs(b.recent) - Math.abs(a.recent))[0] ?? null;
  const byKey = new Map(known.map((r) => [r.key, r]));
  const blind = AXES.find((a) => a.keys.every((k) => (byKey.get(k)?.evidence_n ?? 0) === 0)) ?? null;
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
  if (blind) lines.push(`🙈 盲點：還不知道「${escapeHtml(blind.label)}」`);

  const body = confident
    ? `<ul class="adv-taste-traits">${traitItems}</ul>`
    : `<p class="adv-taste-thin">線索只有 ${events} 條，偵探還不敢下結論 🧐${
        traits.length ? `<br>目前隱約看到：${escapeHtml(traitLabel(traits[0].key, traits[0].weight))}` : ''
      }</p>`;

  const hint = !confident || blind
    ? `<p class="adv-taste-hint">💡 請${name}在 LINE 傳「二選一」玩 5 題，馬上多 5 條線索；傳「寶寶喜歡什麼」看完整報告</p>`
    : '';

  mount.hidden = false;
  mount.innerHTML = `<section class="adv-taste" aria-label="${name}偏好偵探">
      <div class="adv-taste-head">
        <span class="adv-taste-title">🕵️ ${name}偏好偵探</span>
        <span class="adv-taste-conf" title="可信度：線索越多越準">${stars}</span>
      </div>
      <p class="adv-taste-meta">線索 ${events} 條${srcText ? `（${escapeHtml(srcText)}）` : ''}・越近期的越算數</p>
      ${body}
      ${lines.length ? `<p class="adv-taste-lines">${lines.join('<br>')}</p>` : ''}
      ${hint}
    </section>`;
}
