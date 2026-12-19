import { assert, assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { dayKind, guideStopHonest, honestExtra, honestLine, honestNotes, HONEST_EXTRA_MAX } from './honest.ts';
import { checkupText, runCheckup, schedule, type CheckPlace } from './checkup.ts';
import { applyHonest, type PlanStop } from './dayplan.ts';
import { detailText } from './cards.ts';

const keys = (n: { key: string }[]) => n.map((x) => x.key);

Deno.test('誠實提醒：週末與國定連假算 busy，平日 weekday，沒日期 null', () => {
  assertEquals(dayKind('2026-12-19'), 'busy'); // 週六
  assertEquals(dayKind('2026-12-21'), 'weekday'); // 週一
  assertEquals(dayKind('2027-01-01'), 'busy'); // 元旦（週五，國定連假表裡）
  assertEquals(dayKind(null), null);
  assertEquals(dayKind('12/20'), null);
});

Deno.test('誠實提醒：要預約、免費但要預約、寫了不用預約就不提', () => {
  assertEquals(keys(honestNotes({ name: '某餐廳', category: 'food', texts: ['建議先訂位'] }, 'weekday')), ['book']);
  assertEquals(keys(honestNotes({ name: '導覽', category: 'museum', texts: ['免費參觀，需線上預約'] }, null)), ['free-book']);
  assertEquals(honestNotes({ name: '小館', category: 'food', texts: ['不用預約，直接去'] }, 'busy'), []);
  // 免費和預約不在同一句：只是要預約
  assertEquals(keys(honestNotes({ name: '海灘', category: 'scenery', texts: ['水上活動需另外預約收費；免費散步'] }, null)), ['book']);
  // DIY 沒寫也提醒
  assertEquals(honestNotes({ name: '陶藝教室', category: 'diy' }, null)[0].text, '體驗多半要先預約');
  // 米其林徽章
  assertEquals(keys(honestNotes({ name: '某店', category: 'food', badges: ['米其林一星'] }, null)), ['book']);
});

Deno.test('誠實提醒：排隊依日子多抓，不收訂位改成現場排', () => {
  const busy = honestNotes({ name: '牛肉麵', category: 'food', badges: ['必比登推介'] }, 'busy');
  assertEquals(busy.map((n) => [n.key, n.extra]), [['queue', 30]]);
  assertEquals(honestNotes({ name: '牛肉麵', category: 'food', texts: ['常大排長龍'] }, 'weekday')[0].extra, 15);
  assertEquals(honestNotes({ name: '牛肉麵', category: 'food', texts: ['常大排長龍'] }, null)[0].extra, 0);
  const walkIn = honestNotes({ name: '拉麵', category: 'food', texts: ['不接受訂位'] }, 'busy');
  assertEquals(keys(walkIn), ['walk-in']);
  assertMatch(walkIn[0].text, /不收訂位，要現場排/);
});

Deno.test('誠實提醒：老街夜市假日人多、平日不提；步道多抓 5 成（上限 45 分）', () => {
  assertEquals(honestNotes({ name: '大溪老街', category: 'shop' }, 'busy').map((n) => n.extra), [20]);
  assertEquals(honestNotes({ name: '大溪老街', category: 'shop' }, 'weekday'), []);
  assertEquals(honestNotes({ name: '大溪老街', category: 'shop' }, null)[0].extra, 0);
  assertEquals(honestNotes({ name: '金面山步道', category: 'scenery', baseMinutes: 120 }, 'weekday').map((n) => n.extra), [45]);
  assertEquals(honestNotes({ name: '金面山步道', category: 'scenery', baseMinutes: 60 }, 'weekday')[0].extra, 30);
  // 不是走路的
  assertEquals(honestNotes({ name: '步道咖啡', category: 'cafe' }, 'busy'), []);
  assertEquals(honestNotes({ name: '陽明山夜景', category: 'scenery', baseMinutes: 120 }, 'busy'), []);
});

Deno.test('誠實提醒：一站多抓有上限，整行文字', () => {
  const notes = honestNotes({ name: '十分瀑布步道', category: 'scenery', texts: ['假日人潮多'], baseMinutes: 120 }, 'busy');
  assert(honestExtra(notes) <= HONEST_EXTRA_MAX);
  assertEquals(honestExtra(notes), 60);
  assertMatch(honestLine(notes), /^🧭 假日常排隊，多抓 30 分・官方寫的步行時間/);
  assertEquals(honestLine([]), '');
});

const place = (id: number, name: string, category: string, extra: Partial<CheckPlace> = {}): CheckPlace => ({
  id, name, category, lat: 25.03 + id * 0.001, lng: 121.5, is_indoor: true, ...extra,
});

Deno.test('健檢：假日有排隊的站時間往後推，多一段 🧭 誠實提醒', () => {
  const places = [place(1, '名店', 'food', { badges: ['必比登推介'] }), place(2, '咖啡廳', 'cafe')];
  const plain = schedule(places);
  const sat = runCheckup('2026-12-19', places, () => null, null, false);
  const mon = runCheckup('2026-12-21', places, () => null, null, false);
  assertEquals(sat.rows[1].arrive - plain.rows[1].arrive, 30);
  assertEquals(mon.rows[1].arrive - plain.rows[1].arrive, 15);
  const text = checkupText(sat);
  assertMatch(text, /🧭 誠實提醒\n・名店：假日常排隊，多抓 30 分/);
  // 平常沒提醒的行程不多這段
  assert(!checkupText(runCheckup('2026-12-19', [place(3, '咖啡廳', 'cafe')], () => null, null, false)).includes('🧭'));
});

Deno.test('健檢：地點備註寫要預約也會列出來', () => {
  const c = runCheckup('2026-12-21', [place(1, '小餐館', 'food', { note: '只收預約，週末常額滿' })], () => null, null, false);
  assertEquals(c.findings.filter((f) => f.severity === 'honest').map((f) => f.text), ['小餐館：要先預約或訂位']);
});

Deno.test('排一天：誠實提醒跟健檢同一支，待的時間加上多抓的', () => {
  const stop = (name: string, category: string, minutes: number, texts: string[] = []): PlanStop => ({
    place: { id: name.length, name, category, lat: 25, lng: 121.5, is_indoor: false, liked_by: null, status: null, area: null },
    act: 'nature', minutes, cost: 0, costFrom: 'estimate', hint: null, texts,
  });
  const [trail, street, calm] = applyHonest(
    [stop('象山親山步道', 'scenery', 120), stop('深坑老街', 'shop', 60), stop('河濱公園', 'walk', 60)],
    'busy',
  );
  assertEquals([trail.minutes, street.minutes, calm.minutes], [165, 80, 60]);
  assertEquals(calm.honest, undefined);
  assertEquals(keys(street.honest!), ['crowd']);
  // 備註從 notes 帶進來
  const [noted] = applyHonest([stop('餐廳', 'food', 80)], 'weekday', new Map([[2, '要先訂位']]));
  assertEquals(keys(noted.honest!), ['book']);
});

Deno.test('懶人包：網頁每站與 LINE「📖 詳細」用同一支 guideStopHonest', () => {
  const s = { seq: 1, label: '九份老街', time_text: null, transit: null, tip: '假日人潮多', must_try: null, cost: null, place: null };
  assertEquals(guideStopHonest(s).map((n) => n.text), ['熱門，假日常要排隊']);
  const text = detailText({ id: 1, title: '九份半日', summary: null, stops: [s] } as unknown as Parameters<typeof detailText>[0]);
  assertMatch(text, /🧭 熱門，假日常要排隊/);
});
