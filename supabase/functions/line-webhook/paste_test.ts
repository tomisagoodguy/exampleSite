// 貼文字變行程的單元測試：只測不連網的拆名稱、LINE 按鈕資料。
// 執行：cd supabase/functions/line-webhook && DENO_NO_PACKAGE_JSON=1 deno test --node-modules-dir=none
import assert from 'node:assert/strict';
import { PASTE_MAX, cleanName, extractPlaceNames, isPasteStep, looksLikePastedPost, pasteData, pastePrefix } from './pasteparse.ts';

Deno.test('貼文字變行程：時間表型行程拆出地點，去掉時間、餐別與說明', () => {
  const text = `Day 1
09:00 台北車站出發
10:30 九份老街 - 吃阿柑姨芋圓
13:00 午餐：金瓜石 黃金博物館
15:00 水湍洞（陰陽海）
18:00 晚餐：基隆廟口夜市
回家`;
  assert.deepEqual(extractPlaceNames(text), ['台北車站', '九份老街', '金瓜石 黃金博物館', '水湍洞', '基隆廟口夜市']);
  assert.equal(looksLikePastedPost(text), true);
});

Deno.test('貼文字變行程：ChatGPT 的 markdown 行程、箭頭分隔、括號說明', () => {
  const text = `**第一天：台中**
- 上午：彩虹眷村
- 中午：第四信用合作社（宮原眼科旁）
- 下午：高美濕地看夕陽
- 晚上：逢甲夜市

**第二天**
- 早餐：老賴茶棧 → 審計新村
- 國立自然科學博物館（建議停留2小時）`;
  assert.deepEqual(extractPlaceNames(text), ['彩虹眷村', '第四信用合作社', '高美濕地', '逢甲夜市', '老賴茶棧', '審計新村', '國立自然科學博物館']);
});

Deno.test('貼文字變行程：IG 用 📍 標的只拆有標的行，標題、心得、哈希標籤不混進來', () => {
  const text = `🌸台北週末小旅行🌸
📍華山1914文創園區
📍松山文創園區
📍富錦街
這幾個地方都超好拍！記得穿美美的去喔～
#台北景點 #華山1914 #週末去哪`;
  assert.deepEqual(extractPlaceNames(text), ['華山1914文創園區', '松山文創園區', '富錦街']);
});

Deno.test('貼文字變行程：編號清單、地址欄位、引號裡的名稱、一行箭頭', () => {
  assert.deepEqual(extractPlaceNames('1. **象山步道**：看101夜景，約1小時\n2. **信義商圈**：逛街\n3. **饒河街夜市**：胡椒餅必吃\n地址：台北市信義區'), [
    '象山步道',
    '信義商圈',
    '饒河街夜市',
  ]);
  assert.deepEqual(extractPlaceNames('這次去了「陽明山竹子湖」，然後到『草山行館』喝咖啡，真的很推薦大家！'), ['陽明山竹子湖', '草山行館']);
  assert.deepEqual(extractPlaceNames('九份→金瓜石→十分老街'), ['九份', '金瓜石', '十分老街']);
  // 「九份」和「九份老街」算同一個
  assert.deepEqual(extractPlaceNames('九份\n九份老街\n金瓜石'), ['九份', '金瓜石']);
});

Deno.test('貼文字變行程：聊天、記帳、縣市名、通用詞不當地點', () => {
  assert.equal(cleanName('麥當勞 150'), null);
  assert.equal(cleanName('今天好累喔'), null);
  assert.equal(cleanName('明天見'), null);
  assert.equal(cleanName('台中'), null);
  assert.equal(cleanName('回家'), null);
  assert.equal(cleanName('台北一日遊'), null);
  assert.equal(cleanName('📍 九份老街（新北瑞芳）'), '九份老街');
  assert.deepEqual(extractPlaceNames('今天好累喔\n明天見'), []);
  // 記帳的多行訊息不會被當成貼文
  assert.equal(looksLikePastedPost('午餐 麥當勞 150\n咖啡 80\n捷運 30'), false);
  assert.equal(looksLikePastedPost('今天好累喔\n明天見'), false);
});

Deno.test('貼文字變行程：最多拆 PASTE_MAX 個', () => {
  const many = Array.from({ length: 20 }, (_, i) => `測試景點${'甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉'[i]}園區`).join('\n');
  assert.equal(extractPlaceNames(many).length, PASTE_MAX);
});

Deno.test('貼文字變行程：明講的前綴、LINE 按鈕資料不超過 300 字', () => {
  assert.equal(pastePrefix('拆行程\n九份\n金瓜石'), '九份\n金瓜石');
  assert.equal(pastePrefix('貼文收藏：九份'), '九份');
  assert.equal(pastePrefix('九份'), null);

  const names = Array.from({ length: 12 }, (_, i) => `很長很長的景點名稱第${i}號站`);
  const step = pasteData(names, names);
  assert.ok(JSON.stringify(step).length <= 300);
  assert.ok(step.n.length >= 1);
  assert.equal(isPasteStep(step), true);
  assert.deepEqual(pasteData(['九份'], ['金瓜石']), { s: 'ps', n: ['九份'], r: ['金瓜石'] });

  assert.equal(isPasteStep({ s: 'ps', n: [] }), false);
  assert.equal(isPasteStep({ s: 'ps', n: Array(13).fill('九份') }), false);
  assert.equal(isPasteStep({ s: 'ps', n: [123] }), false);
  assert.equal(isPasteStep({ s: 'rx', n: ['九份'] }), false);
});
