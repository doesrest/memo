import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { after, before, test } from "node:test";
import { promisify } from "node:util";
import { importSource, startApp } from "./helpers.mjs";

const { Memo, MemoError } = await importSource("sdk/typescript/src/index.ts");

let app;

before(async () => {
  app = await startApp();
});

after(() => app.close());

const python = async (script) => (await promisify(execFile)("python3", ["-c", script], { env: { ...process.env, PYTHONPATH: "sdk/python", PYTHONDONTWRITEBYTECODE: "1" } })).stdout;

test("the TypeScript SDK remembers, corrects and forgets", async () => {
  const memo = new Memo({ key: app.key, url: app.url });
  const old = await memo.facts.remember({ text: "The office is in Gdansk", topic: "Office" });
  const fact = await memo.facts.remember({ text: "The office is in Warsaw", topic: "Office", replaces: old.id });
  assert.deepEqual((await memo.facts.recall({ query: "Where is the office?" })).map(({ id }) => id), [fact.id]);
  assert.equal((await memo.facts.get(fact.id)).history[0].id, old.id);
  assert.deepEqual(await memo.topics.list(), [{ name: "Office", facts: 1 }]);
  assert.equal(await memo.facts.forget(fact.id), true);
  assert.equal(await memo.facts.erase(fact.id), true);
  await assert.rejects(memo.facts.get(fact.id), (error) => error instanceof MemoError && error.status === 404);
});

test("the Python SDK does the same", async () => {
  const stdout = await python(`
from doesrest_memo import Memo, MemoError
memo = Memo("${app.key}", url="${app.url}")
fact = memo.facts.remember("Ana likes short emails", topic="Ana", expires_in_days=30)
print(memo.facts.recall("How does Ana like emails?")[0]["text"], fact["expiresAt"] > 0)
print(len(memo.facts.list(topic="Ana")), memo.facts.forget(fact["id"]))
try:
    memo.facts.remember("")
except MemoError as error:
    print(error.status, error.field)
`);
  assert.equal(stdout, "Ana likes short emails True\n1 True\n400 text\n");
});
