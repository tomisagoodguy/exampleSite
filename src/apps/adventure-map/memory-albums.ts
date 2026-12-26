import {
  ACHIEVEMENT_BOOKS,
  ACHIEVEMENT_CATEGORY,
  type AchievementBook,
  type AchievementCategory,
} from './data';
import { collectPhotos, type Photo, type PhotoKey } from './photos';

export interface ThemeAlbumAchievement {
  id: number;
  category: AchievementCategory;
  placeIds: number[];
  unlocked: boolean;
}

export interface ThemeAlbum {
  book: AchievementBook;
  label: string;
  emoji: string;
  photos: Photo[];
}

export interface TimelineAchievement {
  id: number;
  title: string;
  emoji: string | null;
  placeIds: number[];
  unlocked: boolean;
  unlockDate: string | null;
}

export interface TimelinePlace {
  id: number;
  name: string;
  visitDate?: string | null;
}

export interface MemoryTimelineEntry {
  photo: Photo;
  title: string;
  emoji: string;
  date: string | null;
  dateType: 'taken' | 'visit' | 'unlock' | null;
}

export function buildThemeAlbums(
  achievements: readonly ThemeAlbumAchievement[],
  getPhotos: (keys: PhotoKey[]) => Photo[] = collectPhotos
): ThemeAlbum[] {
  return (Object.entries(ACHIEVEMENT_BOOKS) as [
    AchievementBook,
    (typeof ACHIEVEMENT_BOOKS)[AchievementBook],
  ][]).flatMap(([book, config]) => {
    const keys = new Set<PhotoKey>();
    for (const achievement of achievements) {
      if (!achievement.unlocked || ACHIEVEMENT_CATEGORY[achievement.category].book !== book) continue;
      keys.add(`ach-${achievement.id}`);
      achievement.placeIds.forEach((id) => keys.add(id));
    }

    const photoKeys = [...keys];
    const sources = new Set<string>();
    const photos = getPhotos(photoKeys).filter((photo) => {
      if (sources.has(photo.src)) return false;
      sources.add(photo.src);
      return true;
    });
    if (!photos.length) return [];

    return [{ book, label: config.label, emoji: config.emoji, photos }];
  });
}

function validDate(value: string | null | undefined): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== value ? null : value;
}

export function buildMemoryTimeline(
  achievements: readonly TimelineAchievement[],
  places: readonly TimelinePlace[],
  getPhotos: (keys: PhotoKey[]) => Photo[] = collectPhotos
): MemoryTimelineEntry[] {
  const placeById = new Map(places.map((place) => [place.id, place]));
  const entries = new Map<string, MemoryTimelineEntry>();

  const addPhotos = (
    keys: PhotoKey[],
    title: string,
    emoji: string,
    date: string | null | undefined,
    dateType: 'visit' | 'unlock'
  ) => {
    const normalizedDate = validDate(date);
    for (const photo of getPhotos(keys)) {
      if (!entries.has(photo.src)) {
        const taken = validDate(photo.record?.taken_at?.slice(0, 10));
        entries.set(photo.src, {
          photo,
          title,
          emoji,
          date: taken || normalizedDate,
          dateType: taken ? 'taken' : normalizedDate ? dateType : null,
        });
      }
    }
  };

  for (const achievement of achievements) {
    if (!achievement.unlocked) continue;
    addPhotos(
      [`ach-${achievement.id}`],
      achievement.title,
      achievement.emoji || '🏆',
      achievement.unlockDate,
      'unlock'
    );
    for (const placeId of achievement.placeIds) {
      const place = placeById.get(placeId);
      addPhotos(
        [placeId],
        place?.name || '地點回憶',
        '📍',
        place?.visitDate,
        'visit'
      );
    }
  }

  return [...entries.values()].sort((a, b) => {
    // 同一天：有拍照時間的照先後排
    if (a.date && b.date) return b.date.localeCompare(a.date) || (a.photo.record?.taken_at || '~').localeCompare(b.photo.record?.taken_at || '~') || a.photo.src.localeCompare(b.photo.src);
    if (a.date) return -1;
    if (b.date) return 1;
    return a.photo.src.localeCompare(b.photo.src);
  });
}
