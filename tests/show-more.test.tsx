import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { ShowMore, showFirst, useShown } from "@/components/show-more";
import { shownIn, STEP } from "@/lib/shown";

function List({ total }: { total: number }) {
  const shown = useShown();
  const list = useRef<HTMLUListElement>(null);
  return (
    <>
      <ul ref={list}>
        {Array.from({ length: total }, (_, i) => <li key={i}><a href={`/${i + 1}`}>{i + 1}</a></li>).slice(0, shown)}
      </ul>
      <ShowMore shown={shown} total={total} unit="สนาม" list={list} />
    </>
  );
}
const items = () => screen.queryAllByRole("listitem").length;
const button = () => screen.queryByRole("button", { name: "ดูเพิ่มอีก 10 สนาม" });

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "");
});

describe("how many of a list are shown", () => {
  it("starts at ten, and takes only a sensible number from the history", () => {
    for (const state of [null, undefined, {}, "x", { shown: "30" }, { shown: -5 }, { shown: 0 }, { shown: 12.5 }, { shown: NaN }]) {
      expect(shownIn(state)).toBe(STEP);
    }
    expect(shownIn({ shown: 30 })).toBe(30);
  });

  it.each([0, 1, 10])("has no button for %i", (total) => {
    render(<List total={total} />);
    expect(items()).toBe(total);
    expect(button()).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("adds ten for each press until everything is there, says so, and moves the focus to the first new one", () => {
    render(<List total={23} />);
    expect(items()).toBe(10);
    expect(screen.getByRole("status").textContent).toBe("");
    fireEvent.click(button()!);
    expect(items()).toBe(20);
    expect(screen.getByRole("status").textContent).toBe("แสดง 20 จาก 23 สนาม");
    expect(document.activeElement?.textContent).toBe("11");
    fireEvent.click(button()!);
    expect(items()).toBe(23);
    expect(screen.getByRole("status").textContent).toBe("แสดง 23 จาก 23 สนาม");
    expect(document.activeElement?.textContent).toBe("21");
    expect(button()).toBeNull();
  });

  it("keeps the rest of the history entry, and remembers the number for when the page opens again", () => {
    window.history.replaceState({ other: 1 }, "");
    const { unmount } = render(<List total={40} />);
    fireEvent.click(button()!);
    expect(window.history.state).toEqual({ other: 1, shown: 20 });
    unmount();
    render(<List total={40} />);
    expect(items()).toBe(20);
    act(() => showFirst());
    expect(items()).toBe(10);
  });

  it("shows everything when the list became shorter in the meantime", () => {
    window.history.replaceState({ shown: 40 }, "");
    render(<List total={15} />);
    expect(items()).toBe(15);
    expect(button()).toBeNull();
  });
});
