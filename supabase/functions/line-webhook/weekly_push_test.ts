import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { fetchGuides } from './suggest.ts';
import { isPushJob, pushJobRun } from './upkeep.ts';

type Result = { data: unknown; error: { code?: string; message: string } | null };

/** 只記錄呼叫了哪些篩選、依序回傳指定結果的假資料庫 */
function fakeDb(results: Result[]) {
  const queries: string[][] = [];
  const db = {
    from: () => {
      const calls: string[] = [];
      queries.push(calls);
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'in', 'or', 'order']) {
        q[m] = (...args: unknown[]) => {
          if (m !== 'select' && m !== 'order') calls.push(`${m}:${JSON.stringify(args)}`);
          return q;
        };
      }
      q.then = (ok: (r: Result) => unknown, fail: (e: unknown) => unknown) =>
        Promise.resolve(results[queries.length - 1]).then(ok, fail);
      return q;
    },
  };
  return { db: db as unknown as SupabaseClient, queries };
}

const row = { id: 48, title: '測試', stops: [{ seq: 2 }, { seq: 1 }] };
const timeout = { data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } };

Deno.test('每週推薦只讀指定的懶人包，仍限半日／一日', async () => {
  const { db, queries } = fakeDb([{ data: [row], error: null }]);
  const guides = await fetchGuides(db, { mode: 'day', ids: [48, 296, 48] });
  assertEquals(queries, [['in:["duration",["half","day"]]', 'in:["id",[48,296]]']]);
  assertEquals(guides[0].stops.map((s) => s.seq), [1, 2]);
});

Deno.test('指定懶人包時逾時會再試一次，第二次還逾時才丟錯', async () => {
  const once = fakeDb([timeout, { data: [row], error: null }]);
  assertEquals((await fetchGuides(once.db, { ids: [48] })).length, 1);
  const twice = fakeDb([timeout, timeout]);
  await assertRejects(async () => {
    try {
      await fetchGuides(twice.db, { ids: [48] });
    } catch (err) {
      throw new Error((err as { code: string }).code);
    }
  }, Error, '57014');
  assertEquals(twice.queries.length, 2);
});

Deno.test('整包讀取與其他錯誤不重試', async () => {
  const all = fakeDb([timeout]);
  await fetchGuides(all.db).catch(() => null);
  assertEquals(all.queries.length, 1);
  const denied = fakeDb([{ data: null, error: { code: '42501', message: 'denied' } }]);
  await fetchGuides(denied.db, { ids: [48] }).catch(() => null);
  assertEquals(denied.queries.length, 1);
});

Deno.test('推播只收得下每週去哪玩的排程名稱', () => {
  assertEquals(isPushJob('weekly-outing'), true);
  for (const bad of ['line-events-sync', '', 1, null, undefined]) assertEquals(isPushJob(bad), false);
});

Deno.test('推播結果換成執行紀錄：純文字送到也算有跑，有人沒送到算失敗', () => {
  assertEquals(pushJobRun([{ ok: true, status: 200 }], 3), { ok: true, detail: '已推播，卡片 3 張' });
  assertEquals(pushJobRun([{ ok: true, status: 200 }], 0), { ok: true, detail: '已推播，純文字' });
  assertEquals(pushJobRun([{ ok: true, status: 200 }, { ok: false, status: 429 }], 3), { ok: false, detail: 'LINE 推播失敗：HTTP 429' });
  assertEquals(pushJobRun([{ ok: false, status: 0 }], 0), { ok: false, detail: 'LINE 推播失敗：連線錯誤' });
});
