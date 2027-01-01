import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import NewGroupPage from "@/app/(pages)/groups/new/page";

const getCourts = vi.hoisted(() => vi.fn());
const requireMember = vi.hoisted(() => vi.fn());
vi.mock("@/lib/court-data", () => ({ getCourts }));
vi.mock("@/lib/server/member", () => ({ requireMember }));
vi.mock("@/app/group-actions", () => ({ createGroupAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
afterEach(cleanup);
beforeEach(() => void requireMember.mockResolvedValue({ id: "me" }));

const open = async (search: Record<string, string> = {}) =>
  render(await NewGroupPage({ params: Promise.resolve({}), searchParams: Promise.resolve(search) }));

it("AC-GS-001-4: without any court it says so, and nothing can be created", async () => {
  getCourts.mockResolvedValue([]);
  await open();
  expect(screen.getByText("ยังไม่มีสนามให้เลือก")).toBeTruthy();
  expect(document.querySelector("form")).toBeNull();
  expect(screen.queryByText("สร้างก๊วน", { selector: "button" })).toBeNull();
});

it("AC-GS-002-1: asks for login first, and comes back with the chosen court", async () => {
  requireMember.mockRejectedValueOnce(new Error("redirected"));
  getCourts.mockClear();
  await expect(open({ court: "3" })).rejects.toThrow("redirected");
  expect(requireMember).toHaveBeenCalledWith("/groups/new?court=3", "create");
  expect(getCourts).not.toHaveBeenCalled();
});
