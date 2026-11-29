/** Transitive prerequisite traversal shared by recommendations and learning access. */
export function unmetPrerequisites(
  topicId: string,
  edges: { topicId: string; prerequisiteId: string }[],
  ratings: Map<string, number>,
  threshold = 1300,
): string[] {
  const parents = new Map<string, string[]>();
  for (const edge of edges) {
    parents.set(edge.topicId, [...(parents.get(edge.topicId) ?? []), edge.prerequisiteId]);
  }
  const seen = new Set<string>([topicId]);
  const missing = new Set<string>();
  const queue = [...(parents.get(topicId) ?? [])];
  while (queue.length) {
    const id = queue.pop()!;
    if (id === topicId) missing.add(id); // Fail closed on corrupted cyclic data.
    if (seen.has(id)) continue;
    seen.add(id);
    if ((ratings.get(id) ?? 1200) < threshold) missing.add(id);
    queue.push(...(parents.get(id) ?? []));
  }
  return [...missing].sort();
}
