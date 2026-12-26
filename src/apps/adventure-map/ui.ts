import { PlaceEntry, Region, StaleReason } from '../../shared/types';
import {
  CATEGORY_CONFIG,
  CategoryConfig,
  colorToFade,
  REGION_LABEL,
  STATUS_LABEL,
  ACHIEVEMENT_CATEGORY,
  AchievementCategory,
  AchievementCategoryConfig,
  ACHIEVEMENT_BOOKS,
  AchievementBook,
  REGION_INFO,
  ISLAND_TRANSPORT_LINKS,
  IDEA_TIER,
  IdeaTier,
  ideaTier,
  guideDay,
  isWalkGuide,
  isAfterWorkWalkGuide,
  guideCardTone,
  type GuideColorMode,
} from './data';
import {
  IDENTITIES, Identity, Guide, GuideStop, GuideInput, GuideStopInput, Season, Scene, GuideDuration,
  Achievement, AchievementInput, Trip, TripInput, Occasion, PlaceStory, GuideStory, StorySource, EventEntry,
} from './supabase';
import { speechSupported, speak, stopSpeech, currentSpeech, setSpeechListener, SpeechState } from './voice';
import { PosterData, PosterStop, drawPoster, drawGantt, ganttAvailable, ensurePosterFonts, exportPng } from './poster';
import { bindPhotoGallery, livePhotos, loosePhotos, photoAddHTML, photoStripHTML, photoThumbHTML, trashedPhotos, type Photo } from './photos';
import {
  buildMemoryTimeline,
  buildThemeAlbums,
  type MemoryTimelineEntry,
  type ThemeAlbum,
} from './memory-albums';
import { guideMonthSections, monthRange } from './guide-timeline';
import type { MonthPick } from '../../../supabase/functions/line-webhook/month-picks';
import { renderCountyMap, countyOf } from './countymap';
import type { IslandExtras } from './island3d';
import { isCelebrationGuide, isIndoorMajority, todayTaipei } from './occasions';
import { distanceKm, shiftDate } from '../../../supabase/functions/line-webhook/ranking';
import { REACTION_INFO, REACTION_KEYS, whoReacted, type Reaction } from '../../../supabase/functions/line-webhook/reactions';
import { mealLines, type MealStop } from '../../../supabase/functions/line-webhook/mealstop';
import { guideStopHonest } from '../../../supabase/functions/line-webhook/honest';
import { sortByTaste, TASTE_BADGE_MIN, type GuideRank } from './pairtaste';
import type { WeeklyPick } from '../../../supabase/functions/line-webhook/saved';
import type { TodayPick } from './today';
import { placeFans, placeHeat, showName } from './heat';
import { applyQuick, type QuickFilter, type QuickKey } from './quickfilter';
import { groupItineraryByDay, splitItineraryDays, UNSCHEDULED_KEY } from './itinerary-days';

/**
 * 依實際出現在資料中的分類，動態產生篩選 chips
 * counted 是套用搜尋／地區／雨天後的地點，用來算每個分類的數量（同地區列的做法）
 */
export function renderFilterBar(
  places: PlaceEntry[],
  counted: PlaceEntry[],
  currentCat: string,
  onSelect: (cat: string) => void
) {
  const mount = document.getElementById('adv-filter-mount');
  if (!mount) return;

  const used = new Set(places.map(p => p.category));
  const builtinOrder = Object.keys(CATEGORY_CONFIG);
  const usedCats = [
    ...builtinOrder.filter(cat => used.has(cat)),
    ...Array.from(used).filter(cat => !builtinOrder.includes(cat)),
  ];

  const counts = new Map<string, number>();
  counted.forEach(p => counts.set(p.category, (counts.get(p.category) ?? 0) + 1));

  const chipHTML = (cat: string, label: string, count: number, color?: string) => `
    <button class="adv-chip ${cat === currentCat ? 'adv-chip--active' : ''}"
            data-cat="${cat}"
            ${color ? `style="--cat-color:${color}"` : ''}>
      ${esc(label)}<span class="adv-chip__count">${count}</span>
    </button>
  `;

  mount.innerHTML = [
    chipHTML('all', '全部', counted.length),
    ...usedCats.map(cat => {
      const config = CATEGORY_CONFIG[cat];
      return chipHTML(cat, config ? config.label : cat, counts.get(cat) ?? 0, config?.color);
    }),
  ].join('');

  mount.querySelectorAll('.adv-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      onSelect((btn as HTMLElement).dataset.cat || 'all');
    });
  });

  bindHorizontalWheel(mount);
}

/** 橫向篩選列：桌面滑鼠滾輪只有垂直方向，轉成橫向捲動；容器不會被重建，只綁一次 */
function bindHorizontalWheel(el: HTMLElement) {
  if (el.dataset.wheelBound) return;
  el.dataset.wheelBound = '1';
  el.addEventListener('wheel', (e: WheelEvent) => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    if (el.scrollWidth <= el.clientWidth) return;
    e.preventDefault();
    el.scrollLeft += e.deltaY;
  }, { passive: false });
}

export interface AttrFilter {
  region: Region | 'all';
  rainOnly: boolean;
}

/** 地區 + 雨天可去：屬性篩選，可與分類 chips 疊加；計數以「已套用另一個屬性」後的地點計算 */
export function renderAttrBar(
  places: PlaceEntry[],
  current: AttrFilter,
  onChange: (next: AttrFilter) => void
) {
  const bar = document.getElementById('adv-attr-mount');
  if (!bar) return;
  bindHorizontalWheel(bar);

  const forRegion = current.rainOnly ? places.filter(p => p.is_indoor === true) : places;
  const forRain = current.region === 'all' ? places : places.filter(p => p.region === current.region);
  const regions = (Object.entries(REGION_LABEL) as [Region, string][])
    .map(([key, label]) => ({ key, label, count: forRegion.filter(p => p.region === key).length }))
    .filter(r => r.count > 0);

  const btn = (attrs: string, active: boolean, label: string, count: number) =>
    `<button class="adv-guide-season ${active ? 'is-active' : ''}" ${attrs} aria-pressed="${active}">${label}<span class="adv-guide-season-count">${count}</span></button>`;

  // 雨天切換放最前面：手機上地區按鈕會超出畫面，最常用的不能被擠到看不到的地方
  bar.innerHTML = [
    btn('data-rain', current.rainOnly, '☔ 雨天可去', forRain.filter(p => p.is_indoor === true).length),
    btn('data-region="all"', current.region === 'all', '全部地區', forRegion.length),
    ...regions.map(r => btn(`data-region="${r.key}"`, current.region === r.key, r.label, r.count)),
  ].join('');

  bar.querySelectorAll<HTMLElement>('[data-region]').forEach(el => {
    el.addEventListener('click', () => onChange({ ...current, region: el.dataset.region as Region | 'all' }));
  });
  bar.querySelector('[data-rain]')?.addEventListener('click', () => {
    onChange({ ...current, rainOnly: !current.rainOnly });
  });
}

/** 離島停航風險提示：風浪大或颱風時船班航班會停，出發前一天與當天都要查官方來源 */
function islandAlertHTML(): string {
  const links = ISLAND_TRANSPORT_LINKS
    .map(l => `<a class="adv-island-link" href="${l.url}" target="_blank" rel="noopener noreferrer">${l.label}</a>`)
    .join('');
  return `
    <div class="adv-region-row adv-island-alert">⚠️ 風浪、颱風、東北季風（約 10～3 月）常讓船班航班停駛，出發前一天與當天都要確認，行程留一天彈性。</div>
    <div class="adv-island-links">${links}</div>
  `;
}

/** 選了某個地區時，在篩選列下方介紹這區：一句話、代表美食、交通，加上你們在這區的進度 */
export function renderRegionCard(allPlaces: PlaceEntry[], region: Region | 'all') {
  const mount = document.getElementById('adv-region-mount');
  if (!mount) return;
  if (region === 'all') {
    mount.hidden = true;
    mount.innerHTML = '';
    return;
  }

  const info = REGION_INFO[region];
  const inRegion = allPlaces.filter(p => p.region === region);
  const done = inRegion.filter(p => p.status === 'done').length;

  mount.hidden = false;
  mount.innerHTML = `
    <div class="adv-region-head">
      <span class="adv-region-title">${info.emoji} ${REGION_LABEL[region]}</span>
      <span class="adv-region-progress">去過 ${done} / ${inRegion.length} 個</span>
    </div>
    <div class="adv-region-tagline">${info.tagline}</div>
    <div class="adv-region-row">🍜 ${info.foods.join('、')}</div>
    <div class="adv-region-row">🚆 ${info.transport}</div>
    ${region === 'islands' ? islandAlertHTML() : ''}
  `;
}

export interface CardActions {
  onGo: (place: PlaceEntry) => void;
  onConfirm: (place: PlaceEntry) => void;
  onUnpropose: (place: PlaceEntry) => void;
  onMarkDone: (place: PlaceEntry) => void;
  onReopen: (place: PlaceEntry) => void;
  onToggleLike: (place: PlaceEntry) => void;
  /** 投表情（🔥／💸／👎）；同一種再按一次取消 */
  onReaction?: (place: PlaceEntry, reaction: Reaction) => void;
  onEdit: (place: PlaceEntry) => void;
  onDelete: (place: PlaceEntry) => void;
  onReschedule: (place: PlaceEntry) => void;
  onReorder: (dayKey: string, orderedIds: number[]) => void;
  onShare: (place: PlaceEntry) => void;
  /** 清除歇業／暫停營業／展期結束標記，90 天內不再重查 */
  onDismissStale: (place: PlaceEntry) => void;
  /** 一次退回願望清單；scope 是給確認視窗看的說明，例如「提案中」「10/25 的行程」 */
  onBulkReset: (places: PlaceEntry[], scope: string) => void;
}

const STALE_LABEL: Record<StaleReason, string> = {
  closed: '⚠️ 可能已歇業',
  paused: '⏸️ 暫停營業',
  ended: '📅 展期已結束',
};

function staleBannerHTML(place: PlaceEntry, compact = false): string {
  const reason = place.stale_reason;
  if (!reason || !(reason in STALE_LABEL)) return '';
  return `
    <div class="adv-stale-bar adv-stale-bar--${reason}${compact ? ' adv-stale-bar--row' : ''}">
      <span class="adv-stale-text">${STALE_LABEL[reason]}</span>
      <button type="button" class="adv-stale-dismiss" data-action="dismiss-stale" data-id="${place.id}">仍在營業</button>
    </div>
  `;
}

export function navQuery(place: PlaceEntry): string {
  if (place.lat != null && place.lng != null) return `${place.lat},${place.lng}`;
  return encodeURIComponent(place.address || place.mrt_station || place.name);
}

/** 手機震動回饋，桌面瀏覽器沒有 vibrate API 時安靜跳過 */
export function vibrate(pattern: number | number[] = 12): void {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    navigator.vibrate(pattern);
  }
}

/** 地址與捷運站，純文字（海報也用），放進 HTML 要自己 esc */
function metaLine(place: PlaceEntry): string {
  const parts = [place.address, place.mrt_station].filter(
    (v, i, arr) => Boolean(v) && arr.indexOf(v) === i
  );
  return parts.join(' · ');
}

/** 說明文字：網址改成可點的連結，只顯示網域，避免長網址撐開版面 */
function noteHTML(note: string): string {
  return note
    .split(/(https?:\/\/[^\s、，。）]+)/)
    .map((part, i) => {
      if (i % 2 === 0) return esc(part).replace(/\n/g, '<br>');
      const host = part.replace(/^https?:\/\/(www\.)?/, '').split(/[/?#]/)[0];
      return `<a class="adv-note-link" href="${esc(part)}" target="_blank" rel="noopener">${esc(host)}</a>`;
    })
    .join('');
}

/** 有座標、地址或捷運站才查得到；「活動點子」這類沒有地點的不放導航 */
function canNavigate(place: PlaceEntry): boolean {
  return (place.lat != null && place.lng != null) || Boolean(place.address || place.mrt_station);
}

/** 表情投票列：🔥 超想去、💸 太貴、👎 不要；按的人是網頁目前的身分，跟 LINE「超想去 XX」同一份資料。手機一排三顆、每顆 44px 高 */
function reactionRowHTML(place: PlaceEntry): string {
  const buttons = REACTION_KEYS.map((r) => {
    const who = whoReacted(place, r);
    const info = REACTION_INFO[r];
    return `<button type="button" class="adv-react-btn adv-react-btn--${r}${who.length ? ' adv-react-btn--on' : ''}" data-action="reaction" data-reaction="${r}" data-id="${place.id}" aria-pressed="${who.length > 0}">
      <span>${info.emoji} ${info.label}</span>${who.length ? `<small>${who.map((w) => esc(w)).join('、')}</small>` : ''}
    </button>`;
  }).join('');
  const hint = whoReacted(place, 'nope').length ? '<p class="adv-react-hint">👎 之後去哪玩、排行程、找吃的都不會推這個</p>' : '';
  return `<div class="adv-react-row">${buttons}</div>${hint}`;
}

/** 剛投過表情的清單列：重畫後保持展開 */
let keepDetailOpenId: number | null = null;

/** 清單列的小標：誰 🔥／❤️ 了、誰按 💸／👎，室內加 ☔ */
function rowBadgesHTML(place: PlaceEntry): string {
  const badge = (cls: string, text: string) => `<span class="adv-row-badge adv-row-badge--${cls}">${esc(text)}</span>`;
  const fans = placeFans(place).map((f) => badge(f.fire ? 'fire' : 'like', `${f.fire ? '🔥' : '❤️'} ${showName(f.name)}`));
  const others = (['pricey', 'nope'] as const).flatMap((r) =>
    whoReacted(place, r).map((name) => badge(r, `${REACTION_INFO[r].emoji} ${showName(name)}`))
  );
  const indoor = place.is_indoor === true ? [badge('indoor', '☔ 室內')] : [];
  const all = [...fans, ...others, ...indoor];
  return all.length ? `<span class="adv-row-badges">${all.join('')}</span>` : '';
}

function ideaRow(place: PlaceEntry, addedText = ''): string {
  const config = CATEGORY_CONFIG[place.category];
  const hasNote = Boolean(place.note);
  const badges = rowBadgesHTML(place);
  const open = keepDetailOpenId === place.id;
  return `
    <div class="adv-row-wrap" data-place="${place.id}">
      <div class="adv-row" style="--cat-color:${config?.color || '#999'}">
        <span class="adv-row-dot" title="${esc(config?.label || place.category)}"></span>
        <div class="adv-row-main" data-action="expand" data-id="${place.id}">
          <span class="adv-row-name">${esc(place.name)}</span>
          ${badges}
          ${metaLine(place) ? `<span class="adv-row-meta">${esc(metaLine(place))}</span>` : ''}
          ${addedText ? `<span class="adv-row-added">${addedText}</span>` : ''}
        </div>
        ${canNavigate(place) ? `<a class="adv-row-nav" href="https://www.google.com/maps?q=${navQuery(place)}" target="_blank" rel="noopener" title="用 Google 地圖導航" aria-label="用 Google 地圖導航到 ${esc(place.name)}">🗺️</a>` : ''}
        <button class="adv-row-btn" data-action="go" data-id="${place.id}">🙋 想去</button>
        <button class="adv-row-delete" data-action="delete" data-id="${place.id}" title="刪除">🗑</button>
      </div>
      ${staleBannerHTML(place, true)}
      <div class="adv-row-detail"${open ? '' : ' hidden'}>${hasNote ? `<div>${noteHTML(place.note as string)}</div>` : ''}${reactionRowHTML(place)}</div>
    </div>
  `;
}

function proposedCard(place: PlaceEntry): string {
  const config = CATEGORY_CONFIG[place.category];
  const likedBy = place.liked_by || [];

  const likeButtons = IDENTITIES.map(name => `
    <button class="adv-like-btn ${likedBy.includes(name) ? 'adv-like-btn--active' : ''}" data-action="like" data-identity="${name}" data-id="${place.id}">
      👍 ${name}
    </button>
  `).join('');

  // 平常只露出按讚與定案，其他操作收進「⋯」（同行程卡），七八張提案疊起來才不會一片按鈕
  return `
    <div class="adv-card adv-card--proposed" style="--cat-color:${config?.color || '#999'}" data-place="${place.id}">
      <button class="adv-card-more" data-action="toggle-actions" data-id="${place.id}" title="更多操作" aria-label="更多操作">⋯</button>
      <div class="adv-card-top-row">
        <div class="adv-card-tag" style="--cat-color:${config?.color || '#999'}">${esc(config?.label || place.category)}</div>
        ${place.proposed_by ? `<span class="adv-card-by">🙋 ${esc(place.proposed_by)} 提案</span>` : ''}
      </div>
      <div class="adv-card-name">${esc(place.name)}</div>
      ${metaLine(place) ? `<div class="adv-card-meta">${esc(metaLine(place))}</div>` : ''}
      ${staleBannerHTML(place)}
      ${place.note ? `<p class="adv-card-note">${noteHTML(place.note)}</p>` : ''}
      ${reactionRowHTML(place)}
      <div class="adv-like-row">
        ${likeButtons}
        <button class="adv-card-btn adv-card-btn--primary adv-confirm-btn" data-action="confirm" data-id="${place.id}">✅ 定案</button>
      </div>
      <div class="adv-card-actions adv-card-actions--collapsible" id="adv-more-actions-${place.id}">
        <a class="adv-card-btn" href="https://www.google.com/maps?q=${navQuery(place)}" target="_blank" rel="noopener">🗺️ 導航</a>
        <button class="adv-card-btn adv-card-btn--ghost" data-action="share" data-id="${place.id}">🔗 分享</button>
        <button class="adv-card-btn adv-card-btn--ghost" data-action="edit" data-id="${place.id}">✏️ 修改</button>
        <button class="adv-card-btn adv-card-btn--ghost" data-action="unpropose" data-id="${place.id}">↩️ 回到願望清單</button>
        <button class="adv-card-btn adv-card-btn--danger" data-action="delete" data-id="${place.id}">🗑 刪除</button>
      </div>
    </div>
  `;
}

/** 剛用 ⬆️⬇️ 移過的行程卡：重畫後操作列保持展開，連按幾次才不用每次再點「⋯」 */
let keepActionsOpenId: number | null = null;

function itineraryCard(place: PlaceEntry, position: number, dayTotal: number): string {
  const config = CATEGORY_CONFIG[place.category];
  const isDone = place.status === 'done';
  const actionsOpen = keepActionsOpenId === place.id ? ' adv-card-actions--open' : '';
  // 拖曳排序在手機觸控上不一定拖得動，同一天 2 站以上另給往前／往後移的按鈕
  const moveButtons = dayTotal > 1
    ? `<button class="adv-card-btn adv-card-btn--icon adv-card-btn--ghost" data-action="move-up" data-id="${place.id}" title="往前移一站" aria-label="往前移一站"${position === 1 ? ' disabled' : ''}>⬆️</button>
        <button class="adv-card-btn adv-card-btn--icon adv-card-btn--ghost" data-action="move-down" data-id="${place.id}" title="往後移一站" aria-label="往後移一站"${position === dayTotal ? ' disabled' : ''}>⬇️</button>`
    : '';

  return `
    <div class="adv-card adv-card--draggable ${isDone ? 'adv-card--done' : ''}"
         style="--cat-color:${config?.color || '#999'}"
         draggable="true"
         data-id="${place.id}"
         data-place="${place.id}">
      <span class="adv-drag-handle" title="拖曳排序">⠿</span>
      <button class="adv-card-more" data-action="toggle-actions" data-id="${place.id}" title="更多操作">⋯</button>
      <div class="adv-card-top-row">
        ${dayTotal > 1 ? `<span class="adv-stop-badge" title="第 ${position} 站">${position}</span>` : ''}
        <div class="adv-card-tag" style="--cat-color:${config?.color || '#999'}">${esc(config?.label || place.category)}</div>
      </div>
      <div class="adv-card-name">${esc(place.name)}${isDone ? ' 🏁' : ''}</div>
      ${metaLine(place) ? `<div class="adv-card-meta">${esc(metaLine(place))}</div>` : ''}
      ${staleBannerHTML(place)}
      ${place.note ? `<p class="adv-card-note">${noteHTML(place.note)}</p>` : ''}
      ${photoStripHTML([place.id])}
      <div class="adv-photo-add">${photoAddHTML('place', place.id)}</div>
      <div class="adv-card-actions adv-card-actions--collapsible${actionsOpen}" id="adv-more-actions-${place.id}">
        ${moveButtons}
        ${place.lat != null && place.lng != null
          ? `<a class="adv-card-btn adv-card-btn--icon" href="https://www.google.com/maps?q=${navQuery(place)}" target="_blank" rel="noopener" title="導航">🗺️</a>`
          : ''
        }
        <button class="adv-card-btn adv-card-btn--icon adv-card-btn--ghost" data-action="reschedule" data-id="${place.id}" title="改日期">📅</button>
        <button class="adv-card-btn adv-card-btn--icon adv-card-btn--ghost" data-action="edit" data-id="${place.id}" title="修改">✏️</button>
        <button class="adv-card-btn adv-card-btn--icon adv-card-btn--danger" data-action="delete" data-id="${place.id}" title="刪除">🗑</button>
        ${isDone
          ? `<button class="adv-card-btn adv-card-btn--icon adv-card-btn--ghost" data-action="reopen" data-id="${place.id}" title="重新開放">↩</button>`
          : `<button class="adv-card-btn adv-card-btn--icon adv-card-btn--primary" data-action="done" data-id="${place.id}" title="標記已去過">🏁</button>`
        }
      </div>
    </div>
  `;
}

function bindActions(mount: HTMLElement, places: PlaceEntry[], actions: CardActions) {
  mount.querySelectorAll('[data-action]').forEach(el => {
    const id = parseInt((el as HTMLElement).dataset.id || '0');
    const place = places.find(p => p.id === id);
    if (!place) return;

    const action = (el as HTMLElement).dataset.action;
    el.addEventListener('click', () => {
      if (action === 'go') actions.onGo(place);
      else if (action === 'confirm') actions.onConfirm(place);
      else if (action === 'unpropose') actions.onUnpropose(place);
      else if (action === 'done') actions.onMarkDone(place);
      else if (action === 'reopen') actions.onReopen(place);
      else if (action === 'like') actions.onToggleLike(place);
      else if (action === 'reaction') {
        if (el.closest('.adv-row-wrap')) keepDetailOpenId = place.id;
        actions.onReaction?.(place, (el as HTMLElement).dataset.reaction as Reaction);
      }
      else if (action === 'edit') actions.onEdit(place);
      else if (action === 'delete') actions.onDelete(place);
      else if (action === 'reschedule') actions.onReschedule(place);
      else if (action === 'share') actions.onShare(place);
      else if (action === 'dismiss-stale') actions.onDismissStale(place);
      else if (action === 'move-up' || action === 'move-down') {
        const group = el.closest<HTMLElement>('.adv-day-cards');
        if (!group) return;
        const ids = Array.from(group.querySelectorAll<HTMLElement>('.adv-card--draggable')).map(
          (card) => parseInt(card.dataset.id || '0')
        );
        const from = ids.indexOf(place.id);
        const to = action === 'move-up' ? from - 1 : from + 1;
        if (from < 0 || to < 0 || to >= ids.length) return;
        [ids[from], ids[to]] = [ids[to], ids[from]];
        keepActionsOpenId = place.id;
        vibrate(8);
        actions.onReorder(group.dataset.day || UNSCHEDULED_KEY, ids);
      }
      else if (action === 'expand') {
        const detail = el.closest('.adv-row-wrap')?.querySelector<HTMLElement>('.adv-row-detail');
        if (detail) detail.hidden = !detail.hidden;
      }
      else if (action === 'toggle-actions') {
        const row = document.getElementById(`adv-more-actions-${place.id}`);
        if (row) row.classList.toggle('adv-card-actions--open');
        if (keepActionsOpenId === place.id && !row?.classList.contains('adv-card-actions--open')) keepActionsOpenId = null;
      }
    });
  });
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

/** 只有 2 筆以上才出現；1 筆時卡片上的單筆按鈕就夠了。一次動到整區，放在清單最下面、做成小字連結，不跟定案搶目光 */
function bulkResetBar(section: 'proposed' | 'itinerary', count: number, label: string): string {
  if (count < 2) return '';
  return `<div class="adv-bulk-bar"><button type="button" class="adv-bulk-link" data-bulk-reset="${section}">${label}（${count}）</button></div>`;
}

function dayLabel(dayKey: string): string {
  if (dayKey === UNSCHEDULED_KEY) return '📌 未排日期';
  const d = new Date(`${dayKey}T00:00:00`);
  if (isNaN(d.getTime())) return `📅 ${dayKey}`;
  return `📅 ${dayKey}（週${WEEKDAYS[d.getDay()]}）`;
}

function getDragAfterElement(container: HTMLElement, y: number): Element | null {
  const draggableEls = Array.from(container.querySelectorAll('.adv-card--draggable:not(.adv-card--dragging)'));
  return draggableEls.reduce<{ offset: number; element: Element | null }>(
    (closest, child) => {
      const box = child.getBoundingClientRect();
      const offset = y - box.top - box.height / 2;
      if (offset < 0 && offset > closest.offset) {
        return { offset, element: child };
      }
      return closest;
    },
    { offset: Number.NEGATIVE_INFINITY, element: null }
  ).element;
}

function setupDayDragAndDrop(mount: HTMLElement, onReorder: (dayKey: string, orderedIds: number[]) => void) {
  mount.querySelectorAll('.adv-card--draggable').forEach(card => {
    card.addEventListener('dragstart', (e) => {
      card.classList.add('adv-card--dragging');
      (e as DragEvent).dataTransfer?.setData('text/plain', (card as HTMLElement).dataset.id || '');
    });
    card.addEventListener('dragend', () => card.classList.remove('adv-card--dragging'));
  });

  mount.querySelectorAll('.adv-day-cards').forEach(group => {
    const groupEl = group as HTMLElement;

    groupEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      const dragging = mount.querySelector('.adv-card--dragging');
      if (!dragging) return;
      const afterEl = getDragAfterElement(groupEl, (e as DragEvent).clientY);
      if (afterEl == null) groupEl.appendChild(dragging);
      else groupEl.insertBefore(dragging, afterEl);
    });

    groupEl.addEventListener('drop', (e) => {
      e.preventDefault();
      const dayKey = groupEl.dataset.day || UNSCHEDULED_KEY;
      const orderedIds = Array.from(groupEl.querySelectorAll('.adv-card--draggable')).map(
        el => parseInt((el as HTMLElement).dataset.id || '0')
      );
      onReorder(dayKey, orderedIds);
    });
  });
}

let ideaTierSel: IdeaTier = 'mrt';
/** 願望清單的另一種選法：在台灣地圖上點縣市，取代出門成本分組 */
let ideaMapOn = false;
let ideaCounty: string | null = null;
/** 立體小島上的 🚩 去過地點與 🎀 旅行路線，由 index.ts 每次 renderAll 前設定；願望清單與懶人包的地圖選共用 */
let islandExtras: IslandExtras = {};
export function setIslandExtras(extras: IslandExtras) {
  islandExtras = extras;
}
/** 記住展開的區域；Realtime 更新重繪時才不會整個收起來 */
const openIdeaGroups = new Set<string>();
/** 分組內地點不超過這個數（例如搜尋後）就全部展開，不必一個個點 */
const IDEA_OPEN_ALL = 12;

interface IdeaGroup {
  key: string;
  label: string;
  places: PlaceEntry[];
}

/** 旅行分組裡單一縣市超過這個數（例如台中）就改依鄉鎮區拆開 */
const TRIP_SPLIT_COUNTY = 30;

/**
 * 近的（捷運、週末）依鄉鎮區分組，一組約等於一次約會能逛完的範圍；
 * 旅行依縣市分組（排旅行是先決定去哪個縣）；活動點子沒有地點，改依分類
 */
function groupIdeas(tier: IdeaTier | 'district', ideas: PlaceEntry[]): IdeaGroup[] {
  const countyCount = new Map<string, number>();
  ideas.forEach(p => p.area && countyCount.set(p.area.slice(0, 3), (countyCount.get(p.area.slice(0, 3)) ?? 0) + 1));
  const groups = new Map<string, IdeaGroup>();
  for (const p of ideas) {
    let key: string;
    let label: string;
    if (tier === 'activity') {
      key = p.category;
      label = CATEGORY_CONFIG[p.category]?.label ?? p.category;
    } else if (!p.area) {
      key = '';
      label = '還沒有區域';
    } else if (tier === 'trip' && (countyCount.get(p.area.slice(0, 3)) ?? 0) <= TRIP_SPLIT_COUNTY) {
      key = p.area.slice(0, 3);
      label = key;
    } else {
      key = p.area;
      // 「台北市大安區」→「台北 大安區」
      label = p.area.length > 3 ? `${p.area.slice(0, 2)} ${p.area.slice(3)}` : p.area;
    }
    const group = groups.get(key) ?? { key, label, places: [] };
    group.places.push(p);
    groups.set(key, group);
  }
  return Array.from(groups.values()).sort(
    (a, b) =>
      Number(a.key === '') - Number(b.key === '') ||
      b.places.length - a.places.length ||
      a.label.localeCompare(b.label, 'zh-Hant')
  );
}

/** 收合的區域不產生地點列，展開時才補上並綁定按鈕；幾百筆不會一次塞進 DOM */
function renderIdeaGroups(mount: HTMLElement, ideas: PlaceEntry[], actions: CardActions) {
  // 地圖選法已經選了縣市，組內直接依鄉鎮區分
  const groups = groupIdeas(ideaMapOn ? 'district' : ideaTierSel, ideas);
  const openAll = ideas.length <= IDEA_OPEN_ALL;
  const prefix = ideaMapOn ? 'map' : ideaTierSel;
  mount.innerHTML = groups
    .map(g => {
      const id = `${prefix}:${g.key}`;
      return `
        <details class="adv-idea-group" data-group="${esc(id)}" ${openAll || openIdeaGroups.has(id) ? 'open' : ''}>
          <summary class="adv-idea-group-head">
            <span class="adv-idea-group-name">${esc(g.label)}</span>
            <span class="adv-idea-group-count">${g.places.length}</span>
          </summary>
          <div class="adv-idea-group-body"></div>
        </details>`;
    })
    .join('');

  mount.querySelectorAll<HTMLDetailsElement>('details[data-group]').forEach((el, i) => {
    const group = groups[i];
    const body = el.querySelector<HTMLElement>('.adv-idea-group-body');
    const fill = () => {
      if (!body || body.childElementCount) return;
      body.innerHTML = group.places.map(p => ideaRow(p)).join('');
      bindActions(body, group.places, actions);
    };
    if (el.open) fill();
    el.addEventListener('toggle', () => {
      const id = el.dataset.group || '';
      if (el.open) {
        openIdeaGroups.add(id);
        fill();
      } else {
        openIdeaGroups.delete(id);
      }
    });
  });
}

/** 地圖選法：台灣縣市地圖＋縣市按鈕列，回傳選定縣市的地點（還沒選就是空的） */
function renderIdeaMap(ideas: PlaceEntry[], rerender: () => void): PlaceEntry[] {
  const mount = document.getElementById('adv-idea-map');
  if (!mount) return [];
  mount.hidden = !ideaMapOn;
  if (!ideaMapOn) {
    mount.innerHTML = '';
    return [];
  }
  const counts = new Map<string, number>();
  ideas.forEach(p => {
    const county = countyOf(p.area);
    if (county) counts.set(county, (counts.get(county) ?? 0) + 1);
  });
  // 篩選後選定的縣市沒有地點了，就回到「還沒選」
  if (ideaCounty && !counts.get(ideaCounty)) ideaCounty = null;
  renderCountyMap(mount, counts, ideaCounty, '個', (county) => {
    ideaCounty = county;
    rerender();
  }, true, islandExtras);
  return ideaCounty ? ideas.filter(p => countyOf(p.area) === ideaCounty) : [];
}

/** 願望清單分組按鈕；目前分組被篩選成空的時，自動跳到第一個有地點的分組 */
function renderIdeaTiers(ideas: PlaceEntry[], rerender: () => void): PlaceEntry[] {
  const tiers = Object.keys(IDEA_TIER) as IdeaTier[];
  const counts = Object.fromEntries(tiers.map(t => [t, 0])) as Record<IdeaTier, number>;
  ideas.forEach(p => counts[ideaTier(p)]++);
  if (counts[ideaTierSel] === 0) ideaTierSel = tiers.find(t => counts[t] > 0) ?? ideaTierSel;

  const mount = document.getElementById('adv-idea-tiers');
  if (mount) {
    bindHorizontalWheel(mount);
    // 地圖選法放最前面：分組按鈕在手機上會超出畫面，放後面就看不到
    mount.innerHTML =
      `<button class="adv-guide-season adv-cmap-toggle ${ideaMapOn ? 'is-active' : ''}" data-idea-map aria-pressed="${ideaMapOn}" title="在台灣地圖上點縣市挑地方">🗺️ 地圖選</button>
      <span class="adv-guide-filter-sep" aria-hidden="true"></span>` +
      tiers
        .filter(t => counts[t] > 0)
        .map(t => {
          const active = !ideaMapOn && t === ideaTierSel;
          return `<button class="adv-guide-season ${active ? 'is-active' : ''}" data-idea-tier="${t}" aria-pressed="${active}" title="${IDEA_TIER[t].hint}">${IDEA_TIER[t].label}<span class="adv-guide-season-count">${counts[t]}</span></button>`;
        })
        .join('');
    mount.querySelectorAll<HTMLElement>('[data-idea-tier]').forEach(el => {
      el.addEventListener('click', () => {
        ideaTierSel = el.dataset.ideaTier as IdeaTier;
        ideaMapOn = false;
        rerender();
      });
    });
    mount.querySelector('[data-idea-map]')?.addEventListener('click', () => {
      ideaMapOn = !ideaMapOn;
      rerender();
    });
  }
  const mapped = renderIdeaMap(ideas, rerender);
  return ideaMapOn ? mapped : ideas.filter(p => ideaTier(p) === ideaTierSel);
}

/** 每週雲端排程自動新增的地點，note 結尾固定有這個標記 */
const AUTO_FOUND_MARK = '🤖 自動找到';
/** 專區只放最新幾筆，更早的仍在下面各區域裡 */
const AUTO_FOUND_MAX = 6;
let autoFoundOpen = true;

function renderAutoFound(ideas: PlaceEntry[], actions: CardActions) {
  const mount = document.getElementById('adv-idea-recent');
  if (!mount) return;
  const found = ideas
    .filter(p => p.note?.includes(AUTO_FOUND_MARK))
    .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '') || b.id - a.id)
    .slice(0, AUTO_FOUND_MAX);
  mount.hidden = !found.length;
  if (!found.length) {
    mount.innerHTML = '';
    return;
  }
  const added = (p: PlaceEntry) => {
    const d = new Date(p.created_at ?? '');
    return isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}/${d.getDate()} 加入`;
  };
  mount.innerHTML = `
    <details class="adv-idea-recent" ${autoFoundOpen ? 'open' : ''}>
      <summary class="adv-idea-group-head">
        <span class="adv-idea-group-name">🤖 最近幫你找到的</span>
        <span class="adv-idea-group-count">${found.length}</span>
      </summary>
      <div class="adv-idea-group-body">${found.map(p => ideaRow(p, added(p))).join('')}</div>
    </details>`;
  const details = mount.querySelector('details') as HTMLDetailsElement;
  details.addEventListener('toggle', () => { autoFoundOpen = details.open; });
  bindActions(mount, found, actions);
}

/** 「💕 我們挑過的」：heat ≥ 2 的地點排最前面，平常只列前幾筆 */
const PICKED_MIN_HEAT = 2;
const PICKED_MAX = 12;
let pickedOpen = true;
let pickedShowAll = false;

function renderPicked(ideas: PlaceEntry[], actions: CardActions) {
  const mount = document.getElementById('adv-idea-picked');
  if (!mount) return;
  const today = todayTaipei();
  const picked = ideas
    .map((p) => ({ p, heat: placeHeat(p, today) ?? 0 }))
    .filter((x) => x.heat >= PICKED_MIN_HEAT)
    .sort((a, b) => b.heat - a.heat || (b.p.created_at ?? '').localeCompare(a.p.created_at ?? '') || b.p.id - a.p.id)
    .map((x) => x.p);
  mount.hidden = !picked.length;
  if (!picked.length) {
    mount.innerHTML = '';
    return;
  }
  const shown = pickedShowAll ? picked : picked.slice(0, PICKED_MAX);
  const more = picked.length > PICKED_MAX
    ? `<button type="button" class="adv-idea-more" data-picked-all>${pickedShowAll ? '收起' : `看全部 ${picked.length} 筆`}</button>`
    : '';
  mount.innerHTML = `
    <details class="adv-idea-recent adv-idea-picked" ${pickedOpen ? 'open' : ''}>
      <summary class="adv-idea-group-head">
        <span class="adv-idea-group-name">💕 我們挑過的</span>
        <span class="adv-idea-group-count">${picked.length}</span>
      </summary>
      <div class="adv-idea-group-body">${shown.map((p) => ideaRow(p)).join('')}${more}</div>
    </details>`;
  const details = mount.querySelector('details') as HTMLDetailsElement;
  details.addEventListener('toggle', () => { pickedOpen = details.open; });
  mount.querySelector('[data-picked-all]')?.addEventListener('click', () => {
    pickedShowAll = !pickedShowAll;
    renderPicked(ideas, actions);
  });
  bindActions(mount, shown, actions);
}

/** 「📒 已去過」打開過就維持打開（這次開著的頁面內） */
let pastOpen = false;

/** 願望清單快速篩選列的狀態與動作（index.ts 持有狀態；☔ 下雨可去就是 currentAttr.rainOnly） */
export interface IdeaQuickView {
  filter: QuickFilter;
  rainOnly: boolean;
  /** 正在向瀏覽器要定位 */
  locating: boolean;
  onToggle: (key: QuickKey) => void;
  /** 收在「⚙️ 篩選」底部面板裡、套用中的分類／地區／雨天篩選數（手機才有這顆） */
  advancedCount: number;
  onAdvanced: (trigger: HTMLElement) => void;
  /** 清單｜地圖 */
  view: 'list' | 'map';
  onView: (view: 'list' | 'map') => void;
  /** 地圖模式：index.ts 載入 placemap 分包並畫上這些地點（篩選後、有座標的） */
  renderMap: (mount: HTMLElement, places: PlaceEntry[]) => void;
}

function renderViewSwitch(quick: IdeaQuickView) {
  const mount = document.getElementById('adv-idea-view');
  if (!mount) return;
  mount.innerHTML = (['list', 'map'] as const)
    .map((v) => `<button type="button" class="adv-view-switch__btn${quick.view === v ? ' is-active' : ''}" data-idea-view="${v}" aria-pressed="${quick.view === v}">${v === 'list' ? '📋 清單' : '🗺️ 地圖'}</button>`)
    .join('');
  mount.querySelectorAll<HTMLElement>('[data-idea-view]').forEach((el) => {
    el.addEventListener('click', () => {
      const v = el.dataset.ideaView as 'list' | 'map';
      if (v !== quick.view) quick.onView(v);
    });
  });
}

const QUICK_CHIPS: { key: QuickKey; label: string }[] = [
  { key: 'near', label: '📍 附近' },
  { key: 'rain', label: '☔ 下雨可去' },
  { key: 'baobao', label: '💕 寶寶要去' },
  { key: 'fresh', label: '🆕 新加入' },
];

function renderQuickChips(quick: IdeaQuickView, count: number) {
  const mount = document.getElementById('adv-idea-quick');
  if (!mount) return;
  const on = (key: QuickKey) =>
    key === 'near' ? Boolean(quick.filter.near) : key === 'rain' ? quick.rainOnly : quick.filter[key];
  mount.innerHTML =
    QUICK_CHIPS.map(({ key, label }) => {
      const active = on(key);
      const busy = key === 'near' && quick.locating;
      return `<button type="button" class="adv-quick__chip${active ? ' is-active' : ''}" data-quick="${key}" aria-pressed="${active}"${busy ? ' aria-busy="true" disabled' : ''}>${busy ? '📍 定位中…' : label}</button>`;
    }).join('') +
    `<button type="button" class="adv-quick__chip adv-quick__chip--advanced${quick.advancedCount ? ' is-active' : ''}" data-quick-advanced aria-haspopup="dialog">⚙️ 篩選${quick.advancedCount ? ` ${quick.advancedCount}` : ''}</button>` +
    `<span class="adv-quick__count" aria-live="polite">${count} 筆</span>`;
  bindHorizontalWheel(mount);
  mount.querySelectorAll<HTMLElement>('[data-quick]').forEach((el) => {
    el.addEventListener('click', () => quick.onToggle(el.dataset.quick as QuickKey));
  });
  const advanced = mount.querySelector<HTMLElement>('[data-quick-advanced]');
  advanced?.addEventListener('click', () => quick.onAdvanced(advanced));
}

/** 開了「📍 附近」：不分組，近到遠一次列一批 */
const NEAR_PAGE = 60;
let nearShown = NEAR_PAGE;

function renderNearList(mount: HTMLElement, ideas: PlaceEntry[], origin: { lat: number; lng: number }, actions: CardActions) {
  const shown = ideas.slice(0, nearShown);
  const km = (p: PlaceEntry) =>
    p.lat != null && p.lng != null ? `${distanceKm(origin, { lat: p.lat, lng: p.lng }).toFixed(1)} 公里` : '';
  const more = ideas.length > shown.length
    ? `<button type="button" class="adv-idea-more" data-near-more>再看 ${Math.min(NEAR_PAGE, ideas.length - shown.length)} 筆</button>`
    : '';
  mount.innerHTML = `
    <div class="adv-idea-group adv-idea-near">
      <div class="adv-idea-group-head"><span class="adv-idea-group-name">📍 附近 10 公里，近到遠</span><span class="adv-idea-group-count">${ideas.length}</span></div>
      <div class="adv-idea-group-body">${shown.map((p) => ideaRow(p, km(p))).join('')}${more}</div>
    </div>`;
  bindActions(mount, shown, actions);
  mount.querySelector('[data-near-more]')?.addEventListener('click', () => {
    nearShown += NEAR_PAGE;
    renderNearList(mount, ideas, origin, actions);
  });
}

export function renderSections(allPlaces: PlaceEntry[], actions: CardActions, quick?: IdeaQuickView) {
  const unfilteredIdeas = allPlaces.filter(p => p.status === 'idea');
  const allIdeas = quick ? applyQuick(unfilteredIdeas, quick.filter, todayTaipei()) : unfilteredIdeas;
  if (quick) renderQuickChips(quick, allIdeas.length);
  const near = quick?.filter.near ?? null;
  if (!near) nearShown = NEAR_PAGE;
  const mapView = quick?.view === 'map';
  if (quick) renderViewSwitch(quick);
  // 地圖模式：清單那幾塊收起來，篩選後的全部地點都上地圖（不分出門成本組）
  const pmap = document.getElementById('adv-idea-placemap');
  if (pmap) pmap.hidden = !mapView;
  for (const id of ['adv-idea-picked', 'adv-idea-recent', 'adv-section-idea']) {
    const el = document.getElementById(id);
    if (el && mapView) el.hidden = true;
    else if (el && id === 'adv-section-idea') el.hidden = false;
  }
  if (mapView && quick) {
    const located = allIdeas.filter((p) => p.lat != null && p.lng != null);
    const note = document.getElementById('adv-idea-placemap-note');
    const missing = allIdeas.length - located.length;
    if (note) {
      note.hidden = missing === 0;
      note.textContent = `${missing} 筆沒有座標，不在地圖上`;
    }
    const canvas = document.getElementById('adv-idea-placemap-canvas');
    const tiers = document.getElementById('adv-idea-tiers');
    const cmap = document.getElementById('adv-idea-map');
    if (tiers) tiers.hidden = true;
    if (cmap) cmap.hidden = true;
    if (canvas) quick.renderMap(canvas, located);
    return renderPlanColumn(allPlaces, actions, allIdeas.length);
  }
  renderPicked(allIdeas, actions);
  renderAutoFound(allIdeas, actions);
  const tiersMount = document.getElementById('adv-idea-tiers');
  if (tiersMount) tiersMount.hidden = Boolean(near);
  const ideas = near ? allIdeas : renderIdeaTiers(allIdeas, () => renderSections(allPlaces, actions, quick));
  if (near) {
    const mapMount = document.getElementById('adv-idea-map');
    if (mapMount) mapMount.hidden = true;
  }
  const ideaMount = document.getElementById('adv-section-idea');
  if (ideaMount) {
    if (near && ideas.length) renderNearList(ideaMount, ideas, near, actions);
    else if (near) ideaMount.innerHTML = `<p class="adv-empty">附近 10 公里內沒有符合的地點</p>`;
    else if (ideas.length) renderIdeaGroups(ideaMount, ideas, actions);
    else if (ideaMapOn && !ideaCounty) ideaMount.innerHTML = `<p class="adv-empty">在上面的地圖點一個縣市，這裡就會列出那裡的地點</p>`;
    else ideaMount.innerHTML = `<p class="adv-empty">目前沒有這個分類的願望清單項目</p>`;
  }
  renderPlanColumn(allPlaces, actions, allIdeas.length);
}

/** 提案中與行程（不吃願望清單的快速篩選與清單｜地圖） */
function renderPlanColumn(allPlaces: PlaceEntry[], actions: CardActions, ideaCount: number) {
  const proposed = allPlaces.filter(p => p.status === 'proposed');
  const itinerary = allPlaces.filter(p => p.status === 'confirmed' || p.status === 'done');
  const proposedMount = document.getElementById('adv-section-proposed');
  const itineraryMount = document.getElementById('adv-section-itinerary');

  if (proposedMount) {
    proposedMount.innerHTML = proposed.length
      ? proposed.map(proposedCard).join('') + bulkResetBar('proposed', proposed.length, '全部退回願望清單')
      : `<div class="adv-empty">還沒有人提案，按「＋ 新增提案」或從願望清單挑一個<br>
          <button type="button" class="adv-empty__action" data-goto-tab="idea">💭 去願望清單挑一個 →</button></div>`;
    bindActions(proposedMount, proposed, actions);
    proposedMount.querySelector('[data-bulk-reset="proposed"]')?.addEventListener('click', () => {
      actions.onBulkReset(proposed, '提案中');
    });
  }

  if (itineraryMount) {
    if (itinerary.length) {
      const groups = groupItineraryByDay(itinerary);
      // 今天以後的日子先列（近到遠）、再來未排日期，過去的日子收進「📒 已去過」（近到遠）
      const { upcoming, past } = splitItineraryDays(groups, todayTaipei());
      // 已去過（done）是紀錄，不在退回範圍
      const pending = (places: PlaceEntry[]) => places.filter((p) => p.status === 'confirmed');
      const dayHTML = ([dayKey, places]: [string, PlaceEntry[]]) => `
          <div class="adv-day-group">
            <div class="adv-day-header">
              <span>${dayLabel(dayKey)}</span>
              <span class="adv-day-tools">
                ${pending(places).length ? `<button class="adv-day-poster" data-day-reset="${dayKey}" title="這天還沒去的地點全部退回願望清單">↩️ 退回</button>` : ''}
                <button class="adv-day-poster" data-day-poster="${dayKey}" title="把這天的行程做成海報">🎨 海報</button>
              </span>
            </div>
            <div class="adv-day-cards" data-day="${dayKey}">
              ${places.map((p, i) => itineraryCard(p, i + 1, places.length)).join('')}
            </div>
          </div>
        `;
      const pastHTML = past.length
        ? `<details class="adv-past-days"${pastOpen ? ' open' : ''}>
            <summary class="adv-idea-group-head">
              <span class="adv-idea-group-name">📒 已去過 ${past.length} 天</span>
            </summary>
            <div class="adv-past-days__body">${past.map(dayHTML).join('')}</div>
          </details>`
        : '';
      itineraryMount.innerHTML =
        upcoming.map(dayHTML).join('') + pastHTML + bulkResetBar('itinerary', pending(itinerary).length, '清空還沒去的行程');
      itineraryMount.querySelector<HTMLDetailsElement>('details.adv-past-days')?.addEventListener('toggle', (e) => {
        pastOpen = (e.currentTarget as HTMLDetailsElement).open;
      });
      bindActions(itineraryMount, itinerary, actions);
      itineraryMount.querySelectorAll<HTMLElement>('[data-day-poster]').forEach((btn) => {
        const group = groups.find(([key]) => key === btn.dataset.dayPoster);
        if (group) btn.addEventListener('click', () => openPosterModal(dayPosterData(group[0], group[1])));
      });
      itineraryMount.querySelectorAll<HTMLElement>('[data-day-reset]').forEach((btn) => {
        const group = groups.find(([key]) => key === btn.dataset.dayReset);
        if (group) btn.addEventListener('click', () => actions.onBulkReset(pending(group[1]), dayLabel(group[0])));
      });
      itineraryMount.querySelector('[data-bulk-reset="itinerary"]')?.addEventListener('click', () => {
        actions.onBulkReset(pending(itinerary), '行程中還沒去的地點');
      });
      setupDayDragAndDrop(itineraryMount, actions.onReorder);
    } else {
      itineraryMount.innerHTML = `<p class="adv-empty">還沒有定案的行程，去「提案中」按 ✅ 定案吧！</p>`;
    }
  }

  const counts: Record<string, number> = {
    idea: ideaCount,
    proposed: proposed.length,
    itinerary: itinerary.length,
  };
  document.querySelectorAll('.adv-section-count').forEach(el => {
    const section = (el as HTMLElement).dataset.section || '';
    if (section in counts) el.textContent = `${counts[section]}`;
  });
}

// ───────────────────────── ✨ 今天推薦 ─────────────────────────

export interface TodayView {
  picks: TodayPick[];
  /** 今天士林白天的天氣；null＝還沒查到或查不到 */
  weather: { wet: boolean; rainChance: number } | null;
  /** 本月懶人包入口卡的月份（1–12） */
  month: number;
}

export interface TodayActions {
  onPropose: (place: PlaceEntry) => void;
  onNope: (place: PlaceEntry) => void;
  onMonthGuides: () => void;
}

/** 鄉鎮區名稱（「新北市瑞芳區」→「瑞芳區」）；沒有就用捷運站 */
function todayAreaText(place: PlaceEntry): string {
  const district = place.area?.replace(/^[^市縣]+[市縣]/, '') || place.area || '';
  return district || (place.mrt_station ? `🚇 ${place.mrt_station}` : '');
}

function todayCardHTML(pick: TodayPick): string {
  const { place, reasons } = pick;
  const config = CATEGORY_CONFIG[place.category];
  const area = todayAreaText(place);
  return `
    <article class="adv-today-card" data-place="${place.id}" style="--cat-color:${config?.color || '#999'}">
      <header class="adv-today-card__head">
        <span class="adv-row-dot" title="${esc(config?.label || place.category)}"></span>
        <h3 class="adv-today-card__name">${esc(place.name)}</h3>
        ${area ? `<span class="adv-today-card__area">${esc(area)}</span>` : ''}
      </header>
      ${reasons.length ? `<p class="adv-today-card__why">${reasons.map((r) => `<span>${esc(r)}</span>`).join('')}</p>` : ''}
      <div class="adv-today-card__actions">
        ${canNavigate(place) ? `<a class="adv-today-card__nav" href="https://www.google.com/maps?q=${navQuery(place)}" target="_blank" rel="noopener" aria-label="用 Google 地圖看 ${esc(place.name)}">🗺️</a>` : ''}
        <button type="button" class="adv-today-card__btn adv-today-card__btn--nope" data-today="nope" data-id="${place.id}">👎 不要</button>
        <button type="button" class="adv-today-card__btn adv-today-card__btn--go" data-today="propose" data-id="${place.id}">🗳️ 提案</button>
      </div>
    </article>`;
}

/** 推薦清單：天氣橫幅 → 最多 5 張地點卡 → 本月懶人包入口；沒候選就引導去願望清單 */
export function renderTodayPicks(mount: HTMLElement, view: TodayView, actions: TodayActions): void {
  const banner = view.weather?.wet
    ? `<p class="adv-today-banner" role="status">☔ 今天士林一帶白天降雨機率 ${view.weather.rainChance}%，只推室內的</p>`
    : '';
  const cards = view.picks.length
    ? `<div class="adv-today-list">${view.picks.map(todayCardHTML).join('')}</div>`
    : `<div class="adv-empty adv-today-empty">還沒有可以推的地點：去願望清單按 ❤️ 或 🔥，這裡就會依你們的喜好推<br>
        <button type="button" class="adv-empty__action" data-goto-tab="idea">💭 去願望清單挑 →</button></div>`;
  mount.innerHTML = `${banner}${cards}
    <button type="button" class="adv-today-guides" data-today="month">📚 ${view.month} 月的懶人包精選 <span aria-hidden="true">→</span></button>`;
  const byId = new Map(view.picks.map((p) => [p.place.id, p.place]));
  mount.querySelectorAll<HTMLElement>('[data-today]').forEach((el) => {
    el.addEventListener('click', () => {
      const kind = el.dataset.today;
      if (kind === 'month') {
        actions.onMonthGuides();
        return;
      }
      const place = byId.get(Number(el.dataset.id));
      if (!place) return;
      if (kind === 'propose') actions.onPropose(place);
      else if (kind === 'nope') actions.onNope(place);
    });
  });
}

// ───────────────────────── 行程懶人包 ─────────────────────────

const STATUS_BADGE: Record<string, string> = {
  idea: '💭',
  proposed: '🗳️',
  confirmed: '✅',
  done: '🏁',
};

export function esc(text: string | null | undefined): string {
  return (text || '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string
  ));
}

function hasCoords(place: PlaceEntry | undefined): place is PlaceEntry & { lat: number; lng: number } {
  return place != null && place.lat != null && place.lng != null;
}

/** 有座標的站依序串成 Google Maps 多點路線（起點 + 最多 9 個中繼點 + 終點） */
function guideRouteUrl(guide: Guide, placeById: Map<number, PlaceEntry>): string | null {
  const points = guide.stops
    .map((s) => (s.place_id != null ? placeById.get(s.place_id) : undefined))
    .filter(hasCoords)
    .map((p) => `${p.lat},${p.lng}`)
    .filter((pt, i, arr) => arr.indexOf(pt) === i);
  if (points.length < 2) return null;

  const [origin, ...rest] = points.slice(0, 11);
  const destination = rest.pop() as string;
  const params = new URLSearchParams({ api: '1', origin, destination });
  if (rest.length) params.set('waypoints', rest.join('|'));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

// ───────────────────────── 📖 景點故事 ─────────────────────────

/** 地點 id → 故事、懶人包 id → 開場；讀不到時是空的，畫面就跟原本一樣 */
let placeStories = new Map<number, PlaceStory>();
let guideStories = new Map<number, GuideStory>();

/** 只留有標題、https 的出處；沒有出處的故事不顯示 */
function cleanSources(sources: StorySource[] | null | undefined): StorySource[] {
  return (Array.isArray(sources) ? sources : []).filter(
    (s) => s && typeof s.title === 'string' && s.title.trim() !== '' && typeof s.url === 'string' && /^https:\/\/\S+$/.test(s.url)
  );
}

export function setStories(places: PlaceStory[], guides: GuideStory[]): void {
  placeStories = new Map(
    places.filter((p) => p.story?.trim() && cleanSources(p.sources).length).map((p) => [p.place_id, { ...p, sources: cleanSources(p.sources) }])
  );
  guideStories = new Map(
    guides.filter((g) => g.intro?.trim() && cleanSources(g.sources).length).map((g) => [g.guide_id, { ...g, sources: cleanSources(g.sources) }])
  );
}

/** 同一個地點在一條路線出現兩次時，只在第一次掛故事 */
function storyForStop(guide: Guide, index: number): PlaceStory | undefined {
  const id = guide.stops[index]?.place_id;
  if (id == null) return undefined;
  if (guide.stops.findIndex((s) => s.place_id === id) !== index) return undefined;
  return placeStories.get(id);
}

function storySourcesHTML(sources: StorySource[]): string {
  return `<div class="adv-guide-story-src">出處：${sources
    .map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>`)
    .join('、')}</div>`;
}

/** 可收合的「📖 故事」，預設收起不佔版面 */
function storyHTML(story: PlaceStory): string {
  return `
    <details class="adv-guide-story">
      <summary>📖 故事</summary>
      <p class="adv-guide-story-text">${esc(story.story)}</p>
      ${story.fun_fact ? `<p class="adv-guide-story-fact">💡 ${esc(story.fun_fact)}</p>` : ''}
      ${storySourcesHTML(story.sources)}
    </details>
  `;
}

function guideIntroHTML(guide: Guide): string {
  const intro = guideStories.get(guide.id);
  if (!intro) return '';
  return `
    <details class="adv-guide-story adv-guide-story--intro">
      <summary>📖 這條路線的故事</summary>
      <p class="adv-guide-story-text">${esc(intro.intro)}</p>
      ${storySourcesHTML(intro.sources)}
    </details>
  `;
}

function guideStopHTML(stop: GuideStop, place: PlaceEntry | undefined, index: number, story?: PlaceStory): string {
  const config = place ? CATEGORY_CONFIG[place.category] : undefined;
  const color = config?.color || 'var(--adv-muted)';
  const meta = place ? metaLine(place) : '';
  // 🧭 誠實提醒：跟 LINE「📖 詳細」同一支（honest.ts），只看這站的原文與地點名稱、分類
  const honest = guideStopHonest({ ...stop, place: place ? { name: place.name, category: place.category } : null });

  return `
    ${stop.transit && index > 0 ? `<div class="adv-guide-transit">${esc(stop.transit)}</div>` : ''}
    <div class="adv-guide-stop" style="--cat-color:${color}" data-stop-index="${index}">
      <span class="adv-guide-stop-num ${place ? '' : 'adv-guide-stop-num--free'}">${stop.seq}</span>
      <div class="adv-guide-stop-body">
        ${stop.time_text ? `<div class="adv-guide-stop-time">${esc(stop.time_text)}</div>` : ''}
        <div class="adv-guide-stop-name">
          ${esc(stop.label)}
          ${place ? `<span class="adv-guide-stop-status" title="目前在你們的清單狀態">${STATUS_BADGE[place.status] || ''}</span>` : ''}
        </div>
        ${index === 0 && stop.transit ? `<div class="adv-card-meta">${esc(stop.transit)}</div>` : ''}
        ${meta ? `<div class="adv-card-meta">${esc(meta)}</div>` : ''}
        ${stop.must_try || stop.cost ? `<div class="adv-guide-stop-extra">
          ${stop.must_try ? `<span class="adv-guide-chip">⭐ 必點 ${esc(stop.must_try)}</span>` : ''}
          ${stop.cost ? `<span class="adv-guide-chip">💰 ${esc(stop.cost)}</span>` : ''}
        </div>` : ''}
        ${stop.tip ? `<div class="adv-guide-stop-tip">💡 ${esc(stop.tip)}</div>` : ''}
        ${honest.length ? `<div class="adv-guide-stop-honest" title="誠實提醒：實際可能跟想的不一樣">🧭 ${honest.map((n) => `<span>${esc(n.text)}</span>`).join('')}</div>` : ''}
        ${story ? storyHTML(story) : ''}
      </div>
      ${hasCoords(place)
        ? `<a class="adv-card-btn adv-card-btn--icon adv-guide-stop-nav" href="https://www.google.com/maps?q=${place.lat},${place.lng}" target="_blank" rel="noopener" title="導航到這一站">🗺️</a>`
        : ''}
    </div>
  `;
}

/** 🍴 吃飯站：路線沒排吃的時，從自己的美食資料庫順路插一家；不編號，文字跟 LINE 卡片同一份 */
function guideMealHTML(meal: MealStop): string {
  const { title, note, hours } = mealLines(meal);
  return `
    <div class="adv-guide-stop adv-guide-meal">
      <span class="adv-guide-stop-num adv-guide-stop-num--free" aria-hidden="true">🍴</span>
      <div class="adv-guide-stop-body">
        <div class="adv-guide-stop-name">${esc(title)}</div>
        <div class="adv-card-meta">${esc(note)}</div>
        <div class="adv-card-meta">${esc(hours)}</div>
      </div>
      <a class="adv-card-btn adv-card-btn--icon adv-guide-stop-nav" href="${esc(meal.url)}" target="_blank" rel="noopener" title="在地圖看 ${esc(meal.name)}">🗺️</a>
    </div>`;
}

/** 這次開著頁面讀過的吃飯站；鍵含站序，改過路線就重讀 */
const guideMeals = new Map<string, Promise<MealStop[]>>();

/** 展開懶人包時才讀吃飯站並插進時間軸；讀不到就只有原本的站，下次展開再試 */
async function showGuideMeals(guide: Guide, load: GuideHandlers['loadMeals']): Promise<void> {
  const key = `${guide.id}:${guide.stops.map((s) => `${s.place_id ?? s.label}@${s.time_text ?? ''}`).join('|')}`;
  let pending = guideMeals.get(key);
  if (!pending) {
    pending = load(guide);
    guideMeals.set(key, pending);
  }
  let meals: MealStop[];
  try {
    meals = await pending;
  } catch (err) {
    console.warn('讀取吃飯站失敗', err);
    guideMeals.delete(key);
    return;
  }
  // 等資料時可能已經重畫過，一律找現在畫面上的那張
  const timeline = document.querySelector(`#adv-guide-detail-${guide.id} .adv-guide-timeline`);
  if (!timeline || timeline.querySelector('.adv-guide-meal')) return;
  meals.forEach((m) => timeline.querySelector(`[data-stop-index="${m.after}"]`)?.insertAdjacentHTML('afterend', guideMealHTML(m)));
}

/** 加入幾天內算「新的」：卡片標 🆕、排到最前面 */
const GUIDE_NEW_DAYS = 14;

function guideIsNew(guide: Guide): boolean {
  const t = Date.parse(guide.created_at);
  return Number.isFinite(t) && Date.now() - t < GUIDE_NEW_DAYS * 86_400_000;
}

function guideNewBadge(guide: Guide): string {
  if (!guideIsNew(guide)) return '';
  const d = new Date(guide.created_at);
  const md = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric' }).format(d);
  return `<span class="adv-guide-new">🆕 新的・${md} 加入</span>`;
}

/** 各條懶人包的排序結果（跟 LINE「去哪玩」同一個分數）；null＝還沒算，排序維持新加入優先 */
let guideRanks: ReadonlyMap<number, GuideRank> | null = null;
/** 'taste'＝適合我們優先；'new'＝新加入優先（原本的排法）；'date'＝全部照加入日期新到舊 */
let guideSortMode: 'taste' | 'new' | 'date' = 'taste';

/** 加入時間（毫秒），讀不到當最舊 */
function guideAddedAt(guide: Guide): number {
  const t = Date.parse(guide.created_at);
  return Number.isFinite(t) ? t : 0;
}

export function setGuideTaste(ranks: ReadonlyMap<number, GuideRank> | null): void {
  guideRanks = ranks && ranks.size ? ranks : null;
}

/** 懶人包 id → 收藏的人（LINE「我的收藏」同一份）；卡片標 📌 */
let guideSaved: ReadonlyMap<number, ReadonlySet<string>> = new Map();
/** 「📌 我的收藏」：LINE「我的收藏」同一套 savedPicks 排出來的順序（自己的在前） */
let guidePicks: readonly WeeklyPick[] = [];
let guideSavedOnly = false;
export function setGuideSaved(saved: ReadonlyMap<number, ReadonlySet<string>>, picks: readonly WeeklyPick[] = []): void {
  guideSaved = saved;
  guidePicks = picks;
  if (!picks.length) guideSavedOnly = false;
}

export function clearGuideSavedMode(): void {
  guideSavedOnly = false;
}

function guideSavedBadge(guide: Guide): string {
  const who = [...(guideSaved.get(guide.id) ?? [])];
  if (!who.length) return '';
  const text = who.length >= 2 ? '💞 你們都收藏了' : `📌 ${who[0] === '小黃' ? '寶寶' : who[0]}收藏了`;
  return `<span class="adv-guide-new adv-guide-fit">${esc(text)}</span>`;
}

/** 卡片上的推薦理由：跟 LINE 推薦卡同樣的字（節慶、想做清單、省錢月、合你們口味） */
function guideTasteBadge(guide: Guide): string {
  const r = guideRanks?.get(guide.id);
  if (!r) return '';
  const texts = [...r.badges, ...(r.fit >= TASTE_BADGE_MIN ? ['💞 合你們口味'] : [])];
  return texts
    .map((t) => `<span class="adv-guide-new adv-guide-fit" title="跟 LINE 推薦用同一套算法">${esc(t)}</span>`)
    .join('');
}

function nearbyEventsHTML(guide: Guide, placeById: Map<number, PlaceEntry>): string {
  if (!guideEventsList.length) return '';
  const stops = guide.stops
    .map((s) => (s.place_id != null ? placeById.get(s.place_id) : undefined))
    .filter((p): p is PlaceEntry & { lat: number; lng: number } => Boolean(p && hasCoords(p)));
  if (!stops.length) return '';
  const today = todayTaipei();
  const weekEnd = shiftDate(today, 7);
  const hits: { ev: EventEntry; km: number }[] = [];
  for (const ev of guideEventsList) {
    if (ev.lat == null || ev.lng == null) continue;
    if (ev.end_date < today || ev.start_date > weekEnd) continue;
    let best = Infinity;
    for (const s of stops) {
      const d = distanceKm({ lat: s.lat, lng: s.lng }, { lat: ev.lat, lng: ev.lng });
      if (d < best) best = d;
    }
    if (best <= 1.0) hits.push({ ev, km: best });
  }
  if (!hits.length) return '';
  hits.sort((a, b) => a.km - b.km);
  const items = hits
    .slice(0, 3)
    .map(({ ev, km }) => {
      const dist = km < 0.1 ? '就在旁邊' : `約 ${Math.round(km * 1000)}m`;
      const range = `${ev.start_date.slice(5).replace('-', '/')}–${ev.end_date.slice(5).replace('-', '/')}`;
      const title = ev.url
        ? `<a href="${esc(ev.url)}" target="_blank" rel="noopener">${esc(ev.title)}</a>`
        : esc(ev.title);
      return `<li class="adv-guide-nearby-item">${title}<span class="adv-guide-nearby-meta">${dist}・${range}${ev.venue ? `・${esc(ev.venue)}` : ''}</span></li>`;
    })
    .join('');
  return `<div class="adv-guide-nearby-events"><div class="adv-guide-nearby-head">🎪 順路彩蛋（這週附近 1 公里內活動）</div><ul>${items}</ul></div>`;
}

function guideDetailHTML(guide: Guide, placeById: Map<number, PlaceEntry>): string {
  const routeUrl = guideRouteUrl(guide, placeById);
  return `
      <div class="adv-guide-detail" id="adv-guide-detail-${guide.id}" hidden>
        ${guideIntroHTML(guide)}
        <div class="adv-guide-timeline">
          ${guide.stops.map((s, i) => guideStopHTML(s, s.place_id != null ? placeById.get(s.place_id) : undefined, i, storyForStop(guide, i))).join('')}
        </div>
        ${nearbyEventsHTML(guide, placeById)}
        <div class="adv-card-actions">
          ${speechSupported ? `<button class="adv-card-btn" data-guide-action="speak" data-guide-id="${guide.id}">🔊 聽導覽</button>` : ''}
          <button class="adv-card-btn" data-guide-action="poster" data-guide-id="${guide.id}">🎨 海報</button>
          <button class="adv-card-btn" data-guide-action="share" data-guide-id="${guide.id}" title="給朋友一個只看得到這條路線的連結，看不到帳本和收藏">📤 傳給朋友</button>
          ${routeUrl ? `<a class="adv-card-btn" href="${routeUrl}" target="_blank" rel="noopener">🗺️ 整條路線</a>` : ''}
          ${guide.source_url ? `<a class="adv-card-btn adv-card-btn--ghost" href="${esc(guide.source_url)}" target="_blank" rel="noopener">🔗 原文</a>` : ''}
          <button class="adv-card-btn" data-guide-action="like" data-guide-id="${guide.id}" title="跟 LINE 的按鈕一樣，之後多推這類">❤️ 喜歡</button>
          <button class="adv-card-btn" data-guide-action="save" data-guide-id="${guide.id}" title="收進收藏，LINE 傳「我的收藏」也看得到；兩人都收藏會在 LINE 通知">📌 收藏</button>
          <button class="adv-card-btn" data-guide-action="pick" data-guide-id="${guide.id}" title="記成這週末就去這條，跟 LINE 的按鈕一樣">👍 就去這條</button>
          <button class="adv-card-btn adv-card-btn--primary" data-guide-action="apply" data-guide-id="${guide.id}">📅 照這個排行程</button>
          <button class="adv-card-btn adv-card-btn--ghost" data-guide-action="edit" data-guide-id="${guide.id}">✏️ 修改</button>
          <button class="adv-card-btn adv-card-btn--ghost" data-guide-action="delete" data-guide-id="${guide.id}">🗑️ 刪除</button>
        </div>
        ${guide.source ? `<div class="adv-guide-source">來源：${esc(guide.source)}</div>` : ''}
      </div>
  `;
}

function guideCardHTML(guide: Guide, placeById: Map<number, PlaceEntry>, tripDay: string): string {
  const located = guide.stops.filter((s) => s.place_id != null && hasCoords(placeById.get(s.place_id))).length;
  const chain = guide.stops.map((s) => esc(s.label)).join('<span class="adv-guide-chain-arrow">→</span>');
  const tone = guideCardTone(guide, placeById, guideColorMode);
  const toneAttr = tone ? ` data-guide-tone="${tone}"` : '';

  return `
    <div class="adv-card adv-guide-card" data-guide-id="${guide.id}"${toneAttr}>
      <button class="adv-guide-head" data-guide-action="toggle" data-guide-id="${guide.id}" aria-expanded="false">
        <div class="adv-guide-title">${guideNewBadge(guide)}${guideSavedBadge(guide)}${guideTasteBadge(guide)}${esc(guide.title)}</div>
        ${guide.summary ? `<div class="adv-guide-summary">${esc(guide.summary)}</div>` : ''}
        <div class="adv-guide-chain">${chain}</div>
        <div class="adv-guide-meta">
          ${tripDay ? `<span class="adv-guide-tag adv-guide-tag--season">${tripDay}</span>` : ''}
          ${guide.region ? `<span class="adv-guide-tag">📍 ${esc(guide.region)}</span>` : ''}
          ${guide.scenes.length ? `<span class="adv-guide-tag">${guide.scenes.map((s) => SCENE_LABEL[s]).join(' ')}</span>` : ''}
          ${guide.duration && !tripDay ? `<span class="adv-guide-tag">${DURATION_LABEL[guide.duration]}</span>` : ''}
          ${guide.seasons.length ? `<span class="adv-guide-tag adv-guide-tag--season">${guide.seasons.map((s) => SEASON_LABEL[s]).join(' ')}</span>` : ''}
          ${guide.occasions.map((k) => `<span class="adv-guide-tag adv-guide-tag--season">${esc(occasionTagText(k))}</span>`).join('')}
          ${guide.tags.map((t) => `<span class="adv-guide-tag">#${esc(t)}</span>`).join('')}
          ${guide.proposed_by ? `<span class="adv-guide-tag">🙋 ${esc(guide.proposed_by)} 提案</span>` : ''}
          <span class="adv-guide-count">${guide.stops.length} 站 · ${located} 站有座標</span>
        </div>
      </button>
      ${guideDetailHTML(guide, placeById)}
    </div>
  `;
}

/** 精簡清單列：一屏可快速掃描 10+ 條，點擊原地展開完整時間軸與操作鈕 */
function guideListRowHTML(guide: Guide, placeById: Map<number, PlaceEntry>, tripDay: string): string {
  const regionText = guide.region || Array.from(guideCounties(guide, placeById)).slice(0, 2).join('・');
  const durationText = tripDay || (guide.duration ? DURATION_LABEL[guide.duration] : '');
  const metaParts = [
    regionText ? `📍 ${esc(regionText)}` : '',
    durationText ? esc(durationText) : '',
    `${guide.stops.length} 站`,
  ].filter(Boolean);
  const stopPreview = guide.stops.slice(0, 4).map((s) => esc(s.label)).join(' → ') + (guide.stops.length > 4 ? ' …' : '');
  const tone = guideCardTone(guide, placeById, guideColorMode);
  const toneAttr = tone ? ` data-guide-tone="${tone}"` : '';

  return `
    <div class="adv-card adv-guide-card adv-guide-card--row" data-guide-id="${guide.id}"${toneAttr}>
      <button class="adv-guide-head adv-guide-head--row" data-guide-action="toggle" data-guide-id="${guide.id}" aria-expanded="false">
        <div class="adv-guide-row-main">
          <div class="adv-guide-row-title">${guideNewBadge(guide)}${guideSavedBadge(guide)}${guideTasteBadge(guide)}${esc(guide.title)}</div>
          <div class="adv-guide-row-sub">
            <span class="adv-guide-row-meta">${metaParts.join(' · ')}</span>
            ${stopPreview ? `<span class="adv-guide-row-stops">${stopPreview}</span>` : ''}
          </div>
        </div>
        <span class="adv-guide-row-chevron" aria-hidden="true">▾</span>
      </button>
      ${guideDetailHTML(guide, placeById)}
    </div>
  `;
}

/** 朗讀稿：第 0 段是開場，第 1..n 段對應各站（段號 - 1 = 站的 index），最後一段收尾 */
function guideSpeechSegments(guide: Guide): string[] {
  const sentence = (text: string) => (/[。！？!?]$/.test(text) ? text : `${text}。`);
  const storySpeech = (story: PlaceStory | undefined) =>
    story ? `說個小故事：${sentence(story.story.trim())}${story.fun_fact ? `還有，${sentence(story.fun_fact.trim())}` : ''}` : '';
  const opening = guideStories.get(guide.id);
  const intro = [
    sentence(guide.title),
    guide.summary ? sentence(guide.summary) : '',
    `總共 ${guide.stops.length} 站。`,
    opening ? sentence(opening.intro) : '',
  ].join('');
  // 📖 有故事的站：念完該站資訊再說故事，仍是同一段，段號與站的對應不變
  const stops = guide.stops.map((s, i) => [
    `第 ${s.seq} 站，${s.label}。`,
    s.time_text ? `時間：${s.time_text}。` : '',
    s.transit ? `怎麼去：${s.transit}。` : '',
    s.must_try ? `必點：${s.must_try}。` : '',
    s.cost ? `花費：${s.cost}。` : '',
    s.tip ? `${s.tip}。` : '',
    storySpeech(storyForStop(guide, i)),
  ].join(''));
  return [intro, ...stops, '以上就是這條路線，玩得開心！'];
}

/** 依目前朗讀狀態更新按鈕文字與「念到這站」的高亮；重新渲染後也要呼叫一次 */
function syncSpeechUI(state: SpeechState | null) {
  document.querySelectorAll<HTMLElement>('[data-guide-action="speak"]').forEach((btn) => {
    const playing = state?.guideId === parseInt(btn.dataset.guideId || '0');
    btn.textContent = playing ? '⏹ 停止朗讀' : '🔊 聽導覽';
    btn.classList.toggle('adv-card-btn--primary', playing);
  });
  document.querySelectorAll('.adv-guide-stop.is-speaking').forEach((el) => el.classList.remove('is-speaking'));
  if (!state || state.segment < 1) return;
  const stopEl = document.querySelector<HTMLElement>(
    `[data-guide-id="${state.guideId}"] .adv-guide-stop[data-stop-index="${state.segment - 1}"]`
  );
  if (!stopEl) return;
  stopEl.classList.add('is-speaking');
  stopEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

setSpeechListener(syncSpeechUI);

const SEASON_LABEL: Record<Season, string> = {
  spring: '🌸 春',
  summer: '☀️ 夏',
  autumn: '🍂 秋',
  winter: '❄️ 冬',
};

const SCENE_LABEL: Record<Scene, string> = {
  mountain: '⛰️ 山',
  sea: '🌊 海',
  city: '🏙️ 城鎮',
};

const DURATION_LABEL: Record<GuideDuration, string> = {
  half: '⏱️ 半日',
  day: '☀️ 一日',
  multi: '🧳 多日',
};

/** 三組條件各自 'all' = 不篩選；季節的 'anytime' = 只看全年皆宜（seasons 為空） */
export interface GuideFilter {
  season: 'all' | 'anytime' | Season;
  scene: 'all' | Scene;
  duration: 'all' | GuideDuration;
  /** 節慶 key（dating_map_occasions.key） */
  occasion: 'all' | string;
  /** 'indoor' = 只看室內為主的路線（occasions.ts isIndoorMajority，依各站地點的 is_indoor 判斷） */
  rain: 'all' | 'indoor';
  /** 'walk' = 全程步行可達的散步路線；'afterwork' = 半日＋北北基捷運可達的下班散步路線 */
  walk: 'all' | 'walk' | 'afterwork';
  /** 'yes' = 適合生日、紀念日或儀式感約會的路線 */
  celebration: 'all' | 'yes';
}

export const GUIDE_FILTER_ALL: GuideFilter = { season: 'all', scene: 'all', duration: 'all', occasion: 'all', rain: 'all', walk: 'all', celebration: 'all' };

export type GuideMonth = 'all' | number;

export interface GuideTimelineOptions {
  month: GuideMonth;
  occasions: Occasion[];
  today: string;
  onMonthChange: (month: GuideMonth) => void;
  /** 🌟 這個月先去（month-picks.ts）；選全年或搜尋中由呼叫端給空陣列 */
  picks: MonthPick[];
  onPick: (id: number) => void;
}

/** 「這個月先去」一次列幾條；展開到幾條依月份記，換月份回到第一批 */
const MONTH_PICKS_STEP = 6;
let monthPicksShown: { month: GuideMonth; count: number } = { month: 'all', count: MONTH_PICKS_STEP };
const monthPicksMoreLabel = (left: number): string => `再看 ${Math.min(MONTH_PICKS_STEP, left)} 條（還有 ${left} 條）`;

/** 雨天篩選要查各站地點；renderGuides 每次重畫前更新 */
let guidePlaceById = new Map<number, PlaceEntry>();

type OccasionKind = Pick<Occasion, 'key' | 'label' | 'emoji' | 'kind'>;
/** 節慶標籤資料（每個 key 一筆），由 index.ts 讀到節慶表後傳入；讀不到就是空陣列，節慶篩選與表單勾選都不出現 */
let occasionKindList: OccasionKind[] = [];
/** 尚未結束的活動（用來在懶人包詳情顯示 1 公里內「順路彩蛋」） */
let guideEventsList: EventEntry[] = [];
const guideSectionOpenState = new Map<string, boolean>();

export function setOccasionKinds(list: OccasionKind[]): void {
  occasionKindList = list;
}

export function setGuideEvents(events: EventEntry[]): void {
  guideEventsList = events;
}

function occasionTagText(key: string): string {
  const o = occasionKindList.find((x) => x.key === key);
  return o ? `${o.emoji} ${o.label}` : key;
}

function matchOwn(guide: Guide, f: GuideFilter): boolean {
  if (f.occasion !== 'all' && !guide.occasions.includes(f.occasion)) return false;
  if (f.season === 'anytime' && guide.seasons.length) return false;
  if (f.season !== 'all' && f.season !== 'anytime' && !guide.seasons.includes(f.season)) return false;
  if (f.scene !== 'all' && !guide.scenes.includes(f.scene)) return false;
  if (f.duration !== 'all' && guide.duration !== f.duration) return false;
  if (f.rain === 'indoor' && !isIndoorMajority(guide, guidePlaceById)) return false;
  if (f.walk === 'walk' && !isWalkGuide(guide, guidePlaceById)) return false;
  if (f.walk === 'afterwork' && !isAfterWorkWalkGuide(guide, guidePlaceById)) return false;
  if (f.celebration === 'yes' && !isCelebrationGuide(guide)) return false;
  return true;
}

/** 多日旅行（同 trip_key）只要其中一天符合，整趟都留下，避免篩「海」只剩 Day 1 */
function filterGuideList(guides: Guide[], f: GuideFilter): Guide[] {
  const tripHit = new Set(guides.filter((g) => g.trip_key && matchOwn(g, f)).map((g) => g.trip_key));
  return guides.filter((g) => (g.trip_key ? tripHit.has(g.trip_key) : matchOwn(g, f)));
}

/** 同一趟旅行的第幾天，例如「第 2／3 天」；同一天有兩條路線時是「第 3／3 天・路線 A」 */
function tripDayLabel(guide: Guide, all: Guide[]): string {
  if (!guide.trip_key) return '';
  const days = all.filter((g) => g.trip_key === guide.trip_key);
  const nums = days.map((g, i) => guideDay(g.title)?.day ?? i + 1);
  const route = guideDay(guide.title)?.route;
  return `🧳 第 ${nums[days.indexOf(guide)]}／${new Set(nums).size} 天${route ? `・路線 ${route}` : ''}`;
}

/** 懶人包的地圖選法：與季節／場景／天數疊加，依各站地點所在縣市篩選 */
let guideMapOn = false;
let guideCounty: string | null = null;

/** 懶人包檢視模式：卡片（預設）或精簡清單，記憶在 localStorage */
type GuideViewMode = 'card' | 'list';
const GUIDE_VIEW_KEY = 'adv-guide-view-mode';
let guideViewMode: GuideViewMode = (() => {
  try {
    return localStorage.getItem(GUIDE_VIEW_KEY) === 'list' ? 'list' : 'card';
  } catch {
    return 'card';
  }
})();
let guideViewRerender: (() => void) | null = null;

/** 懶人包卡片配色模式：依地區（預設）／依主題／關閉，記憶在 localStorage */
const GUIDE_COLOR_KEY = 'adv-guide-color-mode';
let guideColorMode: GuideColorMode = (() => {
  try {
    const saved = localStorage.getItem(GUIDE_COLOR_KEY);
    return saved === 'theme' || saved === 'off' ? saved : 'region';
  } catch {
    return 'region';
  }
})();
let guideColorRerender: (() => void) | null = null;

function syncGuideColorSwitch(rerender: () => void): void {
  guideColorRerender = rerender;
  const wrap = document.getElementById('adv-guide-color-switch');
  if (!wrap) return;
  wrap.querySelectorAll<HTMLButtonElement>('[data-guide-color]').forEach((btn) => {
    const active = btn.dataset.guideColor === guideColorMode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  if (wrap.dataset.bound) return;
  wrap.dataset.bound = '1';
  wrap.querySelectorAll<HTMLButtonElement>('[data-guide-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.guideColor;
      if (next !== 'region' && next !== 'theme' && next !== 'off') return;
      if (next === guideColorMode) return;
      guideColorMode = next;
      try {
        localStorage.setItem(GUIDE_COLOR_KEY, next);
      } catch {
        // 私密瀏覽模式略過持久化
      }
      guideColorRerender?.();
    });
  });
}

function syncGuideViewSwitch(rerender: () => void): void {
  guideViewRerender = rerender;
  const wrap = document.getElementById('adv-guide-view-switch');
  if (!wrap) return;
  wrap.querySelectorAll<HTMLButtonElement>('[data-guide-view]').forEach((btn) => {
    const active = btn.dataset.guideView === guideViewMode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  if (wrap.dataset.bound) return;
  wrap.dataset.bound = '1';
  wrap.querySelectorAll<HTMLButtonElement>('[data-guide-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next: GuideViewMode = btn.dataset.guideView === 'list' ? 'list' : 'card';
      if (next === guideViewMode) return;
      guideViewMode = next;
      try {
        localStorage.setItem(GUIDE_VIEW_KEY, next);
      } catch {
        // 私密瀏覽模式略過持久化
      }
      guideViewRerender?.();
    });
  });
}

/** 節慶卡點路線前呼叫：關掉地圖選，避免目標路線被縣市篩掉 */
export function clearGuideMapFilter(): void {
  guideMapOn = false;
  guideCounty = null;
}

/** 🏮 點亮台灣「看這裡的懶人包」：打開地圖選並選好縣市，重畫後懶人包只剩經過這個縣市的 */
export function setGuideMapCounty(county: string): void {
  guideMapOn = true;
  guideCounty = county;
}

/** 捲到某條懶人包並展開（重畫之後呼叫） */
export function focusGuide(id: number): void {
  const card = document.querySelector<HTMLElement>(`.adv-guide-card[data-guide-id="${id}"]`);
  if (!card) return;
  const section = card.closest<HTMLDetailsElement>('.adv-guide-section');
  if (section && !section.open) {
    section.open = true;
    section.querySelector('.adv-guide-section__head')?.setAttribute('aria-expanded', 'true');
  }
  const head = card.querySelector<HTMLElement>('.adv-guide-head');
  const detail = document.getElementById(`adv-guide-detail-${id}`);
  // 走標題的點擊，吃飯站才會一起讀
  if (detail && detail.hidden) head?.click();
  card.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** 展開並捲到指定節慶段落。 */
export function focusGuideSection(key: string): void {
  const section = Array.from(document.querySelectorAll<HTMLDetailsElement>('.adv-guide-section'))
    .find((item) => item.dataset.guideSection === key);
  if (!section) return;
  if (!section.open) section.open = true;
  section.querySelector('.adv-guide-section__head')?.setAttribute('aria-expanded', 'true');
  section.querySelector('.adv-guide-section__head')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** 一條路線經過的縣市（由各站地點的 area 取） */
function guideCounties(guide: Guide, placeById: Map<number, PlaceEntry>): Set<string> {
  const counties = new Set<string>();
  guide.stops.forEach((s) => {
    const county = s.place_id != null ? countyOf(placeById.get(s.place_id)?.area) : null;
    if (county) counties.add(county);
  });
  return counties;
}

/** 同 filterGuideList：多日旅行只要其中一天經過該縣市，整趟都留下 */
function filterGuidesByCounty(guides: Guide[], county: string, placeById: Map<number, PlaceEntry>): Guide[] {
  const hit = (g: Guide) => guideCounties(g, placeById).has(county);
  const tripHit = new Set(guides.filter((g) => g.trip_key && hit(g)).map((g) => g.trip_key));
  return guides.filter((g) => (g.trip_key ? tripHit.has(g.trip_key) : hit(g)));
}

function renderGuideMap(guides: Guide[], placeById: Map<number, PlaceEntry>, rerender: () => void) {
  const mount = document.getElementById('adv-guide-map');
  if (!mount) return;
  mount.hidden = !guideMapOn;
  if (!guideMapOn) {
    mount.innerHTML = '';
    return;
  }
  const counts = new Map<string, number>();
  guides.forEach((g) => guideCounties(g, placeById).forEach((c) => counts.set(c, (counts.get(c) ?? 0) + 1)));
  if (guideCounty && !counts.get(guideCounty)) guideCounty = null;
  renderCountyMap(mount, counts, guideCounty, '條路線', (county) => {
    guideCounty = county;
    rerender();
  }, false, islandExtras);
}

/** 保留篩選與排序控制，月份及節慶／季節分段由時間軸呈現。 */
function renderGuideFilterBar(
  guides: Guide[],
  current: GuideFilter,
  onChange: (next: GuideFilter) => void,
  onOpenStreetMap: () => void,
  timeline: GuideTimelineOptions,
  monthGuides: Guide[]
) {
  const bar = document.getElementById('adv-guide-seasons');
  if (!bar) return;
  bar.setAttribute('aria-label', '依月份、場景、天數與路線特性瀏覽懶人包');

  type Key = keyof GuideFilter;
  const chip = (key: Key, value: string, label: string, title?: string) => {
    const active = current[key] === value;
    const count = filterGuideList(guides, { ...current, [key]: value } as GuideFilter).length;
    const titleAttr = title ? ` title="${esc(title)}"` : '';
    return `<button class="adv-guide-season ${active ? 'is-active' : ''}" data-gf-key="${key}" data-gf-value="${value}" aria-pressed="${active}"${titleAttr}>${label}<span class="adv-guide-season-count">${count}</span></button>`;
  };
  const sep = '<span class="adv-guide-filter-sep" aria-hidden="true"></span>';
  const noneActive =
    current.season === 'all' &&
    current.scene === 'all' &&
    current.duration === 'all' &&
    current.occasion === 'all' &&
    current.rain === 'all' &&
    current.walk === 'all' &&
    current.celebration === 'all';

  const monthCounts = Array.from({ length: 12 }, (_, index) =>
    guideMonthSections(monthGuides, timeline.occasions, index + 1, timeline.today)
      .reduce((count, section) => count + section.guides.length, 0)
  );
  const monthButtons = monthCounts.map((count, index) => {
    const month = index + 1;
    const active = timeline.month === month;
    return `<button class="adv-guide-month ${active ? 'is-active' : ''}" data-guide-month="${month}" aria-pressed="${active}">${month}月<span class="adv-guide-month__count">${count}</span></button>`;
  }).join('');
  const allActive = timeline.month === 'all';
  const monthControl = `<div class="adv-guide-month-bar" role="group" aria-label="選擇懶人包月份">
    <button class="adv-guide-month adv-guide-month--all ${allActive ? 'is-active' : ''}" data-guide-month="all" aria-pressed="${allActive}">全年<span class="adv-guide-month__count">${monthGuides.length}</span></button>
    <div class="adv-guide-month-grid">${monthButtons}</div>
  </div>`;
  let summary = '顯示所有月份的路線';
  if (timeline.month !== 'all') {
    const range = monthRange(timeline.month, timeline.today);
    const seen = new Set<string>();
    const names = timeline.occasions
      .filter((occasion) => occasion.start_date <= range.endDate && occasion.end_date >= range.startDate)
      .sort((a, b) => a.start_date.localeCompare(b.start_date) || a.key.localeCompare(b.key))
      .filter((occasion) => (seen.has(occasion.key) ? false : (seen.add(occasion.key), true)))
      .map((occasion) => occasion.label);
    summary = names.length ? names.join('・') : '本月沒有節慶日期';
  }

  const filterControls = [
    `<button class="adv-guide-season ${noneActive ? 'is-active' : ''}" data-gf-reset aria-pressed="${noneActive}">全部<span class="adv-guide-season-count">${guides.length}</span></button>`,
    `<button class="adv-guide-season adv-cmap-toggle ${guideMapOn ? 'is-active' : ''}" data-guide-map aria-pressed="${guideMapOn}" title="在台灣地圖上點縣市挑路線">🗺️ 地圖選</button>`,
    '<button class="adv-guide-season" data-guide-street-map title="在街區地圖上探索懶人包站點">📍 街區地圖</button>',
    chip('rain', 'indoor', '☔ 雨天也能走'),
    chip('walk', 'walk', '🚶 散步路線', '非多日行程，各站相鄰步行 1.5 公里內、總步距 5 公里內'),
    chip('walk', 'afterwork', '🌆 下班散步', '半日散步路線，且各站都在北北基捷運可達範圍'),
    chip('celebration', 'yes', '🥂 慶祝約會', '適合生日、紀念日、夜景、甜點或儀式感約會的路線'),
    ...(guideRanks
      ? [`<button class="adv-guide-season ${guideSortMode === 'taste' ? 'is-active' : ''}" data-guide-sort aria-pressed="${guideSortMode === 'taste'}" title="跟 LINE「去哪玩」同一套排序（想做清單、節慶、兩人口味、省錢月、去過、距離）；關掉就是新加入的排最前面">💞 適合我們</button>`]
      : []),
    `<button class="adv-guide-season ${guideSortMode === 'date' ? 'is-active' : ''}" data-guide-date aria-pressed="${guideSortMode === 'date'}" title="全部照加入日期排，最新的在最上面（多日旅行整趟一起）">🕒 最新加入</button>`,
    ...(guidePicks.length
      ? [`<button class="adv-guide-season ${guideSavedOnly ? 'is-active' : ''}" data-guide-saved aria-pressed="${guideSavedOnly}" title="跟 LINE「我的收藏」同一份：你收藏的在前，再來是對方收藏的">📌 我的收藏<span class="adv-guide-season-count">${guidePicks.length}</span></button>`]
      : []),
    sep,
    ...(Object.entries(SCENE_LABEL) as [Scene, string][]).map(([v, l]) => chip('scene', v, l)),
    sep,
    ...(Object.entries(DURATION_LABEL) as [GuideDuration, string][]).map(([v, l]) => chip('duration', v, l)),
  ].join('');

  const picks = timeline.month !== 'all' && !guideSavedOnly ? timeline.picks : [];
  if (monthPicksShown.month !== timeline.month) monthPicksShown = { month: timeline.month, count: MONTH_PICKS_STEP };
  const picksLeft = picks.length - monthPicksShown.count;
  const picksBlock = picks.length
    ? `<section class="adv-month-picks" aria-label="${timeline.month}月先去這幾條">
      <h3 class="adv-month-picks__title">🌟 這個月先去</h3>
      <div class="adv-month-picks__list">${picks
        .map((p, i) => {
          const title = p.guides.length > 1 ? `${p.guides[0].title.replace(/^Day\s*\d+\s*[：:]\s*/i, '')}` : p.guides[0].title;
          return `<button type="button" class="adv-month-pick" data-month-pick="${p.id}"${i >= monthPicksShown.count ? ' hidden' : ''}>
            <span class="adv-month-pick__rank" aria-hidden="true">${i + 1}</span>
            <span class="adv-month-pick__body">
              <span class="adv-month-pick__tier">${esc(p.label)}</span>
              <span class="adv-month-pick__name">${esc(title)}</span>
              ${p.reasons.length ? `<span class="adv-month-pick__why">${p.reasons.map(esc).join('・')}</span>` : ''}
            </span>
          </button>`;
        })
        .join('')}</div>
      ${picksLeft > 0 ? `<button type="button" class="adv-guide-season adv-month-picks__more" data-month-picks-more>${monthPicksMoreLabel(picksLeft)}</button>` : ''}
    </section>`
    : '';

  bar.innerHTML = `<div class="adv-guide-timeline">
    ${monthControl}
    <p class="adv-guide-month-summary"><strong>${timeline.month === 'all' ? '全年' : `${timeline.month}月`}</strong> ${esc(summary)}</p>
    ${picksBlock}
    <div class="adv-guide-filter-row">${filterControls}</div>
  </div>`;
  const monthBar = bar.querySelector<HTMLElement>('.adv-guide-month-bar');
  const activeMonth = bar.querySelector<HTMLElement>('[data-guide-month][aria-pressed="true"]');
  if (monthBar && activeMonth) {
    const left = activeMonth.getBoundingClientRect().left - monthBar.getBoundingClientRect().left + monthBar.scrollLeft;
    monthBar.scrollLeft = Math.max(0, left - (monthBar.clientWidth - activeMonth.offsetWidth) / 2);
  }
  bindHorizontalWheel(monthBar ?? bar);
  const filterRow = bar.querySelector<HTMLElement>('.adv-guide-filter-row');
  if (filterRow) bindHorizontalWheel(filterRow);

  bar.querySelectorAll<HTMLButtonElement>('[data-guide-month]').forEach((button) => {
    const value = button.dataset.guideMonth;
    const month: GuideMonth = value === 'all' ? 'all' : Number(value);
    if (month !== 'all' && (!Number.isInteger(month) || month < 1 || month > 12)) return;
    button.addEventListener('click', () => timeline.onMonthChange(month));
  });

  bar.querySelectorAll<HTMLButtonElement>('[data-month-pick]').forEach((button) => {
    const id = Number(button.dataset.monthPick);
    if (Number.isInteger(id)) button.addEventListener('click', () => timeline.onPick(id));
  });
  bar.querySelector<HTMLButtonElement>('[data-month-picks-more]')?.addEventListener('click', (event) => {
    const more = event.currentTarget as HTMLButtonElement;
    const cards = [...bar.querySelectorAll<HTMLButtonElement>('[data-month-pick]')];
    const firstNew = cards[monthPicksShown.count];
    monthPicksShown.count += MONTH_PICKS_STEP;
    cards.forEach((card, i) => (card.hidden = i >= monthPicksShown.count));
    const left = cards.length - monthPicksShown.count;
    if (left > 0) more.textContent = monthPicksMoreLabel(left);
    else more.remove();
    firstNew?.focus({ preventScroll: true });
  });

  bar.querySelector('[data-gf-reset]')?.addEventListener('click', () => onChange(GUIDE_FILTER_ALL));
  bar.querySelector('[data-guide-sort]')?.addEventListener('click', () => {
    guideSortMode = guideSortMode === 'taste' ? 'new' : 'taste';
    onChange(current);
  });
  bar.querySelector('[data-guide-date]')?.addEventListener('click', () => {
    guideSortMode = guideSortMode === 'date' ? (guideRanks ? 'taste' : 'new') : 'date';
    onChange(current);
  });
  bar.querySelector('[data-guide-saved]')?.addEventListener('click', () => {
    guideSavedOnly = !guideSavedOnly;
    onChange(current);
  });
  bar.querySelector('[data-guide-map]')?.addEventListener('click', () => {
    guideMapOn = !guideMapOn;
    if (!guideMapOn) guideCounty = null;
    onChange(current);
  });
  bar.querySelector('[data-guide-street-map]')?.addEventListener('click', onOpenStreetMap);
  bar.querySelectorAll<HTMLElement>('[data-gf-key]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.gfKey as Key;
      const value = btn.dataset.gfValue as string;
      onChange({ ...current, [key]: current[key] === value ? 'all' : value } as GuideFilter);
    });
  });
}

export interface GuideHandlers {
  onOpenStreetMap: (guides: Guide[], places: PlaceEntry[]) => void;
  onApply: (guide: Guide) => void;
  /** ❤️ 喜歡、📌 收藏、👍 就去這條：跟 LINE 每日推薦的三個按鈕同一套紀錄 */
  onReact: (guide: Guide, action: 'like' | 'save' | 'pick') => void;
  onEdit: (guide: Guide) => void;
  onDelete: (guide: Guide) => void;
  /** 📤 傳給朋友：開分享連結＋跟 LINE 同一份文字（share-core.ts） */
  onShare: (guide: Guide) => void;
  /** 🍴 展開時讀這條的吃飯站 */
  loadMeals: (guide: Guide) => Promise<MealStop[]>;
}

/** 懶人包：別人怎麼排一日行程，每一站都對應到單一座標的地點 */
export function renderGuides(
  searchedGuides: Guide[],
  allPlaces: PlaceEntry[],
  filter: GuideFilter,
  onFilterChange: (next: GuideFilter) => void,
  handlers: GuideHandlers,
  timeline: GuideTimelineOptions
) {
  const mount = document.getElementById('adv-section-guides');
  if (!mount) return;

  const placeById = new Map(allPlaces.map((p) => [p.id, p]));
  guidePlaceById = placeById;
  const filtered = filterGuideList(searchedGuides, filter);
  let streetMapGuides = filtered;
  syncGuideViewSwitch(() => onFilterChange(filter));
  syncGuideColorSwitch(() => onFilterChange(filter));
  renderGuideMap(filtered, placeById, () => onFilterChange(filter));
  const shown = guideMapOn && guideCounty ? filterGuidesByCounty(filtered, guideCounty, placeById) : filtered;
  // 有喜好線索時依「適合我們」排，同分維持原順序；否則（或關掉時）新加入的排最前面，其餘維持原順序
  const ranks = guideRanks;
  const byId = new Map(searchedGuides.map((g) => [g.id, g]));
  const savedGuides = guidePicks.flatMap((p) => byId.get(p.guide) ?? []);
  const monthGuides = guideSavedOnly ? savedGuides : shown;
  renderGuideFilterBar(
    searchedGuides,
    filter,
    onFilterChange,
    () => handlers.onOpenStreetMap(streetMapGuides, allPlaces),
    timeline,
    monthGuides
  );
  const guides = guideSavedOnly
    ? savedGuides
    : guideSortMode === 'date'
      ? sortByTaste(shown, guideAddedAt)
      : ranks && guideSortMode === 'taste'
      ? sortByTaste(shown, (g) => ranks.get(g.id)?.score ?? 0)
      : [...shown.filter(guideIsNew), ...shown.filter((g) => !guideIsNew(g))];
  streetMapGuides = guides;

  const openIds = new Set(
    Array.from(mount.querySelectorAll('.adv-guide-detail:not([hidden])')).map((el) => el.id)
  );

  mount.classList.toggle('adv-guide-list--compact', guideViewMode === 'list');
  const renderItem = guideViewMode === 'list' ? guideListRowHTML : guideCardHTML;
  const sections = timeline.month !== 'all' && !guideSavedOnly
    ? guideMonthSections(guides, timeline.occasions, timeline.month, timeline.today)
    : null;
  const defaultOpen = new Set((sections ?? []).filter((section) => section.key.startsWith('occasion:')).slice(0, 3).map((section) => section.key));
  mount.innerHTML = guides.length
    ? sections
      ? sections.map((section) => {
          const open = guideSectionOpenState.get(section.key) ?? defaultOpen.has(section.key);
          const cardsClass = `adv-guide-section__cards${guideViewMode === 'list' ? ' adv-guide-list--compact' : ''}`;
          return `<details class="adv-guide-section" data-guide-section="${esc(section.key)}"${open ? ' open' : ''}>
            <summary class="adv-guide-section__head" aria-expanded="${open}">
              <span class="adv-guide-section__title">${esc(section.emoji)} ${esc(section.label)}</span>
              ${section.badge ? `<span class="adv-guide-section__badge">${esc(section.badge)}</span>` : ''}
              <span class="adv-guide-section__count">${section.guides.length} 條</span>
              <span class="adv-guide-section__chevron" aria-hidden="true">⌄</span>
            </summary>
            <div class="${cardsClass}">${section.guides.map((guide) => renderItem(guide, placeById, tripDayLabel(guide, searchedGuides))).join('')}</div>
          </details>`;
        }).join('')
      : guides.map((g) => renderItem(g, placeById, tripDayLabel(g, searchedGuides))).join('')
    : `<p class="adv-empty">沒有符合的懶人包，試試換個關鍵字或按「全部」重設篩選</p>`;

  mount.querySelectorAll<HTMLDetailsElement>('.adv-guide-section').forEach((section) => {
    const key = section.dataset.guideSection;
    const summary = section.querySelector<HTMLElement>('.adv-guide-section__head');
    const syncDisclosureState = () => {
      if (key) guideSectionOpenState.set(key, section.open);
      summary?.setAttribute('aria-expanded', String(section.open));
    };
    section.addEventListener('toggle', syncDisclosureState);
    syncDisclosureState();
  });

  // 重新渲染（例如即時同步或切換模式）時保留使用者已展開的卡片
  openIds.forEach((id) => {
    const detail = document.getElementById(id);
    if (detail) {
      detail.hidden = false;
      const head = detail.parentElement?.querySelector<HTMLElement>('.adv-guide-head');
      head?.setAttribute('aria-expanded', 'true');
    }
  });
  guides.filter((g) => openIds.has(`adv-guide-detail-${g.id}`)).forEach((g) => void showGuideMeals(g, handlers.loadMeals));

  mount.querySelectorAll('[data-guide-action]').forEach((el) => {
    const btn = el as HTMLElement;
    const guide = guides.find((g) => g.id === parseInt(btn.dataset.guideId || '0'));
    if (!guide) return;

    btn.addEventListener('click', () => {
      if (btn.dataset.guideAction === 'apply') {
        handlers.onApply(guide);
        return;
      }
      const act = btn.dataset.guideAction;
      if (act === 'like' || act === 'save' || act === 'pick') {
        handlers.onReact(guide, act);
        return;
      }
      if (btn.dataset.guideAction === 'edit') {
        handlers.onEdit(guide);
        return;
      }
      if (btn.dataset.guideAction === 'delete') {
        handlers.onDelete(guide);
        return;
      }
      if (btn.dataset.guideAction === 'share') {
        handlers.onShare(guide);
        return;
      }
      if (btn.dataset.guideAction === 'poster') {
        openPosterModal(guidePosterData(guide, placeById));
        return;
      }
      if (btn.dataset.guideAction === 'speak') {
        if (currentSpeech()?.guideId === guide.id) stopSpeech();
        else speak(guide.id, guideSpeechSegments(guide));
        return;
      }
      const detail = document.getElementById(`adv-guide-detail-${guide.id}`);
      if (!detail) return;
      detail.hidden = !detail.hidden;
      btn.setAttribute('aria-expanded', `${!detail.hidden}`);
      if (!detail.hidden) void showGuideMeals(guide, handlers.loadMeals);
    });
  });

  document.querySelectorAll('.adv-section-count[data-section="guides"]').forEach((el) => {
    el.textContent = `${guides.length}`;
  });
  syncSpeechUI(currentSpeech());
}

// ───────────────────────── 行程海報 ─────────────────────────

function posterStop(seq: number, label: string, timeText: string | null, place: PlaceEntry | undefined, extra: string | null, tip: string | null = null): PosterStop {
  const config = place ? CATEGORY_CONFIG[place.category] : undefined;
  return { seq, label, timeText, color: config?.color || '#8C6A55', categoryLabel: config?.label || null, extra, tip };
}

function safeFilename(text: string): string {
  return text.replace(/[\\/:*?"<>|]/g, '').trim().slice(0, 40) || '行程';
}

function guidePosterData(guide: Guide, placeById: Map<number, PlaceEntry>): PosterData {
  const stops = guide.stops.map((s) => {
    const place = s.place_id != null ? placeById.get(s.place_id) : undefined;
    const extra = [s.must_try ? `⭐ ${s.must_try}` : '', s.cost ? `💰 ${s.cost}` : ''].filter(Boolean).join('   ') || null;
    return posterStop(s.seq, s.label, s.time_text, place, extra, s.tip);
  });
  const subtitle = [
    guide.region ? `📍 ${guide.region}` : '',
    guide.seasons.map((s) => SEASON_LABEL[s]).join(' '),
    `${guide.stops.length} 站`,
  ].filter(Boolean).join('  ·  ');
  return {
    title: guide.title,
    subtitle,
    summary: guide.summary,
    stops,
    footnote: guide.source ? `來源：${guide.source}` : null,
    filename: `${safeFilename(guide.title)}.png`,
  };
}

/** 某一天已定案的行程：地點沒有時段資料，所以只有繪卷海報 */
function dayPosterData(dayKey: string, places: PlaceEntry[]): PosterData {
  const label = dayLabel(dayKey).replace(/^📅 |^📌 /, '');
  const regions = Array.from(new Set(places.map((p) => (p.region ? REGION_LABEL[p.region] : '')).filter(Boolean)));
  return {
    title: dayKey === UNSCHEDULED_KEY ? '還沒排日期的行程' : `${label}的約會`,
    subtitle: [regions.length ? `📍 ${regions.join('、')}` : '', `${places.length} 站`].filter(Boolean).join('  ·  '),
    summary: null,
    stops: places.map((p, i) => posterStop(i + 1, p.name, null, p, metaLine(p) || p.note || null)),
    footnote: null,
    filename: `${safeFilename(dayKey === UNSCHEDULED_KEY ? '未排日期行程' : dayKey)}.png`,
  };
}

/**
 * 📤 傳給朋友的面板：上面是要傳的文字（跟 LINE 同一份），下面四顆鈕。
 * 手機優先：「分享」走系統分享面板直接選 LINE；不支援的瀏覽器改成複製
 */
export function openShareModal(opts: {
  title: string;
  text: string;
  link: string | null;
  onUnshare: () => Promise<boolean>;
}): void {
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const { root, close } = openModal(`
    <h3>📤 傳給朋友</h3>
    <p class="adv-share-hint">${
      opts.link
        ? '朋友點連結只看得到這條路線（住宿那站不列），看不到帳本、收藏和投票。'
        : '分享連結暫時開不了，先傳文字。'
    }</p>
    <pre class="adv-share-preview">${esc(opts.text)}</pre>
    <div class="adv-share-actions">
      ${canShare ? '<button class="adv-modal-btn adv-modal-btn--primary" data-share="native">📤 分享到 LINE…</button>' : ''}
      <button class="adv-modal-btn${canShare ? '' : ' adv-modal-btn--primary'}" data-share="text">📋 複製文字</button>
      ${opts.link ? '<button class="adv-modal-btn" data-share="link">🔗 只複製連結</button>' : ''}
      ${opts.link ? '<button class="adv-modal-btn adv-modal-btn--ghost" data-share="off">🔒 關掉連結</button>' : ''}
      <button class="adv-modal-btn adv-modal-btn--ghost" data-share="close">關閉</button>
    </div>
  `);
  root.querySelector('.adv-modal')?.classList.add('adv-modal--share');

  const copy = async (value: string, done: string) => {
    try {
      await navigator.clipboard.writeText(value);
      vibrate(8);
      showToast(done);
    } catch {
      showToast('複製不了，長按上面的文字自己選取');
    }
  };

  root.querySelectorAll<HTMLButtonElement>('[data-share]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      const act = btn.dataset.share;
      if (act === 'close') return close();
      if (act === 'text') return copy(opts.text, '已複製，貼到 LINE 就好');
      if (act === 'link' && opts.link) return copy(opts.link, '已複製連結');
      if (act === 'native') {
        try {
          await navigator.share({ title: opts.title, text: opts.text });
        } catch {
          // 使用者取消分享面板，不需處理
        }
        return;
      }
      if (act === 'off') {
        btn.disabled = true;
        try {
          const was = await opts.onUnshare();
          showToast(was ? '🔒 連結關掉了，傳出去的網址打不開了' : '這條本來就沒開連結');
          close();
        } catch (err) {
          console.error('關分享連結失敗', err);
          showToast('沒關成功，再按一次');
          btn.disabled = false;
        }
      }
    })
  );
}

type PosterMode = 'poster' | 'gantt';

export function openPosterModal(data: PosterData) {
  const canGantt = ganttAvailable(data.stops);
  const { root, close } = openModal(`
    <h3>🎨 行程海報</h3>
    <div class="adv-poster-tabs" role="tablist">
      <button class="adv-poster-tab is-active" data-poster-mode="poster" role="tab" aria-selected="true">繪卷海報</button>
      <button class="adv-poster-tab" data-poster-mode="gantt" role="tab" aria-selected="false" ${canGantt ? '' : 'disabled title="至少要兩站寫了時間（例如 10:00）才畫得出甘特圖"'}>時程甘特</button>
    </div>
    ${canGantt ? '' : '<div class="adv-poster-hint">這條行程沒寫時間，只能做繪卷海報</div>'}
    <div class="adv-poster-preview"><canvas id="adv-poster-canvas"></canvas></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-poster-close">關閉</button>
      <button class="adv-modal-btn adv-modal-btn--primary" id="adv-poster-save">下載 PNG</button>
    </div>
  `);
  root.querySelector('.adv-modal')?.classList.add('adv-modal--poster');

  const canvas = root.querySelector('#adv-poster-canvas') as HTMLCanvasElement;
  const saveBtn = root.querySelector('#adv-poster-save') as HTMLButtonElement;
  let mode: PosterMode = 'poster';

  const render = async () => {
    try {
      await ensurePosterFonts();
    } catch (err) {
      console.warn('海報字型載入失敗，改用系統字型', err);
    }
    if (mode === 'gantt') drawGantt(canvas, data);
    else drawPoster(canvas, data);
  };

  root.querySelectorAll<HTMLButtonElement>('[data-poster-mode]').forEach((tab) => {
    tab.addEventListener('click', () => {
      mode = tab.dataset.posterMode as PosterMode;
      root.querySelectorAll<HTMLButtonElement>('[data-poster-mode]').forEach((t) => {
        const active = t === tab;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', `${active}`);
      });
      render();
    });
  });

  saveBtn.addEventListener('click', async () => {
    saveBtn.disabled = true;
    try {
      const filename = mode === 'gantt' ? data.filename.replace(/\.png$/, '-時程.png') : data.filename;
      const result = await exportPng(canvas, filename);
      if (result === 'downloaded') showToast('📥 已下載海報');
    } catch (err) {
      console.error('海報匯出失敗', err);
      showToast('海報匯出失敗，請再試一次');
    } finally {
      saveBtn.disabled = false;
    }
  });
  root.querySelector('#adv-poster-close')?.addEventListener('click', close);

  render();
}

// ───────────────────────── 旅行成就 ─────────────────────────

export interface AchievementUnlock {
  date: string | null;
  /** manual = 手動打勾；place = 連結的地點已標記去過 */
  via: 'manual' | 'place';
  place?: PlaceEntry;
}

/** 手動解鎖優先；否則取連結地點中最早去過的那一個 */
export function achievementUnlock(a: Achievement, placeById: Map<number, PlaceEntry>): AchievementUnlock | null {
  if (a.done_date) return { date: a.done_date, via: 'manual' };
  const done = a.place_ids
    .map((id) => placeById.get(id))
    .filter((p): p is PlaceEntry => p?.status === 'done')
    .sort((x, y) => (x.visit_date || '9999').localeCompare(y.visit_date || '9999'));
  return done.length ? { date: done[0].visit_date || null, via: 'place', place: done[0] } : null;
}

export type AchievementFilter = 'all' | AchievementCategory;

/** 兩人各自的心得；沒記是誰寫的舊心得（done_note）放最後 */
export function achievementNotes(a: Achievement): { who: string | null; text: string }[] {
  const notes = a.notes || {};
  const list: { who: string | null; text: string }[] = [
    ...IDENTITIES.filter((who) => notes[who]).map((who) => ({ who, text: notes[who] })),
    ...Object.entries(notes)
      .filter(([who, text]) => text && !(IDENTITIES as readonly string[]).includes(who))
      .map(([who, text]) => ({ who, text })),
  ];
  if (a.done_note && !(a.done_by && notes[a.done_by])) list.push({ who: a.done_by, text: a.done_note });
  return list;
}

function achievementNotesHTML(a: Achievement): string {
  return achievementNotes(a)
    .map((n) => `<div class="adv-guide-stop-tip">📝 ${n.who ? `<b>${esc(n.who)}</b>：` : ''}${esc(n.text)}</div>`)
    .join('');
}

function achievementCardHTML(a: Achievement, placeById: Map<number, PlaceEntry>): string {
  const cfg = ACHIEVEMENT_CATEGORY[a.category];
  const unlock = achievementUnlock(a, placeById);
  const places = a.place_ids.map((id) => placeById.get(id)).filter((p): p is PlaceEntry => p != null);

  const unlockLine = !unlock
    ? ''
    : unlock.via === 'manual'
      ? `✅ ${esc(unlock.date)}${a.done_by ? ` · ${esc(a.done_by)}` : ''}`
      : `🏁 去過「${esc(unlock.place?.name)}」${unlock.date ? ` · ${esc(unlock.date)}` : ''}`;

  const action = (!unlock
    ? `<button class="adv-card-btn adv-card-btn--primary" data-ach-action="unlock" data-ach-id="${a.id}">🏆 我們完成了</button>`
    : `<button class="adv-card-btn adv-card-btn--primary" data-ach-action="note" data-ach-id="${a.id}">📝 寫我的心得</button>` +
      photoAddHTML('achievement', a.id) +
      (unlock.via === 'manual'
        ? `<button class="adv-card-btn adv-card-btn--ghost" data-ach-action="undo" data-ach-id="${a.id}">取消解鎖</button>`
        : '')) +
    `<button class="adv-card-btn adv-card-btn--ghost" data-ach-action="edit" data-ach-id="${a.id}">✏️ 修改</button>` +
    `<button class="adv-card-btn adv-card-btn--danger" data-ach-action="delete" data-ach-id="${a.id}">🗑️ 刪除</button>`;

  return `
    <div class="adv-card adv-ach-card ${unlock ? 'is-unlocked' : ''}" style="--cat-color:${cfg.color}">
      <div class="adv-ach-head">
        <span class="adv-ach-emoji" aria-hidden="true">${unlock ? esc(a.emoji) || cfg.emoji : '🔒'}</span>
        <div class="adv-ach-main">
          <div class="adv-ach-title">${esc(a.title)}</div>
          <div class="adv-ach-stars" title="難度 ${a.difficulty}/5">${'★'.repeat(a.difficulty)}${'☆'.repeat(5 - a.difficulty)}</div>
        </div>
      </div>
      ${a.description ? `<div class="adv-ach-desc">${esc(a.description)}</div>` : ''}
      ${a.when_text ? `<div class="adv-guide-meta"><span class="adv-guide-tag adv-guide-tag--season">🗓️ ${esc(a.when_text)}</span></div>` : ''}
      ${places.length ? `<div class="adv-ach-places">${places.map((p) => `
        <a class="adv-ach-place" href="https://www.google.com/maps?q=${navQuery(p)}" target="_blank" rel="noopener" title="${esc(STATUS_LABEL[p.status])}">
          ${STATUS_BADGE[p.status] || ''} ${esc(p.name)}
        </a>`).join('')}</div>` : ''}
      ${unlockLine ? `<div class="adv-ach-unlocked">${unlockLine}</div>` : ''}
      ${unlock ? achievementNotesHTML(a) : ''}
      ${unlock ? photoStripHTML([`ach-${a.id}`, ...a.place_ids]) : ''}
          <div class="adv-card-actions">${action}</div>
    </div>
  `;
}

const PLACE_NEARNESS: Record<string, number> = { confirmed: 3, proposed: 2, idea: 1 };

export interface AchievementHandlers {
  onUnlock: (a: Achievement) => void;
  onUndo: (a: Achievement) => void;
  onNote: (a: Achievement) => void;
  onEdit: (a: Achievement) => void;
  onDelete: (a: Achievement) => void;
  /** 新增時預設選目前冊子的第一個分類 */
  onCreate: (category: AchievementCategory) => void;
}

/** 成就分頁的冊子、相簿或「🏮 點亮台灣」檢視 */
export type AchievementView = AchievementBook | 'light' | 'albums';

function memoryPhotoHTML(photo: Photo, index: number, detail = '', action = ''): string {
  const alt = photo.caption || detail || '回憶照片';
  return `
    <figure class="adv-memory-photo">
      <button type="button" class="adv-memory-photo__open" data-memory-photo-index="${index}" aria-label="看照片：${esc(alt)}">
        ${photoThumbHTML(photo, alt)}
      </button>
      ${photo.caption ? `<figcaption>${esc(photo.caption)}</figcaption>` : ''}
      ${detail ? `<div class="adv-memory-photo__meta">${esc(detail)}</div>` : ''}
      ${action}
    </figure>
  `;
}

function renderMemoryAlbums(
  wall: HTMLElement,
  themeAlbums: ThemeAlbum[],
  timeline: MemoryTimelineEntry[],
  loose: Photo[],
  trash: { photo: Photo; daysLeft: number }[]
) {
  const themeHTML = themeAlbums.map((album) => `
    <article class="adv-memory-album">
      <h3><span aria-hidden="true">${esc(album.emoji)}</span> ${esc(album.label)} <span class="adv-memory-count">${album.photos.length}</span></h3>
      <div class="adv-memory-gallery" data-memory-gallery="theme-${album.book}">
        ${album.photos.map((photo, index) => memoryPhotoHTML(photo, index)).join('')}
      </div>
    </article>
  `).join('');

  const groups = new Map<string, MemoryTimelineEntry[]>();
  for (const entry of timeline) {
    const key = entry.date || '';
    const group = groups.get(key) || [];
    group.push(entry);
    groups.set(key, group);
  }

  let timelineIndex = 0;
  const timelineHTML = [...groups].map(([date, entries]) => `
    <section class="adv-memory-date-group">
      <h3>${date ? esc(date) : '日期未記錄'}</h3>
      <div class="adv-memory-gallery">
        ${entries.map((entry) => {
          const source = entry.dateType === 'taken' ? '拍攝' : entry.dateType === 'visit' ? '到訪' : entry.dateType === 'unlock' ? '解鎖' : '日期未記錄';
          return memoryPhotoHTML(entry.photo, timelineIndex++, `${entry.emoji} ${entry.title} · ${source}`);
        }).join('')}
      </div>
    </section>
  `).join('');

  wall.innerHTML = `
    <div class="adv-memory-page">
      <nav class="adv-memory-nav" aria-label="相簿導覽">
        <a class="adv-card-btn adv-card-btn--ghost" href="#adv-memory-themes">🎞️ 主題相簿</a>
        <a class="adv-card-btn adv-card-btn--ghost" href="#adv-memory-timeline">🕰️ 全部回憶</a>
        ${loose.length ? `<a class="adv-card-btn adv-card-btn--ghost" href="#adv-memory-loose">📎 沒有掛在任何地方 ${loose.length}</a>` : ''}
        ${trash.length ? `<a class="adv-card-btn adv-card-btn--ghost" href="#adv-memory-trash">🗑️ 垃圾桶 ${trash.length}</a>` : ''}
        ${livePhotos().length ? '<button type="button" class="adv-card-btn adv-card-btn--ghost" data-photo-pick="live">☑️ 選取多張</button>' : ''}
      </nav>
      ${loose.length ? `
      <section class="adv-memory-section" id="adv-memory-loose">
        <h2>📎 沒有掛在任何地方 <span class="adv-memory-count">${loose.length}</span></h2>
        <p class="adv-memory-hint">原本的地點或成就被刪掉了，照片還留著，可以重新掛到別的地方。</p>
        <div class="adv-memory-gallery" data-memory-gallery="loose">
          ${loose.map((photo, i) => memoryPhotoHTML(
            photo,
            i,
            `原本在「${photo.record?.target_name || ''}」`,
            `<button type="button" class="adv-card-btn" data-photo-move="${photo.record?.id}">📍 重新掛</button>`
          )).join('')}
        </div>
      </section>` : ''}
      <section class="adv-memory-section" id="adv-memory-themes">
        <h2>🎞️ 主題相簿</h2>
        ${themeHTML || '<p class="adv-ach-wall-empty">解鎖成就並新增照片後，主題相簿會自動整理在這裡。</p>'}
      </section>
      <section class="adv-memory-section" id="adv-memory-timeline">
        <h2>🕰️ 全部回憶 <span class="adv-memory-count">${timeline.length}</span></h2>
        ${timeline.length
          ? `<div class="adv-memory-timeline" data-memory-gallery="timeline">${timelineHTML}</div>`
          : '<p class="adv-ach-wall-empty">目前沒有可瀏覽的成就照片。</p>'}
      </section>
      ${trash.length ? `
      <section class="adv-memory-section" id="adv-memory-trash">
        <h2>🗑️ 垃圾桶 <span class="adv-memory-count">${trash.length}</span></h2>
        <p class="adv-memory-hint">刪除滿 30 天就會永久消失，在那之前都能救回。</p>
        ${trash.length > 1 ? '<button type="button" class="adv-card-btn adv-memory-restore" data-photo-pick="trash">☑️ 一次救回多張</button>' : ''}
        <div class="adv-memory-gallery" data-memory-gallery="trash">
          ${trash.map(({ photo, daysLeft }, i) => memoryPhotoHTML(
            photo,
            i,
            `「${photo.record?.target_name || ''}」· 剩 ${daysLeft} 天`,
            `<button type="button" class="adv-card-btn" data-photo-restore="${photo.record?.id}">↩️ 救回</button>`
          )).join('')}
        </div>
      </section>` : ''}
    </div>
  `;

  for (const album of themeAlbums) {
    const gallery = wall.querySelector<HTMLElement>(`[data-memory-gallery="theme-${album.book}"]`);
    if (gallery) bindPhotoGallery(gallery, album.photos);
  }
  const timelineGallery = wall.querySelector<HTMLElement>('[data-memory-gallery="timeline"]');
  if (timelineGallery) bindPhotoGallery(timelineGallery, timeline.map((entry) => entry.photo));
  const looseGallery = wall.querySelector<HTMLElement>('[data-memory-gallery="loose"]');
  if (looseGallery) bindPhotoGallery(looseGallery, loose);
  const trashGallery = wall.querySelector<HTMLElement>('[data-memory-gallery="trash"]');
  if (trashGallery) bindPhotoGallery(trashGallery, trash.map(({ photo }) => photo));
}

/** 成就分頁：冊子切換 + 稱號 + 徽章進度（兼分類篩選）+ 成就卡片；選「點亮台灣」時只畫冊子切換，內容由 lightup.ts 畫在 #adv-light-mount */
export function renderAchievements(
  everything: Achievement[],
  searchedEverything: Achievement[],
  allPlaces: PlaceEntry[],
  view: AchievementView,
  onBookChange: (book: AchievementView) => void,
  filter: AchievementFilter,
  onFilterChange: (filter: AchievementFilter) => void,
  handlers: AchievementHandlers,
  /** 點亮台灣已點亮幾個縣市；程式還沒載完是 null */
  lightCount: number | null = null
) {
  const mount = document.getElementById('adv-section-achievements');
  const summary = document.getElementById('adv-ach-summary');
  const wall = document.getElementById('adv-ach-wall');
  const todoHead = document.getElementById('adv-ach-todo-head');
  if (!mount || !summary || !wall || !todoHead) return;

  const placeById = new Map(allPlaces.map((p) => [p.id, p]));
  const unlockOf = new Map(everything.map((a) => [a.id, achievementUnlock(a, placeById)]));
  const isUnlocked = (a: Achievement) => unlockOf.get(a.id) != null;
  const unlockDate = (a: Achievement) => unlockOf.get(a.id)?.date || '';

  const lightMount = document.getElementById('adv-light-mount');
  const lightActive = view === 'light';
  const albumsActive = view === 'albums';
  if (lightMount) lightMount.hidden = !lightActive;
  [wall, todoHead, mount].forEach((el) => (el.hidden = lightActive || albumsActive));
  const lightBtn = `<button type="button" class="adv-ach-book ${lightActive ? 'is-active' : ''}" data-ach-book="light" aria-pressed="${lightActive}">
      <span aria-hidden="true">🏮</span> 點亮台灣
      <span class="adv-ach-book-count">${lightCount ?? '…'}/22</span>
    </button>`;
  const albumsBtn = `<button type="button" class="adv-ach-book ${albumsActive ? 'is-active' : ''}" data-ach-book="albums" aria-pressed="${albumsActive}">📚 回憶相簿</button>`;
  const bindBooks = () => summary.querySelectorAll<HTMLElement>('[data-ach-book]').forEach((btn) => {
    const key = btn.dataset.achBook as AchievementView;
    if (key !== view) btn.addEventListener('click', () => onBookChange(key));
  });

  // 冊子切換：數字是各冊已完成／全部，不受搜尋影響
  const books = (Object.entries(ACHIEVEMENT_BOOKS) as [AchievementBook, (typeof ACHIEVEMENT_BOOKS)[AchievementBook]][])
    .map(([key, cfg]) => {
      const list = everything.filter((a) => ACHIEVEMENT_CATEGORY[a.category].book === key);
      const active = key === view;
      return `<button type="button" class="adv-ach-book ${active ? 'is-active' : ''}" data-ach-book="${key}" aria-pressed="${active}">
        <span aria-hidden="true">${cfg.emoji}</span> ${cfg.label}
        <span class="adv-ach-book-count">${list.filter(isUnlocked).length}/${list.length}</span>
      </button>`;
    }).join('') + lightBtn;
  const bookTabs = `<div class="adv-ach-books adv-ach-books--three" role="group" aria-label="切換成就冊子">${books}</div>
    <div class="adv-ach-album-action">${albumsBtn}</div>`;

  const credit = document.getElementById('adv-ach-credit');
  if (lightActive) {
    summary.innerHTML = bookTabs;
    bindBooks();
    if (credit) credit.hidden = true;
    document.querySelectorAll('.adv-section-count[data-section="achievements"]').forEach((el) => {
      el.textContent = `${everything.filter(isUnlocked).length}`;
    });
    return;
  }
  if (albumsActive) {
    summary.innerHTML = `${bookTabs}<div class="adv-memory-heading">📚 回憶相簿</div>`;
    bindBooks();
    if (credit) credit.hidden = true;
    wall.hidden = false;
    const themeAlbums = buildThemeAlbums(everything.map((a) => ({
      id: a.id,
      category: a.category,
      placeIds: a.place_ids,
      unlocked: isUnlocked(a),
    })));
    const timeline = buildMemoryTimeline(
      everything.map((a) => ({
        id: a.id,
        title: a.title,
        emoji: a.emoji,
        placeIds: a.place_ids,
        unlocked: isUnlocked(a),
        unlockDate: unlockDate(a) || null,
      })),
      allPlaces.map((place) => ({
        id: place.id,
        name: place.name,
        visitDate: place.visit_date,
      }))
    );
    renderMemoryAlbums(wall, themeAlbums, timeline, loosePhotos(placeById.keys(), unlockOf.keys()), trashedPhotos());
    document.querySelectorAll('.adv-section-count[data-section="achievements"]').forEach((el) => {
      el.textContent = `${everything.filter(isUnlocked).length}`;
    });
    return;
  }
  const book: AchievementBook = view;
  const inBook = (a: Achievement) => ACHIEVEMENT_CATEGORY[a.category].book === book;
  const all = everything.filter(inBook);
  const searched = searchedEverything.filter(inBook);
  const cats = (Object.entries(ACHIEVEMENT_CATEGORY) as [AchievementCategory, AchievementCategoryConfig][])
    .filter(([, cfg]) => cfg.book === book);

  // 稱號、統計與徽章看這本冊子的全部成就，不受搜尋影響
  const unlockedAll = all.filter(isUnlocked);
  const total = unlockedAll.length;
  const title = [...ACHIEVEMENT_BOOKS[book].titles].reverse().find((t) => total >= t.min)?.title || '';
  const year = String(new Date().getFullYear());
  const thisYear = unlockedAll.filter((a) => unlockDate(a).startsWith(year)).length;
  const latest = unlockedAll
    .filter((a) => unlockDate(a))
    .sort((x, y) => unlockDate(y).localeCompare(unlockDate(x)))[0];

  summary.innerHTML = `
    ${bookTabs}
    <div class="adv-ach-rank">
      <span class="adv-ach-rank-title">${title}</span>
      <span class="adv-ach-rank-count">${total} / ${all.length}</span>
    </div>
    <div class="adv-ach-progress"><span style="width:${all.length ? (total / all.length) * 100 : 0}%"></span></div>
    <div class="adv-ach-stats">
      <div class="adv-ach-stat"><b>${total}</b><span>已完成</span></div>
      <div class="adv-ach-stat"><b>${thisYear}</b><span>${year} 年</span></div>
      <div class="adv-ach-stat adv-ach-stat--latest">
        <b>${latest ? `${esc(latest.emoji) || ACHIEVEMENT_CATEGORY[latest.category].emoji} ${esc(latest.title)}` : '—'}</b>
        <span>${latest ? `最近解鎖 · ${esc(unlockDate(latest))}` : '最近解鎖'}</span>
      </div>
    </div>
    <div class="adv-ach-badges" role="group" aria-label="依分類篩選成就（再點一次看全部）">
      ${cats.map(([key, cfg]) => {
        const got = all.filter((a) => a.category === key && isUnlocked(a)).length;
        const earned = got >= cfg.badge.threshold;
        const active = filter === key;
        return `<button type="button" class="adv-ach-badge ${earned ? 'is-earned' : ''} ${active ? 'is-active' : ''}" data-ach-filter="${key}" aria-pressed="${active}" style="--cat-color:${cfg.color}" title="${cfg.label}：解鎖 ${cfg.badge.threshold} 項得徽章，點一下只看這類">
          <span class="adv-ach-badge-icon">${cfg.emoji}</span>
          <span class="adv-ach-badge-name">${cfg.badge.name}</span>
          <span class="adv-ach-badge-count">${Math.min(got, cfg.badge.threshold)}/${cfg.badge.threshold}</span>
        </button>`;
      }).join('')}
    </div>
  `;
  summary.querySelectorAll<HTMLElement>('[data-ach-filter]').forEach((btn) => {
    const key = btn.dataset.achFilter as AchievementFilter;
    btn.addEventListener('click', () => onFilterChange(filter === key ? 'all' : key));
  });
  bindBooks();
  if (credit) credit.hidden = book !== 'travel';

  // 進度優先：未解鎖的依「離完成多近」排序（連結地點已排進行程 > 提案中 > 在願望清單 > 沒有地點），再依難度由易到難
  const nearness = (a: Achievement) =>
    Math.max(0, ...a.place_ids.map((id) => PLACE_NEARNESS[placeById.get(id)?.status || ''] || 0));
  const order = cats.map(([k]) => k);
  const shown = searched.filter((a) => filter === 'all' || a.category === filter);
  const unfiltered = filter === 'all' && searched.length === all.length;

  // 成就牆：已解鎖的依解鎖日期新到舊，內容直接攤開
  const trophies = shown
    .filter(isUnlocked)
    .sort((x, y) => (unlockDate(y) || '0').localeCompare(unlockDate(x) || '0') || x.sort_order - y.sort_order);
  wall.hidden = !trophies.length && !unfiltered;
  wall.innerHTML = `
    <div class="adv-ach-subhead">🏆 成就牆 <span class="adv-ach-subhead-count">${trophies.length}</span></div>
    ${trophies.length
      ? `<div class="adv-ach-wall-grid">${trophies.map((a) => `
        <div class="adv-ach-trophy" style="--cat-color:${ACHIEVEMENT_CATEGORY[a.category].color}">
          <div class="adv-ach-trophy-head">
            <span class="adv-ach-trophy-emoji" aria-hidden="true">${esc(a.emoji) || ACHIEVEMENT_CATEGORY[a.category].emoji}</span>
            <span class="adv-ach-trophy-title">${esc(a.title)}</span>
            <span class="adv-ach-trophy-date">${esc(unlockDate(a)) || '已完成'}</span>
          </div>
          ${achievementCardHTML(a, placeById)}
        </div>`).join('')}</div>`
      : `<p class="adv-ach-wall-empty">完成第一個成就，就會掛到這面牆上</p>`}
  `;

  // 挑戰中：只列未解鎖的；100 件事照清單編號排，不比難度
  const todo = shown
    .filter((a) => !isUnlocked(a))
    .sort((x, y) =>
      nearness(y) - nearness(x) ||
      (book === 'travel' ? x.difficulty - y.difficulty : 0) ||
      order.indexOf(x.category) - order.indexOf(y.category) ||
      x.sort_order - y.sort_order
    );
  todoHead.innerHTML = `🎯 ${book === 'travel' ? '挑戰中' : '還沒一起做'} <span class="adv-ach-subhead-count">${todo.length}</span>
    <button type="button" class="adv-card-btn adv-card-btn--primary adv-ach-new-btn" id="adv-ach-new">${book === 'travel' ? '＋ 新增成就' : '＋ 新增一件事'}</button>`;
  todoHead.querySelector('#adv-ach-new')?.addEventListener('click', () => handlers.onCreate(cats[0][0]));

  mount.innerHTML = todo.length
    ? todo.map((a) => achievementCardHTML(a, placeById)).join('')
    : `<p class="adv-empty">${trophies.length ? '這裡的成就全部完成了 🎉' : '沒有符合的成就'}</p>`;

  [mount, wall].flatMap((el) => [...el.querySelectorAll<HTMLElement>('[data-ach-action]')]).forEach((btn) => {
    const a = shown.find((x) => x.id === parseInt(btn.dataset.achId || '0'));
    if (!a) return;
    const run = { unlock: handlers.onUnlock, undo: handlers.onUndo, note: handlers.onNote, edit: handlers.onEdit, delete: handlers.onDelete }[
      btn.dataset.achAction as 'unlock' | 'undo' | 'note' | 'edit' | 'delete'
    ];
    btn.addEventListener('click', () => run?.(a));
  });

  document.querySelectorAll('.adv-section-count[data-section="achievements"]').forEach((el) => {
    el.textContent = `${everything.filter(isUnlocked).length}`;
  });
}

/** 這趟記在公帳的支出（trip_slug 連到這趟） */
export interface TripSpend {
  total: number;
  count: number;
  /** 今天記的，旅途中看「今天花了多少」 */
  today: number;
}

const twd = (n: number) => `$${Math.round(n).toLocaleString('zh-TW')}`;

function tripCardHTML(trip: Trip, placeCount: number, spend: TripSpend | null): string {
  const slug = esc(trip.slug);
  return `
    <div class="adv-card adv-trip-card">
      <span class="adv-trip-emoji" aria-hidden="true">${esc(trip.emoji) || '✈️'}</span>
      <div class="adv-trip-body">
        <div class="adv-guide-title">${esc(trip.title)}</div>
        ${trip.date_text ? `<div class="adv-trip-date">${esc(trip.date_text)}</div>` : ''}
        ${trip.summary ? `<div class="adv-guide-summary">${esc(trip.summary)}</div>` : ''}
        ${trip.tags.length || trip.proposed_by ? `<div class="adv-guide-meta">${trip.tags.map((t) => `<span class="adv-guide-tag">#${esc(t)}</span>`).join('')}${trip.proposed_by ? `<span class="adv-guide-tag">🙋 ${esc(trip.proposed_by)} 提案</span>` : ''}</div>` : ''}
        ${spend ? `<div class="adv-trip-spend">💰 這趟花了 <b>${twd(spend.total)}</b>（${spend.count} 筆）${spend.today ? `<span class="adv-trip-spend__today">・今天 <b>${twd(spend.today)}</b></span>` : ''}</div>` : ''}
        <div class="adv-card-actions">
          ${trip.has_html
            ? `<a class="adv-card-btn adv-card-btn--primary" href="/adventure-map/${encodeURIComponent(trip.slug)}/">📖 完整行程</a>`
            : `<span class="adv-trip-pending">📝 介紹頁還沒寫</span>`}
          ${placeCount ? `<button type="button" class="adv-card-btn" data-trip-action="map" data-trip-slug="${slug}">🗺️ 行程地圖</button>` : ''}
          <button type="button" class="adv-card-btn" data-trip-action="spend" data-trip-slug="${slug}">💰 記一筆</button>
          <button type="button" class="adv-card-btn adv-card-btn--ghost" data-trip-action="edit" data-trip-slug="${slug}">✏️ 修改</button>
          ${trip.has_html ? '' : `<button type="button" class="adv-card-btn adv-card-btn--ghost" data-trip-action="delete" data-trip-slug="${slug}">🗑️ 刪除</button>`}
        </div>
      </div>
    </div>
  `;
}

export interface TripHandlers {
  onOpenMap: (trip: Trip) => void;
  /** 記一筆公帳，預設連到這趟 */
  onSpend: (trip: Trip) => void;
  onEdit: (trip: Trip) => void;
  /** 只有還沒寫介紹頁的旅行有刪除按鈕 */
  onDelete: (trip: Trip) => void;
}

/** 旅行分頁：每趟旅行一張卡片，可開完整介紹頁，或開該地區存過的地點地圖 */
export function renderTrips(
  all: Trip[],
  searched: Trip[],
  placeCount: (trip: Trip) => number,
  spendOf: (trip: Trip) => TripSpend | null,
  handlers: TripHandlers
) {
  const mount = document.getElementById('adv-section-trips');
  if (!mount) return;

  mount.innerHTML = searched.length
    ? searched.map((t) => tripCardHTML(t, placeCount(t), spendOf(t))).join('')
    : `<p class="adv-empty">${all.length ? '沒有符合的旅行' : '還沒有旅行，按「＋ 新增旅行」開始'}</p>`;
  mount.querySelectorAll<HTMLElement>('[data-trip-action]').forEach((btn) => {
    const trip = searched.find((t) => t.slug === btn.dataset.tripSlug);
    if (!trip) return;
    const run = { map: handlers.onOpenMap, spend: handlers.onSpend, edit: handlers.onEdit, delete: handlers.onDelete }[
      btn.dataset.tripAction as 'map' | 'spend' | 'edit' | 'delete'
    ];
    btn.addEventListener('click', () => run?.(trip));
  });

  document.querySelectorAll('.adv-section-count[data-section="trips"]').forEach((el) => {
    el.textContent = `${all.length}`;
  });
}

/** 新增／修改旅行卡片；地圖範圍用縣市（area 開頭），選項取自已存地點的縣市 */
export function openTripModal(allPlaces: PlaceEntry[], existing?: Trip): Promise<TripInput | null> {
  return new Promise((resolve) => {
    const counties = [...new Set(allPlaces.map((p) => p.area?.slice(0, 3)).filter((c): c is string => !!c))].sort();

    const { root, close } = openModal(`
      <h3>${existing ? '修改旅行' : '新增旅行'}</h3>
      <label>名稱</label>
      <input type="text" id="adv-tf-title" value="${esc(existing?.title)}" placeholder="例如：花蓮三日" />
      <label>日期</label>
      <input type="text" id="adv-tf-date" value="${esc(existing?.date_text)}" placeholder="例如：12/20–12/22，或「明年春天」" />
      <label>圖示（emoji，可留空）</label>
      <input type="text" id="adv-tf-emoji" value="${esc(existing?.emoji)}" placeholder="🏔️" />
      <label>一句話介紹</label>
      <textarea id="adv-tf-summary">${esc(existing?.summary)}</textarea>
      <label>標籤（用空白或逗號分開）</label>
      <input type="text" id="adv-tf-tags" value="${esc(existing?.tags.join(' '))}" placeholder="例如：海景 溫泉" />
      <label>地圖範圍（縣市，可留空）</label>
      <input type="text" id="adv-tf-area" list="adv-tf-areas" value="${esc(existing?.area_prefix)}" placeholder="例如：花蓮縣" />
      <datalist id="adv-tf-areas">${counties.map((c) => `<option value="${esc(c)}"></option>`).join('')}</datalist>
      <p class="adv-modal-hint">填了縣市，卡片就有「🗺️ 行程地圖」，顯示那裡存過的地點。完整介紹頁之後再補。</p>
      <div class="adv-modal-error" id="adv-tf-error" style="display:none;"></div>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-tf-cancel">取消</button>
        <button class="adv-modal-btn adv-modal-btn--primary" id="adv-tf-submit">${existing ? '儲存修改' : '新增'}</button>
      </div>
    `);

    root.querySelector('#adv-tf-cancel')?.addEventListener('click', () => {
      close();
      resolve(null);
    });
    root.addEventListener('click', (e) => e.target === root && resolve(null));
    root.querySelector('#adv-tf-submit')?.addEventListener('click', () => {
      const value = (id: string) => (root.querySelector(id) as HTMLInputElement).value.trim();
      const title = value('#adv-tf-title');
      if (!title) {
        const errorEl = root.querySelector('#adv-tf-error') as HTMLElement;
        errorEl.style.display = 'block';
        errorEl.textContent = '名稱不能空白';
        return;
      }
      close();
      resolve({
        title,
        date_text: value('#adv-tf-date'),
        emoji: value('#adv-tf-emoji'),
        summary: value('#adv-tf-summary'),
        tags: value('#adv-tf-tags').split(/[\s,，、#]+/).filter(Boolean),
        area_prefix: value('#adv-tf-area').replace(/臺/g, '台'),
      });
    });
  });
}

/** 「最近行程」快速預覽：不用滑過三欄看板，一鍵看下一次要去哪 */
export function openNextTripModal(allPlaces: PlaceEntry[]): void {
  const confirmed = allPlaces.filter(p => p.status === 'confirmed');

  const { root, close } = openModal(`<div id="adv-next-trip-body"></div>`);
  const body = root.querySelector('#adv-next-trip-body') as HTMLElement;

  if (!confirmed.length) {
    body.innerHTML = `
      <h3>📅 最近行程</h3>
      <p style="font-size:0.9rem;color:var(--adv-muted);margin:0 0 4px;">還沒有定案的行程，去「提案中」按 ✅ 定案吧！</p>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--primary" id="adv-next-trip-close">好</button>
      </div>
    `;
    body.querySelector('#adv-next-trip-close')?.addEventListener('click', close);
    return;
  }

  const sorted = [...confirmed].sort((a, b) =>
    (a.visit_date || '9999-99-99').localeCompare(b.visit_date || '9999-99-99')
  );
  const [next, ...rest] = sorted;
  const config = CATEGORY_CONFIG[next.category];

  body.innerHTML = `
    <h3>📅 最近行程</h3>
    <div class="adv-next-trip-hero">
      <div class="adv-card-tag" style="--cat-color:${config?.color || '#999'}">${esc(config?.label || next.category)}</div>
      <div class="adv-next-trip-name">${esc(next.name)}</div>
      <div class="adv-next-trip-date">${next.visit_date ? dayLabel(next.visit_date) : '📌 還沒排日期'}</div>
      ${metaLine(next) ? `<div class="adv-card-meta">${esc(metaLine(next))}</div>` : ''}
      ${next.note ? `<p class="adv-card-note">${noteHTML(next.note)}</p>` : ''}
      <a class="adv-card-btn adv-card-btn--primary" href="https://www.google.com/maps?q=${navQuery(next)}" target="_blank" rel="noopener" style="display:inline-block;margin-top:8px;">🗺️ 導航</a>
    </div>
    ${rest.length ? `
      <p style="font-size:0.8rem;color:var(--adv-muted);margin:14px 0 6px;">之後還有 ${rest.length} 個定案行程</p>
      <div class="adv-next-trip-list">
        ${rest.map(p => `<div class="adv-next-trip-row">${p.visit_date ? dayLabel(p.visit_date) : '📌 未排日期'} · ${esc(p.name)}</div>`).join('')}
      </div>
    ` : ''}
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-next-trip-close">關閉</button>
    </div>
  `;
  body.querySelector('#adv-next-trip-close')?.addEventListener('click', close);
}

// ───────────────────────── Modals ─────────────────────────

/** 點背景會直接關掉視窗。用 Promise 等結果的視窗，要自己監聽 e.target === root 並 resolve，不然呼叫端會一直等 */
export function openModal(innerHTML: string): { root: HTMLElement; close: () => void } {
  const root = document.createElement('div');
  root.className = 'adv-modal-backdrop';
  root.innerHTML = `<div class="adv-modal">${innerHTML}</div>`;
  document.body.appendChild(root);

  const modalEl = root.querySelector('.adv-modal') as HTMLElement;
  const vv = window.visualViewport;

  // 手機鍵盤彈出時視窗變矮，縮小 modal 高度避免內容被鍵盤蓋住；
  // 平常（鍵盤沒開）就把 inline maxHeight 清掉，讓手機版全螢幕的 CSS 自己決定高度
  const onViewportResize = () => {
    if (!vv) return;
    const keyboardOpen = vv.height < window.innerHeight * 0.85;
    modalEl.style.maxHeight = keyboardOpen ? `${Math.round(vv.height * 0.95)}px` : '';
  };
  vv?.addEventListener('resize', onViewportResize);
  onViewportResize();

  // 聚焦的輸入框自動滾到可視範圍中間，避免被鍵盤擋住
  const onFocusIn = (e: FocusEvent) => {
    const target = e.target as HTMLElement;
    if (target.matches('input, textarea, select')) {
      window.setTimeout(() => target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 250);
    }
  };
  root.addEventListener('focusin', onFocusIn);

  const close = () => {
    vv?.removeEventListener('resize', onViewportResize);
    root.remove();
  };
  root.addEventListener('click', (e) => {
    if (e.target === root) close();
  });

  return { root, close };
}

export function openIdentityModal(): Promise<Identity | null> {
  return new Promise((resolve) => {
    const buttonsHTML = IDENTITIES.map(name => `
      <button class="adv-modal-btn adv-modal-btn--primary" data-name="${name}" style="flex:1;">${name}</button>
    `).join('');

    const { root, close } = openModal(`
      <h3>你是誰？</h3>
      <p style="font-size:0.85rem;color:var(--adv-muted);margin:0 0 4px;">選一下，「我也想去」才知道要標記誰</p>
      <div class="adv-modal-actions">${buttonsHTML}</div>
    `);

    root.querySelectorAll('[data-name]').forEach(btn => {
      btn.addEventListener('click', () => {
        const name = (btn as HTMLElement).dataset.name as Identity;
        close();
        resolve(name);
      });
    });
    root.addEventListener('click', (e) => e.target === root && resolve(null));
  });
}

export function openConfirmModal(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    const { root, close } = openModal(`
      <h3>確定嗎？</h3>
      <p style="font-size:0.9rem;color:var(--adv-ink);margin:0 0 4px;">${esc(message)}</p>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-confirm-cancel">取消</button>
        <button class="adv-modal-btn adv-modal-btn--primary" id="adv-confirm-ok" style="background:var(--adv-danger);color:#fff;">確定刪除</button>
      </div>
    `);

    root.querySelector('#adv-confirm-cancel')?.addEventListener('click', () => {
      close();
      resolve(false);
    });
    root.querySelector('#adv-confirm-ok')?.addEventListener('click', () => {
      close();
      resolve(true);
    });
    root.addEventListener('click', (e) => e.target === root && resolve(false));
  });
}

export interface CategoryManagerHandlers {
  add: (label: string, color: string) => Promise<boolean>;
  updateColor: (key: string, color: string) => Promise<boolean>;
  /** 回傳 null 代表刪除成功，否則回傳要顯示的錯誤訊息 */
  remove: (key: string) => Promise<string | null>;
}

export function openCategoryManagerModal(
  categoryConfig: Record<string, CategoryConfig>,
  builtinKeys: Set<string>,
  handlers: CategoryManagerHandlers,
  onChanged: () => void
): void {
  const { root, close } = openModal(`
    <h3>管理分類</h3>
    <div id="adv-cat-list" class="adv-cat-list"></div>
    <label>新增分類名稱</label>
    <input type="text" id="adv-cat-new-label" placeholder="例如：野餐" />
    <label>顏色</label>
    <input type="color" id="adv-cat-new-color" class="adv-cat-color" value="#8C6A55" />
    <div class="adv-modal-error" id="adv-cat-error" style="display:none;"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-cat-close">關閉</button>
      <button class="adv-modal-btn adv-modal-btn--primary" id="adv-cat-add">新增分類</button>
    </div>
  `);

  const errorEl = root.querySelector('#adv-cat-error') as HTMLElement;
  const showError = (msg: string) => {
    errorEl.style.display = 'block';
    errorEl.textContent = msg;
  };
  const clearError = () => {
    errorEl.style.display = 'none';
  };

  function renderList() {
    const listEl = root.querySelector('#adv-cat-list') as HTMLElement;
    listEl.innerHTML = Object.entries(categoryConfig)
      .map(
        ([key, cfg]) => `
      <div class="adv-cat-row">
        <input type="color" class="adv-cat-color" data-key="${key}" value="${cfg.color}" />
        <span class="adv-cat-label">${esc(cfg.label)}</span>
        ${builtinKeys.has(key) ? '' : `<button class="adv-cat-del" data-key="${key}">刪除</button>`}
      </div>
    `
      )
      .join('');

    listEl.querySelectorAll('.adv-cat-color').forEach((input) => {
      input.addEventListener('change', async () => {
        const key = (input as HTMLElement).dataset.key as string;
        const color = (input as HTMLInputElement).value;
        clearError();
        const ok = await handlers.updateColor(key, color);
        if (!ok) {
          showError('更新失敗，請確認密碼');
          return;
        }
        categoryConfig[key].color = color;
        categoryConfig[key].fade = colorToFade(color);
        onChanged();
      });
    });

    listEl.querySelectorAll('.adv-cat-del').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const key = (btn as HTMLElement).dataset.key as string;
        const confirmed = await openConfirmModal(`要刪除「${categoryConfig[key]?.label}」這個分類嗎？`);
        if (!confirmed) return;
        clearError();
        const errorMsg = await handlers.remove(key);
        if (errorMsg) {
          showError(errorMsg);
          return;
        }
        delete categoryConfig[key];
        renderList();
        onChanged();
      });
    });
  }

  renderList();

  root.querySelector('#adv-cat-close')?.addEventListener('click', () => close());

  root.querySelector('#adv-cat-add')?.addEventListener('click', async () => {
    const labelInput = root.querySelector('#adv-cat-new-label') as HTMLInputElement;
    const colorInput = root.querySelector('#adv-cat-new-color') as HTMLInputElement;
    const label = labelInput.value.trim();
    const color = colorInput.value;
    clearError();

    if (!label) {
      showError('請輸入分類名稱');
      return;
    }
    if (categoryConfig[label]) {
      showError('這個分類已經存在');
      return;
    }

    const ok = await handlers.add(label, color);
    if (!ok) {
      showError('新增失敗，請確認密碼');
      return;
    }

    categoryConfig[label] = { color, fade: colorToFade(color), label, placeholder: '/images/placeholders/quest.webp' };
    labelInput.value = '';
    renderList();
    onChanged();
  });
}

export function openPassphraseModal(errorMsg?: string): Promise<string | null> {
  return new Promise((resolve) => {
    const { root, close } = openModal(`
      <h3>輸入共用密碼</h3>
      <p style="font-size:0.85rem;color:var(--adv-muted);margin:0 0 4px;">只有你們兩人知道的那組密碼</p>
      <label>密碼</label>
      <input type="password" id="adv-pw-input" autocomplete="off" />
      ${errorMsg ? `<div class="adv-modal-error">${errorMsg}</div>` : ''}
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-pw-cancel">取消</button>
        <button class="adv-modal-btn adv-modal-btn--primary" id="adv-pw-submit">確認</button>
      </div>
    `);

    const input = root.querySelector('#adv-pw-input') as HTMLInputElement;
    input?.focus();

    root.querySelector('#adv-pw-cancel')?.addEventListener('click', () => {
      close();
      resolve(null);
    });
    root.addEventListener('click', (e) => e.target === root && resolve(null));
    root.querySelector('#adv-pw-submit')?.addEventListener('click', () => {
      const val = input?.value || '';
      close();
      resolve(val || null);
    });
    input?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') (root.querySelector('#adv-pw-submit') as HTMLElement)?.click();
    });
  });
}

export interface ProposeFormResult {
  name: string;
  category: string;
  address: string;
  note: string;
  proposedBy: string;
  /** 只有編輯模式會帶；新增時由資料庫 trigger 依座標與分類給預設值 */
  region?: Region;
  isIndoor?: boolean;
}

export function openProposeModal(
  defaults: Partial<{
    name: string; category: string; address: string; note: string; proposedBy: string;
    region: Region | null; isIndoor: boolean | null;
  }>,
  mode: 'create' | 'edit' = 'create'
): Promise<ProposeFormResult | null> {
  return new Promise((resolve) => {
    const categoryOptions = Object.entries(CATEGORY_CONFIG)
      .map(([key, cfg]) => `<option value="${key}" ${defaults.category === key ? 'selected' : ''}>${esc(cfg.label)}</option>`)
      .join('');
    const regionOptions = [
      defaults.region ? '' : '<option value="" selected>未設定</option>',
      ...(Object.entries(REGION_LABEL) as [Region, string][]).map(
        ([key, label]) => `<option value="${key}" ${defaults.region === key ? 'selected' : ''}>${label}</option>`
      ),
    ].join('');
    const attrFields = mode === 'edit' ? `
      <label>地區</label>
      <select id="adv-pf-region">${regionOptions}</select>
      <label style="display:flex;align-items:center;gap:8px;">
        <input type="checkbox" id="adv-pf-indoor" style="width:auto;" ${defaults.isIndoor ? 'checked' : ''} />
        ☔ 雨天可去（室內）
      </label>` : '';

    const { root, close } = openModal(`
      <h3>${mode === 'edit' ? '修改地點' : '新增約會提案'}</h3>
      <label>地點名稱</label>
      <input type="text" id="adv-pf-name" value="${esc(defaults.name)}" />
      <label>分類</label>
      <select id="adv-pf-category">${categoryOptions}</select>${attrFields}
      <label>地址 / 捷運站</label>
      <input type="text" id="adv-pf-address" value="${esc(defaults.address)}" placeholder="方便導航跟約時間" />
      <label>備註（為什麼想去 / 想約什麼時候）</label>
      <textarea id="adv-pf-note">${esc(defaults.note)}</textarea>
      <label>提案人</label>
      <input type="text" id="adv-pf-who" placeholder="你的名字" value="${esc(defaults.proposedBy)}" />
      <div class="adv-modal-error" id="adv-pf-error" style="display:none;"></div>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-pf-cancel">取消</button>
        <button class="adv-modal-btn adv-modal-btn--primary" id="adv-pf-submit">${mode === 'edit' ? '儲存修改' : '送出提案'}</button>
      </div>
    `);

    root.querySelector('#adv-pf-cancel')?.addEventListener('click', () => {
      close();
      resolve(null);
    });
    root.addEventListener('click', (e) => e.target === root && resolve(null));

    root.querySelector('#adv-pf-submit')?.addEventListener('click', () => {
      const name = (root.querySelector('#adv-pf-name') as HTMLInputElement)?.value.trim();
      const category = (root.querySelector('#adv-pf-category') as HTMLSelectElement)?.value;
      const address = (root.querySelector('#adv-pf-address') as HTMLInputElement)?.value.trim();
      const note = (root.querySelector('#adv-pf-note') as HTMLTextAreaElement)?.value.trim();
      const proposedBy = (root.querySelector('#adv-pf-who') as HTMLInputElement)?.value.trim();
      const errorEl = root.querySelector('#adv-pf-error') as HTMLElement;

      if (!name) {
        errorEl.style.display = 'block';
        errorEl.textContent = '地點名稱不能空白';
        return;
      }

      const regionEl = root.querySelector('#adv-pf-region') as HTMLSelectElement | null;
      const indoorEl = root.querySelector('#adv-pf-indoor') as HTMLInputElement | null;

      close();
      resolve({
        name, category, address, note, proposedBy,
        region: (regionEl?.value || undefined) as Region | undefined,
        isIndoor: indoorEl ? indoorEl.checked : undefined,
      });
    });
  });
}

export function openMarkDoneModal(title = '標記已去過', date?: string): Promise<{ visitDate: string; note: string } | null> {
  return new Promise((resolve) => {
    // 照片打卡會帶照片的拍攝日
    const today = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : new Date().toISOString().slice(0, 10);
    const { root, close } = openModal(`
      <h3>${esc(title)}</h3>
      <label>去的日期</label>
      <input type="date" id="adv-done-date" value="${today}" />
      <label>當天筆記</label>
      <textarea id="adv-done-note" placeholder="留下這次約會的回憶"></textarea>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-done-cancel">取消</button>
        <button class="adv-modal-btn adv-modal-btn--primary" id="adv-done-submit">儲存</button>
      </div>
    `);

    root.querySelector('#adv-done-cancel')?.addEventListener('click', () => {
      close();
      resolve(null);
    });
    root.addEventListener('click', (e) => e.target === root && resolve(null));
    root.querySelector('#adv-done-submit')?.addEventListener('click', () => {
      const visitDate = (root.querySelector('#adv-done-date') as HTMLInputElement)?.value;
      const note = (root.querySelector('#adv-done-note') as HTMLTextAreaElement)?.value.trim();
      close();
      resolve({ visitDate, note });
    });
  });
}

/** 寫／改自己對某個成就的心得；回傳 null＝取消，空字串＝刪掉自己那份 */
export function openAchievementNoteModal(title: string, who: string, current: string): Promise<string | null> {
  return new Promise((resolve) => {
    const { root, close } = openModal(`
      <h3>📝 ${esc(who)}的心得</h3>
      <p class="adv-modal-hint">${esc(title)}</p>
      <textarea id="adv-ach-note" placeholder="這次最喜歡的是…">${esc(current)}</textarea>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-ach-note-cancel">取消</button>
        <button class="adv-modal-btn adv-modal-btn--primary" id="adv-ach-note-submit">儲存</button>
      </div>
    `);
    root.querySelector('#adv-ach-note-cancel')?.addEventListener('click', () => {
      close();
      resolve(null);
    });
    root.addEventListener('click', (e) => e.target === root && resolve(null));
    root.querySelector('#adv-ach-note-submit')?.addEventListener('click', () => {
      const note = (root.querySelector('#adv-ach-note') as HTMLTextAreaElement)?.value.trim() ?? '';
      close();
      resolve(note);
    });
  });
}

/** 新增／修改成就；連結地點用名稱搜尋挑選，去過任一個就自動解鎖 */
export function openAchievementModal(
  allPlaces: PlaceEntry[],
  existing?: Achievement,
  defaultCategory: AchievementCategory = 'nature'
): Promise<AchievementInput | null> {
  return new Promise((resolve) => {
    const placeById = new Map(allPlaces.map((p) => [p.id, p]));
    const picked = (existing?.place_ids || []).filter((id) => placeById.has(id));
    const category = existing?.category || defaultCategory;
    const difficulty = existing?.difficulty || 2;

    // 分類依冊子分組，改到另一本冊子的分類就等於搬過去
    const entries = Object.entries(ACHIEVEMENT_CATEGORY) as [AchievementCategory, AchievementCategoryConfig][];
    const categoryOptions = (Object.entries(ACHIEVEMENT_BOOKS) as [AchievementBook, (typeof ACHIEVEMENT_BOOKS)[AchievementBook]][])
      .map(([bookKey, bookCfg]) => `<optgroup label="${bookCfg.emoji} ${bookCfg.label}">${entries
        .filter(([, cfg]) => cfg.book === bookKey)
        .map(([key, cfg]) => `<option value="${key}" ${category === key ? 'selected' : ''}>${cfg.emoji} ${cfg.label}</option>`)
        .join('')}</optgroup>`)
      .join('');
    const difficultyOptions = [1, 2, 3, 4, 5]
      .map((n) => `<option value="${n}" ${difficulty === n ? 'selected' : ''}>${'★'.repeat(n)}${'☆'.repeat(5 - n)}</option>`)
      .join('');

    const { root, close } = openModal(`
      <h3>${existing ? '修改成就' : '新增成就'}</h3>
      <label>成就名稱</label>
      <input type="text" id="adv-af-title" value="${esc(existing?.title)}" placeholder="例如：在合歡山看銀河" />
      <label>分類</label>
      <select id="adv-af-category">${categoryOptions}</select>
      <label>圖示（emoji，可留空）</label>
      <input type="text" id="adv-af-emoji" value="${esc(existing?.emoji)}" placeholder="🌌" />
      <label>難度</label>
      <select id="adv-af-difficulty">${difficultyOptions}</select>
      <label>何時去（可留空）</label>
      <input type="text" id="adv-af-when" value="${esc(existing?.when_text)}" placeholder="例如：4–9 月新月前後" />
      <label>說明</label>
      <textarea id="adv-af-desc">${esc(existing?.description)}</textarea>
      <label>連結地點（可留空；去過任一個就自動解鎖）</label>
      <div class="adv-ach-picked" id="adv-af-picked"></div>
      <input type="text" id="adv-af-search" placeholder="搜尋地點名稱" autocomplete="off" />
      <div class="adv-ach-results" id="adv-af-results"></div>
      <div class="adv-modal-error" id="adv-af-error" style="display:none;"></div>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-af-cancel">取消</button>
        <button class="adv-modal-btn adv-modal-btn--primary" id="adv-af-submit">${existing ? '儲存修改' : '新增'}</button>
      </div>
    `);

    const pickedEl = root.querySelector('#adv-af-picked') as HTMLElement;
    const resultsEl = root.querySelector('#adv-af-results') as HTMLElement;
    const searchEl = root.querySelector('#adv-af-search') as HTMLInputElement;

    const renderPicked = () => {
      pickedEl.innerHTML = picked
        .map((id) => `<button type="button" class="adv-ach-place" data-unpick="${id}">${esc(placeById.get(id)?.name)} ✕</button>`)
        .join('');
    };
    const renderResults = () => {
      const q = searchEl.value.trim().toLowerCase();
      const hits = q
        ? allPlaces.filter((p) => !picked.includes(p.id) && p.name.toLowerCase().includes(q)).slice(0, 8)
        : [];
      resultsEl.innerHTML = hits
        .map((p) => `<button type="button" class="adv-ach-place" data-pick="${p.id}">＋ ${esc(p.name)}${p.area ? ` <small>${esc(p.area)}</small>` : ''}</button>`)
        .join('');
    };

    pickedEl.addEventListener('click', (e) => {
      const id = Number((e.target as HTMLElement).closest<HTMLElement>('[data-unpick]')?.dataset.unpick);
      if (!id) return;
      picked.splice(picked.indexOf(id), 1);
      renderPicked();
      renderResults();
    });
    resultsEl.addEventListener('click', (e) => {
      const id = Number((e.target as HTMLElement).closest<HTMLElement>('[data-pick]')?.dataset.pick);
      if (!id) return;
      picked.push(id);
      searchEl.value = '';
      renderPicked();
      renderResults();
      searchEl.focus();
    });
    searchEl.addEventListener('input', renderResults);
    renderPicked();

    root.querySelector('#adv-af-cancel')?.addEventListener('click', () => {
      close();
      resolve(null);
    });
    root.addEventListener('click', (e) => e.target === root && resolve(null));
    root.querySelector('#adv-af-submit')?.addEventListener('click', () => {
      const value = (id: string) => (root.querySelector(id) as HTMLInputElement).value.trim();
      const title = value('#adv-af-title');
      if (!title) {
        const errorEl = root.querySelector('#adv-af-error') as HTMLElement;
        errorEl.style.display = 'block';
        errorEl.textContent = '成就名稱不能空白';
        return;
      }
      close();
      resolve({
        title,
        category: value('#adv-af-category') as AchievementCategory,
        emoji: value('#adv-af-emoji'),
        difficulty: Number(value('#adv-af-difficulty')),
        when_text: value('#adv-af-when'),
        description: value('#adv-af-desc'),
        place_ids: picked,
      });
    });
  });
}

/** 提案／修改懶人包；每一站可連結一個地點（用名稱搜尋），沒連結就是「約在捷運站」這類步驟 */
export function openGuideModal(
  allPlaces: PlaceEntry[],
  guides: Guide[],
  existing?: Guide
): Promise<GuideInput | null> {
  return new Promise((resolve) => {
    const placeById = new Map(allPlaces.map((p) => [p.id, p]));
    const emptyStop = (): GuideStopInput => ({
      place_id: null, label: '', time_text: null, transit: null, tip: null, must_try: null, cost: null,
    });
    const stops: GuideStopInput[] = existing?.stops.length
      ? existing.stops.map(({ id: _id, seq: _seq, ...rest }) => ({ ...rest }))
      : [emptyStop(), emptyStop()];
    const seasons = new Set<Season>(existing?.seasons || []);
    const scenes = new Set<Scene>(existing?.scenes || []);
    const occasions = new Set<string>(existing?.occasions || []);
    let duration: GuideDuration | null = existing?.duration || null;

    const regions = Array.from(new Set(guides.map((g) => g.region).filter((r): r is string => !!r)));
    const toggles = (group: string, labels: Record<string, string>, active: (v: string) => boolean) =>
      Object.entries(labels)
        .map(([v, l]) => `<button type="button" class="adv-guide-season ${active(v) ? 'is-active' : ''}" data-gf-group="${group}" data-gf-value="${v}" aria-pressed="${active(v)}">${l}</button>`)
        .join('');

    const { root, close } = openModal(`
      <h3>${existing ? '修改懶人包' : '提案懶人包'}</h3>
      <label>標題</label>
      <input type="text" id="adv-gf-title" value="${esc(existing?.title)}" placeholder="例如：淡水夕陽散步一日" />
      <label>一句話介紹</label>
      <textarea id="adv-gf-summary" rows="2">${esc(existing?.summary)}</textarea>
      <label>地區</label>
      <input type="text" id="adv-gf-region" value="${esc(existing?.region)}" placeholder="例如：台北" list="adv-gf-regions" />
      <datalist id="adv-gf-regions">${regions.map((r) => `<option value="${esc(r)}"></option>`).join('')}</datalist>
      <label>天數（必選）</label>
      <div class="adv-gf-toggles">${toggles('duration', DURATION_LABEL, (v) => duration === v)}</div>
      <label>場景（可複選，都不算就不選）</label>
      <div class="adv-gf-toggles">${toggles('scene', SCENE_LABEL, (v) => scenes.has(v as Scene))}</div>
      <label>季節（季節性明顯才選，不選＝全年皆宜）</label>
      <div class="adv-gf-toggles">${toggles('season', SEASON_LABEL, (v) => seasons.has(v as Season))}</div>
      ${occasionKindList.length ? `<label>節慶（這條路線的重點就是這個節慶才選，選了就只在節慶前後推薦）</label>
      <div class="adv-gf-toggles">${toggles('occasion', Object.fromEntries(occasionKindList.map((o) => [o.key, `${o.emoji} ${esc(o.label)}`])), (v) => occasions.has(v))}</div>` : ''}
      <label>行程</label>
      <div id="adv-gf-stops"></div>
      <button type="button" class="adv-card-btn adv-gf-add" id="adv-gf-add">＋ 加一站</button>
      <label>來源（可留空）</label>
      <input type="text" id="adv-gf-source" value="${esc(existing?.source)}" placeholder="例如：Threads @某某" />
      <input type="url" id="adv-gf-source-url" value="${esc(existing?.source_url)}" placeholder="原文網址" />
      <div class="adv-modal-error" id="adv-gf-error" style="display:none;"></div>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-gf-cancel">取消</button>
        <button class="adv-modal-btn adv-modal-btn--primary" id="adv-gf-submit">${existing ? '儲存修改' : '送出提案'}</button>
      </div>
    `);

    const stopsEl = root.querySelector('#adv-gf-stops') as HTMLElement;
    const TEXT_FIELDS = ['label', 'time_text', 'transit', 'must_try', 'cost', 'tip'] as const;

    /** 重畫前先把輸入框的值收回 stops，避免加站／排序時打到一半的字消失 */
    const collect = () => {
      stopsEl.querySelectorAll<HTMLElement>('[data-stop]').forEach((el) => {
        const stop = stops[Number(el.dataset.stop)];
        TEXT_FIELDS.forEach((f) => {
          const v = (el.querySelector(`[data-field="${f}"]`) as HTMLInputElement).value.trim();
          if (f === 'label') stop.label = v;
          else stop[f] = v || null;
        });
      });
    };

    const renderStops = () => {
      stopsEl.innerHTML = stops.map((s, i) => {
        const place = s.place_id != null ? placeById.get(s.place_id) : undefined;
        const hasMore = !!(s.must_try || s.cost || s.tip);
        return `
          <div class="adv-gf-stop" data-stop="${i}">
            <div class="adv-gf-stop-head">
              <span class="adv-guide-stop-num">${i + 1}</span>
              <input type="text" data-field="label" value="${esc(s.label)}" placeholder="這站做什麼／去哪" />
              <button type="button" class="adv-gf-icon" data-stop-act="up" ${i === 0 ? 'disabled' : ''} title="往上移">↑</button>
              <button type="button" class="adv-gf-icon" data-stop-act="down" ${i === stops.length - 1 ? 'disabled' : ''} title="往下移">↓</button>
              <button type="button" class="adv-gf-icon" data-stop-act="remove" title="刪掉這站">✕</button>
            </div>
            ${place
              ? `<div class="adv-ach-picked"><button type="button" class="adv-ach-place" data-stop-act="unlink">📍 ${esc(place.name)} ✕</button></div>`
              : `<input type="text" class="adv-gf-search" placeholder="連結清單裡的地點（搜尋名稱，可不填）" autocomplete="off" />
                 <div class="adv-ach-results"></div>`}
            <div class="adv-gf-row">
              <input type="text" data-field="time_text" value="${esc(s.time_text)}" placeholder="時間，例如 10:00–12:00" />
              <input type="text" data-field="transit" value="${esc(s.transit)}" placeholder="怎麼到這站，例如 🚇 捷運 10 分" />
            </div>
            <details class="adv-gf-more" ${hasMore ? 'open' : ''}>
              <summary>必點、花費、小提醒</summary>
              <input type="text" data-field="must_try" value="${esc(s.must_try)}" placeholder="必點／必做" />
              <input type="text" data-field="cost" value="${esc(s.cost)}" placeholder="大約花費，例如 門票 200 元" />
              <input type="text" data-field="tip" value="${esc(s.tip)}" placeholder="小提醒" />
            </details>
          </div>`;
      }).join('');
    };

    stopsEl.addEventListener('input', (e) => {
      const input = e.target as HTMLInputElement;
      if (!input.classList.contains('adv-gf-search')) return;
      const q = input.value.trim().toLowerCase();
      const hits = q ? allPlaces.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 8) : [];
      (input.nextElementSibling as HTMLElement).innerHTML = hits
        .map((p) => `<button type="button" class="adv-ach-place" data-pick="${p.id}">＋ ${esc(p.name)}${p.area ? ` <small>${esc(p.area)}</small>` : ''}</button>`)
        .join('');
    });

    stopsEl.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const stopEl = target.closest<HTMLElement>('[data-stop]');
      if (!stopEl) return;
      const i = Number(stopEl.dataset.stop);
      const pick = target.closest<HTMLElement>('[data-pick]');
      const act = target.closest<HTMLElement>('[data-stop-act]')?.dataset.stopAct;
      if (!pick && !act) return;

      collect();
      if (pick) {
        const place = placeById.get(Number(pick.dataset.pick));
        stops[i].place_id = place?.id ?? null;
        if (!stops[i].label && place) stops[i].label = place.name;
      } else if (act === 'unlink') {
        stops[i].place_id = null;
      } else if (act === 'remove') {
        stops.splice(i, 1);
        if (!stops.length) stops.push(emptyStop());
      } else if (act === 'up' || act === 'down') {
        const j = act === 'up' ? i - 1 : i + 1;
        [stops[i], stops[j]] = [stops[j], stops[i]];
      }
      renderStops();
    });

    root.querySelector('#adv-gf-add')?.addEventListener('click', () => {
      collect();
      stops.push(emptyStop());
      renderStops();
      (stopsEl.querySelector('[data-stop]:last-child [data-field="label"]') as HTMLInputElement | null)?.focus();
    });

    root.querySelectorAll<HTMLElement>('[data-gf-group]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const value = btn.dataset.gfValue as string;
        const group = btn.dataset.gfGroup;
        if (group === 'duration') {
          duration = value as GuideDuration;
          root.querySelectorAll<HTMLElement>('[data-gf-group="duration"]').forEach((b) => {
            b.classList.toggle('is-active', b === btn);
            b.setAttribute('aria-pressed', `${b === btn}`);
          });
          return;
        }
        const set = (group === 'scene' ? scenes : group === 'occasion' ? occasions : seasons) as Set<string>;
        if (set.has(value)) set.delete(value);
        else set.add(value);
        btn.classList.toggle('is-active', set.has(value));
        btn.setAttribute('aria-pressed', `${set.has(value)}`);
      });
    });

    renderStops();

    root.querySelector('#adv-gf-cancel')?.addEventListener('click', () => {
      close();
      resolve(null);
    });
    root.addEventListener('click', (e) => e.target === root && resolve(null));
    root.querySelector('#adv-gf-submit')?.addEventListener('click', () => {
      collect();
      const value = (id: string) => (root.querySelector(id) as HTMLInputElement).value.trim();
      const errorEl = root.querySelector('#adv-gf-error') as HTMLElement;
      const fail = (msg: string) => {
        errorEl.style.display = 'block';
        errorEl.textContent = msg;
      };

      // 只連了地點沒寫字就用地點名稱；整站空白的直接略過
      const filled = stops
        .map((s) => ({ ...s, label: s.label || (s.place_id != null ? placeById.get(s.place_id)?.name || '' : '') }))
        .filter((s) => s.label || s.time_text || s.transit || s.must_try || s.cost || s.tip);
      const title = value('#adv-gf-title');
      if (!title) return fail('標題不能空白');
      if (!duration) return fail('請選天數（半日／一日／多日），不然篩選時找不到');
      if (!filled.length) return fail('至少要有一站');
      if (filled.some((s) => !s.label)) return fail('每一站都要寫做什麼或去哪');

      close();
      resolve({
        title,
        summary: value('#adv-gf-summary'),
        region: value('#adv-gf-region'),
        source: value('#adv-gf-source'),
        source_url: value('#adv-gf-source-url'),
        seasons: [...seasons],
        scenes: [...scenes],
        duration,
        stops: filled,
        occasions: [...occasions],
      });
    });
  });
}

export function openScheduleModal(title: string, defaultDate?: string): Promise<string | null> {
  return new Promise((resolve) => {
    const { root, close } = openModal(`
      <h3>${esc(title)}</h3>
      <p style="font-size:0.85rem;color:var(--adv-muted);margin:0 0 4px;">選哪一天去，之後可以在行程卡片上再拖曳排順序</p>
      <label>日期</label>
      <input type="date" id="adv-sch-date" value="${defaultDate || ''}" />
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-sch-cancel">取消</button>
        <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-sch-skip">先不排日期</button>
        <button class="adv-modal-btn adv-modal-btn--primary" id="adv-sch-submit">儲存</button>
      </div>
    `);

    root.querySelector('#adv-sch-cancel')?.addEventListener('click', () => {
      close();
      resolve(null);
    });
    root.addEventListener('click', (e) => e.target === root && resolve(null));
    root.querySelector('#adv-sch-skip')?.addEventListener('click', () => {
      close();
      resolve('');
    });
    root.querySelector('#adv-sch-submit')?.addEventListener('click', () => {
      const date = (root.querySelector('#adv-sch-date') as HTMLInputElement)?.value || '';
      close();
      resolve(date);
    });
  });
}

function shuffle<T>(arr: T[]): T[] {
  const result = [...arr];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function pkCardHTML(place: PlaceEntry, idx: number): string {
  const config = CATEGORY_CONFIG[place.category];
  return `
    <button class="adv-pk-card" style="--cat-color:${config?.color || '#999'}" data-idx="${idx}">
      <div class="adv-card-tag" style="--cat-color:${config?.color || '#999'}">${esc(config?.label || place.category)}</div>
      <div class="adv-pk-card-name">${esc(place.name)}</div>
      ${metaLine(place) ? `<div class="adv-card-meta">${esc(metaLine(place))}</div>` : ''}
      ${place.note ? `<p class="adv-card-note">${esc(place.note)}</p>` : ''}
    </button>
  `;
}

/** 淘汰賽：兩兩比拼直到剩一個，取消回傳 null */
export function openPkModal(candidates: PlaceEntry[]): Promise<PlaceEntry | null> {
  return new Promise((resolve) => {
    let queue = shuffle(candidates);
    let round = 1;
    let cancelled = false;

    const { root, close } = openModal(`<div id="adv-pk-body"></div>`);
    root.addEventListener('click', (e) => {
      if (e.target !== root) return;
      cancelled = true;
      resolve(null);
    });

    function renderMatch(a: PlaceEntry, b: PlaceEntry, matchesLeftAfter: number) {
      const body = root.querySelector('#adv-pk-body') as HTMLElement;
      body.innerHTML = `
        <h3>🥊 PK 淘汰賽</h3>
        <p class="adv-pk-progress">第 ${round} 輪 · 選完這場還剩 ${matchesLeftAfter} 場</p>
        <div class="adv-pk-pair">
          ${pkCardHTML(a, 0)}
          <div class="adv-pk-vs">VS</div>
          ${pkCardHTML(b, 1)}
        </div>
        <div class="adv-modal-actions">
          <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-pk-cancel">取消 PK</button>
        </div>
      `;
      body.querySelector('#adv-pk-cancel')?.addEventListener('click', () => {
        cancelled = true;
        close();
        resolve(null);
      });
    }

    function pickWinner(a: PlaceEntry, b: PlaceEntry, matchesLeftAfter: number): Promise<PlaceEntry> {
      renderMatch(a, b, matchesLeftAfter);
      return new Promise((res) => {
        const body = root.querySelector('#adv-pk-body') as HTMLElement;
        body.querySelectorAll('.adv-pk-card').forEach((btn) => {
          btn.addEventListener(
            'click',
            () => {
              vibrate(10);
              const idx = parseInt((btn as HTMLElement).dataset.idx || '0');
              res(idx === 0 ? a : b);
            },
            { once: true }
          );
        });
      });
    }

    (async () => {
      while (queue.length > 1 && !cancelled) {
        const nextRound: PlaceEntry[] = [];
        let matchesLeft = Math.floor(queue.length / 2);
        while (queue.length > 1 && !cancelled) {
          const a = queue.shift() as PlaceEntry;
          const b = queue.shift() as PlaceEntry;
          matchesLeft -= 1;
          const winner = await pickWinner(a, b, matchesLeft);
          nextRound.push(winner);
        }
        if (cancelled) return;
        if (queue.length === 1) nextRound.push(queue.shift() as PlaceEntry);
        queue = nextRound;
        round += 1;
      }
      if (!cancelled) {
        close();
        resolve(queue[0] || null);
      }
    })();
  });
}

// ───────────────────────── 滑卡模式（Tinder 風） ─────────────────────────

function swipeCardHTML(place: PlaceEntry): string {
  const config = CATEGORY_CONFIG[place.category];
  return `
    <div class="adv-swipe-card" style="--cat-color:${config?.color || '#999'}">
      <div class="adv-swipe-stamp adv-swipe-stamp--like">想去</div>
      <div class="adv-swipe-stamp adv-swipe-stamp--nope">先跳過</div>
      <div class="adv-swipe-card-tag">${esc(config?.label || place.category)}</div>
      <div class="adv-swipe-card-body">
        <div class="adv-swipe-card-name">${esc(place.name)}</div>
        ${metaLine(place) ? `<div class="adv-swipe-card-meta">📍 ${esc(metaLine(place))}</div>` : ''}
        ${place.note ? `<p class="adv-swipe-card-note">${esc(place.note)}</p>` : ''}
      </div>
    </div>
  `;
}

/** 滑卡模式：把願望清單變成 Tinder 式左右滑決策，回傳「想去」的地點清單 */
export function openSwipeDeckModal(
  ideas: PlaceEntry[],
  onGo: (place: PlaceEntry) => void
): void {
  const deck = shuffle(ideas);
  let index = 0;

  const root = document.createElement('div');
  root.className = 'adv-swipe-overlay';
  root.innerHTML = `
    <div class="adv-swipe-header">
      <span id="adv-swipe-progress"></span>
      <button class="adv-swipe-close" id="adv-swipe-close">✕</button>
    </div>
    <div class="adv-swipe-stack" id="adv-swipe-stack"></div>
    <div class="adv-swipe-actions">
      <button class="adv-swipe-btn adv-swipe-btn--nope" id="adv-swipe-nope" title="先跳過">✕</button>
      <button class="adv-swipe-btn adv-swipe-btn--like" id="adv-swipe-like" title="想去">🙋</button>
    </div>
  `;
  document.body.appendChild(root);
  document.body.style.overflow = 'hidden';

  const close = () => {
    document.body.style.overflow = '';
    root.remove();
  };

  root.querySelector('#adv-swipe-close')?.addEventListener('click', close);

  const stackEl = root.querySelector('#adv-swipe-stack') as HTMLElement;
  const progressEl = root.querySelector('#adv-swipe-progress') as HTMLElement;

  function render() {
    progressEl.textContent = `${Math.min(index + 1, deck.length)} / ${deck.length}`;

    if (index >= deck.length) {
      stackEl.innerHTML = `
        <div class="adv-swipe-empty">
          <div class="adv-swipe-empty-emoji">🎉</div>
          <p>願望清單都看過一輪囉！</p>
          <button class="adv-modal-btn adv-modal-btn--primary" id="adv-swipe-restart">再滑一輪</button>
        </div>
      `;
      stackEl.querySelector('#adv-swipe-restart')?.addEventListener('click', () => {
        index = 0;
        render();
      });
      return;
    }

    const next = deck[index + 1];
    stackEl.innerHTML = [
      next ? `<div class="adv-swipe-card-wrap adv-swipe-card-wrap--behind">${swipeCardHTML(next)}</div>` : '',
      `<div class="adv-swipe-card-wrap adv-swipe-card-wrap--top" id="adv-swipe-top">${swipeCardHTML(deck[index])}</div>`,
    ].join('');

    bindDrag();
  }

  function commit(direction: 'like' | 'nope') {
    const place = deck[index];
    if (direction === 'like') onGo(place);
    index += 1;
    render();
  }

  function flyOut(direction: 'like' | 'nope') {
    const topWrap = root.querySelector('#adv-swipe-top') as HTMLElement | null;
    if (!topWrap) return;
    vibrate(direction === 'like' ? [10, 30, 10] : 10);
    const sign = direction === 'like' ? 1 : -1;
    topWrap.style.transition = 'transform 0.35s ease, opacity 0.35s ease';
    topWrap.style.transform = `translate(${sign * 600}px, -40px) rotate(${sign * 30}deg)`;
    topWrap.style.opacity = '0';
    window.setTimeout(() => commit(direction), 220);
  }

  function bindDrag() {
    const wrap = root.querySelector('#adv-swipe-top') as HTMLElement | null;
    if (!wrap) return;
    const card = wrap.querySelector('.adv-swipe-card') as HTMLElement;
    const likeStamp = wrap.querySelector('.adv-swipe-stamp--like') as HTMLElement;
    const nopeStamp = wrap.querySelector('.adv-swipe-stamp--nope') as HTMLElement;

    let dragging = false;
    let startX = 0;
    let startY = 0;
    let dx = 0;
    let dy = 0;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      startX = e.clientX - dx;
      startY = e.clientY - dy;
      card.setPointerCapture(e.pointerId);
      card.style.transition = 'none';
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      dx = e.clientX - startX;
      dy = (e.clientY - startY) * 0.3;
      const rotate = dx / 18;
      card.style.transform = `translate(${dx}px, ${dy}px) rotate(${rotate}deg)`;
      const ratio = Math.min(Math.abs(dx) / 100, 1);
      likeStamp.style.opacity = dx > 0 ? `${ratio}` : '0';
      nopeStamp.style.opacity = dx < 0 ? `${ratio}` : '0';
    };

    const onPointerUp = () => {
      if (!dragging) return;
      dragging = false;
      const threshold = 100;
      if (dx > threshold) {
        flyOut('like');
      } else if (dx < -threshold) {
        flyOut('nope');
      } else {
        card.style.transition = 'transform 0.3s ease';
        card.style.transform = 'translate(0, 0) rotate(0)';
        likeStamp.style.opacity = '0';
        nopeStamp.style.opacity = '0';
        dx = 0;
        dy = 0;
      }
    };

    card.addEventListener('pointerdown', onPointerDown);
    card.addEventListener('pointermove', onPointerMove);
    card.addEventListener('pointerup', onPointerUp);
    card.addEventListener('pointercancel', onPointerUp);
  }

  root.querySelector('#adv-swipe-nope')?.addEventListener('click', () => flyOut('nope'));
  root.querySelector('#adv-swipe-like')?.addEventListener('click', () => flyOut('like'));

  render();
}

export function showToast(message: string) {
  const el = document.createElement('div');
  el.textContent = message;
  el.style.cssText = `
    position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%);
    background: var(--adv-ink); color: var(--adv-paper); padding: 10px 20px; border-radius: 100px;
    font-size: 0.85rem; font-weight: 600; z-index: 10001; box-shadow: 0 8px 20px rgba(0,0,0,0.25);
    max-width: 90vw; text-align: center;
  `;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}
