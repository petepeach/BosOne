// Many people at the same moment. Each call has its own connection, so the database really gets them together.
import { expect, test } from "@playwright/test";
import { makeGroup, members } from "./group-data";
import { db } from "./people";

test.beforeEach(({}, info) => test.skip(info.project.name !== "chrome-computer", "no browser in here, so once is enough"));

const periodsOf = async (group: string) =>
  (await db.from("group_periods").select("id, capacity, people:group_people(user_id)").eq("group_id", group).order("starts").throwOnError()).data!;
const join = async (who: { id: string }, group: string, periods: string[]) =>
  (await db.rpc("join_group", { p_user: who.id, p_group: group, p_periods: periods }).throwOnError()).data as { reason: string }[];
const leave = (who: { id: string }, group: string) => db.rpc("leave_group", { p_user: who.id, p_group: group }).throwOnError();

test("AC-GS-009-3, 027-5 and NFR-GS-002: the last places go to as many people as fit, every time", async () => {
  const [organizer, ...people] = await members(...Array.from({ length: 21 }, (_, i) => `คน ${i}`));
  for (let round = 0; round < 10; round++) {
    const { id } = await makeGroup(organizer, {
      periods: [{ starts: "19:00", ends: "20:00", capacity: 2 }, { starts: "20:00", ends: "21:00", capacity: 6 }, { starts: "21:00", ends: "22:00", capacity: 30 }],
    });
    const [one, two, three] = (await periodsOf(id)).map((p) => p.id);
    // Everyone wants two periods, named in a different order
    const answers = await Promise.all(people.map((who, i) => join(who, id, i % 2 ? [one, two] : [three, two])));
    const [a, b, c] = await periodsOf(id);
    expect(a.people.length).toBeLessThanOrEqual(2);
    expect(b.people).toHaveLength(6); // full, and not one more
    expect(answers.filter((refused) => !refused.length)).toHaveLength(5);
    // All or nothing: everyone in the first or third period is in the second too
    const inTwo = b.people.map((p) => p.user_id);
    for (const { user_id } of [...a.people, ...c.people]) expect(inTwo).toContain(user_id);
    expect(a.people.length + c.people.length).toBe(5 + 2);
  }
});

test("AC-GS-009-4: one person who sends it many times at once has one place", async () => {
  const [organizer, me] = await members("ต้น", "มายด์");
  const { id } = await makeGroup(organizer, { periods: [{ starts: "19:00", ends: "20:00", capacity: 2 }] });
  const [period] = await periodsOf(id);
  const answers = await Promise.all(Array.from({ length: 15 }, () => join(me, id, [period.id])));
  expect(answers.flat()).toEqual([]); // each of them says: you are in
  expect((await periodsOf(id))[0].people).toHaveLength(2);
});

test("people who join and leave at the same moment never go past the limit", async () => {
  const [organizer, ...people] = await members(...Array.from({ length: 13 }, (_, i) => `คน ${i}`));
  const { id } = await makeGroup(organizer, { periods: [{ starts: "19:00", ends: "20:00", capacity: 4 }] });
  const [period] = await periodsOf(id);
  await Promise.all(people.map(async (who) => {
    for (let i = 0; i < 6; i++) {
      await join(who, id, [period.id]);
      expect((await periodsOf(id))[0].people.length).toBeLessThanOrEqual(4);
      await leave(who, id);
    }
  }));
  expect((await periodsOf(id))[0].people).toEqual([{ user_id: organizer.id }]);
});
