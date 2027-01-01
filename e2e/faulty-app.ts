import { spawn } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo, Server } from "node:net";
import { test as base } from "@playwright/test";

/** What the pretend database does with the next questions. */
type Database = { rows: object[]; groups: object[]; delay: number; fails: boolean };
type FaultyApp = { url: string; database: Database };

export const row = (id: number, extra: object = {}) => ({
  id, name: `สนามทดสอบ ${id}`, district: "บางนา", address: "1 ถ.ทดสอบ", openingHours: "09:00–21:00", price: "150",
  checkedOn: "2026-12-03", phone: "02-000-0001", latitude: null, longitude: null, ...extra,
});

const listen = (server: Server) => new Promise<void>((done) => server.listen(0, "127.0.0.1", done));

/** A port nobody uses, so test runs on the same computer never meet each other's app. */
async function freePort() {
  const server = createServer();
  await listen(server);
  const { port } = server.address() as AddressInfo;
  await new Promise((done) => server.close(done));
  return port;
}

/** Runs a copy of the built app with other settings. Call `stop` when done. `log` is what it has printed. */
export async function startApp(settings: Record<string, string>) {
  const port = await freePort();
  const url = `http://localhost:${port}`;
  const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], {
    env: { ...process.env, SITE_URL: url, ...settings },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  for (const output of [app.stdout, app.stderr]) output.on("data", (text) => (log += text));
  const deadline = Date.now() + 20_000;
  while (!(await fetch(`${url}/panda.svg`).then((r) => r.ok, () => false))) {
    if (Date.now() > deadline || app.exitCode !== null) throw new Error(`The app did not start on port ${port}`);
    await new Promise((done) => setTimeout(done, 100));
  }
  return { url, log: () => log, stop: () => app.kill() };
}

/** Runs a second copy of the built app on a pretend database that can be slow, broken or empty. One for each worker. */
export const test = base.extend<{ app: FaultyApp }, { faultyApp: FaultyApp }>({
  faultyApp: [
    async ({}, provide) => {
      const database: Database = { rows: [], groups: [], delay: 0, fails: false };
      const server = createServer((request, response) => {
        const { delay, fails } = database;
        const { pathname, searchParams: query } = new URL(request.url!, "http://localhost");
        const rows = pathname.endsWith("/groups") ? database.groups : database.rows;
        const from = Number(query.get("offset") ?? 0);
        const id = query.get("id")?.replace("eq.", "");
        const found = id ? rows.filter((one) => String((one as { id: number }).id) === id) : rows;
        const page = found.slice(from, from + Number(query.get("limit") ?? 1000));
        setTimeout(() => {
          response.writeHead(fails ? 500 : 200, { "content-type": "application/json" });
          response.end(JSON.stringify(fails ? { message: "secret detail" } : page));
        }, delay);
      });
      await listen(server);

      const { url, stop } = await startApp({
        SUPABASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
        SUPABASE_PUBLISHABLE_KEY: "test",
      });
      await provide({ url, database });
      stop();
      server.close();
    },
    { scope: "worker" },
  ],
  app: async ({ faultyApp }, provide) => {
    Object.assign(faultyApp.database, { rows: [row(1), row(2, { district: "สาทร" })], groups: [], delay: 0, fails: false });
    await provide(faultyApp);
  },
  baseURL: async ({ app }, provide) => provide(app.url),
});
