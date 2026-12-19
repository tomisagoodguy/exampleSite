/**
 * 圖文選單（rich menu）：私訊畫面底下常駐 12 格按鈕（4 欄 × 3 列）。
 * 記一筆到找吃的是原本在 LINE Official Account Manager 手動設的記帳六格（記一筆／帳本／餘額／復原／去哪玩／找吃的），
 * 再加上附近有什麼、最近活動、我的收藏、今天行程、開破關地圖、全部功能（menu.ts）。圖由 scripts/build-richmenu.py 產生。用 API 設成預設後會蓋過 OA Manager 的選單，所以原本的按鈕一定要放進來。
 * LINE 的圖文選單只出現在一對一聊天，群組裡看不到；「附近有什麼」會再跳出分享位置按鈕（選單本身不能直接開定位）。
 * 設定由 /richmenu 端點做（要 x-reminder-key）：預設只驗證；{"apply":true,"ref":"<commit>"} 才建立、上傳圖片、設成預設，並刪掉舊版 poguan-* 選單；
 * {"remove":true} 拿掉 API 預設選單，退回 OA Manager 手動設的那個。
 */

import { MENU_TEXT } from './menu.ts';

export const SITE_URL = 'https://tomisagoodguy.github.io/adventure-map/';
/** 圖檔放在 repo 的 static，透過 raw.githubusercontent 讀指定 commit 的那一份 */
export const IMAGE_PATH = 'static/adventure-map/line/richmenu.png';
export const IMAGE_REPO = 'tomisagoodguy/examplesite';
export const MENU_PREFIX = 'poguan-main-';
export const MENU_NAME = `${MENU_PREFIX}v3`;

const W = 2500;
const H = 1686;
const COLS = 4;
const ROWS = 3;
const CW = W / COLS;
const RH = H / ROWS;

type Action = { type: 'message'; label: string; text: string } | { type: 'uri'; label: string; uri: string };
type Cell = { emoji: string; label: string; action: Action };

const say = (emoji: string, label: string, text = label): Cell => ({ emoji, label, action: { type: 'message', label, text } });

/** 由左到右、由上到下：和 richmenu.png 的格子順序一致。記一筆、帳本開 LIFF（跟原本 OA Manager 選單同一個網址） */
/** LIFF ID 長得像 1234567890-AbCdEfGh；環境變數可能多了空白或換行，先修掉 */
export const LIFF_ID_RE = /^\d+-[A-Za-z0-9]+$/;
export function cleanLiffId(raw: string | undefined): string | null {
  const id = (raw ?? '').trim();
  return LIFF_ID_RE.test(id) ? id : null;
}

export function cells(liffId: string): Cell[] {
  const liff = `https://liff.line.me/${liffId.trim()}`;
  return [
    { emoji: '📝', label: '記一筆', action: { type: 'uri', label: '記一筆', uri: liff } },
    { emoji: '📒', label: '帳本', action: { type: 'uri', label: '帳本', uri: `${liff}?view=book` } },
    say('💰', '餘額'),
    say('↩️', '復原'),
    say('🗺️', '去哪玩'),
    say('🍴', '找吃的'),
    say('📍', '附近有什麼'),
    say('🎪', '最近活動'),
    say('📌', '我的收藏'),
    say('🎒', '今天行程'),
    { emoji: '🌐', label: '開破關地圖', action: { type: 'uri', label: '開破關地圖', uri: SITE_URL } },
    say('📋', '全部功能', MENU_TEXT),
  ];
}

export function richMenuBody(liffId: string) {
  return {
    size: { width: W, height: H },
    selected: true,
    name: MENU_NAME,
    chatBarText: '破關選單',
    areas: cells(liffId).map((c, i) => {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const x = Math.round(col * CW);
      const y = Math.round(row * RH);
      return {
        bounds: { x, y, width: Math.round((col + 1) * CW) - x, height: Math.round((row + 1) * RH) - y },
        action: c.action,
      };
    }),
  };
}

export function imageUrl(ref: string): string | null {
  if (!/^[0-9a-f]{7,40}$|^main$/.test(ref)) return null;
  return `https://raw.githubusercontent.com/${IMAGE_REPO}/${ref}/${IMAGE_PATH}`;
}
