import { newId } from "../platform/crypto";
import { Problem } from "../platform/fields";
import type { Services, Space } from "../platform/space";
import type { Fact, FactStatus } from "./types";
import { pack } from "./vectors";

const DAY = 24 * 60 * 60_000;
export const GENERAL = "General";

const COLUMNS = "id, workspace, topic, text, source, author, status, replaces, uses, created_at, ended_at, expires_at";

export const showFact = (fact: Fact) => ({
  id: fact.id,
  text: fact.text,
  topic: fact.topic,
  source: fact.source,
  author: fact.author,
  status: fact.status,
  replaces: fact.replaces,
  createdAt: fact.created_at,
  expiresAt: fact.expires_at,
});

export async function getFact({ store, workspace }: Space, id: string): Promise<Fact> {
  const fact = await store.first<Fact>(`SELECT ${COLUMNS} FROM facts WHERE id = ? AND workspace = ?`, id, workspace);
  if (!fact) throw new Problem(404, "This fact doesn’t exist.");
  return fact;
}

interface Filter {
  topic?: string;
  past?: boolean;
  before?: number;
  limit?: number;
}

export const listFacts = ({ store, workspace }: Space, { topic, past = false, before, limit = 50 }: Filter = {}) =>
  store.all<Fact>(
    `SELECT ${COLUMNS} FROM facts WHERE workspace = ? AND status ${past ? "<>" : "="} 'current' AND (? IS NULL OR topic = ?) AND created_at < ? ORDER BY ${past ? "ended_at" : "created_at"} DESC, id LIMIT ?`,
    workspace, topic ?? null, topic ?? null, before ?? Number.MAX_SAFE_INTEGER, limit,
  );

export const listTopics = ({ store, workspace }: Space) =>
  store.all<{ topic: string; total: number }>("SELECT topic, count(*) AS total FROM facts WHERE workspace = ? AND status = 'current' GROUP BY topic ORDER BY total DESC, topic LIMIT 100", workspace);

export async function listHistory(space: Space, fact: Fact): Promise<Fact[]> {
  const history: Fact[] = [];
  let id = fact.replaces;
  while (id && history.length < 50) {
    const earlier = await space.store.first<Fact>(`SELECT ${COLUMNS} FROM facts WHERE id = ? AND workspace = ?`, id, space.workspace);
    if (!earlier) break;
    history.push(earlier);
    id = earlier.replaces;
  }
  return history;
}

export const findReplacement = ({ store, workspace }: Space, id: string) => store.first<Fact>(`SELECT ${COLUMNS} FROM facts WHERE replaces = ? AND workspace = ?`, id, workspace);

const retire = ({ store }: Services, id: string, status: FactStatus) => [
  store.query("UPDATE facts SET status = ?, ended_at = ?, vector = NULL WHERE id = ? AND status = 'current'", status, Date.now(), id),
  store.query("DELETE FROM facts_search WHERE fact = ?", id),
];

const findTwin = ({ store, workspace }: Space, topic: string, text: string) =>
  store.first<Fact>(`SELECT ${COLUMNS} FROM facts WHERE workspace = ? AND topic = ? AND status = 'current' AND lower(text) = lower(?)`, workspace, topic, text);

export interface NewFact {
  text: string;
  topic?: string;
  source?: string;
  author?: string;
  expiresInDays?: number;
  replaces?: string;
}

const toLine = (text: string) => text.replace(/\s+/g, " ").trim();

export async function remember(space: Space, input: NewFact): Promise<Fact> {
  const { store, workspace } = space;
  const old = input.replaces ? await getFact(space, input.replaces) : null;
  if (old && old.status !== "current") throw new Problem(409, "This fact was already replaced or forgotten.", "replaces");

  const text = toLine(input.text);
  const topic = toLine(input.topic ?? old?.topic ?? GENERAL);
  const twin = await findTwin(space, topic, text);
  if (twin) return twin;

  await space.spend(workspace, "facts", 1);
  const [vector] = (await space.embed?.([`${topic}: ${text}`])) ?? [];
  const id = newId("fact");
  const now = Date.now();
  await store.batch([
    ...(old ? retire(space, old.id, "replaced") : []),
    store.query(
      "INSERT INTO facts (id, workspace, topic, text, source, author, replaces, vector, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      id, workspace, topic, text, input.source ?? null, input.author ?? space.actor, old?.id ?? null, vector ? pack(vector) : null, now, input.expiresInDays ? now + input.expiresInDays * DAY : null,
    ),
    store.query("INSERT INTO facts_search (text, topic, fact, workspace) VALUES (?, ?, ?, ?)", text, topic, id, workspace),
  ]);
  await space.tell(workspace, { type: old ? "fact.replaced" : "fact.added", title: text, detail: topic, path: `/facts/${id}`, subject: id });
  return getFact(space, id);
}

export async function forget(space: Space, id: string) {
  const fact = await getFact(space, id);
  if (fact.status !== "current") throw new Problem(409, "This fact is already in the past.");
  await space.store.batch(retire(space, id, "forgotten"));
}

export async function erase(space: Space, id: string) {
  await getFact(space, id);
  await space.store.batch([space.store.query("DELETE FROM facts_search WHERE fact = ?", id), space.store.query("DELETE FROM facts WHERE id = ?", id)]);
}

export async function restore(space: Space, id: string): Promise<Fact> {
  const fact = await getFact(space, id);
  if (fact.status === "current") return fact;
  const current = await findReplacement(space, id);
  return remember(space, { text: fact.text, topic: fact.topic, source: fact.source ?? undefined, author: fact.author, replaces: current?.status === "current" ? current.id : undefined });
}

export async function work(services: Services) {
  const expired = await services.store.all<{ id: string }>("SELECT id FROM facts WHERE status = 'current' AND expires_at < ? LIMIT 200", Date.now());
  await services.store.batch(expired.flatMap(({ id }) => retire(services, id, "expired")));
}
