// The public key of Supabase stays on our server. Whoever has it anyway, and logs in at Supabase with it, gets nothing of BOS.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { enter, makeGroup, members } from "./group-data";
import { db, field, logIn, member } from "./people";

const KEY = process.env.SUPABASE_PUBLISHABLE_KEY!;
/** Also finds the keys of another Supabase project, such as one that was there when the site was built. */
const hasKey = (text: string) => text.includes(KEY) || text.includes(process.env.SUPABASE_SECRET_KEY!) || /sb_(publishable|secret)_\w/.test(text);

/** Reads everything that reaches this browser from now on. Ask for the addresses of what had a key at the end. */
function watch(page: Page) {
  const reading: Promise<{ url: string; found: boolean }>[] = [];
  page.on("response", (answer) => {
    const head = JSON.stringify(answer.headers());
    // Pictures, films and fonts are only files. The test below reads all files.
    const body = /^(image|media|font)$/.test(answer.request().resourceType()) ? Promise.resolve("") : answer.text();
    reading.push(body.catch(() => "").then((text) => ({ url: answer.url(), found: hasKey(head + text) })));
  });
  return async () => {
    const answers = await Promise.all(reading);
    expect(answers.filter(({ url }) => url.includes("/_next/static/")).length).toBeGreaterThan(0);
    return answers.filter(({ found }) => found).map(({ url }) => url);
  };
}

test("no page, script or answer that reaches a guest has a key of Supabase", async ({ page }) => {
  test.slow(); // opens many pages
  const withKey = watch(page);
  const [organizer] = await members("ต้น");
  const { id } = await makeGroup(organizer);
  for (const path of ["/", "/signup", "/forgot", "/courts", "/groups", `/groups/${id}`]) await page.goto(path, { waitUntil: "load" });
  expect(await withKey()).toEqual([]);
});

test("no page, script or answer has a key of Supabase while logging in and after it", async ({ page }) => {
  test.slow(); // opens many pages
  const withKey = watch(page);
  // The answers to a wrong and a right password
  const who = await member();
  await logIn(page, who.username, "wrong-password");
  await expect(page.locator(".note")).toBeVisible();
  await field(page, "รหัสผ่าน").fill(who.password);
  await page.getByRole("button", { name: "เข้าสู่ระบบ", exact: true }).click();
  await expect(page).toHaveURL("/");

  const [organizer] = await members("ต้น");
  const { id } = await makeGroup(organizer);
  await enter(page, organizer);
  for (const path of ["/account", "/account/delete", "/my-groups", "/groups/new", `/groups/${id}/manage`, `/groups/${id}/edit`]) {
    await page.goto(path, { waitUntil: "load" });
  }
  expect(await withKey()).toEqual([]);
});

test("no file that anyone can download has a key of Supabase", ({}, info) => {
  test.skip(info.project.name !== "chrome-computer", "no browser in here, so once is enough");
  const files = [".next/static", "public"].flatMap((folder) =>
    readdirSync(folder, { recursive: true, withFileTypes: true }).filter((file) => file.isFile()).map((file) => join(file.parentPath, file.name)));
  expect(files.length).toBeGreaterThan(10);
  expect(files.filter((file) => hasKey(readFileSync(file, "latin1")))).toEqual([]);
});

test("someone who logs in at Supabase itself can read only the courts, and change nothing", async ({}, info) => {
  test.skip(info.project.name !== "chrome-computer", "no browser in here, so once is enough");
  const who = await member();
  const { id } = await makeGroup(who as Awaited<ReturnType<typeof members>>[number], { contact: "call me" });
  const { email } = (await db.from("usernames").select("email").eq("username", who.username).single().throwOnError()).data!;
  const direct = createClient(process.env.SUPABASE_URL!, KEY, { auth: { persistSession: false } });
  const { data: login } = await direct.auth.signInWithPassword({ email, password: who.password });
  expect(login.user?.id).toBe(who.id); // really logged in, so what follows is refused because of our rules

  // Every table and function, as the database itself lists them for our server
  const headers = { apikey: process.env.SUPABASE_SECRET_KEY! };
  const { paths } = await (await fetch(`${process.env.SUPABASE_URL}/rest/v1/`, { headers })).json() as { paths: Record<string, unknown> };
  const names = Object.keys(paths).map((path) => path.slice(1)).filter(Boolean);
  // login_tries is closed for our server too, so it is not in that list
  const tables = [...names.filter((name) => !name.startsWith("rpc/")), "login_tries"];
  expect(tables).toEqual(expect.arrayContaining(["courts", "groups", "group_people", "profiles", "sessions", "usernames"]));
  for (const table of tables) {
    const { error } = await direct.from(table).select("*").limit(1);
    if (table === "courts") expect(error).toBeNull();
    else expect(error?.code, `read ${table}`).toBe("42501");
  }
  for (const [table, change] of [["profiles", { is_admin: true }], ["groups", { name: "x" }], ["courts", { name: "x" }]] as const) {
    expect((await direct.from(table).update(change).not("id", "is", null)).error?.code, `change ${table}`).toBe("42501");
    expect((await direct.from(table).delete().not("id", "is", null)).error?.code, `delete from ${table}`).toBe("42501");
  }
  for (const [name, args] of Object.entries({
    delete_account: { p_user: who.id }, cancel_group: { p_user: who.id, p_group: id }, forget_login_tries: { p_username: who.username },
    take_login_try: { p_username: who.username, p_tries: 10, p_minutes: 15 },
  })) {
    expect(names).toContain(`rpc/${name}`);
    expect((await direct.rpc(name, args)).error?.code, name).toBe("42501");
  }
  const kept = (await db.from("groups").select("organizer_id, contact, cancelled_at").eq("id", id).single().throwOnError()).data;
  expect(kept).toEqual({ organizer_id: who.id, contact: "call me", cancelled_at: null });
});
