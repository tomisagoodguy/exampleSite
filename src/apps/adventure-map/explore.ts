/**
 * 📊 探索雷達與等級卡：成就分頁最上面，10 類探索度畫成雷達圖，加等級稱號，可以存成分享圖。
 * 分類、滿分、點數、稱號只有一份，在 line-webhook/explore-rules.ts（LINE「探索」也 import 同一支）；
 * 縣市與離島沿用 🏮 點亮台灣的證據（lightup.ts computeLights），所以這支跟著 lightup.ts 一起載入
 */
import {
  axisCountText,
  axisPercent,
  EXPLORE_LEVELS,
  exploreScore,
  nextStepText,
  POINTS_RULE_TEXT,
  type ExploreInput,
  type ExploreResult,
} from '../../../supabase/functions/line-webhook/explore-rules';
import { ensurePosterFonts, exportPng } from './poster';
import { esc, showToast } from './ui';

export { exploreScore, type ExploreInput, type ExploreResult };

// ───────────────────────── 雷達圖幾何 ─────────────────────────

/** 第 i 軸（共 n 軸）在半徑 r 的座標：從正上方開始順時針 */
export function radarPoint(i: number, n: number, r: number, cx: number, cy: number): [number, number] {
  const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
  return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
}

/** 值是 0 時留一點點，雷達形狀才不會縮成一個點看不見 */
const MIN_SHOW = 0.04;

const polygon = (values: number[], r: number, cx: number, cy: number) =>
  values.map((v, i) => radarPoint(i, values.length, r * Math.max(MIN_SHOW, v), cx, cy).map((x) => x.toFixed(1)).join(',')).join(' ');

/** 網頁上的雷達圖（SVG，顏色跟著日夜主題） */
export function radarSvg(r: ExploreResult): string {
  const size = 340;
  const c = size / 2;
  const R = 108;
  const n = r.axes.length;
  const rings = [0.25, 0.5, 0.75, 1]
    .map((k) => `<polygon class="adv-explore-ring" points="${polygon(Array(n).fill(k), R, c, c)}"/>`)
    .join('');
  const spokes = r.axes
    .map((_, i) => {
      const [x, y] = radarPoint(i, n, R, c, c);
      return `<line class="adv-explore-ring" x1="${c}" y1="${c}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
    })
    .join('');
  const labels = r.axes
    .map((a, i) => {
      const [x, y] = radarPoint(i, n, R + 30, c, c);
      return `<text class="adv-explore-label" x="${x.toFixed(1)}" y="${y.toFixed(1)}"><tspan x="${x.toFixed(1)}" dy="-0.2em">${a.emoji}</tspan><tspan x="${x.toFixed(1)}" dy="1.15em">${esc(a.label)}</tspan></text>`;
    })
    .join('');
  const dots = r.axes
    .map((a, i) => {
      const [x, y] = radarPoint(i, n, R * Math.max(MIN_SHOW, a.value), c, c);
      return `<circle class="adv-explore-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5"><title>${esc(a.label)} ${axisCountText(a)}（${axisPercent(a)}%）</title></circle>`;
    })
    .join('');
  return `<svg class="adv-explore-radar" viewBox="0 0 ${size} ${size}" role="img" aria-label="10 類探索度雷達圖">
    ${rings}${spokes}
    <polygon class="adv-explore-shape" points="${polygon(r.axes.map((a) => a.value), R, c, c)}"/>
    ${dots}${labels}
  </svg>`;
}

// ───────────────────────── 網頁卡片 ─────────────────────────

export interface ExploreRenderOptions {
  /** 從 LINE 的「看雷達圖」連過來（?tab=explore）：展開並捲到這裡 */
  focus?: boolean;
}

/** 收合時一行看等級，展開看雷達圖、10 類數字、怎麼升級、存成分享圖 */
export function renderExplore(mount: HTMLElement, input: ExploreInput, opts: ExploreRenderOptions = {}) {
  const r = exploreScore(input);
  const wasOpen = mount.querySelector<HTMLDetailsElement>('details.adv-explore')?.open ?? false;
  const open = wasOpen || !!opts.focus;
  const rows = r.axes
    .map((a) => `<li>
        <span class="adv-explore-row-name">${a.emoji} ${esc(a.label)}</span>
        <span class="adv-explore-bar" aria-hidden="true"><span style="width:${axisPercent(a)}%"></span></span>
        <span class="adv-explore-row-count">${axisCountText(a)}</span>
      </li>`)
    .join('');
  mount.hidden = false;
  mount.innerHTML = `<details class="adv-explore" ${open ? 'open' : ''}>
    <summary>
      <span class="adv-explore-lv">Lv${r.level}</span>
      <span class="adv-explore-title">${esc(r.title)}</span>
      <span class="adv-explore-sub">${r.style ? esc(r.style) : '還沒有足跡'} · ${r.points} 點</span>
      <span class="adv-explore-toggle" aria-hidden="true">📊</span>
    </summary>
    <div class="adv-explore-body">
      <div class="adv-ach-progress adv-explore-progress" title="這一級的進度"><span style="width:${Math.round(r.levelProgress * 100)}%"></span></div>
      <p class="adv-explore-next">${esc(nextStepText(r))}</p>
      <div class="adv-explore-grid">
        ${radarSvg(r)}
        <ul class="adv-explore-rows">${rows}</ul>
      </div>
      <p class="adv-explore-rule">點數：${esc(POINTS_RULE_TEXT)}。探索度＝√(數量÷滿分)，前幾次就看得到形狀，越後面越難填滿。等級：${EXPLORE_LEVELS.map((l, i) => `Lv${i + 1} ${l.min}`).join('・')} 點</p>
      <div class="adv-explore-actions">
        <button type="button" class="adv-card-btn adv-card-btn--primary" data-explore-share>🖼️ 存成分享圖</button>
      </div>
    </div>
  </details>`;
  mount.querySelector('[data-explore-share]')?.addEventListener('click', () => {
    shareExploreCard(r).catch((err) => {
      console.error('探索等級卡產生失敗', err);
      showToast('圖片產生失敗，再試一次');
    });
  });
  if (opts.focus) {
    requestAnimationFrame(() => mount.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }
  return r;
}

// ───────────────────────── 分享圖（Canvas） ─────────────────────────

const W = 1080;
const H = 1350;
const FONT = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
/** 分享圖固定用白天的紙色，不跟深色模式（傳出去給別人看） */
const P = {
  paper: '#FAF7F2',
  ink: '#5C3D2E',
  inkLight: '#8C6A55',
  accent: '#C47B5A',
  lantern: '#F0894B',
  ring: '#E6DCCD',
  gold: '#D4A853',
  muted: '#B9A797',
};
const BRAND = '定康筆記 · 破關地圖';
const font = (weight: number, size: number) => `${weight} ${size}px ${FONT}`;

/** 1080×1350（IG 直式）：等級、稱號、風格、雷達圖、10 類數字、怎麼升級 */
export function drawExploreCard(canvas: HTMLCanvasElement, r: ExploreResult, today: string) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('瀏覽器不支援 canvas');

  ctx.fillStyle = P.paper;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(196, 123, 90, 0.5)';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, W - 56, H - 56);
  ctx.strokeStyle = 'rgba(196, 123, 90, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(40, 40, W - 80, H - 80);

  // 標題
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = P.inkLight;
  ctx.font = font(700, 30);
  ctx.fillText('📊 我們的探索等級', W / 2, 90);
  ctx.fillStyle = P.ink;
  ctx.font = font(900, 64);
  ctx.fillText(`Lv${r.level} ${r.title}`, W / 2, 140);
  ctx.fillStyle = P.accent;
  ctx.font = font(700, 32);
  ctx.fillText(`${r.style ? `風格：${r.style}` : '還沒有足跡'} · ${r.points} 點`, W / 2, 228);

  // 等級進度條
  const barX = 240;
  const barW = W - 480;
  ctx.fillStyle = P.ring;
  roundRect(ctx, barX, 290, barW, 16, 8);
  ctx.fill();
  ctx.fillStyle = P.lantern;
  roundRect(ctx, barX, 290, Math.max(16, barW * r.levelProgress), 16, 8);
  ctx.fill();
  ctx.fillStyle = P.inkLight;
  ctx.font = font(500, 24);
  ctx.fillText(r.next ? `再 ${r.next.need} 點升 Lv${r.next.level}「${r.next.title}」` : '已經是最高等級', W / 2, 322);

  // 雷達圖
  const cx = W / 2;
  const cy = 680;
  const R = 250;
  const n = r.axes.length;
  const path = (values: number[]) => {
    ctx.beginPath();
    values.forEach((v, i) => {
      const [x, y] = radarPoint(i, n, R * v, cx, cy);
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.closePath();
  };
  ctx.strokeStyle = P.ring;
  ctx.lineWidth = 2;
  [0.25, 0.5, 0.75, 1].forEach((k) => {
    path(Array(n).fill(k));
    ctx.stroke();
  });
  r.axes.forEach((_, i) => {
    const [x, y] = radarPoint(i, n, R, cx, cy);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x, y);
    ctx.stroke();
  });
  path(r.axes.map((a) => Math.max(MIN_SHOW, a.value)));
  ctx.fillStyle = 'rgba(240, 137, 75, 0.35)';
  ctx.fill();
  ctx.strokeStyle = P.lantern;
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  r.axes.forEach((a, i) => {
    const [x, y] = radarPoint(i, n, R * Math.max(MIN_SHOW, a.value), cx, cy);
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fillStyle = P.lantern;
    ctx.fill();
  });
  ctx.textBaseline = 'middle';
  r.axes.forEach((a, i) => {
    const [x, y] = radarPoint(i, n, R + 72, cx, cy);
    ctx.fillStyle = P.ink;
    ctx.font = font(800, 28);
    ctx.fillText(`${a.emoji} ${a.label}`, x, y - 16);
    ctx.fillStyle = P.accent;
    ctx.font = font(700, 24);
    ctx.fillText(`${a.count}／${a.full}`, x, y + 18);
  });

  // 怎麼升級
  ctx.textBaseline = 'top';
  ctx.fillStyle = P.inkLight;
  ctx.font = font(600, 26);
  wrap(ctx, `🧭 最快補強：${r.weakest.emoji} ${r.weakest.tip}`, W - 220).slice(0, 2).forEach((line, i) => ctx.fillText(line, W / 2, 1090 + i * 36));
  ctx.strokeStyle = 'rgba(212, 168, 83, 0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 80, 1180);
  ctx.lineTo(W / 2 + 80, 1180);
  ctx.stroke();

  // 頁尾
  ctx.textBaseline = 'alphabetic';
  ctx.font = font(500, 22);
  ctx.fillStyle = P.muted;
  ctx.textAlign = 'left';
  ctx.fillText(`${today} · 去過 ${r.places} 個地點`, 72, H - 70);
  ctx.textAlign = 'right';
  ctx.fillStyle = P.inkLight;
  ctx.font = font(800, 22);
  ctx.fillText(BRAND, W - 72, H - 70);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rad: number) {
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const ch of Array.from(text)) {
    if (line && ctx.measureText(line + ch).width > maxWidth) {
      lines.push(line);
      line = ch;
    } else line += ch;
  }
  if (line) lines.push(line);
  return lines;
}

const todayText = () => {
  const d = new Date();
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
};

/** 手機走系統分享（可以直接丟 LINE／IG），桌面下載 PNG */
export async function shareExploreCard(r: ExploreResult): Promise<void> {
  await ensurePosterFonts();
  const canvas = document.createElement('canvas');
  drawExploreCard(canvas, r, todayText());
  const result = await exportPng(canvas, `探索等級-Lv${r.level}.png`);
  if (result === 'downloaded') showToast('分享圖下載好了');
}
