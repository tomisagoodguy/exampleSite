/**
 * 把 LINE 要回的訊息（文字或 Flex 卡片＋快速回覆）轉成網頁小幫手能畫的樣子：一段文字＋幾顆按鈕。
 * 網頁的約中間、幫我選、順路排路線、明天排一天、附近交通、二選一、去哪玩都走 /web-ask，
 * 跑的是 LINE 同一支函式、回的是同一張卡，這裡只負責換成網頁格式。純函式，網頁與測試都能直接 import
 */

type Node = Record<string, unknown>;

export interface WebButton {
  label: string;
  /** 按了等於在 LINE 打這句 */
  text?: string;
  /** 按了等於在 LINE 按這顆卡片按鈕（postback） */
  data?: string;
  /** 外部連結，只收 https */
  url?: string;
  /** 要網頁先拿目前位置，再把上一個問題帶位置重問一次 */
  location?: true;
}

export interface WebReply {
  text: string;
  buttons: WebButton[];
}

export interface WebFilter {
  text: (text: string) => boolean;
  data: (data: string) => boolean;
}

const LABEL_MAX = 24;
const clip = (s: string) => (Array.from(s).length > LABEL_MAX ? `${Array.from(s).slice(0, LABEL_MAX - 1).join('')}…` : s);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const kids = (n: Node): Node[] => (Array.isArray(n.contents) ? (n.contents as Node[]).filter((c) => c && typeof c === 'object') : []);

/** 一個節點裡看得到的字：text 元件（含 span），box 依排版接起來 */
function textOf(n: Node): string {
  if (n.type === 'text') {
    const spans = kids(n).map((s) => str(s.text)).join('');
    return spans || str(n.text);
  }
  if (n.type === 'span') return str(n.text);
  if (n.type === 'box') {
    const parts = kids(n).map(textOf).filter(Boolean);
    return parts.join(n.layout === 'horizontal' || n.layout === 'baseline' ? '  ' : '\n');
  }
  return '';
}

function toButton(action: unknown, fallback: string, filter: WebFilter): WebButton | null {
  if (!action || typeof action !== 'object') return null;
  const a = action as Node;
  const label = clip((str(a.label) || fallback || '').trim());
  if (!label) return null;
  if (a.type === 'message' && str(a.text) && filter.text(str(a.text))) return { label, text: str(a.text) };
  if (a.type === 'postback' && str(a.data) && filter.data(str(a.data))) return { label, data: str(a.data) };
  if (a.type === 'uri' && /^https:\/\//.test(str(a.uri))) return { label, url: str(a.uri) };
  if (a.type === 'location') return { label, location: true };
  return null;
}

/** 依畫面順序收字與按鈕；按鈕的字不重複放進內文 */
function walk(n: Node, lines: string[], buttons: WebButton[], filter: WebFilter): void {
  if (n.type === 'carousel') {
    kids(n).forEach((b, i) => {
      if (i) lines.push('');
      walk(b, lines, buttons, filter);
    });
    return;
  }
  if (n.type === 'bubble') {
    for (const part of ['header', 'hero', 'body', 'footer']) {
      const p = n[part];
      if (p && typeof p === 'object') walk(p as Node, lines, buttons, filter);
    }
    return;
  }
  if (n.type === 'button') {
    const b = toButton(n.action, '', filter);
    if (b) buttons.push(b);
    return;
  }
  if (n.action) {
    const own = textOf(n);
    const b = toButton(n.action, own.split('\n')[0] ?? '', filter);
    if (b) {
      buttons.push(b);
      // 整塊可以點的（例如一條路線）：多行的內容還是要看得到；只有一行的就是按鈕本身
      if (own.includes('\n') && n.type !== 'image') lines.push(own);
      return;
    }
  }
  if (n.type === 'text') {
    const t = textOf(n);
    if (t) lines.push(t);
    return;
  }
  if (n.type === 'box') {
    if (n.layout === 'horizontal' || n.layout === 'baseline') {
      // 橫排裡有按鈕的分開收，純文字的接成一行
      const hasAction = kids(n).some((c) => c.action || c.type === 'button' || kids(c).some((g) => g.action));
      if (!hasAction) {
        const t = textOf(n);
        if (t) lines.push(t);
        return;
      }
    }
    kids(n).forEach((c) => walk(c, lines, buttons, filter));
  }
}

export function toWebReply(
  message: { type: string; text?: string; altText?: string; contents?: unknown },
  quick: unknown[],
  filter: WebFilter
): WebReply {
  const lines: string[] = [];
  const buttons: WebButton[] = [];
  if (message.type === 'text') lines.push(str(message.text));
  else if (message.contents && typeof message.contents === 'object') walk(message.contents as Node, lines, buttons, filter);
  if (!lines.join('').trim() && message.altText) lines.push(message.altText);
  for (const item of quick) {
    const b = toButton((item as Node | null)?.action, '', filter);
    if (b) buttons.push(b);
  }
  const seen = new Set<string>();
  const unique = buttons.filter((b) => {
    const key = `${b.label}|${b.text ?? ''}|${b.data ?? ''}|${b.url ?? ''}|${b.location ? 1 : 0}`;
    return seen.has(key) ? false : (seen.add(key), true);
  });
  return { text: lines.join('\n').replace(/\n{3,}/g, '\n\n').trim(), buttons: unique };
}
