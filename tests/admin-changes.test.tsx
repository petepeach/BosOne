import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ManageGroupPage from "@/app/(pages)/groups/[id]/manage/page";
import { AdminChanges } from "@/components/groups/admin-changes";
import { changeText, type AdminChange } from "@/lib/admin-changes";
import { addDays, thaiToday } from "@/lib/thai-date";

const { rpc, details, member } = vi.hoisted(() => ({ rpc: vi.fn(), details: vi.fn(), member: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, refresh: () => {} }), usePathname: () => "/" }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/server/member", () => ({ requireMember: member, getMember: member }));
vi.mock("@/lib/server/group-views", () => ({ getGroupDetails: details }));
vi.mock("@/lib/server/supabase", () => ({ adminClient: () => ({ rpc: (...sent: unknown[]) => ({ abortSignal: () => rpc(...sent) }) }) }));

const TITLE = "ประวัติการแก้ของผู้ดูแลระบบ";
const change: AdminChange = { at: "2027-01-02T01:45:00+00:00", what: ["details", "period_added"], admin: "แอดมิน" };
const group = (state: string) => ({
  id: "g", name: "ก๊วน", date: addDays(thaiToday(), 1), skill: null, fee: null, time: "19:00–20:00", court: { id: 1, name: "สนาม", district: "พระนคร" },
  periods: [{ id: "p", time: "19:00–20:00", starts: "19:00", ends: "20:00", courts: 1, capacity: 5, people: 1, free: 4, state }],
});
const open = async (canSeeHistory: boolean, managedFor: string | null, state = "open") => {
  details.mockResolvedValue({
    group: group(state), address: "", courtHidden: false, canManage: true, canHide: canSeeHistory, canSeeHistory, managedFor, editedAt: null, mine: [], removedFrom: [],
    inside: { contact: null, people: [[]], removed: [[]] },
  });
  return render(await ManageGroupPage({ params: Promise.resolve({ id: "g" }), searchParams: Promise.resolve({}) }));
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  member.mockResolvedValue({ id: "me" });
  rpc.mockResolvedValue({ data: [{ changed_at: change.at, what: change.what, admin_name: change.admin }], error: null });
});

afterEach(cleanup);

it("AC-GS-031-1 and 031-2: an Admin reads who changed what, whose group it is, and when", async () => {
  await open(true, "ต้น");
  expect(rpc).toHaveBeenCalledWith("admin_changes_of", { p_user: "me", p_group: "g" });
  expect(screen.getByRole("heading", { name: TITLE })).toBeTruthy();
  expect(screen.getByText(/ก๊วนของต้น เก็บไว้ 1 ปี/)).toBeTruthy();
  expect(screen.getByRole("listitem").textContent).toBe("แก้ข้อมูลก๊วน, เพิ่มช่วงเวลาแอดมิน · 2 ม.ค. 2570 08:45 น.");
});

it.each(["cancelled", "started"])("AC-GS-031-2: also when the group is over (%s)", async (state) => {
  await open(true, "ต้น", state);
  expect(screen.getByRole("heading", { name: TITLE })).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "ดูแลก๊วน" })).toBeNull();
});

it("AC-GS-031-3: the organizer gets nothing of it, and it is not even read", async () => {
  const { container } = await open(false, null);
  expect(screen.getByRole("heading", { name: "ดูแลก๊วน" })).toBeTruthy();
  expect(container.textContent).not.toContain("ประวัติ");
  expect(rpc).not.toHaveBeenCalled();
});

it("keeps the rest of the page when the history cannot be read", async () => {
  rpc.mockResolvedValue({ data: null, error: { message: "secret of the database" } });
  const { container } = await open(true, "ต้น");
  expect(screen.getByText("โหลดประวัติไม่สำเร็จ ลองเปิดหน้านี้อีกครั้ง")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "ดูแลก๊วน" })).toBeTruthy();
  expect(container.textContent).not.toContain("secret");
});

it("AC-GS-031-8: says that the account is gone, and when there is nothing yet", () => {
  const { rerender } = render(<AdminChanges changes={[{ ...change, admin: null }]} managedFor={null} />);
  expect(screen.getByRole("listitem").textContent).toContain("ผู้ใช้ที่ลบบัญชี · 2 ม.ค. 2570");
  expect(screen.getByText(/ผู้ดูแลระบบคนอื่นแก้ในก๊วนของคุณ/)).toBeTruthy();
  rerender(<AdminChanges changes={[]} managedFor={null} />);
  expect(screen.getByText("ยังไม่มีการแก้")).toBeTruthy();
});

it("AC-GS-031-5: has words for everything the database keeps", async () => {
  const sql = (await import("node:fs")).readFileSync("supabase/migrations/20270101130000_admin_changes.sql", "utf8");
  const kinds = [...sql.match(/what <@ array\[([^\]]+)\]/)![1].matchAll(/'(\w+)'/g)].map(([, kind]) => kind) as AdminChange["what"];
  expect(kinds).toHaveLength(10);
  for (const kind of kinds) expect(changeText({ what: [kind] })).toMatch(/^[ก-๙]/);
});
