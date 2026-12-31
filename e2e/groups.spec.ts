import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";

test("AC-GS-002-1: a guest who opens the form goes to login, which knows where to go back", async ({ page }) => {
  await page.goto("/groups/new?court=3");
  await expect(page).toHaveURL(`/login?next=${encodeURIComponent("/groups/new?court=3")}`);
  await expect(page.getByLabel("ชื่อก๊วน")).toHaveCount(0);
});

test("a guest cannot open the page of the organizer", async ({ page }) => {
  await page.goto(`/groups/${randomUUID()}/manage`);
  await expect(page).toHaveURL(/\/login\?next=/);
});

test("AC-GS-002-2 and 005-2: a guest cannot create or read a group straight from the database", async () => {
  const guest = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const made = await guest.rpc("create_group", {
    p_organizer: randomUUID(), p_request: randomUUID(), p_name: "x", p_court: 1, p_date: "2099-01-01",
    p_skill: null, p_fee: null, p_contact: null, p_periods: [{ start: "19:00", end: "20:00", courts: 1, capacity: 2 }],
  });
  expect(made.error?.code).toBe("42501");
  for (const table of ["groups", "group_periods", "group_people"]) {
    expect((await guest.from(table).select("*")).error?.code, table).toBe("42501");
  }
});
