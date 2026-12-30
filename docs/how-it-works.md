# How it works

## How recall works

Memo searches twice and joins the results:

- **Words.** SQLite’s full-text index finds facts that share words with the question.
- **Meaning.** If you connected a model for embeddings, each fact is also stored as 256 small numbers. The question becomes numbers too, and the closest facts win.

Facts that both searches find come first. Only current facts are returned.

## How facts change

`remember` with `replaces` marks the old fact as replaced and links the two. `forget` takes a fact out of recall but keeps it under Past. `erase` deletes it with its numbers. A fact with an expiry date leaves recall on that date.

The same sentence twice is kept once.

## Learning from text

The model gets your text and returns facts. On the page you see them first and choose. Through the API and MCP they’re stored at once. The text itself isn’t kept.

Text from others can contain false claims or try to mislead a model. Learn only from text you’d trust yourself.

## Where things are stored

One SQLite database holds everything. On your own server it’s `data.db` in `DATA_DIR`. To back it up, copy it while the server is stopped, or run `sqlite3 data.db ".backup copy.db"` at any time. On Workers it’s a D1 database.
