/**
 * 🧭 手機四個群組（探索／計畫／回憶／記帳）與子畫面。群組只是 data-active-tab 之上的一層：
 * 各段 .adv-section[data-tab]、map.css 依 data-active-tab 的規則、桌面 deskbar 都照舊，群組由這張表推出來。
 */

export type TabId = 'today' | 'idea' | 'guides' | 'events' | 'proposed' | 'itinerary' | 'achievements' | 'trips' | 'ledger';
export type TabGroup = 'explore' | 'plan' | 'memories' | 'ledger';

export const TAB_GROUP: Record<TabId, TabGroup> = {
  today: 'explore',
  idea: 'explore',
  guides: 'explore',
  events: 'explore',
  proposed: 'plan',
  itinerary: 'plan',
  achievements: 'memories',
  trips: 'memories',
  ledger: 'ledger',
};

export const TAB_GROUPS: readonly TabGroup[] = ['explore', 'plan', 'memories', 'ledger'];

export const isTabId = (v: unknown): v is TabId => typeof v === 'string' && Object.prototype.hasOwnProperty.call(TAB_GROUP, v);
export const isTabGroup = (v: unknown): v is TabGroup => typeof v === 'string' && (TAB_GROUPS as readonly string[]).includes(v);

/** 子畫面所屬的群組；不認得的值算探索 */
export const groupOf = (tab: string): TabGroup => (isTabId(tab) ? TAB_GROUP[tab] : 'explore');

/** 群組第一次打開時的子畫面；計畫有提案就看提案，否則看行程 */
export function groupDefaultTab(group: TabGroup, hasProposed: boolean): TabId {
  if (group === 'explore') return 'today';
  if (group === 'plan') return hasProposed ? 'proposed' : 'itinerary';
  if (group === 'memories') return 'achievements';
  return 'ledger';
}

/** 手機開場（沒帶 ?tab= 或認不得）：有提案就看提案，否則看 ✨ 推薦 */
export const mobileOpeningTab = (hasProposed: boolean): TabId => (hasProposed ? 'proposed' : 'today');

/**
 * 網址 ?tab= 對到的子畫面；LINE 的「看雷達圖」帶 explore＝成就分頁並展開等級卡。
 * 不認得（或空的）回 null，由開場規則決定。
 */
export function resolveTabParam(param: string | null): { tab: TabId; exploreFocus: boolean } | null {
  if (param === 'explore') return { tab: 'achievements', exploreFocus: true };
  if (param && param !== 'today' && isTabId(param)) return { tab: param, exploreFocus: false };
  return null;
}
