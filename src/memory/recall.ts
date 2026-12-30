import type { Space } from "../platform/space";
import type { Fact } from "./types";
import { closeness, unpack } from "./vectors";

const CANDIDATES = 40;
const MAX_SCAN = 5000;
const CLOSE_ENOUGH = 0.35;
const RANK_SOFTENER = 60;

const toSearch = (query: string) =>
  [...new Set(query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])]
    .slice(0, 24)
    .map((word) => `"${word}"*`)
    .join(" OR ");

async function findByWords({ store, workspace }: Space, query: string, topic: string | null): Promise<string[]> {
  const search = toSearch(query);
  if (!search) return [];
  const found = await store.all<{ fact: string }>(
    "SELECT fact FROM facts_search WHERE facts_search MATCH ? AND workspace = ? AND (? IS NULL OR topic = ?) ORDER BY rank LIMIT ?",
    `{text topic} : (${search})`, workspace, topic, topic, CANDIDATES,
  );
  return found.map(({ fact }) => fact);
}

async function findByMeaning({ store, workspace, embed }: Space, query: string, topic: string | null): Promise<string[]> {
  const [vector] = (await embed?.([query])) ?? [];
  if (!vector) return [];
  const length = Math.hypot(...vector) || 1;
  const wanted = Int8Array.from(vector, (value) => Math.round((value / length) * 127));
  const facts = await store.all<{ id: string; vector: string }>(
    "SELECT id, vector FROM facts WHERE workspace = ? AND status = 'current' AND vector IS NOT NULL AND (? IS NULL OR topic = ?) ORDER BY created_at DESC LIMIT ?",
    workspace, topic, topic, MAX_SCAN,
  );
  return facts
    .map(({ id, vector: packed }) => ({ id, score: closeness(unpack(packed), wanted) }))
    .filter(({ score }) => score >= CLOSE_ENOUGH)
    .sort((a, b) => b.score - a.score)
    .slice(0, CANDIDATES)
    .map(({ id }) => id);
}

function mergeRankings(rankings: string[][]): string[] {
  const scores = new Map<string, number>();
  for (const ranking of rankings) ranking.forEach((id, position) => scores.set(id, (scores.get(id) ?? 0) + 1 / (RANK_SOFTENER + position)));
  return [...scores].sort(([, a], [, b]) => b - a).map(([id]) => id);
}

export async function recall(space: Space, { query, topic, limit = 10 }: { query: string; topic?: string; limit?: number }): Promise<Fact[]> {
  await space.spend(space.workspace, "recalls", 1);
  const rankings = await Promise.all([findByWords(space, query, topic ?? null), findByMeaning(space, query, topic ?? null)]);
  const ids = mergeRankings(rankings).slice(0, limit);
  if (!ids.length) return [];
  const marks = ids.map(() => "?").join(", ");
  const facts = await space.store.all<Fact>(`SELECT * FROM facts WHERE id IN (${marks}) AND status = 'current' AND (expires_at IS NULL OR expires_at > ?)`, ...ids, Date.now());
  await space.store.run(`UPDATE facts SET uses = uses + 1 WHERE id IN (${marks})`, ...ids);
  return facts.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
}
