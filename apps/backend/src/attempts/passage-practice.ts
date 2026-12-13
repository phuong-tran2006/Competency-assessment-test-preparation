/** Short practice sets must not isolate a reading item that has no stem/passage. */

export const SMALL_PRACTICE_COUNT = 30;

const DEPENDENT_STEM =
  /văn bản|bài viết|đoạn văn|đoạn trích|theo tác giả|tác giả (thể hiện|muốn|nhấn mạnh)|ý chính của (bài|đoạn)|dựa vào (đoạn|văn bản|thông tin)|theo lập luận|chỗ trống|câu nào (sau đây )?(đúng|sai|không phù hợp) với/i;

const PASSAGE_MARK =
  /VĂN BẢN|Dựa vào thông tin dưới đây|Read the passage|để trả lời (các )?câu/i;

export function hasEmbeddedPassage(content: string): boolean {
  const text = content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return text.length >= 400 || PASSAGE_MARK.test(content);
}

export function isIncompleteStem(content: string): boolean {
  const text = content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return false;
  return DEPENDENT_STEM.test(text) && !hasEmbeddedPassage(content);
}

export function passageKey(content: string): string | null {
  if (!hasEmbeddedPassage(content)) return null;
  const text = content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return text.slice(0, 280);
}

export function selectPracticeSet(
  rows: Array<{ id: string; content?: string | null }>,
  rankedIds: string[],
  count: number,
): string[] {
  const limit = Math.max(0, count);
  const byId = new Map(rows.map((row) => [row.id, row]));
  const dropOrphans = count < SMALL_PRACTICE_COUNT;

  const byKey = new Map<string, string[]>();
  for (const row of rows) {
    const key = passageKey(row.content ?? '');
    if (!key) continue;
    const list = byKey.get(key) ?? [];
    list.push(row.id);
    byKey.set(key, list);
  }

  const out: string[] = [];
  const used = new Set<string>();
  const add = (id: string) => {
    if (used.has(id) || out.length >= limit || !byId.has(id)) return;
    used.add(id);
    out.push(id);
  };

  const consider = (id: string) => {
    if (out.length >= limit || used.has(id) || !byId.has(id)) return;
    const content = byId.get(id)?.content ?? '';
    if (dropOrphans && isIncompleteStem(content)) return;
    const key = dropOrphans ? passageKey(content) : null;
    if (key) {
      const siblings = byKey.get(key) ?? [id];
      const ordered = [
        id,
        ...rankedIds.filter((other) => other !== id && siblings.includes(other)),
        ...siblings.filter((other) => other !== id && !rankedIds.includes(other)),
      ];
      for (const sibling of ordered) add(sibling);
    } else {
      add(id);
    }
  };

  for (const id of rankedIds) consider(id);
  // Proportional ranking for a 1-question set can pick only an incomplete stem.
  if (out.length < limit) {
    for (const row of rows) consider(row.id);
  }
  return out;
}
