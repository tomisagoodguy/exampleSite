/** 網頁「去哪吃」：跟 LINE 用同一套找店與營業時間判斷，只把結果整理成 JSON */
import { restaurantHours } from './cards.ts';
import { foodAt, isValidCoord, type FoodResult, type FoodStep } from './food.ts';
import {
  FOOD,
  isFoodKind,
  isListPick,
  listInfo,
  isMeal,
  isPriceTier,
  whenText,
  type FoodKind,
  type ListPick,
  type Meal,
  type PriceTier,
} from './foodrules.ts';

export interface WebFoodItem {
  name: string;
  type: string | null;
  price: string | null;
  rating: number | null;
  reviews: number;
  km: number;
  /** 「🟢 現在有開・11:00–21:00」這一行，跟 LINE 卡片一樣 */
  hours: string;
  fit: 'open' | 'closing' | 'unknown' | 'no';
  badges: string[];
  saved: boolean;
  url: string;
}

export interface WebFoodReply {
  when: string;
  meal: Meal | null;
  label: string;
  /** 整理頁網址：專家推薦是六份一起，沒有單一整理頁（null） */
  list: { key: ListPick; label: string; url: string | null } | null;
  items: WebFoodItem[];
  /** 附近 1 公里內、上面沒列到的專家名單店（跟 LINE 卡片下面那一段一樣） */
  nearListed: { name: string; badge: string; km: number; hours: string | null; url: string }[];
  next: number;
  total: number;
  notice: string | null;
}

const LABEL_MAX = 20;
const OFFSET_MAX = 60;

/** 檢查網頁送來的條件，轉成跟 LINE 按鈕一樣的 FoodStep；不合法回 null */
export function webFoodStep(body: unknown): FoodStep | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const lat = Number(b.lat);
  const lng = Number(b.lng);
  if (!isValidCoord(lat, lng)) return null;
  const kind: FoodKind | undefined = isFoodKind(b.kind) ? b.kind : undefined;
  const list: ListPick | undefined = isListPick(b.list) ? b.list : undefined;
  if (!kind && !list) return null;
  const meal: Meal | undefined = isMeal(b.meal) ? b.meal : undefined;
  const price: PriceTier | undefined = !list && isPriceTier(b.price) ? b.price : undefined;
  const label = typeof b.label === 'string' && b.label.trim() ? b.label.trim().slice(0, LABEL_MAX) : '目前位置';
  const offset = Number(b.offset);
  const step = foodAt(kind ?? 'cafe', [lat, lng], label, undefined, price, list, meal);
  return Number.isInteger(offset) && offset > 0 && offset <= OFFSET_MAX ? { ...step, o: offset } : step;
}

export function webFoodReply(step: FoodStep, result: FoodResult): WebFoodReply {
  const list = step.l ? { key: step.l, label: listInfo(step.l).label, url: listInfo(step.l).url } : null;
  return {
    when: whenText(result.when, result.todayDate),
    meal: result.when.meal,
    label: list ? list.label : FOOD[step.c].label,
    list,
    items: result.items.map((r) => ({
      name: r.name,
      type: r.type,
      price: r.price,
      rating: r.rating,
      reviews: r.reviews,
      km: Math.round(r.km * 100) / 100,
      hours: restaurantHours(r, result),
      fit: r.fit.fit,
      badges: r.listBadges.slice(0, 3),
      saved: r.saved,
      url: r.url,
    })),
    nearListed: result.nearListed.map((x) => ({ ...x, km: Math.round(x.km * 100) / 100 })),
    next: result.next,
    total: result.total,
    notice: result.notice,
  };
}
