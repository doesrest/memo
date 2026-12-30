import type { NavItem } from "./platform/ui";

export const product = {
  name: "Memo",
  slug: "memo",
  tagline: "One memory for every agent.",
  scripts: [] as string[],
  waitingAt: "",
  navigation: [
    { label: "Memory", href: "/facts", icon: "brain" },
    { label: "Learn", href: "/learn", icon: "book-open" },
    { label: "Past", href: "/past", icon: "archive" },
    { label: "Settings", href: "/settings", icon: "settings" },
  ] satisfies NavItem[] as NavItem[],
  example: { path: "/facts", body: { text: "Invoices for Northwind go out on the 1st", topic: "Northwind", source: "Contract, page 4" } },
  agentLimit: "An agent’s key can remember, recall and correct, but it can’t forget.",
  agentGuide:
    "Memo is the memory you share with every other agent. Before you start a task, call recall with what it’s about. When you learn something that will still matter later, call remember with one fact in one sentence, a topic and where it came from. When a fact changed, call remember with replaces set to the old fact’s id. Don’t store passwords, keys or guesses.",
};
