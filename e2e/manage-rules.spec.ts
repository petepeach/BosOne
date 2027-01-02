// The organizer changes people while others join. Each call has its own connection, so the database really gets them together.
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { makeGroup, members, organizerOf } from "./group-data";
import { db } from "./people";

test.beforeEach(({}, info) => test.skip(info.project.name !== "chrome-computer", "no browser in here, so once is enough"));

const periodsOf = async (group: string) =>
  (await db.from("group_periods").select("id, people:group_people(id, user_id, guest_id), removed:group_removed(id, user_id, guest_id)")
    .eq("group_id", group).order("starts").throwOnError()).data!;
const join = async (who: { id: string }, group: string, periods: string[]) =>
  (await db.rpc("join_group", { p_user: who.id, p_group: group, p_periods: periods }).throwOnError()).data as { reason: string }[];
const add = async (group: string, periods: string[], guest = randomUUID() as string) =>
  (await db.rpc("add_guest", { p_user: organizerOf(group), p_group: group, p_guest: guest, p_name: "ก้อง", p_periods: periods }).throwOnError()).data as { reason: string }[];
const remove = async (group: string, place: string, every = false) =>
  (await db.rpc("remove_person", { p_user: organizerOf(group), p_group: group, p_place: place, p_all: every }).throwOnError()).data as string;
const back = async (group: string, removed: string, period: string) =>
  (await db.rpc("add_back", { p_user: organizerOf(group), p_group: group, p_removed: removed, p_period: period }).throwOnError()).data as string;
const ok = (answers: unknown[][]) => answers.filter((refused) => !refused.length).length;

test("AC-GS-017-2 and 029-8: one place left, and the organizer adds a name while a member joins, every time", async () => {
  const [organizer, member] = await members("ต้น", "มายด์");
  const winners = new Set<string>();
  for (let round = 0; round < 25; round++) {
    const { id } = await makeGroup(organizer, { periods: [{ starts: "19:00", ends: "20:00", capacity: 2 }, { starts: "20:00", ends: "21:00" }] });
    const [period] = await periodsOf(id);
    const both = [() => add(id, [period.id]), () => join(member, id, [period.id])];
    if (round % 2) both.reverse();
    expect(ok(await Promise.all(both.map((send) => send())))).toBe(1);
    const [after, other] = await periodsOf(id);
    expect(after.people).toHaveLength(2);
    expect(other.people).toHaveLength(1);
    winners.add(after.people.some((p) => p.guest_id) ? "name" : "member");
  }
  expect(winners.size).toBe(2); // they really ran at the same time: each of them was first sometimes
});

test("AC-GS-017-2: names, members and people added back, all at once, never go past the limit", async () => {
  const [organizer, out, ...people] = await members(...Array.from({ length: 12 }, (_, i) => `คน ${i}`));
  for (let round = 0; round < 8; round++) {
    const { id } = await makeGroup(organizer, {
      periods: [{ starts: "19:00", ends: "20:00", capacity: 5, people: [out] }, { starts: "20:00", ends: "21:00", capacity: 7 }],
    });
    const [one, two] = await periodsOf(id);
    const place = one.people.find((p) => p.user_id === out.id)!.id;
    expect(await remove(id, place)).toBe("removed");
    const [returned, ...answers] = await Promise.all([
      back(id, place, one.id).then((answer) => (answer === "added" ? [] : [answer])),
      ...people.map((who, i) => join(who, id, i % 2 ? [one.id, two.id] : [two.id, one.id])),
      ...people.map((_, i) => add(id, i % 2 ? [one.id, two.id] : [two.id, one.id])),
    ]);
    const [a, b] = await periodsOf(id);
    expect(a.people).toHaveLength(5); // full, and not one more
    expect(ok([returned, ...answers])).toBe(4);
    expect(b.people).toHaveLength(1 + ok(answers)); // both periods or none
  }
});

test("AC-GS-015-2: someone who joins again at the moment they are taken out stays out", async () => {
  const [organizer, member] = await members("ต้น", "มายด์");
  for (let round = 0; round < 10; round++) {
    const { id } = await makeGroup(organizer, {
      periods: [{ starts: "19:00", ends: "20:00", people: [member] }, { starts: "20:00", ends: "21:00" }],
    });
    const [one, two] = await periodsOf(id);
    const place = one.people.find((p) => p.user_id === member.id)!.id;
    await Promise.all([remove(id, place, true), join(member, id, [one.id]), remove(id, place, true)]);
    expect(await join(member, id, [one.id, two.id])).not.toEqual([]);
    const after = await periodsOf(id);
    expect(after.map((p) => p.people.length)).toEqual([1, 1]);
    expect(after.map((p) => p.removed.length)).toEqual([1, 0]);
  }
});

test("the same press sent many times at once counts once", async () => {
  const [organizer] = await members("ต้น");
  const { id } = await makeGroup(organizer);
  const [period] = await periodsOf(id);
  const guest = randomUUID();
  await Promise.all(Array.from({ length: 10 }, () => add(id, [period.id], guest)));
  const place = (await periodsOf(id))[0].people.find((p) => p.guest_id === guest)!.id;
  expect((await periodsOf(id))[0].people).toHaveLength(2);
  expect(new Set(await Promise.all(Array.from({ length: 10 }, () => remove(id, place))))).toEqual(new Set(["removed"]));
  await Promise.all(Array.from({ length: 10 }, () => back(id, place, period.id)));
  const [after] = await periodsOf(id);
  expect([after.people.length, after.removed.length]).toEqual([2, 0]);
});
