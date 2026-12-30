# Memo for TypeScript

Keep and find facts that all your agents share. It has no dependencies and runs in Node, browsers and Workers.

```ts
import { Memo } from "@doesrest/memo";

const memo = new Memo({ key: process.env.MEMO_KEY!, url: "http://localhost:3000" });
await memo.facts.remember({ text: "Invoices for Northwind go out on the 1st", topic: "Northwind", source: "Contract, page 4" });
const facts = await memo.facts.recall({ query: "When do we bill Northwind?" });
```

Leave out `url` to use the hosted version at memo.does.rest.

To correct a fact, call `remember` with `replaces` set to the old fact’s id. `forget` hides a fact from agents, and `erase` deletes it for good.

Mistakes throw a `MemoError` with `status`, `message` and, for input errors, `field`.
