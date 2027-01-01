import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SiteShell, TopBar } from "@/components/site-shell";
import { MENU } from "@/lib/menu";

let pathname = "/courts";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
afterEach(cleanup);

const allReady = MENU.map((item) => ({ ...item, ready: true }));
const linksOf = (nav: HTMLElement) =>
  within(nav).getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")]);
const FOUR = [["สนาม", "/courts"], ["ก๊วน", "/groups"], ["ก๊วนของฉัน", "/my-groups"], ["บัญชี", "/account"]];

describe("menu", () => {
  it("hides buttons of pages that are not finished", () => {
    pathname = "/courts";
    render(<SiteShell items={MENU.map((item) => ({ ...item, ready: item.href !== "/my-groups" }))}>page</SiteShell>);
    const [side, bottom] = screen.getAllByRole("navigation");
    expect(linksOf(side)).toEqual([["BOS", "/"], FOUR[0], FOUR[1], FOUR[3]]);
    expect(linksOf(bottom)).toEqual([FOUR[0], FOUR[1], FOUR[3]]);
  });

  it("has the same four buttons on phone and computer", () => {
    pathname = "/courts";
    render(<SiteShell>page</SiteShell>);
    const [side, bottom] = screen.getAllByRole("navigation");
    expect(linksOf(side)).toEqual([["BOS", "/"], ...FOUR]);
    expect(linksOf(bottom)).toEqual(FOUR);
  });

  it.each(["/my-groups", "/groups/x/manage"])("marks only the open page, and the organizer's page belongs to my groups: %s", (path) => {
    pathname = path;
    render(<SiteShell items={allReady}>page</SiteShell>);
    for (const nav of screen.getAllByRole("navigation")) {
      const current = within(nav).getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "page");
      expect(current.map((a) => a.textContent)).toEqual(["ก๊วนของฉัน"]);
    }
  });

  it.each(["/login", "/forgot", "/forgot/link", "/admin/courts", "/admin/courts/12", "/account/name"])("marks the account button on %s", (path) => {
    pathname = path;
    render(<SiteShell>page</SiteShell>);
    for (const nav of screen.getAllByRole("navigation")) {
      expect(within(nav).getByRole("link", { current: "page" }).textContent).toBe("บัญชี");
    }
  });

  it("marks nothing on a page that is not in the menu", () => {
    for (pathname of ["/wrong", "/courts-wrong"]) {
      const { container } = render(<SiteShell>page</SiteShell>);
      expect(container.querySelector("[aria-current]")).toBeNull();
      cleanup();
    }
  });

  it("marks the court list on the page of one court", () => {
    pathname = "/courts/12";
    render(<SiteShell items={allReady}>page</SiteShell>);
    for (const nav of screen.getAllByRole("navigation")) {
      const current = within(nav).getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "page");
      expect(current.map((a) => a.textContent)).toEqual(["สนาม"]);
    }
  });

  it("leaves the home page to its own layout", () => {
    pathname = "/";
    render(<SiteShell>page</SiteShell>);
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.getByText("page")).toBeTruthy();
  });

  it("has a top bar with the same links and its own word for the account, and Escape closes it", () => {
    render(<TopBar items={allReady} account="เข้าสู่ระบบ" />);
    expect(linksOf(screen.getByRole("navigation"))).toEqual([...FOUR.slice(0, 3), ["เข้าสู่ระบบ", "/account"]]);
    fireEvent.click(screen.getByRole("button", { name: "เปิดเมนู" }));
    const close = screen.getByRole("button", { name: "ปิดเมนู" });
    expect(close.getAttribute("aria-expanded")).toBe("true");
    fireEvent.keyDown(close, { key: "Escape" });
    expect(screen.getByRole("button", { name: "เปิดเมนู" }).getAttribute("aria-expanded")).toBe("false");
  });
});
