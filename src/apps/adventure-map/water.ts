/**
 * 💧 喝水提醒（網頁）：跟 LINE bot 同一份設定（dating_map_settings.water_reminder）、同一份紀錄（dating_map_water_log），
 * 句子與時段規則直接用 line-webhook/water.ts，網頁看到的「下一則」就是 LINE 會推的那句。
 * 按「我喝了」「今天先停」、開關某人的提醒，和在 LINE 打「💧 喝了」「今天先停」「停止喝水提醒」是同一件事。
 */
import { IDENTITIES, supabase, type Identity } from './supabase';
import { esc, openModal, showToast } from './ui';
import {
  parseWaterSettings,
  pickLine,
  taipeiClock,
  type WaterSettings,
} from '../../../supabase/functions/line-webhook/water';

export interface WaterModalOptions {
  identity: Identity | null;
  ensureIdentity: () => Promise<Identity | null>;
  withPassphrase: <T>(action: (pw: string) => Promise<T>) => Promise<T | null>;
}

interface WaterView {
  settings: WaterSettings;
  drank: Map<string, number>;
  snoozed: Set<string>;
}

async function loadWater(day: string): Promise<WaterView> {
  const [setting, log] = await Promise.all([
    supabase.from('dating_map_settings').select('value').eq('key', 'water_reminder').maybeSingle(),
    supabase.from('dating_map_water_log').select('person, kind').eq('day', day).in('kind', ['drank', 'snooze']),
  ]);
  if (setting.error) throw setting.error;
  if (log.error) throw log.error;
  const drank = new Map<string, number>();
  const snoozed = new Set<string>();
  for (const r of (log.data ?? []) as { person: string; kind: string }[]) {
    if (r.kind === 'drank') drank.set(r.person, (drank.get(r.person) ?? 0) + 1);
    if (r.kind === 'snooze') snoozed.add(r.person);
  }
  return { settings: parseWaterSettings((setting.data as { value?: unknown } | null)?.value), drank, snoozed };
}

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data as T;
}

/** 這個人今天接下來那一則（幾點、哪句）；今天都推完了回 null */
function nextReminder(settings: WaterSettings, now: Date): { hour: number; line: string } | null {
  const { day, hour } = taipeiClock(now);
  const next = settings.hours.find((h) => h > hour);
  return next === undefined ? null : { hour: next, line: pickLine(day, next, settings.hours) };
}

function bodyHTML(view: WaterView, me: Identity | null, now: Date): string {
  const { settings } = view;
  const hours = settings.hours;
  const span = `${hours[0]}–${hours[hours.length - 1]} 點，共 ${hours.length} 次`;
  const rows = IDENTITIES.map((name) => {
    const on = settings.recipients.includes(name);
    const cups = view.drank.get(name) ?? 0;
    const state = !on ? '關著' : view.snoozed.has(name) ? '今天先停' : '開著';
    return `
      <div class="adv-water-row">
        <span class="adv-water-row__name">${esc(name)}${name === me ? '（你）' : ''}</span>
        <span class="adv-water-row__cups">今天 ${cups} 杯</span>
        <button type="button" class="adv-modal-btn ${on ? 'adv-modal-btn--ghost' : 'adv-modal-btn--primary'}" data-water-toggle="${esc(name)}" data-on="${on ? '0' : '1'}">
          ${on ? `${state}・按這裡關` : '開啟提醒'}
        </button>
      </div>`;
  }).join('');
  const next = nextReminder(settings, now);
  const nextHTML = next && settings.recipients.length
    ? `<p class="adv-water-next">下一則 ${next.hour}:00：「${esc(next.line)}」</p>`
    : '';
  const mine = me
    ? `<div class="adv-modal-actions">
         <button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-water-mark="snooze">😴 今天先停</button>
         <button type="button" class="adv-modal-btn adv-modal-btn--primary" data-water-mark="drank">💧 我喝了</button>
       </div>`
    : `<div class="adv-modal-actions"><button type="button" class="adv-modal-btn adv-modal-btn--primary" data-water-who>先選你是誰</button></div>`;
  return `
    <h3>💧 喝水提醒</h3>
    <p class="adv-water-hint">每天 ${span}，LINE 推一句喝水的話＋一張會動的貼圖。LINE 按「💧 喝了」和這裡按「我喝了」記在一起。</p>
    ${rows}
    ${nextHTML}
    ${mine}`;
}

export async function openWaterModal(opts: WaterModalOptions): Promise<void> {
  let me = opts.identity;
  let view: WaterView;
  try {
    view = await loadWater(taipeiClock(new Date()).day);
  } catch (err) {
    console.error(err);
    showToast('喝水提醒暫時讀不到，等一下再試');
    return;
  }
  const { root, close } = openModal(`<div class="adv-water">${bodyHTML(view, me, new Date())}</div>`);
  const box = root.querySelector('.adv-water') as HTMLElement;

  const refresh = async () => {
    try {
      view = await loadWater(taipeiClock(new Date()).day);
      box.innerHTML = bodyHTML(view, me, new Date());
    } catch (err) {
      console.error(err);
    }
  };

  box.addEventListener('click', async (e) => {
    const el = (e.target as HTMLElement).closest('button');
    if (!el || el.disabled) return;
    const day = taipeiClock(new Date()).day;
    if (el.hasAttribute('data-water-who')) {
      me = await opts.ensureIdentity();
      await refresh();
      return;
    }
    el.disabled = true;
    const toggle = el.dataset.waterToggle;
    const mark = el.dataset.waterMark as 'drank' | 'snooze' | undefined;
    if (toggle) {
      const on = el.dataset.on === '1';
      const ok = await opts.withPassphrase((pw) => rpc('dating_map_water_set', { p_passphrase: pw, p_person: toggle, p_on: on }));
      if (ok !== null) showToast(on ? `已開啟${toggle}的喝水提醒` : `已關閉${toggle}的喝水提醒`);
    } else if (mark && me) {
      const who = me;
      const n = await opts.withPassphrase((pw) =>
        rpc<number>('dating_map_water_mark', { p_passphrase: pw, p_person: who, p_day: day, p_kind: mark })
      );
      if (n !== null) showToast(mark === 'drank' ? `💧 今天第 ${n} 杯，讚！` : '好，今天先不提醒了');
    }
    await refresh();
  });
  void close;
}
