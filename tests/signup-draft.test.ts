import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { forgetDrafts, readDraft, saveDraft } from "@/lib/signup-draft";

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  localStorage.clear();
});
afterEach(() => vi.useRealTimers());

it("keeps a draft until someone logs in", () => {
  saveDraft({ username: "mind_01" });
  expect(readDraft().username).toBe("mind_01");
  expect(readDraft().username).toBe("mind_01");
  forgetDrafts();
  expect(readDraft()).toEqual({});
  expect(JSON.stringify(sessionStorage)).not.toContain("mind_01");
});

it("removes the draft of this tab after a login in another tab, and keeps a newer one", () => {
  saveDraft({ username: "mind_01" });
  localStorage.setItem("bos-login-at", String(Date.now() + 1000));
  vi.advanceTimersByTime(2000);
  expect(readDraft()).toEqual({});
  expect(sessionStorage).toHaveLength(0);
  saveDraft({ username: "pete_02" });
  expect(readDraft().username).toBe("pete_02");
});
