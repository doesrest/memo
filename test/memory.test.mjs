import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { listen, startApp } from "./helpers.mjs";

const WORDS = ["money", "invoice", "bill", "holiday", "vacation", "color", "blue"];
const MEANINGS = { money: 0, invoice: 0, bill: 0, holiday: 1, vacation: 1, color: 2, blue: 2 };

let app;
let ai;
let thought = { facts: [] };

const toVector = (text) => {
  const vector = Array(256).fill(0);
  for (const word of WORDS) if (text.toLowerCase().includes(word)) vector[MEANINGS[word]] = 1;
  if (!vector.some(Boolean)) vector[10 + (text.length * 7 + text.charCodeAt(0)) % 200] = 1;
  return vector;
};

before(async () => {
  ai = await listen(({ request, body }) => {
    if (request.url === "/v1/embeddings") return { body: { data: body.input.map((text) => ({ embedding: toVector(text) })) } };
    return { body: { choices: [{ message: { content: `Here: ${JSON.stringify(thought)}` } }] } };
  });
  app = await startApp({ env: { AI_URL: `${ai.url}/v1`, AI_KEY: "key", AI_MODEL: "small", AI_EMBEDDING_MODEL: "tiny" } });
});

after(async () => {
  await app.close();
  await ai.close();
});

const remember = async (input) => (await app.api("POST", "/facts", input)).body;
const recall = async (query, topic = "") => (await app.api("GET", `/recall?${new URLSearchParams({ query, ...(topic && { topic }) })}`)).body.facts.map(({ text }) => text);

test("facts are found by words and by meaning", async () => {
  await remember({ text: "Northwind gets its invoice on the 1st", topic: "Northwind", source: "Contract, page 4", author: "Scout" });
  await remember({ text: "Ana is on holiday in August", topic: "Northwind" });
  await remember({ text: "The logo is blue", topic: "Brand" });
  assert.equal((await recall("When does Northwind pay the bill?"))[0], "Northwind gets its invoice on the 1st");
  assert.deepEqual(await recall("vacation"), ["Ana is on holiday in August"]);
  assert.deepEqual(await recall("logo", "Brand"), ["The logo is blue"]);
  assert.deepEqual(await recall('"*) OR zzz --'), []);
});

test("the same fact is kept once", async () => {
  const first = await remember({ text: "Meetings are on  Mondays" });
  const second = await remember({ text: "meetings are on mondays" });
  assert.equal(first.id, second.id);
  assert.equal(first.topic, "General");
});

test("a new version replaces the old one and keeps its history", async () => {
  const old = await remember({ text: "The contact is Tom", topic: "Northwind", source: "Email" });
  const current = await remember({ text: "The contact is Ana", replaces: old.id });
  assert.equal(current.topic, "Northwind");
  assert.ok(!(await recall("contact")).includes("The contact is Tom"));
  const { body } = await app.api("GET", `/facts/${current.id}`);
  assert.deepEqual(body.history.map(({ text, status }) => [text, status]), [["The contact is Tom", "replaced"]]);
  assert.equal((await app.api("POST", "/facts", { text: "Again", replaces: old.id })).status, 409);

  await app.api("POST", `/facts/${old.id}/restore`);
  const texts = await recall("contact");
  assert.ok(texts.includes("The contact is Tom") && !texts.includes("The contact is Ana"));
});

test("forgotten facts are out of reach for agents, and erased ones are gone", async () => {
  const { id } = await remember({ text: "The door code is written down", topic: "Office" });
  await app.api("POST", `/facts/${id}/forget`);
  assert.deepEqual(await recall("door code"), []);
  assert.ok((await app.api("GET", "/facts?past=true")).body.facts.some((fact) => fact.id === id));
  await app.api("DELETE", `/facts/${id}`);
  assert.equal((await app.api("GET", `/facts/${id}`)).status, 404);
});

test("Memo learns facts from text, and a person chooses what to keep", async () => {
  thought = { facts: [{ text: "The launch is on March 3", topic: "Launch" }, { text: "Prices end in 9", topic: "Shop" }, { text: "" }, null] };
  const { body } = await app.api("POST", "/learn", { text: "Long notes", source: "Notes" });
  assert.deepEqual(body.facts.map(({ text, source }) => [text, source]), [["The launch is on March 3", "Notes"], ["Prices end in 9", "Notes"]]);

  thought = { facts: [{ text: "Lunch is at noon", topic: "Office" }] };
  const page = await (await app.post("/learn", { text: "More notes" })).text();
  assert.match(page, /Lunch is at noon/);
  assert.deepEqual(await recall("lunch"), []);
  await app.post("/learn/keep", { fact: "Office\u001fLunch is at noon" });
  assert.deepEqual(await recall("lunch"), ["Lunch is at noon"]);
});

test("an agent can’t forget or erase", async () => {
  const key = await app.createKey("agent");
  const { id } = await remember({ text: "Keep me" });
  assert.equal((await app.api("POST", `/facts/${id}/forget`, {}, key)).status, 403);
  assert.equal((await app.api("DELETE", `/facts/${id}`, null, key)).status, 403);
  assert.equal((await app.api("GET", `/facts/${id}`, null, key)).status, 200);
});

test("every page opens and needs a session", async () => {
  const [{ id }] = (await app.api("GET", "/facts")).body.facts;
  for (const path of ["/facts", "/facts?q=invoice", "/facts?topic=Brand", "/facts/new", `/facts/${id}`, `/facts/${id}/edit`, "/learn", "/past", "/settings"]) {
    assert.equal((await app.get(path)).status, 200, path);
    assert.equal((await fetch(app.url + path, { redirect: "manual" })).headers.get("location"), "/login", path);
  }
});
