/**
 * 📤 懶人包傳給朋友（change: guide-share）：純邏輯，不查資料、不用 Deno／npm。
 * LINE「📤 傳給朋友」、網頁懶人包卡片「📤 傳給朋友」都用這支組文字，朋友看的分享頁（static/adventure-map/share/）
 * 用同一個 shareMapUrl 規則；改這裡兩邊一起變，不要在網頁另抄一份。
 * 住宿的站不列（避免露出住哪裡），也不放只有 bot 才按得到的提示
 */

export interface SharePlace {
  name: string;
  category: string | null;
  lat: number | null;
  lng: number | null;
}

export interface ShareStop {
  label: string;
  time_text: string | null;
  transit: string | null;
  tip: string | null;
  must_try: string | null;
  cost: string | null;
  place: SharePlace | null;
}

export interface ShareGuide {
  title: string;
  summary: string | null;
  stops: ShareStop[];
}

export const SHARE_TEXT_MAX = 4500;
export const SHARE_PAGE_URL = 'https://tomisagoodguy.github.io/adventure-map/share/';
export const SHARE_TOKEN_RE = /^[0-9a-f]{32}$/;

/** 朋友看得到的站：住宿（stay）拿掉，跟 SQL dating_map_shared_guide 同一條規則 */
export function shareableStops<T extends { place: { category: string | null } | null }>(stops: readonly T[]): T[] {
  return stops.filter((s) => s.place?.category !== 'stay');
}

/** Google 地圖連結：有座標用座標，沒有就用地名；沒有地點的步驟（約在捷運站）回 null */
export function shareMapUrl(place: SharePlace | null): string | null {
  if (!place) return null;
  const q = place.lat != null && place.lng != null ? `${place.lat},${place.lng}` : place.name.trim();
  if (!q) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function shareLink(token: string | null | undefined): string | null {
  return token && SHARE_TOKEN_RE.test(token) ? `${SHARE_PAGE_URL}?t=${token}` : null;
}

const pictograph = /^\p{Extended_Pictographic}/u;

/** 傳給朋友的文字：太長時先拿掉說明，再拿掉地圖連結，最後才截斷 */
export function shareText(guide: ShareGuide, link: string | null = null): string {
  const build = (withTips: boolean, withMaps: boolean, withLink = true): string => {
    const lines = [`🗺️ ${guide.title.trim()}`];
    if (guide.summary?.trim()) lines.push(guide.summary.trim());
    shareableStops(guide.stops).forEach((s, i) => {
      lines.push('', `${i + 1}. ${[s.time_text, s.label].filter((v) => v && v.trim()).join(' ')}`);
      if (s.transit?.trim()) lines.push(pictograph.test(s.transit.trim()) ? s.transit.trim() : `🚌 ${s.transit.trim()}`);
      if (withTips && s.tip?.trim()) lines.push(`💡 ${s.tip.trim()}`);
      if (s.must_try?.trim()) lines.push(`👍 ${s.must_try.trim()}`);
      if (s.cost?.trim()) lines.push(`💰 ${s.cost.trim()}`);
      const map = withMaps ? shareMapUrl(s.place) : null;
      if (map) lines.push(`📍 ${map}`);
    });
    if (link && withLink) lines.push('', `🔗 完整路線：${link}`);
    return lines.join('\n');
  };
  for (const [tips, maps] of [[true, true], [false, true], [false, false]] as const) {
    const text = build(tips, maps);
    if (text.length <= SHARE_TEXT_MAX) return text;
  }
  const tail = link ? `\n\n🔗 完整路線：${link}` : '';
  return `${build(false, false, false).slice(0, SHARE_TEXT_MAX - tail.length - 1)}…${tail}`;
}
