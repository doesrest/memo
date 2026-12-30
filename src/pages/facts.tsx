import { Hono } from "hono";
import { number, optional, parseFields, text } from "../platform/fields";
import type { IconName } from "../platform/icons";
import { goTo, readForm, show } from "../platform/page";
import type { App } from "../platform/space";
import { Badge, Button, Card, Dot, Empty, Head, Icon, IconButton, IconLink, Snippet, Time, type Tone } from "../platform/ui";
import { erase, findReplacement, forget, getFact, listFacts, listHistory, listTopics, remember, restore } from "../memory/facts";
import { recall } from "../memory/recall";
import type { Fact, FactStatus } from "../memory/types";

export const facts = new Hono<App>();

const PAGE = 50;

const STATUS: Record<FactStatus, { label: string; icon: IconName; tone: Tone }> = {
  current: { label: "Current", icon: "check", tone: "good" },
  replaced: { label: "Replaced", icon: "replace", tone: "calm" },
  forgotten: { label: "Forgotten", icon: "eye-off", tone: "bad" },
  expired: { label: "Expired", icon: "timer-off", tone: "waiting" },
};

const FACT_FIELDS = {
  text: text("Fact", { max: 1000 }),
  topic: optional(text("Topic", { max: 60 })),
  source: optional(text("Source", { max: 500 })),
  days: optional(number("Days", { min: 1, max: 3650 })),
};

export const FactLine = ({ fact }: { fact: Fact }) => (
  <a class="fact-card" href={`/facts/${fact.id}`}>
    <span class={fact.status === "current" ? "" : "gone"}>{fact.text}</span>
    <span class="facts-line muted">
      <Badge tone="calm" icon="hash">{fact.topic}</Badge>
      {fact.status !== "current" && <Badge tone={STATUS[fact.status].tone} icon={STATUS[fact.status].icon}>{STATUS[fact.status].label}</Badge>}
      {fact.source && <span class="fact" title="Source"><Icon name="link" size={14} />{fact.source}</span>}
      <span class="fact" title="Added by"><Icon name="bot" size={14} />{fact.author}</span>
      <span class="fact" title="Added"><Icon name="clock" size={14} /><Time at={fact.created_at} /></span>
    </span>
  </a>
);

facts.get("/facts", async (c) => {
  const space = c.get("space");
  const { q, topic, before } = parseFields(
    { q: optional(text("Search", { max: 1000 })), topic: optional(text("Topic", { max: 60 })), before: optional(number("Before", { max: Number.MAX_SAFE_INTEGER })) },
    c.req.query(),
  );
  const [found, topics] = await Promise.all([q ? recall(space, { query: q, topic, limit: 30 }) : listFacts(space, { topic, before, limit: PAGE }), listTopics(space)]);
  const last = found.at(-1);
  return show(
    c,
    "Memory",
    <div class="narrow">
      <Head title="Memory">
        <a class="button" href="/facts/new"><Icon name="plus" size={16} />Add</a>
      </Head>
      <form class="search" action="/facts" role="search">
        <Icon name="search" />
        <input type="search" name="q" value={q} aria-label="Ask your memory" placeholder="Ask your memory" />
        {topic && <input type="hidden" name="topic" value={topic} />}
      </form>
      {topics.length > 1 && (
        <nav class="chips links" aria-label="Topics">
          <a href="/facts" aria-current={topic ? undefined : "page"}>All</a>
          {topics.slice(0, 16).map(({ topic: name, total }) => (
            <a href={`/facts?${new URLSearchParams({ topic: name })}`} aria-current={name.toLowerCase() === topic?.toLowerCase() ? "page" : undefined}>{name} <span class="muted">{total}</span></a>
          ))}
        </nav>
      )}
      {found.map((fact) => <FactLine fact={fact} />)}
      {!found.length && (q || topic ? <Empty title="Nothing about that yet" /> : (
        <>
          <Empty title="Nothing to remember yet"><a class="button" href="/settings">Connect an agent</a></Empty>
          <Snippet title="Tell your agent" value="Call recall before you start a task. When you learn something that will still matter later, call remember with one fact, a topic and its source." />
        </>
      ))}
      {!q && found.length === PAGE && last && <a class="button quiet" href={`/facts?${new URLSearchParams({ ...(topic && { topic }), before: String(last.created_at) })}`}>Older</a>}
    </div>,
  );
});

const FactForm = ({ action, fact }: { action: string; fact?: Fact }) => (
  <form method="post" action={action} class="card stack">
    <label>Fact<textarea name="text" rows={3} required maxlength={1000} placeholder="Invoices for Northwind go out on the 1st">{fact?.text}</textarea></label>
    <div class="fields">
      <label>Topic<input name="topic" maxlength={60} value={fact?.topic} placeholder="Northwind" /></label>
      <label>Source<input name="source" maxlength={500} value={fact?.source ?? ""} placeholder="Contract, page 4" /></label>
      <label>Forget after days<input name="days" type="number" min="1" max="3650" placeholder="Never" /></label>
    </div>
    <button class="button">{fact ? "Replace" : "Remember"}</button>
  </form>
);

facts.get("/facts/new", (c) =>
  show(
    c,
    "Add a fact",
    <div class="narrow">
      <Head title="Add a fact" back={{ label: "Memory", href: "/facts" }} />
      <FactForm action="/facts" />
    </div>,
  ),
);

facts.post("/facts", async (c) => {
  const { days, ...input } = await readForm(c, FACT_FIELDS);
  await remember(c.get("space"), { ...input, expiresInDays: days });
  return goTo(c, "/facts", "Remembered");
});

facts.get("/facts/:id", async (c) => {
  const space = c.get("space");
  const fact = await getFact(space, c.req.param("id"));
  const [history, replacement] = await Promise.all([listHistory(space, fact), findReplacement(space, fact.id)]);
  const path = `/facts/${fact.id}`;
  const isCurrent = fact.status === "current";
  return show(
    c,
    "Fact",
    <div class="narrow">
      <Head title="Fact" back={{ label: isCurrent ? "Memory" : "Past", href: isCurrent ? "/facts" : "/past" }}>
        {isCurrent ? (
          <>
            <IconLink href={`${path}/edit`} label="Change" icon="pencil" />
            <IconButton action={`${path}/forget`} label="Forget" icon="eye-off" />
          </>
        ) : (
          <Button action={`${path}/restore`} label="Bring back" icon="rotate-ccw" kind="quiet" />
        )}
        <IconButton action={`${path}/erase`} label="Erase" icon="trash-2" tone="bad" confirm="Erase this fact for good? This can’t be undone." />
      </Head>
      <Card>
        <p class={isCurrent ? "big" : "big gone"}>{fact.text}</p>
        <dl class="details">
          <dt>Topic</dt><dd>{fact.topic}</dd>
          <dt>Source</dt><dd>{fact.source ?? "Not given"}</dd>
          <dt>Added by</dt><dd>{fact.author}</dd>
          <dt>Added</dt><dd><Time at={fact.created_at} /></dd>
          {fact.expires_at && <><dt>Until</dt><dd><Time at={fact.expires_at} /></dd></>}
          <dt>Recalled</dt><dd>{fact.uses === 1 ? "Once" : `${fact.uses.toLocaleString("en-US")} times`}</dd>
        </dl>
      </Card>
      {replacement && <Card title="Replaced by" icon="replace"><FactLine fact={replacement} /></Card>}
      {history.length > 0 && (
        <Card title="Before" icon="history">
          <ol class="log">{history.map((earlier) => <li class="between"><Dot {...STATUS[earlier.status]} size={28} /><a class="grow" href={`/facts/${earlier.id}`}>{earlier.text}<span class="muted small"><Time at={earlier.created_at} /></span></a></li>)}</ol>
        </Card>
      )}
    </div>,
  );
});

facts.get("/facts/:id/edit", async (c) => {
  const fact = await getFact(c.get("space"), c.req.param("id"));
  return show(
    c,
    "Change a fact",
    <div class="narrow">
      <Head title="Change a fact" lead="The old version stays in its history." back={{ label: "Fact", href: `/facts/${fact.id}` }} />
      <FactForm action={`/facts/${fact.id}/edit`} fact={fact} />
    </div>,
  );
});

facts.post("/facts/:id/edit", async (c) => {
  const { days, ...input } = await readForm(c, FACT_FIELDS);
  const fact = await remember(c.get("space"), { ...input, expiresInDays: days, replaces: c.req.param("id") });
  return goTo(c, `/facts/${fact.id}`, "Changed");
});

facts.post("/facts/:id/forget", async (c) => {
  await forget(c.get("space"), c.req.param("id"));
  return goTo(c, "/facts", "Forgotten. You’ll find it under Past.");
});

facts.post("/facts/:id/restore", async (c) => {
  const fact = await restore(c.get("space"), c.req.param("id"));
  return goTo(c, `/facts/${fact.id}`, "It’s back");
});

facts.post("/facts/:id/erase", async (c) => {
  await erase(c.get("space"), c.req.param("id"));
  return goTo(c, "/facts", "Erased");
});

facts.get("/past", async (c) => {
  const past = await listFacts(c.get("space"), { past: true, limit: 100 });
  return show(
    c,
    "Past",
    <div class="narrow">
      <Head title="Past" lead="What agents no longer see." />
      {past.length ? past.map((fact) => <FactLine fact={fact} />) : <Empty title="Nothing here yet" />}
    </div>,
  );
});
