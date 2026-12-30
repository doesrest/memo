import { Hono } from "hono";
import { list, optional, text } from "../platform/fields";
import { goTo, readForm, show } from "../platform/page";
import type { App } from "../platform/space";
import { Badge, Card, Composer, Empty, Head, Icon } from "../platform/ui";
import { remember } from "../memory/facts";
import { findFacts } from "../memory/learn";

export const learn = new Hono<App>();

const SEPARATOR = "\u001f";

learn.get("/learn", (c) =>
  show(
    c,
    "Learn",
    <header class="hello">
      <h1>What should your agents know?</h1>
      {c.get("space").think ? (
        <Composer action="/learn" name="text" placeholder="Paste notes, an email or a document" button="Find facts" max={60_000}>
          <span class="small">You choose what to keep</span>
        </Composer>
      ) : (
        <Card title="Connect a model first" icon="brain" lead="Set AI_URL, AI_KEY and AI_MODEL on the server. The readme shows how." />
      )}
    </header>,
  ),
);

learn.post("/learn", async (c) => {
  const { text: pasted } = await readForm(c, { text: text("Text", { max: 60_000 }) });
  const found = await findFacts(c.get("space"), pasted);
  return show(
    c,
    "Keep these?",
    <div class="narrow">
      <Head title={found.length ? "Keep these?" : "Nothing found"} back={{ label: "Learn", href: "/learn" }} />
      {found.length ? (
        <form method="post" action="/learn/keep" class="card stack">
          <ul class="log flush">
            {found.map(({ text: fact, topic = "" }) => (
              <li>
                <label class="switch">
                  <input type="checkbox" name="fact" value={`${topic}${SEPARATOR}${fact}`} checked />
                  <span>{fact} {topic && <Badge tone="calm" icon="hash">{topic}</Badge>}</span>
                </label>
              </li>
            ))}
          </ul>
          <label>Source<input name="source" maxlength={500} placeholder="Call with Ana on Monday" /></label>
          <button class="button"><Icon name="check" size={16} />Keep</button>
        </form>
      ) : (
        <Empty title="No lasting facts in this text" />
      )}
    </div>,
  );
});

learn.post("/learn/keep", async (c) => {
  const { fact: chosen, source } = await readForm(c, { fact: list("Facts", text("Fact", { max: 1100 })), source: optional(text("Source", { max: 500 })) });
  for (const entry of chosen) {
    const [topic, fact = ""] = entry.split(SEPARATOR);
    if (fact) await remember(c.get("space"), { text: fact, topic: topic || undefined, source });
  }
  return goTo(c, "/facts", chosen.length === 1 ? "Kept one fact" : `Kept ${chosen.length} facts`);
});
