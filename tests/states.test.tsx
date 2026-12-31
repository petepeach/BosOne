import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ErrorPage from "@/app/error";
import { CannotOpen } from "@/components/cannot-open";

afterEach(cleanup);
const links = () => screen.getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")]);

describe("page that cannot be opened", () => {
  it("says the page is missing", () => {
    render(<CannotOpen reason="not-found" />);
    expect(screen.getByRole("heading").textContent).toBe("ไม่พบหน้านี้");
    expect(links()).toEqual([["กลับหน้าแรก", "/"]]);
  });

  it("says the person has no permission", () => {
    render(<CannotOpen reason="no-permission" />);
    expect(screen.getByRole("heading").textContent).toBe("คุณไม่มีสิทธิ์เปิดหน้านี้");
    expect(links()).toEqual([["กลับหน้าแรก", "/"]]);
  });

  it("sends people who do not run the group to its details", () => {
    render(<CannotOpen reason="organizer-only" groupHref="/groups/1" />);
    expect(screen.getByRole("heading").textContent).toBe("เฉพาะคนจัดก๊วนและผู้ดูแลระบบที่เปิดหน้านี้ได้");
    expect(links()).toEqual([["ดูรายละเอียดก๊วน", "/groups/1"], ["กลับหน้าแรก", "/"]]);
  });
});

describe("loading failed", () => {
  it("offers to try again and never shows the technical message", () => {
    const retry = vi.fn();
    const { container } = render(<ErrorPage error={new Error("secret detail")} retry={retry} />);
    expect(screen.getByRole("heading").textContent).toBe("โหลดข้อมูลไม่สำเร็จ");
    expect(container.textContent).not.toContain("secret detail");
    fireEvent.click(screen.getByRole("button", { name: "ลองอีกครั้ง" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
