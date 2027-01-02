import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import AdminCourtsPage from "@/app/(pages)/admin/courts/page";
import EditCourtPage from "@/app/(pages)/admin/courts/[id]/page";
import NewCourtPage from "@/app/(pages)/admin/courts/new/page";
import { CourtList } from "@/components/admin/court-list";
import { getAllCourts, getCourtToEdit } from "@/lib/server/admin-courts";
import { requireMember } from "@/lib/server/member";

vi.mock("next/navigation", async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ push: vi.fn() }),
  notFound: () => { throw new Error("not found"); },
}));
vi.mock("@/app/admin-court-actions", () => ({ saveCourtAction: vi.fn(), setCourtHiddenAction: vi.fn() }));
vi.mock("@/lib/server/member", () => ({ requireMember: vi.fn() }));
vi.mock("@/lib/server/admin-courts", () => ({ getAllCourts: vi.fn(), getCourtToEdit: vi.fn() }));

const person = (is_admin: boolean) => ({ id: "1", display_name: "มายด์", username: "mind", is_admin });
const court = { id: 7, name: "สนาม ก", district: "บางนา", checkedOn: "2026-12-03", hidden: false };
const params = (id: string) => ({ params: Promise.resolve({ id }), searchParams: Promise.resolve({}) });

beforeEach(() => {
  vi.clearAllMocks();
  // jsdom does not open dialogs
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; fireEvent(this, new Event("close")); };
});
afterEach(cleanup);

it("AC-CS-014-1: a member sees only that they may not open it, and no court is read", async () => {
  vi.mocked(requireMember).mockResolvedValue(person(false));
  for (const page of [AdminCourtsPage(), NewCourtPage(), EditCourtPage(params("7")), EditCourtPage(params("no-such-court"))]) {
    render(await page);
    expect(screen.getByRole("heading").textContent).toBe("คุณไม่มีสิทธิ์เปิดหน้านี้");
    cleanup();
  }
  expect(getAllCourts).not.toHaveBeenCalled();
  expect(getCourtToEdit).not.toHaveBeenCalled();
});

it("AC-CS-011-4: without any court it says so, with the button to add one", async () => {
  vi.mocked(requireMember).mockResolvedValue(person(true));
  vi.mocked(getAllCourts).mockResolvedValue([]);
  render(await AdminCourtsPage());
  expect(screen.getByRole("heading", { level: 2, name: "ยังไม่มีสนาม" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "เพิ่มสนาม" }).getAttribute("href")).toBe("/admin/courts/new");
  expect(screen.queryByRole("textbox")).toBeNull();
});

it("a court that does not exist is the missing page", async () => {
  vi.mocked(requireMember).mockResolvedValue(person(true));
  vi.mocked(getCourtToEdit).mockResolvedValue(null);
  await expect(EditCourtPage(params("7"))).rejects.toThrow("not found");
  await expect(EditCourtPage(params("7x"))).rejects.toThrow("not found");
  expect(getCourtToEdit).toHaveBeenCalledTimes(1);
});

it("hides once at a time, and says under the court when it failed", async () => {
  let answer: (result: { failed?: boolean }) => void;
  const setHidden = vi.fn(() => new Promise<{ failed?: boolean }>((done) => { answer = done; }));
  render(<CourtList courts={[court, { ...court, id: 8, name: "สนาม ข", hidden: true }]} setHidden={setHidden} />);
  const row = screen.getAllByRole("listitem")[0];
  fireEvent.click(within(row).getByRole("button", { name: "ซ่อน สนาม ก" }));
  expect(setHidden).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "ซ่อนสนาม" }));
  await waitFor(() => expect(setHidden).toHaveBeenCalledWith(7, true));
  const busy = await within(row).findByRole("button", { name: "กำลังบันทึก สนาม ก" });
  fireEvent.click(busy);
  fireEvent.click(screen.getByRole("button", { name: "แสดงอีกครั้ง สนาม ข" }));
  expect(setHidden).toHaveBeenCalledTimes(1);
  answer!({ failed: true });
  expect((await within(row).findByRole("alert")).textContent).toBe("ซ่อนสนามไม่สำเร็จ ลองอีกครั้ง");
});
