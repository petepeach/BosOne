import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { keepForm, restoreForm, takeKept } from "@/lib/kept-form";

const LOGIN = { name: "login" };
function form(html: string) {
  document.body.innerHTML = `<form>${html}</form>`;
  return document.querySelector("form")!;
}
beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  sessionStorage.clear();
});

it.each([
  ["hidden", '<input name="secret" type="password" value="my-secret">'],
  ["shown, known by its name", '<input name="password" type="text" value="my-secret">'],
  ["shown, known by what the browser fills in", '<input name="x" type="text" autocomplete="new-password" value="my-secret">'],
])("never keeps a password: %s", (_, password) => {
  keepForm(LOGIN, form(`<input name="username" value="mind">${password}`));
  expect(JSON.stringify({ ...sessionStorage })).toContain("mind");
  expect(JSON.stringify({ ...sessionStorage })).not.toContain("my-secret");
});

it.each([LOGIN, { name: "demo", owner: "me" }])("gives back what was kept for loading the page again once, within a minute: %o", (kept) => {
  const typed = form('<input name="username" value="mind">');
  const back = () => {
    const now = form('<input name="username">');
    restoreForm(kept, now);
    return now.querySelector("input")!.value;
  };
  keepForm(kept, typed, { reload: true });
  vi.advanceTimersByTime(59_000);
  expect(back()).toBe("mind");
  expect(back()).toBe("");
  keepForm(kept, typed, { reload: true });
  vi.advanceTimersByTime(61_000);
  expect(back()).toBe("");
});

it("keeps a member's form longer while they log in, for that member only", () => {
  const typed = form('<input name="note" value="hello">');
  keepForm({ name: "demo", owner: "me" }, typed);
  vi.advanceTimersByTime(600_000);
  expect(takeKept({ name: "demo", owner: "me" })).toEqual([["note", "hello"]]);
  for (const owner of ["you", undefined]) {
    keepForm({ name: "demo", owner: "me" }, typed);
    expect(takeKept({ name: "demo", owner })).toBeUndefined();
  }
});
