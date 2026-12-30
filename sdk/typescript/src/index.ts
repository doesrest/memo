export type FactStatus = "current" | "replaced" | "forgotten";

export interface Fact {
  id: string;
  text: string;
  topic: string | null;
  source: string | null;
  author: string | null;
  status: FactStatus;
  replaces: string | null;
  createdAt: number;
  expiresAt: number | null;
}

export interface FactWithHistory extends Fact {
  history: Fact[];
}

export interface Topic {
  name: string;
  facts: number;
}

export class MemoError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = "MemoError";
  }
}

export interface Options {
  key: string;
  url?: string;
  fetch?: typeof fetch;
}

function toQuery(filter: Record<string, string | number | boolean | undefined>): string {
  const chosen = Object.entries(filter).flatMap(([name, value]) => (value === undefined ? [] : [[name, String(value)]]));
  return chosen.length ? `?${new URLSearchParams(chosen)}` : "";
}

export class Memo {
  private readonly key: string;
  private readonly url: string;
  private readonly fetch: typeof fetch;

  constructor({ key, url = "https://memo.does.rest", fetch: customFetch = fetch }: Options) {
    this.key = key;
    this.url = url.replace(/\/+$/, "");
    this.fetch = customFetch;
  }

  private async request<T>(method: string, path: string, body?: object): Promise<T> {
    const response = await this.fetch.call(globalThis, `${this.url}/v1${path}`, {
      method,
      headers: { Authorization: `Bearer ${this.key}`, "Content-Type": "application/json" },
      ...(body && { body: JSON.stringify(body) }),
    });
    const answer = (await response.json().catch(() => null)) as any;
    if (!response.ok) throw new MemoError(response.status, answer?.error?.message ?? `The server answered with status ${response.status}.`, answer?.error?.field);
    return answer as T;
  }

  readonly facts = {
    remember: (input: { text: string; topic?: string; source?: string; author?: string; expiresInDays?: number; replaces?: string }) => this.request<Fact>("POST", "/facts", input),
    recall: async (filter: { query: string; topic?: string; limit?: number }) => (await this.request<{ facts: Fact[] }>("GET", `/recall${toQuery(filter)}`)).facts,
    learn: async (input: { text: string; source?: string; author?: string }) => (await this.request<{ facts: Fact[] }>("POST", "/learn", input)).facts,
    get: (fact: string) => this.request<FactWithHistory>("GET", `/facts/${encodeURIComponent(fact)}`),
    list: async (filter: { topic?: string; past?: boolean; before?: number; limit?: number } = {}) => (await this.request<{ facts: Fact[] }>("GET", `/facts${toQuery(filter)}`)).facts,
    forget: async (fact: string) => (await this.request<{ forgotten: boolean }>("POST", `/facts/${encodeURIComponent(fact)}/forget`)).forgotten,
    restore: (fact: string) => this.request<Fact>("POST", `/facts/${encodeURIComponent(fact)}/restore`),
    erase: async (fact: string) => (await this.request<{ erased: boolean }>("DELETE", `/facts/${encodeURIComponent(fact)}`)).erased,
  };

  readonly topics = {
    list: async () => (await this.request<{ topics: Topic[] }>("GET", "/topics")).topics,
  };
}
