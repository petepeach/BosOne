import { act, cleanup, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useEarlyPress } from "@/components/use-early-press";
import { REMEMBER_EARLY_PRESS } from "@/lib/early-press";

const pressed = vi.fn();
function Button({ name }: { name: string }) {
  return <button {...useEarlyPress()} onClick={() => pressed(name)}>{name}</button>;
}
const Two = () => (
  <>
    <Button name="a" />
    <Button name="b" />
  </>
);
const press = (name: string) => screen.getByRole("button", { name }).click();
const moment = () => act(() => new Promise((done) => setTimeout(done, 20)));

(0, eval)(REMEMBER_EARLY_PRESS);
beforeEach(() => void pressed.mockClear());
afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
});

it("carries out the last press from before the page was ready, once", async () => {
  const box = document.body.appendChild(document.createElement("div"));
  box.innerHTML = renderToString(<Two />);
  press("b");
  press("a");
  press("a");
  expect(pressed).not.toHaveBeenCalled();
  const root = await act(() => hydrateRoot(box, <Two />));
  await moment();
  expect(pressed.mock.calls).toEqual([["a"]]);
  press("b");
  await moment();
  expect(pressed.mock.calls).toEqual([["a"], ["b"]]);
  act(() => root.unmount());
});

it("does nothing by itself on a page that is ready", async () => {
  render(<Two />);
  await moment();
  expect(pressed).not.toHaveBeenCalled();
  press("a");
  await moment();
  expect(pressed).toHaveBeenCalledTimes(1);
  expect(window.earlyPress).toBeUndefined();
});
