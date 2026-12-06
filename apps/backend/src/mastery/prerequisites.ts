type Edge = { topicId: string; prerequisiteId: string };

/** Iterative DFS: a shared ancestor is valid; a back edge anywhere is a cycle. */
export function prerequisiteGraph(root: string, edges: Edge[]) {
  const parents = new Map<string, string[]>();
  for (const edge of edges) {
    const list = parents.get(edge.topicId) ?? [];
    list.push(edge.prerequisiteId);
    parents.set(edge.topicId, list);
  }
  const ancestors = new Set<string>();
  const cyclic = new Set<string>();
  const state = new Map<string, number>();
  const stack = [{ id: root, exit: false }];
  while (stack.length) {
    const frame = stack.pop()!;
    if (frame.exit) { state.set(frame.id, 2); continue; }
    if (state.get(frame.id) === 1) { cyclic.add(frame.id); continue; }
    if (state.get(frame.id) === 2) continue;
    state.set(frame.id, 1);
    stack.push({ id: frame.id, exit: true });
    for (const id of parents.get(frame.id) ?? []) {
      ancestors.add(id);
      stack.push({ id, exit: false });
    }
  }
  return { ancestors, cyclic };
}

/** Recommendations and learning access fail closed on incomplete/cyclic graphs. */
export function unmetPrerequisites(topicId: string, edges: Edge[], ratings: Map<string, number>, threshold = 1300): string[] {
  const { ancestors, cyclic } = prerequisiteGraph(topicId, edges);
  const missing = new Set(cyclic);
  for (const id of ancestors) {
    const rating = ratings.get(id) ?? 1200;
    if (!Number.isFinite(rating) || rating < threshold) missing.add(id);
  }
  if (ancestors.has(topicId)) missing.add(topicId);
  return [...missing].sort();
}
