import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ErrorPage from "@/app/error";
import { CannotOpen } from "@/components/cannot-open";

let query = "";
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(query) }));
afterEach(() => {
  cleanup();
  query = "";
});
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
    const { container } = render(<ErrorPage error={new Error("secret detail")} retry={retry} reset={vi.fn()} />);
    expect(screen.getByRole("heading").textContent).toBe("โหลดข้อมูลไม่สำเร็จ");
    expect(container.textContent).not.toContain("secret detail");
    fireEvent.click(screen.getByRole("button", { name: "ลองอีกครั้ง" }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it("clears the error only when the part after ? changes", () => {
    const reset = vi.fn();
    const page = () => <ErrorPage error={null} retry={vi.fn()} reset={reset} />;
    const { rerender } = render(page());
    rerender(page());
    expect(reset).not.toHaveBeenCalled();
    query = "district=1";
    rerender(page());
    expect(reset).toHaveBeenCalledOnce();
  });

  it("loads again when a link to the same address is pressed, but not for other links", () => {
    const retry = vi.fn();
    render(
      <>
        <a href={window.location.href}><span>same</span></a>
        <a href="#other">other</a>
        <ErrorPage error={null} retry={retry} reset={vi.fn()} />
      </>,
    );
    fireEvent.click(screen.getByText("other"));
    expect(retry).not.toHaveBeenCalled();
    window.location.hash = "";
    screen.getByText("same").closest("a")!.setAttribute("href", window.location.href);
    fireEvent.click(screen.getByText("same"));
    expect(retry).toHaveBeenCalledOnce();
  });
});
