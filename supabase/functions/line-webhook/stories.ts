/** 📖 景點故事：一個地點寫一次、附出處的背景故事；推播時只讀，讀不到就當沒有，不影響推薦 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import type { GuideRow } from './suggest.ts';

export interface StorySource {
  title: string;
  url: string;
}

export interface PlaceStory {
  place_id: number;
  teaser: string;
  story: string;
  fun_fact: string | null;
  sources: StorySource[];
}

export interface GuideStories {
  /** 整條路線的開場（選填） */
  intro: { text: string; sources: StorySource[] } | null;
  /** 依路線順序、有故事的站；同一個地點出現兩次只算一次 */
  stops: { index: number; label: string; story: PlaceStory }[];
}

/** 資料庫已檢查過，這裡再擋一次：只留 https 出處，沒有出處的故事整則不用 */
function cleanSources(v: unknown): StorySource[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((s): s is StorySource =>
      !!s && typeof s === 'object' &&
      typeof (s as StorySource).title === 'string' && (s as StorySource).title.trim() !== '' &&
      typeof (s as StorySource).url === 'string' && /^https:\/\/\S+$/.test((s as StorySource).url)
    )
    .map((s) => ({ title: s.title.trim(), url: s.url }));
}

/** 「你知道嗎？…」開頭的去掉，卡片自己會加 */
export const teaserBody = (teaser: string) => teaser.trim().replace(/^你知道嗎[？?，,：:！!、\s]*/, '');

/**
 * 讀一條懶人包的故事。表還沒建、權限不對或網路錯都回 null（呼叫端當作沒有故事）；
 * 有表但這條沒寫故事回 { intro: null, stops: [] }
 */
export async function fetchGuideStories(db: SupabaseClient, guide: GuideRow): Promise<GuideStories | null> {
  const ids = [...new Set(guide.stops.map((s) => s.place?.id).filter((id): id is number => id != null))];
  try {
    const [places, intro] = await Promise.all([
      ids.length
        ? db.from('dating_map_place_stories').select('place_id,teaser,story,fun_fact,sources').in('place_id', ids)
        : Promise.resolve({ data: [], error: null }),
      db.from('dating_map_guide_stories').select('intro,sources').eq('guide_id', guide.id).maybeSingle(),
    ]);
    if (places.error) {
      console.error('[line-webhook] 景點故事讀取失敗', places.error.message);
      return null;
    }
    const byPlace = new Map<number, PlaceStory>();
    for (const row of (places.data ?? []) as PlaceStory[]) {
      const sources = cleanSources(row.sources);
      if (sources.length && row.story?.trim() && row.teaser?.trim()) byPlace.set(row.place_id, { ...row, sources });
    }
    const seen = new Set<number>();
    const stops: GuideStories['stops'] = [];
    guide.stops.forEach((s, index) => {
      const id = s.place?.id;
      const story = id != null ? byPlace.get(id) : undefined;
      if (!story || seen.has(id!)) return;
      seen.add(id!);
      stops.push({ index, label: s.label, story });
    });
    // 開場表讀不到只少開場，各站故事照用
    if (intro.error) console.error('[line-webhook] 路線故事讀取失敗', intro.error.message);
    const introRow = intro.error ? null : (intro.data as { intro: string; sources: unknown } | null);
    const introSources = cleanSources(introRow?.sources);
    return {
      intro: introRow?.intro?.trim() && introSources.length ? { text: introRow.intro.trim(), sources: introSources } : null,
      stops,
    };
  } catch (err) {
    console.error('[line-webhook] 景點故事讀取例外', err instanceof Error ? err.message : 'unknown');
    return null;
  }
}
