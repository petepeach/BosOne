// Puts groups straight into the database, also ones that have started, which no form can make.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { test, type Page } from "@playwright/test";
import { addDays, thaiToday } from "../lib/thai-date";
import { db, member } from "./people";

export type Member = Awaited<ReturnType<typeof member>>;
type PeriodData = { starts: string; ends: string; courts?: number; capacity?: number; people?: { id: string }[] };
type GroupData = { name?: string; date?: string; court?: string; skill?: string; fee?: number; contact?: string; periods?: PeriodData[] };

export const tomorrow = () => addDays(thaiToday(), 1);

/** Logs in without the login page. */
export async function enter(page: Page, who: Member) {
  const secret = randomBytes(32).toString("base64url");
  await db.from("sessions").insert({
    token_hash: createHash("sha256").update(secret).digest("hex"), user_id: who.id, expires_at: new Date(Date.now() + 3600_000).toISOString(),
  }).throwOnError();
  await page.context().addCookies([{ name: "bos_session", value: secret, url: test.info().project.use.baseURL! }]);
}

const organizers = new Map<string, string>();

/** The organizer is in every period, like in a real group. Gives the id and a name nobody else uses. */
export async function makeGroup(organizer: Member, data: GroupData = {}) {
  const name = `${data.name ?? "ก๊วน"} ${randomUUID().slice(0, 8)}`;
  const court = await db.from("courts").select("id").eq("name", data.court ?? "สนามแบดลูกขนไก่ทอง").single().throwOnError();
  const { data: { id } } = await db.from("groups").insert({
    organizer_id: organizer.id, request_id: randomUUID(), name, court_id: court.data.id, play_date: data.date ?? tomorrow(),
    skill_level: data.skill ?? null, fee: data.fee ?? null, contact: data.contact ?? null,
  }).select("id").single().throwOnError();
  for (const { starts, ends, courts = 2, capacity = 10, people = [] } of data.periods ?? [{ starts: "19:00", ends: "21:00" }]) {
    const period = await db.from("group_periods").insert({ group_id: id, starts, ends, courts, capacity }).select("id").single().throwOnError();
    const joined = [organizer, ...people].map(({ id: user_id }, i) => ({
      period_id: period.data.id, user_id, joined_at: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
    }));
    await db.from("group_people").insert(joined).throwOnError();
  }
  organizers.set(id, organizer.id);
  return { id: id as string, name };
}

/** Who made this group with `makeGroup`. Changing a group asks who does it. It answers at once, so calls can still start together. */
export const organizerOf = (group: string) => organizers.get(group)!;

/** Members with these names. */
export async function members(...names: string[]) {
  return Promise.all(names.map(async (name) => {
    const who = await member();
    await db.from("profiles").update({ display_name: name }).eq("id", who.id).throwOnError();
    return { ...who, name };
  }));
}
