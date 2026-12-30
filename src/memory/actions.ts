import { action } from "../platform/actions";
import { flag, number, optional, text } from "../platform/fields";
import { erase, forget, getFact, listFacts, listHistory, listTopics, remember, restore, showFact } from "./facts";
import { findFacts } from "./learn";
import { recall } from "./recall";

const factId = text("The fact’s id");
const topic = text("A person, company or project", { max: 60 });
const source = text("Where it comes from, such as a file, a page or a conversation", { max: 500 });

export const agentTools = [
  action({
    name: "recall",
    title: "Recall facts",
    description: "Find what’s known about something. Ask in plain words. Returns the best matches first, each with its source and date.",
    method: "get",
    path: "/recall",
    fields: { query: text("What you want to know", { max: 1000 }), topic: optional(topic), limit: optional(number("How many", { min: 1, max: 30 })) },
    run: async (space, input) => ({ facts: (await recall(space, input)).map(showFact) }),
  }),
  action({
    name: "remember",
    title: "Remember a fact",
    description: "Keep one fact for every agent. Say where it comes from. Set replaces to the id of a fact that’s no longer true.",
    method: "post",
    path: "/facts",
    fields: {
      text: text("One fact in one sentence that makes sense on its own", { max: 1000 }),
      topic: optional(topic),
      source: optional(source),
      author: optional(text("Your name", { max: 60 })),
      expiresInDays: optional(number("Forget it after this many days", { min: 1, max: 3650 })),
      replaces: optional(factId),
    },
    run: async (space, input) => showFact(await remember(space, input)),
  }),
  action({
    name: "list_facts",
    title: "List facts",
    description: "The newest facts first.",
    method: "get",
    path: "/facts",
    fields: {
      topic: optional(topic),
      past: flag("Show replaced, expired and forgotten facts instead"),
      before: optional(number("Only facts from before this time, in milliseconds", { max: Number.MAX_SAFE_INTEGER })),
      limit: optional(number("How many", { min: 1, max: 200 })),
    },
    run: async (space, input) => ({ facts: (await listFacts(space, input)).map(showFact) }),
  }),
  action({
    name: "get_fact",
    title: "Get a fact",
    description: "One fact with everything it replaced.",
    method: "get",
    path: "/facts/:fact",
    fields: { fact: factId },
    run: async (space, { fact: id }) => {
      const fact = await getFact(space, id);
      return { ...showFact(fact), history: (await listHistory(space, fact)).map(showFact) };
    },
  }),
  action({
    name: "list_topics",
    title: "List topics",
    description: "Every topic with how many facts it has.",
    method: "get",
    path: "/topics",
    fields: {},
    run: async (space) => ({ topics: (await listTopics(space)).map(({ topic: name, total }) => ({ name, facts: total })) }),
  }),
  action({
    name: "learn",
    title: "Learn from text",
    description: "Give notes, a conversation or a document. Memo picks out the facts and keeps them.",
    method: "post",
    path: "/learn",
    fields: { text: text("The text to learn from", { max: 60_000 }), source: optional(source), author: optional(text("Your name", { max: 60 })) },
    run: async (space, input) => {
      const kept = [];
      for (const fact of await findFacts(space, input.text)) kept.push(await remember(space, { ...fact, source: input.source, author: input.author }));
      return { facts: kept.map(showFact) };
    },
  }),
];

const personActions = [
  action({
    name: "forget",
    title: "Forget a fact",
    description: "Agents stop seeing it. It stays under Past until you erase it.",
    method: "post",
    path: "/facts/:fact/forget",
    fields: { fact: factId },
    destructive: true,
    run: async (space, { fact }) => {
      await forget(space, fact);
      return { forgotten: true };
    },
  }),
  action({
    name: "restore",
    title: "Bring a fact back",
    description: "Make a past fact current again.",
    method: "post",
    path: "/facts/:fact/restore",
    fields: { fact: factId },
    run: async (space, { fact }) => showFact(await restore(space, fact)),
  }),
  action({
    name: "erase",
    title: "Erase a fact",
    description: "Delete a fact for good. This can’t be undone.",
    method: "delete",
    path: "/facts/:fact",
    fields: { fact: factId },
    destructive: true,
    run: async (space, { fact }) => {
      await erase(space, fact);
      return { erased: true };
    },
  }),
];

export const apiActions = [...agentTools, ...personActions];
