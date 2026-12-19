/** 📋 全部功能的 LINE 卡片：一組一張，左右滑；清單在 menu.ts */
import type { Message } from './cards.ts';
import { MENU_GROUPS, type MenuItem } from './menu.ts';

type Flex = Record<string, unknown>;

const LABEL_MAX = 20;
const clip = (s: string) => (Array.from(s).length > LABEL_MAX ? `${Array.from(s).slice(0, LABEL_MAX - 1).join('')}…` : s);

/** 項目 → LINE 動作；沒設 LIFF 時記帳表單那兩顆回 null */
export function menuAction(item: MenuItem, liffId: string | null): Flex | null {
  const label = clip(item.label);
  if (item.text) return { type: 'message', label, text: item.text };
  if (item.url) return { type: 'uri', label, uri: item.url };
  if (item.liff !== undefined) return liffId ? { type: 'uri', label, uri: `https://liff.line.me/${liffId}${item.liff}` } : null;
  if (item.fill) {
    return {
      type: 'postback',
      label,
      data: JSON.stringify({ s: 'fill', k: item.fill.key }),
      inputOption: 'openKeyboard',
      fillInText: item.fill.prefix,
    };
  }
  return null;
}

function itemRow(item: MenuItem, action: Flex): Flex {
  return {
    type: 'box',
    layout: 'vertical',
    backgroundColor: item.fill ? '#FFE39A' : '#DDEFF5',
    cornerRadius: 'lg',
    paddingAll: 'md',
    action,
    contents: [
      { type: 'text', text: item.label, size: 'sm', weight: 'bold', color: '#3E3A39' },
      { type: 'text', text: item.hint, size: 'xs', color: '#6F6764', wrap: true },
    ],
  };
}

export function menuMessage(opts: { liffId: string | null; owner: boolean }): Message {
  const bubbles = MENU_GROUPS.map((g) => {
    const rows = g.items
      .filter((i) => opts.owner || !i.owner)
      .flatMap((i) => {
        const action = menuAction(i, opts.liffId);
        return action ? [itemRow(i, action)] : [];
      });
    return {
      type: 'bubble',
      size: 'kilo',
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        paddingAll: 'lg',
        backgroundColor: '#FFFCF6',
        contents: [{ type: 'text', text: g.title, size: 'lg', weight: 'bold', color: '#3E3A39' }, ...rows],
      },
    };
  });
  return {
    type: 'flex',
    altText: '📋 全部功能：左右滑，按一下就能用',
    contents: { type: 'carousel', contents: bubbles },
  };
}
