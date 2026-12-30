export type FactStatus = "current" | "replaced" | "forgotten" | "expired";

export interface Fact {
  id: string;
  workspace: string;
  topic: string;
  text: string;
  source: string | null;
  author: string;
  status: FactStatus;
  replaces: string | null;
  uses: number;
  created_at: number;
  ended_at: number | null;
  expires_at: number | null;
}
