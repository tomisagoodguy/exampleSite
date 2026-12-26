import assert from 'node:assert/strict';
import { buildMemoryTimeline, buildThemeAlbums } from '../src/apps/adventure-map/memory-albums';
import type { Photo, PhotoKey } from '../src/apps/adventure-map/photos';

const travelPhoto: Photo = {
  src: '/adventure-map/photos/ach-1/01.jpg',
  thumb: '/adventure-map/photos/ach-1/01.thumb.jpg',
  caption: '旅行成就',
};
const sharedPlacePhoto: Photo = {
  src: '/adventure-map/photos/10/01.jpg',
  thumb: '/adventure-map/photos/10/01.thumb.jpg',
  caption: '共同地點',
};
const lockedPhoto: Photo = {
  src: '/adventure-map/photos/ach-2/01.jpg',
  thumb: '/adventure-map/photos/ach-2/01.thumb.jpg',
  caption: '尚未解鎖',
};
const photosByKey = new Map<string, Photo[]>([
  ['ach-1', [travelPhoto]],
  ['10', [sharedPlacePhoto]],
  ['ach-2', [lockedPhoto]],
]);
const requestedKeys: string[] = [];
const getPhotos = (keys: PhotoKey[]) =>
  keys.flatMap((key) => {
    requestedKeys.push(String(key));
    return photosByKey.get(String(key)) || [];
  });

const albums = buildThemeAlbums([
  { id: 1, category: 'nature', placeIds: [10], unlocked: true },
  { id: 2, category: 'festival', placeIds: [20], unlocked: false },
  { id: 3, category: 'outing', placeIds: [10], unlocked: true },
  { id: 4, category: 'eat', placeIds: [], unlocked: true },
], getPhotos);

assert.deepEqual(albums.map((album) => album.book), ['travel', 'together']);
assert.deepEqual(albums[0].photos.map((photo) => photo.src), [
  travelPhoto.src,
  sharedPlacePhoto.src,
]);
assert.deepEqual(albums[1].photos.map((photo) => photo.src), [sharedPlacePhoto.src]);
assert.equal(requestedKeys.includes('ach-2'), false);

const emptyAlbums = buildThemeAlbums([
  { id: 5, category: 'festival', placeIds: [], unlocked: true },
], () => []);
assert.deepEqual(emptyAlbums, []);

const datedAchievementPhoto: Photo = {
  src: '/adventure-map/photos/ach-6/01.jpg',
  thumb: '/adventure-map/photos/ach-6/01.thumb.jpg',
  caption: '成就解鎖',
};
const invalidDatePhoto: Photo = {
  src: '/adventure-map/photos/11/01.jpg',
  thumb: '/adventure-map/photos/11/01.thumb.jpg',
  caption: '日期無效',
};
const noDatePhoto: Photo = {
  src: '/adventure-map/photos/12/01.jpg',
  thumb: '/adventure-map/photos/12/01.thumb.jpg',
  caption: '',
};
const timelinePhotos = new Map<string, Photo[]>([
  ['ach-6', [datedAchievementPhoto]],
  ['10', [sharedPlacePhoto]],
  ['11', [invalidDatePhoto]],
  ['12', [noDatePhoto]],
  ['ach-7', [lockedPhoto]],
]);
const timeline = buildMemoryTimeline([
  {
    id: 6,
    title: '最近完成',
    emoji: '🏆',
    placeIds: [10, 11],
    unlocked: true,
    unlockDate: '2026-10-08',
  },
  {
    id: 7,
    title: '尚未解鎖',
    emoji: '🔒',
    placeIds: [10, 12],
    unlocked: false,
    unlockDate: null,
  },
  {
    id: 8,
    title: '再次連結同一地點',
    emoji: '📍',
    placeIds: [10, 12],
    unlocked: true,
    unlockDate: null,
  },
], [
  { id: 10, name: '共同地點', visitDate: '2026-10-03' },
  { id: 11, name: '錯誤日期', visitDate: '2026-02-30' },
  { id: 12, name: '無日期地點' },
], (keys) => keys.flatMap((key) => timelinePhotos.get(String(key)) || []));

assert.deepEqual(timeline.slice(0, 2).map((entry) => entry.photo.src), [
  datedAchievementPhoto.src,
  sharedPlacePhoto.src,
]);
assert.deepEqual(timeline.slice(0, 2).map((entry) => entry.dateType), ['unlock', 'visit']);
assert.deepEqual(timeline.filter((entry) => entry.date === null).map((entry) => entry.photo.src), [
  invalidDatePhoto.src,
  noDatePhoto.src,
]);
assert.equal(timeline.some((entry) => entry.photo.src === lockedPhoto.src), false);
assert.equal(new Set(timeline.map((entry) => entry.photo.src)).size, timeline.length);

// 有拍照時間就用拍攝日期，同一天照先後排；沒有的照舊
{
  const shot = (src: string, taken_at: string | null) => ({ src, thumb: src, caption: '', record: { taken_at } }) as Photo;
  const photos = [shot('c', '2026-09-20T18:00:00'), shot('b', '2026-09-20T09:00:00'), shot('a', null)];
  const list = buildMemoryTimeline([{ id: 1, title: 't', emoji: '🏆', placeIds: [], unlocked: true, unlockDate: '2026-10-08' }], [], () => photos);
  assert.deepEqual(list.map((e) => [e.photo.src, e.date, e.dateType]), [
    ['a', '2026-10-08', 'unlock'],
    ['b', '2026-09-20', 'taken'],
    ['c', '2026-09-20', 'taken'],
  ]);
}

console.log('✓ check-achievement-memory-albums passed');
