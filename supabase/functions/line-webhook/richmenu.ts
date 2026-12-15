/**
 * 圖文選單（rich menu）：私訊畫面底下常駐 6 格按鈕，一點就送出對應指令。
 * LINE 的圖文選單只出現在一對一聊天，群組裡看不到；「附近有什麼」「打卡」會再跳出分享位置／拍照按鈕
 * （選單本身不能直接開相機或定位）。
 * 設定由 /richmenu 端點做（要 x-reminder-key）：先 dryRun 驗證，確認後才建立、上傳圖片、設成預設。
 */

export const SITE_URL = 'https://tomisagoodguy.github.io/adventure-map/';
/** 圖檔放在 repo 的 static，透過 raw.githubusercontent 讀指定 commit 的那一份 */
export const IMAGE_PATH = 'static/adventure-map/line/richmenu.png';
export const IMAGE_REPO = 'tomisagoodguy/examplesite';
export const MENU_NAME = 'poguan-main-v1';

const W = 2500;
const H = 1686;
const CW = Math.round(W / 3);
const RH = H / 2;

type Action = { type: 'message'; label: string; text: string } | { type: 'uri'; label: string; uri: string };

/** 由左到右、由上到下：和 richmenu.png 的格子順序一致 */
export const CELLS: { emoji: string; label: string; action: Action }[] = [
  { emoji: '🗺️', label: '去哪玩', action: { type: 'message', label: '去哪玩', text: '去哪玩' } },
  { emoji: '🍴', label: '找吃的', action: { type: 'message', label: '找吃的', text: '找吃的' } },
  { emoji: '📍', label: '附近有什麼', action: { type: 'message', label: '附近有什麼', text: '附近有什麼' } },
  { emoji: '📌', label: '我的收藏', action: { type: 'message', label: '我的收藏', text: '我的收藏' } },
  { emoji: '📷', label: '打卡', action: { type: 'message', label: '打卡', text: '打卡' } },
  { emoji: '🌐', label: '開破關地圖', action: { type: 'uri', label: '開破關地圖', uri: SITE_URL } },
];

export function richMenuBody() {
  return {
    size: { width: W, height: H },
    selected: true,
    name: MENU_NAME,
    chatBarText: '破關選單',
    areas: CELLS.map((c, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = col * CW;
      return {
        bounds: { x, y: row * RH, width: col === 2 ? W - x : CW, height: RH },
        action: c.action,
      };
    }),
  };
}

export function imageUrl(ref: string): string | null {
  if (!/^[0-9a-f]{7,40}$|^main$/.test(ref)) return null;
  return `https://raw.githubusercontent.com/${IMAGE_REPO}/${ref}/${IMAGE_PATH}`;
}
