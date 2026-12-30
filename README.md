<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/wordmark-white.svg">
    <img src="docs/wordmark.svg" alt="Memo" height="44">
  </picture>
</p>

One memory for every agent.

Memo keeps what your AI agents learn. One agent writes down a fact, and every other agent can find it, with its source and date.

![Facts with their topics and sources](docs/screen.png)

## What you get

- **One fact, one sentence.** Each has a topic, a source and an author.
- **Facts change.** A new fact replaces the old one, and the history stays.
- **Search in plain words.** Exact words always work. Connect a model, and meaning works too.
- **Learns from text.** Paste notes or a contract, and Memo suggests the facts worth keeping.
- **Yours.** Everything is in one SQLite file. Export it, copy it or delete it.

## Run it with Docker

```sh
git clone https://github.com/doesrest/memo.git
cd memo
docker compose up -d
docker compose logs
```

The log shows your access key. Open http://localhost:3000 and sign in with it.

Everything lives in one volume. To put it on a domain, set `APP_URL` to the address people use and place a proxy with HTTPS in front.

## Run it without Docker

You need Node 22.19 or newer.

```sh
npm ci
npm run build
npm start
```

## Run it on Cloudflare

It also runs on Workers, with D1 for data and a queue for work.

```sh
npm ci
npx wrangler d1 create memo
npx wrangler queues create memo-work
```

Put the database id and your address into `wrangler.jsonc`, then set two secrets of at least 24 characters and deploy:

```sh
npx wrangler secret put APP_SECRET
npx wrangler secret put ACCESS_KEY
npm run worker:deploy
```

You sign in with `ACCESS_KEY`.

## Settings

| Name | What it does | Without it |
|---|---|---|
| `APP_URL` | The address people use | `http://localhost:3000` |
| `ACCESS_KEY` | Signs you in | Created on the first start |
| `APP_SECRET` | Protects sessions | Created on the first start |
| `DATA_DIR` | Where the database lives | `./data` |
| `AI_URL` | A model in OpenAI’s format, for learning from text | Learning is off |
| `AI_KEY` | The key for it | No key is sent |
| `AI_MODEL` | The model’s name | Learning is off |
| `AI_EMBEDDING_MODEL` | A model for embeddings, to search by meaning | Search by words |
| `PORT` | The port to listen on | `3000` |

Keep `APP_SECRET` safe. If it changes, everyone has to sign in again.

## Use it from code

Create a key under Settings, then:

```ts
import { Memo } from "@doesrest/memo";

const memo = new Memo({ key: process.env.MEMO_KEY!, url: "http://localhost:3000" });
await memo.facts.remember({ text: "Invoices for Northwind go out on the 1st", topic: "Northwind", source: "Contract, page 4" });
const facts = await memo.facts.recall({ query: "When do we bill Northwind?" });
```

There is an SDK for [TypeScript](sdk/typescript) and for [Python](sdk/python), an API described at `/openapi.json`, and an MCP server at `/mcp`. [How it works](docs/how-it-works.md) explains the parts.

## Hosted version

[Memo](https://memo.does.rest) runs this for you and adds what teams need. It’s part of [DoesRest](https://does.rest).

## License

The server is licensed under the [GNU Affero General Public License 3.0](LICENSE). You can use it for anything, including your business. If you change it and let others use it over a network, share your changes under the same license. If that doesn’t work for you, write to developers@mossmont.com about a commercial license.

The SDKs are under the MIT license, so you can use them in any project.
