// 📤 懶人包傳給朋友（change: guide-share）的單元測試：只測不連網的部分。
// 執行：cd supabase/functions/line-webhook && npx -y deno test --no-lock --node-modules-dir=none --allow-env share_test.ts
import assert from 'node:assert/strict';
import { SHARE_TEXT_MAX, shareLink, shareMapUrl, shareText, shareableStops, type ShareGuide } from './share-core.ts';
import { isOutingStep } from './outing.ts';

const stop = (label: string, category: string | null, extra: Partial<ShareGuide['stops'][number]> = {}) => ({
  label,
  time_text: null,
  transit: null,
  tip: null,
  must_try: null,
  cost: null,
  place: category ? { name: label, category, lat: 25.1, lng: 121.5 } : null,
  ...extra,
});

const guide: ShareGuide = {
  title: '大稻埕散步',
  summary: '老街、茶行、夕陽',
  stops: [
    stop('約在北門站', null, { time_text: '10:00' }),
    stop('迪化街', 'walk', { time_text: '10:15', transit: '走路 10 分', tip: '早點去人少', must_try: '杏仁茶', cost: '約 60 元' }),
    stop('河邊旅店', 'stay'),
    stop('碼頭夕陽', 'scenery', { transit: '🚶 走路 5 分' }),
  ],
};

Deno.test('住宿那站不列，沒有地點的步驟照列', () => {
  assert.deepEqual(shareableStops(guide.stops).map((s) => s.label), ['約在北門站', '迪化街', '碼頭夕陽']);
  const text = shareText(guide);
  assert.ok(!text.includes('河邊旅店'));
  assert.ok(text.startsWith('🗺️ 大稻埕散步\n老街、茶行、夕陽'));
  assert.ok(text.includes('\n2. 10:15 迪化街\n🚌 走路 10 分\n💡 早點去人少\n👍 杏仁茶\n💰 約 60 元\n📍 https://www.google.com/maps/search/?api=1&query=25.1%2C121.5'));
  // 交通本來就有 emoji 開頭時不再加 🚌
  assert.ok(text.includes('3. 碼頭夕陽\n🚶 走路 5 分'));
  // 只有 bot 按得到的提示不能出現
  assert.ok(!text.includes('按卡片'));
});

Deno.test('地圖連結：有座標用座標、沒座標用地名、沒地點回 null', () => {
  assert.equal(shareMapUrl(null), null);
  assert.equal(shareMapUrl({ name: '迪化街', category: 'walk', lat: null, lng: null }), 'https://www.google.com/maps/search/?api=1&query=%E8%BF%AA%E5%8C%96%E8%A1%97');
  assert.equal(shareMapUrl({ name: ' ', category: 'walk', lat: null, lng: null }), null);
});

Deno.test('分享連結只收 32 碼 token', () => {
  const token = 'a'.repeat(32);
  assert.equal(shareLink(token), `https://tomisagoodguy.github.io/adventure-map/share/?t=${token}`);
  assert.equal(shareLink('abc'), null);
  assert.equal(shareLink(null), null);
  assert.ok(shareText(guide, shareLink(token)).endsWith(`🔗 完整路線：https://tomisagoodguy.github.io/adventure-map/share/?t=${token}`));
});

Deno.test('太長先拿掉說明再拿掉地圖，連結一定留著', () => {
  const long: ShareGuide = {
    title: '很長的路線',
    summary: null,
    stops: Array.from({ length: 40 }, (_, i) => stop(`第 ${i} 站`, 'walk', { tip: '說'.repeat(120) })),
  };
  const link = shareLink('b'.repeat(32));
  const text = shareText(long, link);
  assert.ok(text.length <= SHARE_TEXT_MAX);
  assert.ok(!text.includes('💡'));
  assert.ok(text.endsWith(`🔗 完整路線：${link}`));

  const huge: ShareGuide = { title: 'x', summary: null, stops: Array.from({ length: 200 }, (_, i) => stop(`第 ${i} 站 ${'名'.repeat(20)}`, 'walk')) };
  const cut = shareText(huge, link);
  assert.ok(cut.length <= SHARE_TEXT_MAX);
  assert.ok(cut.endsWith(`🔗 完整路線：${link}`));
});

Deno.test('LINE 按鈕資料：share／unshare 要有懶人包 id', () => {
  assert.ok(isOutingStep({ s: 'share', g: 3 }));
  assert.ok(isOutingStep({ s: 'unshare', g: 3 }));
  assert.ok(!isOutingStep({ s: 'share' }));
  assert.ok(!isOutingStep({ s: 'share', g: -1 }));
});
