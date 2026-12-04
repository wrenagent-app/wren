// Memory facts: lookup helpers shared by the REST routes and the terminal chat.
const STOP = new Set('the a an and or of to in on for is are was were be it this that with my me i you your what how why when which who does do can at as by from about'.split(' '));

export function terms(s) {
  return [...new Set(String(s || '').toLowerCase().split(/[^a-z0-9_$.]+/).filter((w) => w.length > 1 && !STOP.has(w)))];
}

export function rowToMemory(r) {
  return { id: r.id, text: r.text, tags: JSON.parse(r.tags || '[]'), source: r.source, createdAt: new Date(r.created_at).toISOString(), updatedAt: new Date(r.updated_at).toISOString() };
}

/** Rank a user's memories against a query by term overlap (tags weigh double), recency as tie-breaker. */
export function relevantMemories(db, userId, query, limit = 8) {
  const rows = db.prepare('SELECT * FROM memories WHERE user_id = ? ORDER BY created_at DESC LIMIT 1000').all(userId);
  const q = terms(query);
  const scored = rows.map((r, idx) => {
    const t = new Set(terms(r.text));
    const tags = JSON.parse(r.tags || '[]').map((x) => String(x).toLowerCase());
    let score = 0;
    for (const w of q) { if (t.has(w)) score += 1; if (tags.includes(w)) score += 2; }
    return { r, score, idx };
  });
  const hits = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score || a.idx - b.idx);
  // If nothing matches, fall back to the most recent facts so the model still has some context.
  const chosen = (hits.length ? hits : scored).slice(0, limit);
  return chosen.map((s) => rowToMemory(s.r));
}
