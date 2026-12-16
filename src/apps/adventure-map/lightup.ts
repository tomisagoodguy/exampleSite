/**
 * 🏮 點亮台灣：22 縣市＋離島徽章的集章冊（成就分頁的第三本冊子，用到才載入）。
 * 縣市亮不亮由多種證據即時計算，不存結果：去過的地點、已出發的旅行、連到地點或旅行的記帳、已解鎖成就的連結地點、手動蓋的章。
 * LINE「點亮」指令（supabase/functions/line-webhook/lightup.ts）有同一套規則與常數，改這裡要一起改
 */
import type { PlaceEntry } from '../../shared/types';
import type { CountyStamp, Guide, LedgerEntry, Trip } from './supabase';
import {
  badgeOf,
  COUNTY_INFO,
  COUNTY_KEYS,
  countyKeyOf,
  HOME_COUNTY,
  ISLAND_BADGES,
  keysOf,
  nextWindow,
  normArea,
  rankNextCounties,
  tripStartDate,
  windowText,
  type TravelWindow,
} from '../../../supabase/functions/line-webhook/lightup-rules';
import { TAIWAN_COUNTIES, TAIWAN_INSETS, TAIWAN_VIEWBOX } from './taiwan-shape';
import { esc, openConfirmModal, openModal } from './ui';

// 縣市資料、離島徽章、相鄰、國定連假、出遊時段、「下一塊拼圖」排序都在 line-webhook/lightup-rules.ts，LINE 也用同一支
export {
  badgeOf,
  COUNTY_INFO,
  COUNTY_KEYS,
  countyKeyOf,
  HOME_COUNTY,
  ISLAND_BADGES,
  nextWindow,
  normArea,
  tripStartDate,
  windowText,
  type TravelWindow,
};
export type { BadgeInfo, TripNeed } from '../../../supabase/functions/line-webhook/lightup-rules';

// ───────────────────────── 證據計算 ─────────────────────────

export type LightVia = 'place' | 'trip' | 'ledger' | 'achievement' | 'stamp' | 'badge';

export interface LightEvidence {
  via: LightVia;
  /** 這項證據最早的日期；不知道就是 null */
  date: string | null;
  text: string;
}

export interface CountyLight {
  key: string;
  evidence: LightEvidence[];
  /** 最早點亮的日期；有證據但都沒日期時是 null */
  first: string | null;
  stamp: CountyStamp | null;
}

export interface UnlockedAchievement {
  title: string;
  emoji: string | null;
  date: string | null;
  place_ids: number[];
}

export interface LightInput {
  places: PlaceEntry[];
  trips: Trip[];
  ledger: LedgerEntry[];
  /** 只傳已解鎖的成就（解鎖判斷沿用成就分頁的 achievementUnlock） */
  achievements: UnlockedAchievement[];
  stamps: CountyStamp[];
  guides: Guide[];
  /** YYYY-MM-DD */
  today: string;
}

const minDate = (dates: (string | null | undefined)[]) =>
  dates.filter((d): d is string => !!d).sort()[0] ?? null;

const names = (list: string[], unit: string) => {
  const uniq = [...new Set(list)];
  return uniq.length > 3 ? `${uniq.slice(0, 3).join('、')} 等 ${uniq.length} ${unit}` : uniq.join('、');
};

export function computeLights(input: LightInput): Map<string, CountyLight> {
  const raw = new Map<string, { via: LightVia; date: string | null; name: string }[]>();
  const add = (key: string, via: LightVia, date: string | null | undefined, name: string) => {
    if (!raw.has(key)) raw.set(key, []);
    raw.get(key)?.push({ via, date: date || null, name });
  };
  const placeById = new Map(input.places.map((p) => [p.id, p]));

  input.places
    .filter((p) => p.status === 'done')
    .forEach((p) => keysOf(p.area).forEach((k) => add(k, 'place', p.visit_date, p.name)));

  // 旅行：出發日到了才算；area_prefix 可能是「台南市」或更細的「台東縣綠島鄉」
  const tripStart = new Map<string, string | null>();
  input.trips.forEach((t) => {
    const start = tripStartDate(t.date_text);
    tripStart.set(t.slug, start);
    if (!t.area_prefix || !start || start > input.today) return;
    keysOf(t.area_prefix).forEach((k) => add(k, 'trip', start, `${t.emoji || '✈️'} ${t.title}`));
  });
  const tripBySlug = new Map(input.trips.map((t) => [t.slug, t]));

  // 記帳：連到地點的看地點；連到旅行的看旅行地區，出發前先訂的車票住宿不算
  input.ledger
    .filter((e) => e.kind === 'expense')
    .forEach((e) => {
      const keys = new Set<string>();
      if (e.place_id != null) keysOf(placeById.get(e.place_id)?.area).forEach((k) => keys.add(k));
      const trip = e.trip_slug ? tripBySlug.get(e.trip_slug) : undefined;
      const start = trip ? tripStart.get(trip.slug) : null;
      if (trip?.area_prefix && (!start || e.spent_on >= start)) keysOf(trip.area_prefix).forEach((k) => keys.add(k));
      keys.forEach((k) => add(k, 'ledger', e.spent_on, e.note || '記帳'));
    });

  input.achievements.forEach((a) => {
    const keys = new Set<string>();
    a.place_ids.forEach((id) => keysOf(placeById.get(id)?.area).forEach((k) => keys.add(k)));
    keys.forEach((k) => add(k, 'achievement', a.date, `${a.emoji || '🏆'} ${a.title}`));
  });

  const stampByKey = new Map<string, CountyStamp>();
  input.stamps.forEach((s) => {
    const key = normArea(s.county);
    stampByKey.set(key, s);
    add(key, 'stamp', s.stamped_on, s.stamped_by || '');
  });

  // 離島徽章亮了，所屬縣市也亮（去小琉球等於去過屏東）
  ISLAND_BADGES.forEach((b) => {
    const items = raw.get(b.key);
    if (items?.length) add(b.parent, 'badge', minDate(items.map((i) => i.date)), `${b.stamp} ${b.key}`);
  });

  const out = new Map<string, CountyLight>();
  [...COUNTY_KEYS, ...ISLAND_BADGES.map((b) => b.key)].forEach((key) => {
    const items = raw.get(key) ?? [];
    const stamp = stampByKey.get(key) ?? null;
    const of = (via: LightVia) => items.filter((i) => i.via === via);
    const evidence: LightEvidence[] = [];
    const places = of('place');
    if (places.length) evidence.push({ via: 'place', date: minDate(places.map((i) => i.date)), text: `🏁 去過 ${names(places.map((i) => i.name), '個地點')}` });
    of('trip').forEach((i) => evidence.push({ via: 'trip', date: i.date, text: `${i.name}（旅行出發）` }));
    const ledger = of('ledger');
    if (ledger.length) evidence.push({ via: 'ledger', date: minDate(ledger.map((i) => i.date)), text: `💰 在這裡記過 ${ledger.length} 筆帳` });
    of('achievement').forEach((i) => evidence.push({ via: 'achievement', date: i.date, text: `${i.name}（成就解鎖）` }));
    of('badge').forEach((i) => evidence.push({ via: 'badge', date: i.date, text: `${i.name} 的章` }));
    if (stamp) {
      evidence.push({
        via: 'stamp',
        date: stamp.stamped_on,
        text: `🏮 手動蓋章${stamp.stamped_by ? ` · ${stamp.stamped_by}` : ''}${stamp.note ? `：${stamp.note}` : ''}`,
      });
    }
    evidence.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
    out.set(key, { key, evidence, first: minDate(evidence.map((e) => e.date)), stamp });
  });
  return out;
}

export const isLit = (l: CountyLight | undefined) => !!l && l.evidence.length > 0;

export function litCount(lights: Map<string, CountyLight>): number {
  return COUNTY_KEYS.filter((k) => isLit(lights.get(k))).length;
}

/** 點亮的鍵（縣市＋離島徽章），📊 探索雷達用 */
export function litKeys(lights: Map<string, CountyLight>): Set<string> {
  return new Set([...lights.values()].filter(isLit).map((l) => l.key));
}

// 📊 探索雷達與等級卡跟這支一起載入（縣市與離島要用上面的證據）
export { renderExplore } from './explore';

// ───────────────────────── 下一塊拼圖 ─────────────────────────

export interface PuzzleSuggestion {
  key: string;
  /** 懶人包數（同一趟多日旅行算一個） */
  guides: number;
  /** 至少有一站在這個縣市的懶人包 id，依排序 */
  guideIds: number[];
  km: number;
  window: TravelWindow;
  score: number;
  why: string[];
}

/** 排還沒點亮的縣市：規則在 lightup-rules.ts rankNextCounties，跟 LINE「點亮」的下一塊拼圖同一套 */
export function suggestNext(input: LightInput, lights: Map<string, CountyLight>, limit = 3): PuzzleSuggestion[] {
  const placeById = new Map(input.places.map((p) => [p.id, p]));
  const rows = input.guides.map((g) => ({
    id: g.id,
    trip_key: g.trip_key,
    seasons: g.seasons,
    areas: g.stops.map((s) => (s.place_id != null ? placeById.get(s.place_id)?.area : null)),
  }));
  const lit = new Set(COUNTY_KEYS.filter((k) => isLit(lights.get(k))));
  return rankNextCounties(rows, lit, input.today)
    .slice(0, limit)
    .map((r) => ({ key: r.key, guides: r.units, guideIds: r.list.map((g) => g.id), km: r.km, window: r.window, score: r.score, why: r.why }));
}

// ───────────────────────── 畫面 ─────────────────────────

export interface LightHandlers {
  /** 回傳 true＝成功（呼叫端會重讀資料並重畫） */
  onStamp: (key: string, date: string, note: string) => Promise<boolean>;
  onUnstamp: (key: string) => Promise<boolean>;
  /** 懶人包分頁用縣市篩選 */
  onShowGuides: (county: string) => void;
}

const displayName = (key: string) => COUNTY_INFO[key]?.short ?? key;
const stampEmoji = (key: string) => COUNTY_INFO[key]?.stamp ?? ISLAND_BADGES.find((b) => b.key === key)?.stamp ?? '🏮';
const motifOf = (key: string) => COUNTY_INFO[key]?.motif ?? ISLAND_BADGES.find((b) => b.key === key)?.motif ?? '';

function mapSVG(lights: Map<string, CountyLight>): string {
  const insets = TAIWAN_INSETS.map((r) => `<g class="adv-cmap-inset adv-light-inset" data-light-key="${r.name}">
      <rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="8" />
      <text x="${r.x + 6}" y="${r.y + r.h - 6}">${r.name === '連江縣' ? '馬祖' : '金門'}</text>
    </g>`).join('');
  const shapes = TAIWAN_COUNTIES.map((c) => {
    const lit = isLit(lights.get(c.name));
    return `<path class="adv-light-county ${lit ? 'is-lit' : ''}" d="${c.d}" data-light-key="${c.name}" role="button" tabindex="0"
      aria-label="${displayName(c.name)}${lit ? ' 已點亮' : ' 還沒點亮'}"><title>${displayName(c.name)}${lit ? ' 🏮' : ''}</title></path>`;
  }).join('');
  // 燈籠另外疊一層，才不會被後畫的鄰近縣市蓋住；同名的插圖框只畫一次
  const seen = new Set<string>();
  const lanterns = TAIWAN_COUNTIES.filter((c) => isLit(lights.get(c.name)) && !seen.has(c.name) && seen.add(c.name))
    .map((c) => `<text class="adv-light-lantern" x="${c.x}" y="${c.y}" aria-hidden="true">🏮</text>`)
    .join('');
  return `<svg class="adv-cmap-svg adv-light-svg" viewBox="${TAIWAN_VIEWBOX}" role="group" aria-label="點亮台灣地圖">${insets}${shapes}${lanterns}</svg>`;
}

function stampTile(key: string, light: CountyLight | undefined, extra = ''): string {
  const lit = isLit(light);
  return `<button type="button" class="adv-light-tile ${lit ? 'is-lit' : ''} ${extra}" data-light-key="${esc(key)}" aria-label="${esc(displayName(key))}${lit ? ' 已點亮' : ' 還沒點亮'}">
    <span class="adv-light-stamp" aria-hidden="true">${lit ? stampEmoji(key) : '・'}</span>
    <span class="adv-light-tile-name">${esc(displayName(key))}</span>
    <span class="adv-light-tile-date">${lit ? esc(light?.first ? light.first.slice(0, 7).replace('-', '/') : '🏮') : '未點亮'}</span>
  </button>`;
}

function suggestionHTML(s: PuzzleSuggestion, rank: number): string {
  return `<div class="adv-light-next">
    <div class="adv-light-next-head">
      <span class="adv-light-next-rank" aria-hidden="true">${rank}</span>
      <span class="adv-light-next-stamp" aria-hidden="true">${stampEmoji(s.key)}</span>
      <b>${esc(displayName(s.key))}</b>
      <span class="adv-light-next-when">${esc(windowText(s.window))}</span>
    </div>
    <ul class="adv-light-why">${s.why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
    <div class="adv-card-actions">
      ${s.guides ? `<button type="button" class="adv-card-btn adv-card-btn--primary" data-light-guides="${esc(s.key)}">📚 看這裡的懶人包</button>` : ''}
      <button type="button" class="adv-card-btn adv-card-btn--ghost" data-light-key="${esc(s.key)}">🏮 看集章卡</button>
    </div>
  </div>`;
}

export function renderLightUp(mount: HTMLElement, input: LightInput, handlers: LightHandlers): void {
  const lights = computeLights(input);
  const count = litCount(lights);
  const suggestions = suggestNext(input, lights);
  const home = lights.get(HOME_COUNTY);
  const islandCounties = ['澎湖縣', '金門縣', '連江縣'];

  mount.innerHTML = `
    <div class="adv-light">
      <div class="adv-ach-rank">
        <span class="adv-ach-rank-title">🏮 已點亮 ${count}／22</span>
        <span class="adv-ach-rank-count">離島徽章 ${ISLAND_BADGES.filter((b) => isLit(lights.get(b.key))).length}／${ISLAND_BADGES.length}</span>
      </div>
      <div class="adv-ach-progress adv-light-progress"><span style="width:${(count / 22) * 100}%"></span></div>
      <div class="adv-cmap adv-light-map">
        ${mapSVG(lights)}
        <div class="adv-cmap-side">
          <p class="adv-cmap-hint">點縣市看集章卡。去過的地點、出發過的旅行、在當地記的帳、解鎖的成就都會自動點亮，也可以手動蓋章</p>
          ${!isLit(home) ? `<p class="adv-cmap-hint">🏠 ${HOME_COUNTY}是我們的主場，<button type="button" class="adv-cmap-clear" data-light-key="${HOME_COUNTY}">直接蓋章</button></p>` : ''}
        </div>
      </div>
      <div class="adv-ach-subhead">🏝️ 離島徽章</div>
      <div class="adv-light-badges">
        ${islandCounties.map((k) => stampTile(k, lights.get(k), 'is-island')).join('')}
        ${ISLAND_BADGES.map((b) => stampTile(b.key, lights.get(b.key), 'is-island is-extra')).join('')}
      </div>
      <div class="adv-ach-subhead">🧩 下一塊拼圖</div>
      ${suggestions.length
        ? `<div class="adv-light-nexts">${suggestions.map((s, i) => suggestionHTML(s, i + 1)).join('')}</div>
           ${suggestions.some((s) => !s.window.official) ? '<p class="adv-light-note">當天來回、兩天一夜配最近的週末；要排三天的才配國定連假（人事行政總處 116 年辦公日曆表）</p>' : ''}`
        : '<p class="adv-empty">22 縣市全部點亮了 🎉</p>'}
      <div class="adv-ach-subhead">📮 集章冊 <span class="adv-ach-subhead-count">${count}</span></div>
      <div class="adv-light-grid">${COUNTY_KEYS.map((k) => stampTile(k, lights.get(k))).join('')}</div>
    </div>`;

  const open = (key: string) => openStampCard(key, lights.get(key), input.today, handlers);
  mount.querySelectorAll<HTMLElement | SVGElement>('[data-light-key]').forEach((el) => {
    const key = el.dataset.lightKey as string;
    el.addEventListener('click', () => open(key));
    el.addEventListener('keydown', (e) => {
      const k = (e as KeyboardEvent).key;
      if (el.tagName.toLowerCase() === 'button' || (k !== 'Enter' && k !== ' ')) return;
      e.preventDefault();
      open(key);
    });
  });
  mount.querySelectorAll<HTMLElement>('[data-light-guides]').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onShowGuides(btn.dataset.lightGuides as string));
  });
}

const VIA_LABEL: Record<LightVia, string> = {
  place: '去過的地點',
  trip: '旅行',
  ledger: '記帳',
  achievement: '成就',
  stamp: '手動蓋章',
  badge: '離島徽章',
};

/** 集章卡：圖案、第一次點亮的日期、怎麼點亮的，以及手動「蓋章／撤銷」 */
function openStampCard(key: string, light: CountyLight | undefined, today: string, handlers: LightHandlers): void {
  const lit = isLit(light);
  const badge = ISLAND_BADGES.find((b) => b.key === key);
  const info = COUNTY_INFO[key];
  const evidence = light?.evidence ?? [];
  const { root, close } = openModal(`
    <div class="adv-light-card ${lit ? 'is-lit' : ''}">
      <div class="adv-light-card-stamp" aria-hidden="true">
        <span class="adv-light-card-emoji">${stampEmoji(key)}</span>
        <span class="adv-light-card-motif">${esc(motifOf(key))}</span>
      </div>
      <h3>${esc(displayName(key))}${info?.short ? `<small>（${esc(key)}）</small>` : ''}${badge ? `<small>（${esc(badge.parent)}）</small>` : ''}</h3>
      <p class="adv-light-card-first">${lit ? `🏮 ${light?.first ? `${esc(light.first)} 第一次點亮` : '已點亮（日期不詳）'}` : '還沒點亮'}</p>
      ${evidence.length
        ? `<ul class="adv-light-evidence">${evidence.map((e) => `<li><span class="adv-light-via">${VIA_LABEL[e.via]}</span>${esc(e.text)}${e.date ? `<small> · ${esc(e.date)}</small>` : ''}</li>`).join('')}</ul>`
        : `<p class="adv-light-card-hint">${esc(info?.transport ?? badge?.transport ?? '')}</p>`}
      <div class="adv-light-stamp-form" hidden>
        <label for="adv-light-date">哪天去的</label>
        <input type="date" id="adv-light-date" value="${esc(light?.stamp?.stamped_on ?? today)}" max="${esc(today)}" />
        <label for="adv-light-note">一句話記錄（可不填）</label>
        <textarea id="adv-light-note" maxlength="200" placeholder="例如：第一次一起吃到的那家">${esc(light?.stamp?.note ?? '')}</textarea>
      </div>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" data-light-act="close">關閉</button>
        ${light?.stamp ? '<button class="adv-modal-btn adv-modal-btn--ghost" data-light-act="unstamp">撤銷手動章</button>' : ''}
        <button class="adv-modal-btn adv-modal-btn--primary" data-light-act="stamp">${light?.stamp ? '✏️ 改章' : '🏮 蓋章'}</button>
      </div>
    </div>`);

  const form = root.querySelector<HTMLElement>('.adv-light-stamp-form');
  const stampBtn = root.querySelector<HTMLButtonElement>('[data-light-act="stamp"]');
  root.querySelector('[data-light-act="close"]')?.addEventListener('click', close);
  stampBtn?.addEventListener('click', async () => {
    if (form?.hidden) {
      // 第一下只展開日期與備註，第二下才真的蓋（確認步驟）
      form.hidden = false;
      stampBtn.textContent = '✅ 確定蓋章';
      return;
    }
    const date = root.querySelector<HTMLInputElement>('#adv-light-date')?.value || today;
    const note = root.querySelector<HTMLTextAreaElement>('#adv-light-note')?.value.trim() || '';
    if (date > today) return;
    stampBtn.disabled = true;
    const ok = await handlers.onStamp(key, date, note);
    if (ok) close();
    else stampBtn.disabled = false;
  });
  root.querySelector('[data-light-act="unstamp"]')?.addEventListener('click', async () => {
    const others = evidence.filter((e) => e.via !== 'stamp').length;
    const sure = await openConfirmModal(
      `撤銷「${esc(displayName(key))}」的手動章？${others ? '其他證據點亮的部分不受影響。' : '沒有其他證據，撤銷後會變回未點亮。'}`
    );
    if (!sure) return;
    if (await handlers.onUnstamp(key)) close();
  });
}
