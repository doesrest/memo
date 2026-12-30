import { Hono } from "hono";
import { agentTools, apiActions } from "./memory/actions";
import { facts } from "./pages/facts";
import { learn } from "./pages/learn";
import { createServer } from "./platform/app";
import type { Access } from "./platform/session";
import type { App } from "./platform/space";

export { work } from "./memory/facts";

const start = new Hono<App>().get("/", (c) => c.redirect("/facts"));

export const createApp = (access: Access, more: Hono<App>[] = []) => createServer({ access, api: apiActions, tools: agentTools, pages: [start, facts, learn, ...more] });
