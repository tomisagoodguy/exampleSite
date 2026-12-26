/**
 * PostgREST 一次最多回 1000 筆且不報錯，超過要分頁。
 * 用「上一頁最後一個 id 之後」往下讀，讀到一半有人刪資料也不會漏；任何一頁失敗就整個丟錯。
 */
export async function readAllPages<T extends { id: number }>(
  readPage: (afterId: number, limit: number) => Promise<T[]>,
  size = 1000
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const page = await readPage(rows.length ? rows[rows.length - 1].id : 0, size);
    rows.push(...page);
    if (page.length < size) return rows;
  }
}
