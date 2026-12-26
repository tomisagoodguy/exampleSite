/** 照片清單合併的檢查：npx -y tsx scripts/check-photo-index.ts */
import assert from 'node:assert/strict';
import { fitSize, FULL_EDGE, readTakenAt, stripJpegMetadata, THUMB_EDGE } from '../src/apps/adventure-map/photo-encode';
import { readAllPages } from '../src/apps/adventure-map/paging';
import { buildPhotoIndex, findLoose, findTrash, type PhotoRecord } from '../src/apps/adventure-map/photos';
import { inspectJpeg } from '../workers/photo-store/src/rules';

const API = 'https://photos.test';
const TOKEN = '123.abc';

let nextId = 1;
const record = (over: Partial<PhotoRecord> = {}): PhotoRecord => {
  const id = nextId++;
  return {
    id,
    object_key: `00000000-0000-4000-8000-${String(id).padStart(12, '0')}`,
    target_kind: 'place',
    target_id: 361,
    target_name: '小油坑',
    caption: '',
    bytes: 100,
    width: 1600,
    height: 1200,
    uploaded_by: '小黃',
    created_at: '2026-12-26T00:00:00Z',
    deleted_at: null,
    deleted_by: null,
    legacy_path: null,
    taken_at: null,
    ...over,
  };
};
const legacy = {
  '361': { files: ['02.jpg', '01.jpg'], captions: '01.jpg 冒煙\n02.jpg 合照' },
  'ach-18': { files: ['01.jpg', '02.jpg', '03.jpg'], captions: '' },
};
const index = (records: PhotoRecord[], token: string | null = TOKEN) =>
  buildPhotoIndex({ records, legacy, legacyBase: '/p/', api: API, token });

// 只有舊照片：跟原本一樣照檔名排
{
  const photos = index([]).get('361') || [];
  assert.deepEqual(photos.map((p) => [p.src, p.thumb, p.caption]), [
    ['/p/361/01.jpg', '/p/361/01.thumb.jpg', '冒煙'],
    ['/p/361/02.jpg', '/p/361/02.thumb.jpg', '合照'],
  ]);
}

// 新照片掛在地點與成就，網址帶通行碼；說明與紀錄帶得到
{
  const place = record({ caption: '新的' });
  const ach = record({ target_kind: 'achievement', target_id: 18 });
  const map = index([ach, place]);
  const last = map.get('361')?.at(-1);
  assert.equal(last?.src, `${API}/photos/${place.object_key}.jpg?t=${TOKEN}`);
  assert.equal(last?.thumb, `${API}/photos/${place.object_key}.thumb.jpg?t=${TOKEN}`);
  assert.equal(last?.caption, '新的');
  assert.equal(last?.record, place);
  assert.equal(map.get('ach-18')?.length, 4);
  assert.equal(map.get('361')?.length, 3, '地點與成就編號相同時不能混在一起');
}

// 沒有通行碼：網址仍要各自不同，相簿才不會把它們當成同一張
{
  const photos = index([record(), record()], null).get('361')!.slice(-2);
  assert.notEqual(photos[0].src, photos[1].src);
  assert.ok(photos.every((p) => p.src.startsWith(`${API}/photos/`)));
}

// 搬到一半：每張只出現一次、順序不變，說明以紀錄為準
{
  const moved = record({ target_kind: 'achievement', target_id: 18, legacy_path: 'ach-18/02.jpg', caption: '搬過' });
  const fresh = record({ target_kind: 'achievement', target_id: 18 });
  const photos = index([fresh, moved]).get('ach-18')!;
  assert.deepEqual(photos.map((p) => p.record?.id ?? p.src), ['/p/ach-18/01.jpg', moved.id, '/p/ach-18/03.jpg', fresh.id]);
  assert.equal(photos[1].caption, '搬過');
}

// 搬過去後丟進垃圾桶：原本的靜態檔也不能再出現
{
  const trashed = record({ target_kind: 'achievement', target_id: 18, legacy_path: 'ach-18/01.jpg', deleted_at: '2026-12-26T00:00:00Z' });
  const photos = index([trashed]).get('ach-18')!;
  assert.deepEqual(photos.map((p) => p.src), ['/p/ach-18/02.jpg', '/p/ach-18/03.jpg']);
}

// 搬過去後換地方：舊位置沒有、新位置有
{
  const moved = record({ target_id: 9, legacy_path: '361/01.jpg' });
  const map = index([moved]);
  assert.equal(map.get('361')?.length, 1);
  assert.deepEqual(map.get('9')?.map((p) => p.record?.id), [moved.id]);
}
assert.equal(index([record({ target_id: 5, deleted_at: '2026-12-26T00:00:00Z' })]).get('5'), undefined);

// 沒有掛在任何地方：地點或成就被刪掉的才算
{
  const onPlace = record({ target_id: 1 });
  const onAch = record({ target_kind: 'achievement', target_id: 1 });
  const gonePlace = record({ target_id: 2 });
  const goneAch = record({ target_kind: 'achievement', target_id: 2 });
  const trashed = record({ target_id: 2, deleted_at: '2026-12-26T00:00:00Z' });
  const all = [onPlace, onAch, gonePlace, goneAch, trashed];
  assert.deepEqual(findLoose(all, [1], [1]), [gonePlace, goneAch]);
  assert.deepEqual(findLoose(all, [], [1]), [goneAch], '地點沒讀到時不能把照片都當成沒掛');
  assert.deepEqual(findLoose(all, [1], []), [gonePlace]);
}

// 垃圾桶：滿 30 天就不能救回，不列出；最近刪的在前
{
  const now = Date.parse('2026-12-26T00:00:00Z');
  const ago = (hours: number) => new Date(now - hours * 3_600_000).toISOString();
  const almost = record({ deleted_at: ago(30 * 24 - 1) });
  const expired = record({ deleted_at: ago(30 * 24) });
  const recent = record({ deleted_at: ago(1) });
  assert.deepEqual(findTrash([almost, expired, recent, record()], now), [
    { record: recent, daysLeft: 30 },
    { record: almost, daysLeft: 1 },
  ]);
}

// 上傳前縮圖的尺寸：長邊 1600／400，不放大
for (const [input, full, thumb] of [
  [[4000, 3000], [1600, 1200], [400, 300]],
  [[3000, 4000], [1200, 1600], [300, 400]],
  [[800, 600], [800, 600], [400, 300]],
  [[300, 200], [300, 200], [300, 200]],
  [[9000, 2], [1600, 1], [400, 1]],
]) {
  assert.deepEqual(fitSize(input[0], input[1], FULL_EDGE), { width: full[0], height: full[1] });
  assert.deepEqual(fitSize(input[0], input[1], THUMB_EDGE), { width: thumb[0], height: thumb[1] });
}

// iPhone Safari 的 canvas 輸出會自帶 EXIF 與 Photoshop 區段：剝掉後 Worker 要收
{
  const seg = (marker: number, text: string) => [0xff, marker, 0, text.length + 2, ...[...text].map((c) => c.charCodeAt(0))];
  const build = (...extra: number[][]) => Uint8Array.from([
    0xff, 0xd8, ...seg(0xe0, 'JFIF'), ...extra.flat(),
    0xff, 0xc0, 0, 11, 8, 0, 20, 0, 10, 1, 1, 0x11, 0, 0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, 1, 0xff, 0, 2, 0xff, 0xd9,
  ]);
  const clean = build(seg(0xe2, 'ICC_PROFILE'));
  const safari = build(seg(0xe1, 'Exif..GPS'), seg(0xe2, 'ICC_PROFILE'), seg(0xed, 'Photoshop 3.0'));
  assert.equal(inspectJpeg(safari).ok, false);
  assert.deepEqual(stripJpegMetadata(safari), clean, '只拿掉拍攝資訊，色彩描述檔留著');
  assert.deepEqual(inspectJpeg(stripJpegMetadata(safari)), { ok: true, width: 10, height: 20 });
  assert.deepEqual(stripJpegMetadata(clean), clean);
  assert.throws(() => stripJpegMetadata(Uint8Array.from([1, 2, 3, 4])), /JPEG/);
}

// 拍照時間：JPEG 與 HEIC 都是同一段 EXIF，兩種位元組順序都要讀得到
{
  const exif = (tags: [number, string][], little: boolean) => {
    const buf = new Uint8Array(300);
    const v = new DataView(buf.buffer);
    v.setUint16(0, little ? 0x4949 : 0x4d4d);
    v.setUint16(2, 42, little);
    v.setUint32(4, 8, little);
    v.setUint16(8, 1, little);
    v.setUint16(10, 0x8769, little);
    v.setUint32(18, 40, little);
    v.setUint16(40, tags.length, little);
    tags.forEach(([tag, text], i) => {
      v.setUint16(42 + i * 12, tag, little);
      v.setUint32(50 + i * 12, 100 + i * 20, little);
      [...text].forEach((c, j) => (buf[100 + i * 20 + j] = c.charCodeAt(0)));
    });
    // 前面放一個假的 Exif 字樣，不能被騙
    return Uint8Array.from([0xff, 0xd8, ...Buffer.from('Exif\0\0xx'), ...Buffer.from('Exif\0\0'), ...buf]);
  };
  for (const little of [true, false]) {
    assert.equal(readTakenAt(exif([[0x9003, '2026:10:03 14:05:09']], little)), '2026-10-03T14:05:09');
    assert.equal(readTakenAt(exif([[0x9003, '0000:00:00 00:00:00'], [0x9004, '2026:10:04 01:02:03']], little)), '2026-10-04T01:02:03');
    assert.equal(readTakenAt(exif([[0x9003, '2026:02:30 14:05:09']], little)), null, '不存在的日期');
    assert.equal(readTakenAt(exif([[0x0132, '2026:10:03 14:05:09']], little)), null, '修改時間不算');
  }
  assert.equal(readTakenAt(exif([[0x9003, '2026:10:03 14:05:09']], true).slice(0, 60)), null, '截斷的檔案不能丟錯');
  assert.equal(readTakenAt(Uint8Array.from([1, 2, 3])), null);
}

async function checkPaging() {
  const all = Array.from({ length: 2345 }, (_, i) => ({ id: (i + 1) * 3 }));
  const asked: number[] = [];
  const read = (rows: { id: number }[], size: number) =>
    readAllPages(async (afterId, limit) => {
      asked.push(afterId);
      return rows.filter((r) => r.id > afterId).slice(0, limit);
    }, size);

  assert.deepEqual(await read(all, 1000), all, '超過 1000 筆不能漏');
  assert.deepEqual(asked, [0, 3000, 6000]);
  assert.equal((await read(all.slice(0, 1000), 1000)).length, 1000);
  assert.deepEqual(await read([], 1000), []);
  await assert.rejects(readAllPages(async (afterId) => {
    if (afterId) throw new Error('斷線');
    return all.slice(0, 1000);
  }, 1000), /斷線/, '讀到一半失敗要丟錯，不能回半份');

  // 讀第一頁之後有人刪掉前面的，後面的不能被跳過
  let rows = all;
  const got = await readAllPages(async (afterId, limit) => {
    const page = rows.filter((r) => r.id > afterId).slice(0, limit);
    rows = rows.slice(5);
    return page;
  }, 1000);
  assert.equal(got.length, all.length);
}

checkPaging().then(
  () => console.log('✓ 照片清單檢查通過'),
  (err) => {
    console.error(err);
    process.exitCode = 1;
  }
);
