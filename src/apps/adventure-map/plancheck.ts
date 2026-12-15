/**
 * 🧭 行程分頁最上面的「這週末」面板，跟 LINE 同一份資料與演算法：
 *   - 🗳️ 意見不同時投票：dating_map_vote_current（規則在 SQL），投票／開一輪走 line-webhook /web（LINE 會同時推給對方）
 *   - 🌙 出發前一晚檢查：讀 line-webhook 存的 dating_map_night_checks，文字用 LINE 同一支 nightcheck-core.ts；「重新檢查」也走 /web
 *   - ☔ 下雨自動換：讀 dating_map_rain_swaps，「↩️ 換回原計畫」「📅 換成 B 計畫」「☀️ 照原計畫」走 /web，跟 LINE 按鈕同一支 RPC
 * 由 index.ts 動態載入；共用模組只 import type 或純函式
 */
import { planLines, planHasIssue, type NightCheckPlan, type NightCheckResult } from '../../../supabase/functions/line-webhook/nightcheck-core';
import { resultText, ruleText, waitingText, type Choice, type VoteState } from '../../../supabase/functions/line-webhook/vote-core';
import { getStoredIdentity, getStoredPassphrase, supabase } from './supabase';

const WEB_URL = 'https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/web';

interface NightRow {
  target_date: string;
  plan_key: string;
  title: string;
  result: NightCheckPlan;
  checked_at: string;
  checked_by: string | null;
}

interface SwapRow {
  id: number;
  target_date: string;
  plan_key: string;
  plan_title: string | null;
  b_title: string | null;
  how: 'auto' | 'line' | 'web';
  rain_chance: number | null;
  swapped_by: string | null;
  swapped_at: string;
}

interface Snapshot {
  vote: VoteState | null;
  nights: NightRow[];
  swaps: SwapRow[];
  keeps: Set<string>;
}

let cache: { at: number; data: Snapshot } | null = null;
let loading: Promise<void> | null = null;
let busy = false;
let message: string | null = null;
/** 使用者打開的檢查，重畫後維持打開 */
const openChecks = new Set<string>();

export function invalidatePlanCheck(): void {
  cache = null;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

function todayTaipei(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(now);
}

const dayText = (date: string) => {
  const w = ['日', '一', '二', '三', '四', '五', '六'][new Date(`${date}T00:00:00Z`).getUTCDay()];
  return `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}（${w}）`;
};

const same = (x: string) => x;

async function load(): Promise<Snapshot> {
  const today = todayTaipei();
  const pass = getStoredPassphrase();
  const [voteRes, nightRes, swapRes, keepRes] = await Promise.all([
    pass ? supabase.rpc('dating_map_vote_current', { p_passphrase: pass }) : Promise.resolve({ data: null, error: null }),
    supabase.from('dating_map_night_checks').select('target_date,plan_key,title,result,checked_at,checked_by').gte('target_date', today).order('target_date'),
    supabase.from('dating_map_rain_swaps').select('id,target_date,plan_key,plan_title,b_title,how,rain_chance,swapped_by,swapped_at').gte('target_date', today).is('undone_at', null).order('swapped_at'),
    supabase.from('dating_map_rain_keeps').select('target_date,plan_key').gte('target_date', today),
  ]);
  // 資料表還沒建（SQL 還沒套用）就當作沒有，面板不出現
  const ok = <T>(res: { data: T | null; error: unknown }, label: string): T | null => {
    if (res.error) console.warn(`讀取${label}失敗`, res.error);
    return res.error ? null : res.data;
  };
  return {
    vote: (ok(voteRes as { data: VoteState | null; error: unknown }, '投票') ?? null) as VoteState | null,
    nights: (ok(nightRes, '出發前檢查') ?? []) as NightRow[],
    swaps: (ok(swapRes, '雨天換過的紀錄') ?? []) as SwapRow[],
    keeps: new Set(((ok(keepRes, '照原計畫') ?? []) as { target_date: string; plan_key: string }[]).map((k) => `${k.target_date}|${k.plan_key}`)),
  };
}

/** 跟 LINE 同一支 line-webhook，網頁密碼與身分放 body */
async function callWeb<T>(action: string, extra: Record<string, unknown>): Promise<T> {
  const passphrase = getStoredPassphrase();
  const who = getStoredIdentity();
  if (!passphrase || !who) throw new Error('先選好你是誰再按');
  const res = await fetch(WEB_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passphrase, who, action, ...extra }),
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok || body.error) throw new Error(body.error === 'forbidden' ? '密碼不對' : '伺服器暫時沒回應');
  return body;
}

function voteHTML(v: VoteState | null, me: string | null): string {
  if (!v) {
    return `<div class="adv-plancheck__block">
      <div class="adv-plancheck__title">🗳️ 這週末去哪</div>
      <p class="adv-plancheck__soft">最近想去的不一樣？兩個人各拿最想去的一條出來投；選一樣就去，不一樣輪流聽誰的</p>
      <button type="button" class="adv-day-poster" data-pc-vote-start>🗳️ 開一輪投票</button>
    </div>`;
  }
  if (v.status === 'decided') {
    return `<div class="adv-plancheck__block">
      <div class="adv-plancheck__title">🗳️ 投票結果</div>
      <p>${escapeHtml(resultText(v, same)).replace('\n', '<br>')}</p>
    </div>`;
  }
  const mine = me ? v.votes[me] : undefined;
  const option = (c: Choice) => {
    const title = c === 'a' ? v.a_title : v.b_title;
    const by = c === 'a' ? v.a_by : v.b_by;
    const picked = mine === c;
    return `<button type="button" class="adv-occ-guide${picked ? ' is-picked' : ''}" data-pc-vote="${c}" aria-pressed="${picked}">
      ${c === 'a' ? '🅰️' : '🅱️'} ${escapeHtml(title)}${by ? `<span class="adv-day-rain__km">${escapeHtml(by)}最想去</span>` : ''}${picked ? ' ✅' : ''}
    </button>`;
  };
  return `<div class="adv-plancheck__block">
    <div class="adv-plancheck__title">🗳️ ${dayText(v.target_date)} 去哪？</div>
    <div class="adv-occ-guides">${option('a')}${option('b')}</div>
    <p class="adv-plancheck__soft">${escapeHtml(ruleText(v, same))}<br>${escapeHtml(waitingText(v, same))}</p>
  </div>`;
}

function swapHTML(s: SwapRow): string {
  const how = s.how === 'auto' ? `早上 ${s.rain_chance != null ? `${s.rain_chance}% ` : ''}會下雨，自動換成室內版` : `${escapeHtml(s.swapped_by ?? '')}換成了 B 計畫`;
  return `<div class="adv-plancheck__block is-rainy">
    <div class="adv-plancheck__title">☔ ${dayText(s.target_date)} ${how}</div>
    <p>${s.plan_title ? `原本：${escapeHtml(s.plan_title)}　` : ''}${s.b_title ? `現在：${escapeHtml(s.b_title)}` : ''}</p>
    <button type="button" class="adv-day-poster" data-pc-undo="${s.id}">↩️ 換回原計畫</button>
  </div>`;
}

function nightHTML(rows: NightRow[], data: Snapshot): string {
  if (!rows.length) return '';
  const date = rows[0].target_date;
  const result: NightCheckResult = { date, checkedAt: rows[0].checked_at, plans: rows.map((r) => r.result) };
  const issues = result.plans.filter(planHasIssue).length;
  const open = openChecks.has(date);
  const swapped = new Set(data.swaps.filter((s) => s.target_date === date).map((s) => s.plan_key));
  const actions = result.plans
    .filter((p) => p.weather?.needsB && p.b?.swap && !swapped.has(p.key) && !data.keeps.has(`${date}|${p.key}`))
    .map((p) => `<div class="adv-plancheck__actions">
        <button type="button" class="adv-day-poster" data-pc-swap="${escapeHtml(p.key)}">📅 「${escapeHtml(p.title)}」換成 B 計畫</button>
        <button type="button" class="adv-day-poster" data-pc-keep="${escapeHtml(p.key)}">☀️ 照原計畫</button>
      </div>`)
    .join('');
  const checked = new Date(result.checkedAt).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const lines = result.plans.flatMap((p, i) => [...(i ? [''] : []), ...planLines(p)]);
  return `<div class="adv-plancheck__block${issues ? ' is-rainy' : ''}">
    <button type="button" class="adv-plancheck__title adv-plancheck__toggle" data-pc-open="${date}" aria-expanded="${open}">
      🌙 ${dayText(date)} 出發前檢查：${issues ? `${issues} 個計畫有要注意的` : '都沒問題'} ${open ? '▲' : '▼'}
    </button>
    <div class="adv-plancheck__body"${open ? '' : ' hidden'}>
      <pre class="adv-plancheck__text">${escapeHtml(lines.join('\n'))}</pre>
      ${actions}
      <p class="adv-plancheck__soft">${checked} 檢查${rows[0].checked_by ? `（${escapeHtml(rows[0].checked_by)}）` : ''}・營業時間來自 Google 地圖
        <button type="button" class="adv-day-poster" data-pc-recheck="${date}">🔄 重新檢查</button></p>
    </div>
  </div>`;
}

function render(mount: HTMLElement, data: Snapshot, rerender: () => void): void {
  mount.querySelector('.adv-plancheck')?.remove();
  const me = getStoredIdentity();
  const byDate = new Map<string, NightRow[]>();
  for (const r of data.nights) byDate.set(r.target_date, [...(byDate.get(r.target_date) ?? []), r]);
  const panel = document.createElement('section');
  panel.className = 'adv-plancheck';
  panel.innerHTML = [
    ...(message ? [`<p class="adv-plancheck__msg" role="status">${escapeHtml(message).replace(/\n/g, '<br>')}</p>`] : []),
    ...data.swaps.map(swapHTML),
    ...[...byDate.values()].map((rows) => nightHTML(rows, data)),
    voteHTML(data.vote, me),
  ].join('');
  mount.prepend(panel);

  const act = async (run: () => Promise<string | null>) => {
    if (busy) return;
    busy = true;
    panel.querySelectorAll('button').forEach((b) => (b.disabled = true));
    try {
      message = await run();
    } catch (err) {
      message = `沒成功：${err instanceof Error ? err.message : '等一下再試'}`;
    } finally {
      busy = false;
      cache = null;
      rerender();
    }
  };

  panel.querySelectorAll<HTMLButtonElement>('[data-pc-open]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const date = btn.dataset.pcOpen ?? '';
      if (openChecks.has(date)) openChecks.delete(date);
      else openChecks.add(date);
      rerender();
    })
  );
  panel.querySelector<HTMLButtonElement>('[data-pc-vote-start]')?.addEventListener('click', () =>
    act(async () => {
      const res = await callWeb<{ vote: VoteState | null; text: string | null }>('vote-start', {});
      return res.vote ? '開好了，LINE 也推給對方了' : res.text;
    })
  );
  panel.querySelectorAll<HTMLButtonElement>('[data-pc-vote]').forEach((btn) =>
    btn.addEventListener('click', () =>
      act(async () => {
        if (!data.vote) return null;
        const res = await callWeb<{ vote: VoteState; text: string }>('vote-cast', { id: data.vote.id, choice: btn.dataset.pcVote });
        return res.vote.status === 'decided' ? res.text : '投好了';
      })
    )
  );
  panel.querySelectorAll<HTMLButtonElement>('[data-pc-undo]').forEach((btn) =>
    btn.addEventListener('click', () => act(async () => (await callWeb<{ text: string }>('rain-undo', { id: Number(btn.dataset.pcUndo) })).text))
  );
  panel.querySelectorAll<HTMLButtonElement>('[data-pc-recheck]').forEach((btn) =>
    btn.addEventListener('click', () =>
      act(async () => {
        openChecks.add(btn.dataset.pcRecheck ?? '');
        await callWeb('night-check', { date: btn.dataset.pcRecheck });
        return '重新檢查好了';
      })
    )
  );
  const rowOf = (key: string) => data.nights.find((r) => r.plan_key === key);
  panel.querySelectorAll<HTMLButtonElement>('[data-pc-swap]').forEach((btn) =>
    btn.addEventListener('click', () =>
      act(async () => {
        const plan = rowOf(btn.dataset.pcSwap ?? '')?.result;
        if (!plan?.b?.swap) return null;
        return (await callWeb<{ text: string }>('rain-swap', { swap: plan.b.swap, plan: plan.title })).text;
      })
    )
  );
  panel.querySelectorAll<HTMLButtonElement>('[data-pc-keep]').forEach((btn) =>
    btn.addEventListener('click', () =>
      act(async () => {
        const row = rowOf(btn.dataset.pcKeep ?? '');
        if (!row) return null;
        await callWeb('rain-keep', { date: row.target_date, plan: row.plan_key });
        return '☀️ 好，照原計畫，早上就不會自動換成室內版';
      })
    )
  );
}

/** 每次 renderSections 後呼叫；資料讀好前先不畫，讀好再畫一次 */
export function renderPlanCheck(rerender: () => void): void {
  const mount = document.getElementById('adv-section-itinerary');
  if (!mount) return;
  if (cache && Date.now() - cache.at < 5 * 60_000) {
    render(mount, cache.data, rerender);
    return;
  }
  loading ??= load()
    .then((data) => {
      cache = { at: Date.now(), data };
    })
    .catch((err: unknown) => console.warn('讀取這週末面板失敗', err))
    .finally(() => {
      loading = null;
      if (cache) rerender();
    });
}
