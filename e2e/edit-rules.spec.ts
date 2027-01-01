// The organizer edits or cancels while others join. Each call has its own connection, so the database really gets them together.
import { expect, test } from "@playwright/test";
import { makeGroup, members, organizerOf, tomorrow } from "./group-data";
import { db } from "./people";

test.beforeEach(({}, info) => test.skip(info.project.name !== "chrome-computer", "no browser in here, so once is enough"));

type Period = { id: string; starts: string; ends: string; courts: number; capacity: number; cancelled_at: string | null; people: { id: string }[] };
const periodsOf = async (group: string) =>
  (await db.from("group_periods").select("id, starts, ends, courts, capacity, cancelled_at, people:group_people(id)")
    .eq("group_id", group).order("starts").throwOnError()).data as Period[];
const join = async (who: { id: string }, group: string, periods: string[]) =>
  (await db.rpc("join_group", { p_user: who.id, p_group: group, p_periods: periods }).throwOnError()).data as { reason: string }[];
/** The same, but a period that is not there any more is an answer too. */
const tryJoin = async (who: { id: string }, group: string, period: string) => {
  const { data, error } = await db.rpc("join_group", { p_user: who.id, p_group: group, p_periods: [period] });
  return error ? error.message : data.length ? "refused" : "joined";
};
const cancel = async (group: string) => (await db.rpc("cancel_group", { p_user: organizerOf(group), p_group: group }).throwOnError()).data as string;
const groupOf = async (id: string) => (await db.from("groups").select("name, court_id, edited_at, cancelled_at").eq("id", id).single().throwOnError()).data!;
/** Saves these periods. Reads the group first, like the form does. */
async function editor(id: string) {
  const group = await groupOf(id);
  return async (periods: (Pick<Period, "id" | "starts" | "ends" | "courts" | "capacity">)[], confirmed: string[] = []) =>
    ((await db.rpc("edit_group", {
      p_user: organizerOf(id), p_group: id, p_seen: group.edited_at, p_name: group.name, p_court: group.court_id, p_date: tomorrow(),
      p_skill: null, p_fee: null, p_contact: null, p_confirmed: confirmed,
      p_periods: periods.map((p) => ({ id: p.id, start: p.starts.slice(0, 5), end: p.ends.slice(0, 5), courts: p.courts, capacity: p.capacity })),
    }).throwOnError()).data as { answer: string }).answer;
}

test("AC-GS-019-2, 019-3 and 030-1: the limit goes down while people join, and nobody is ever over it", async () => {
  const [organizer, ...people] = await members("ต้น", "เอ", "บี", "ซี");
  const answers = new Set<string>();
  for (let round = 0; round < 30; round++) {
    const { id } = await makeGroup(organizer, { periods: [{ starts: "19:00", ends: "20:00", capacity: 4 }] });
    const [period] = await periodsOf(id);
    const save = await editor(id);
    const all: (() => Promise<unknown>)[] = people.map((who) => () => join(who, id, [period.id]));
    all.splice(round % 4, 0, () => save([{ ...period, capacity: 2 }]));
    const answer = (await Promise.all(all.map((send) => send())))[round % 4] as string;
    const [after] = await periodsOf(id);
    answers.add(answer);
    if (answer === "saved") expect([after.capacity, after.people.length]).toEqual([2, 2]);
    else expect([answer, after.capacity, after.people.length]).toEqual(["too_few", 4, 4]);
  }
  expect(answers.size).toBe(2); // they really ran at the same time: each side was first sometimes
});

test("AC-GS-030-3 and 030-6: someone joins a period at the moment it is deleted: asked about, or refused", async () => {
  const [organizer, member] = await members("ต้น", "มายด์");
  const answers = new Set<string>();
  for (let round = 0; round < 30; round++) {
    const { id } = await makeGroup(organizer, { periods: [{ starts: "19:00", ends: "20:00" }, { starts: "20:00", ends: "21:00" }] });
    const [first, second] = await periodsOf(id);
    const save = await editor(id);
    const sends = [() => save([first]), () => tryJoin(member, id, second.id)] as (() => Promise<unknown>)[];
    if (round % 2) sends.reverse();
    const got = await Promise.all(sends.map((send) => send()));
    const [answer, joined] = round % 2 ? got.reverse() : got;
    const after = await periodsOf(id);
    answers.add(String(answer));
    if (answer === "saved") expect([joined, after.map((p) => p.id)]).toEqual(["unknown_period", [first.id]]);
    else expect([answer, joined, after.map((p) => p.people.length)]).toEqual(["confirm", "joined", [1, 2]]);
  }
  expect(answers.size).toBe(2);
});

test("AC-GS-020-2 and 021-3: nobody gets in after the group is cancelled", async () => {
  const [organizer, late, ...people] = await members("ต้น", "ดี", "เอ", "บี", "ซี");
  for (let round = 0; round < 10; round++) {
    const { id } = await makeGroup(organizer);
    const [period] = await periodsOf(id);
    const [answer, ...refused] = await Promise.all([cancel(id), ...people.map((who) => join(who, id, [period.id]))]);
    expect(answer).toBe("cancelled");
    expect((await groupOf(id)).cancelled_at).not.toBeNull();
    const [after] = await periodsOf(id);
    expect(after.people).toHaveLength(1 + refused.filter((r) => !r.length).length);
    expect((await join(late, id, [period.id])).map((r) => r.reason)).toEqual(["cancelled"]);
    expect(await (await editor(id))([period])).toBe("locked");
  }
});

test("two forms saved at once: one is saved, the other hears that it is out of date", async () => {
  const [organizer] = await members("ต้น");
  for (let round = 0; round < 10; round++) {
    const { id } = await makeGroup(organizer);
    const [period] = await periodsOf(id);
    const save = await editor(id);
    const got = await Promise.all([5, 6].map((capacity) => save([{ ...period, capacity }])));
    expect(got.sort()).toEqual(["saved", "stale"]);
  }
});
