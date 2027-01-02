// @vitest-environment node
import { NextRequest } from "next/server";
import { expect, it } from "vitest";
import { proxy } from "@/proxy";

const ask = (path: string, init?: { method?: string; headers?: Record<string, string> }) =>
  proxy(new NextRequest(`http://localhost${path}`, init)).headers.get("location");

it("AC-GS-002-1: sends a guest to login, which knows where to go back", () => {
  expect(ask("/groups/new?court=3")).toBe(`http://localhost/login?for=create&next=${encodeURIComponent("/groups/new?court=3")}`);
  expect(ask("/my-groups?tab=organized")).toBe(`http://localhost/login?for=mine&next=${encodeURIComponent("/my-groups?tab=organized")}`);
  expect(ask("/groups/x/manage")).toBe(`http://localhost/login?next=${encodeURIComponent("/groups/x/manage")}`);
  expect(ask("/groups/x/edit")).toBe(`http://localhost/login?next=${encodeURIComponent("/groups/x/edit")}`);
});

it("leaves members, other pages and what an open form sends alone", () => {
  expect(ask("/groups/new", { headers: { cookie: "bos_session=x" } })).toBeNull();
  expect(ask("/courts")).toBeNull();
  // The server action answers this itself, and keeps what was typed.
  expect(ask("/groups/new", { method: "POST" })).toBeNull();
});

it("sends a LINE or Google account without a name to choose one first", () => {
  expect(ask("/groups/new?court=3", { headers: { cookie: "bos_session=x; bos_unnamed=1" } }))
    .toBe(`http://localhost/login/name?next=${encodeURIComponent("/groups/new?court=3")}`);
});
