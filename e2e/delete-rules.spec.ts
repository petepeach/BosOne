// People delete their account while groups change. Each call has its own connection, so the database really gets them together.
import { expect, test } from "@playwright/test";
import { makeGroup, members, organizerOf, tomorrow, type Member } from "./group-data";
import { db } from "./people";

test.beforeEach(({}, info) => test.skip(info.project.name !== "chrome-computer", "no browser in here, so once is enough"));

const ROUNDS = 12;
type Place = { user_id: string | null; deleted_role: string | null };
const periodsOf = async (group: string) =>
  (await db.from("group_periods").select("id, capacity, cancelled_at, people:group_people(user_id, deleted_role)")
    .eq("group_id", group).order("starts").throwOnError()).data as { id: string; capacity: number; cancelled_at: string | null; people: Place[] }[];
const groupOf = async (id: string) =>
  (await db.from("groups").select("organizer_id, contact, cancelled_at, edited_at, court_id, name").eq("id", id).single().throwOnError()).data!;
const remove = async (who: Member) => (await db.rpc("delete_account", { p_user: who.id })).error?.message ?? "deleted";
/** What came back, or the error: someone who is gone cannot join any more. */
const call = async (name: string, args: object) => {
  const { data, error } = await db.rpc(name, args);
  return error ? `error ${error.code}` : Array.isArray(data) ? (data[0]?.reason ?? "joined") : (data as string);
};
const join = (who: Member, group: string, periods: string[]) => call("join_group", { p_user: who.id, p_group: group, p_periods: periods });
const users = (people: Place[]) => people.map((p) => p.user_id);
/** Nothing in any group still points to this person. */
async function expectNoTrace(who: Member) {
  for (const [table, column] of [["groups", "organizer_id"], ["group_people", "user_id"], ["group_removed", "user_id"], ["profiles", "id"]]) {
    expect((await db.from(table).select("id").eq(column, who.id).throwOnError()).data, table).toEqual([]);
  }
}
/** Starts them together, and changes who goes first. Answers in the order they were given. */
async function together(round: number, sends: (() => Promise<string>)[]) {
  const order = sends.map((_, i) => (i + round) % sends.length);
  const answers = await Promise.all(order.map((i) => sends[i]()));
  return sends.map((_, i) => answers[order.indexOf(i)]);
}

test("AC-LG-014-3: the organizer goes while people join: nobody gets in afterwards, and no name is left", async () => {
  const [late, ...people] = await members("ดี", "เอ", "บี", "ซี");
  const seen = new Set<string>();
  for (let round = 0; round < ROUNDS; round++) {
    const [organizer] = await members("ต้น");
    const { id } = await makeGroup(organizer, { contact: "call me", periods: [{ starts: "19:00", ends: "20:00", capacity: 3 }] });
    if (round % 3 === 0) await db.from("groups").update({ is_hidden: true }).eq("id", id).throwOnError();
    const [period] = await periodsOf(id);
    const [deleted, ...answers] = await together(round, [() => remove(organizer), ...people.map((who) => () => join(who, id, [period.id]))]);
    expect(deleted).toBe("deleted");
    answers.forEach((answer) => seen.add(answer));
    const [after] = await periodsOf(id);
    const joined = people.filter((_, i) => answers[i] === "joined");
    expect(users(after.people).sort()).toEqual([null, ...joined.map((p) => p.id)].sort());
    expect(after.people.filter((p) => p.deleted_role === "organizer")).toHaveLength(1);
    expect(after.people.length).toBeLessThanOrEqual(3);
    const group = await groupOf(id);
    expect([group.organizer_id, group.contact, group.cancelled_at !== null]).toEqual([null, null, true]);
    expect(await join(late, id, [period.id])).toBe(round % 3 === 0 ? "error 42501" : "cancelled");
    await expectNoTrace(organizer);
  }
  expect([...seen]).toEqual(expect.arrayContaining(["joined", "cancelled"])); // they really met: each side was first sometimes
});

test("AC-LG-014-4: a player goes while others want the last place: never too many, and their place is free", async () => {
  const [organizer, ...people] = await members("ต้น", "เอ", "บี", "ซี");
  for (let round = 0; round < ROUNDS; round++) {
    const [leaver] = await members("มายด์");
    const { id } = await makeGroup(organizer, {
      periods: [{ starts: "19:00", ends: "20:00", capacity: 2, people: [leaver] }, { starts: "20:00", ends: "21:00", capacity: 2, people: [leaver] }],
    });
    const before = await periodsOf(id);
    const [deleted, ...answers] = await together(round, [() => remove(leaver), ...people.map((who) => () => join(who, id, [before[0].id]))]);
    expect(deleted).toBe("deleted");
    const [first, second] = await periodsOf(id);
    const joined = people.filter((_, i) => answers[i] === "joined");
    expect(joined.length).toBeLessThanOrEqual(1);
    expect(users(first.people).sort()).toEqual([organizer.id, ...joined.map((p) => p.id)].sort());
    expect(users(second.people)).toEqual([organizer.id]);
    await expectNoTrace(leaver);
  }
});

test("someone joins another group, and is taken out or added back, at the moment they delete their account", async () => {
  const [organizer] = await members("ต้น");
  for (let round = 0; round < ROUNDS; round++) {
    const [leaver] = await members("มายด์");
    const groups = await Promise.all([0, 1, 2, 3].map(() => makeGroup(organizer)));
    const periods = await Promise.all(groups.map(async ({ id }) => (await periodsOf(id))[0].id));
    const place = async (i: number) => {
      await join(leaver, groups[i].id, [periods[i]]);
      return (await db.from("group_people").select("id").eq("period_id", periods[i]).eq("user_id", leaver.id).single().throwOnError()).data!.id as string;
    };
    const [inFirst, inSecond] = [await place(0), await place(1)];
    const takeOut = (i: number, id: string) => call("remove_person", { p_user: organizer.id, p_group: groups[i].id, p_place: id, p_all: true });
    expect(await takeOut(1, inSecond)).toBe("removed");
    const [deleted] = await together(round, [
      () => remove(leaver),
      () => takeOut(0, inFirst),
      () => call("add_back", { p_user: organizer.id, p_group: groups[1].id, p_removed: inSecond, p_period: periods[1] }),
      () => join(leaver, groups[2].id, [periods[2]]),
      () => join(leaver, groups[3].id, [periods[3]]),
    ]);
    expect(deleted).toBe("deleted");
    await expectNoTrace(leaver);
    for (const { id } of groups) expect(users((await periodsOf(id))[0].people)).toEqual([organizer.id]);
  }
});

test("a change by the organizer or Admin and the deletion meet: the group always ends cancelled", async () => {
  const [player, admin] = await members("มายด์", "แอดมิน");
  await db.from("profiles").update({ is_admin: true }).eq("id", admin.id).throwOnError();
  for (let round = 0; round < ROUNDS; round++) {
    const [organizer] = await members("ต้น");
    const { id } = await makeGroup(organizer, { periods: [{ starts: "19:00", ends: "20:00", people: [player] }, { starts: "20:00", ends: "21:00", people: [player] }] });
    const [first, group] = [(await periodsOf(id))[0], await groupOf(id)];
    const [deleted] = await together(round, [
      () => remove(organizer),
      async () => JSON.stringify(await call("edit_group", {
        p_user: round % 2 ? admin.id : organizerOf(id), p_group: id, p_seen: null, p_name: group.name, p_court: group.court_id, p_date: tomorrow(), p_skill: null, p_fee: null,
        p_contact: "new contact", p_confirmed: [], p_periods: [
          { id: first.id, start: "19:00", end: "20:00", courts: 2, capacity: 5 }, { id: (await periodsOf(id))[1].id, start: "20:00", end: "21:00", courts: 2, capacity: 10 },
          { start: "21:00", end: "22:00", courts: 1, capacity: 4 },
        ],
      })),
      () => call("create_group", {
        p_organizer: organizer.id, p_request: crypto.randomUUID(), p_name: "ใหม่", p_court: group.court_id, p_date: tomorrow(),
        p_skill: null, p_fee: null, p_contact: null, p_periods: [{ start: "19:00", end: "20:00", courts: 1, capacity: 4 }],
      }),
    ]);
    expect(deleted).toBe("deleted");
    const after = await groupOf(id);
    expect([after.organizer_id, after.contact, after.cancelled_at !== null]).toEqual([null, null, true]);
    for (const { people } of await periodsOf(id)) expect(people.filter((p) => p.deleted_role === "organizer")).toHaveLength(1);
    await expectNoTrace(organizer);
  }
});

test("people in each other's groups delete their accounts together, and nobody waits for ever", async () => {
  for (let round = 0; round < ROUNDS; round++) {
    const people = await members("เอ", "บี", "ซี");
    const groups = await Promise.all(people.flatMap((organizer) =>
      [1, 2].map(() => makeGroup(organizer, { periods: [{ starts: "19:00", ends: "20:00", people: people.filter((p) => p !== organizer) }] }))));
    const answers = await together(round, people.map((who) => () => remove(who)));
    expect(answers).toEqual(["deleted", "deleted", "deleted"]);
    for (const who of people) await expectNoTrace(who);
    for (const { id } of groups) expect((await groupOf(id)).cancelled_at).not.toBeNull();
  }
});

test("deleting twice at once is the same as once", async () => {
  const [organizer] = await members("ต้น");
  const { id } = await makeGroup(organizer);
  expect(await Promise.all([1, 2, 3].map(() => remove(organizer)))).toEqual(["deleted", "deleted", "deleted"]);
  expect((await periodsOf(id))[0].people).toEqual([{ user_id: null, deleted_role: "organizer" }]);
});
