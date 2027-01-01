// @vitest-environment node
import { NextRequest } from "next/server";
import { expect, it } from "vitest";
import { proxy } from "@/proxy";

const ask = (path: string, init?: { method?: string; headers?: Record<string, string> }) =>
  proxy(new NextRequest(`http://localhost${path}`, init)).headers.get("location");

it("AC-LG-012-1: sends a guest from every account page to login and back", () => {
  for (const path of ["/account", "/account/name", "/account/delete"]) {
    expect(ask(path)).toBe(`http://localhost/login?for=account&next=${encodeURIComponent(path)}`);
  }
});

it("sends whoever still needs a name to the name page and back", () => {
  const headers = { cookie: "bos_session=x; bos_unnamed=1" };
  for (const path of ["/account", "/account/name", "/account/delete", "/admin/courts"]) {
    expect(ask(path, { headers })).toBe(`http://localhost/login/name?next=${encodeURIComponent(path)}`);
  }
  expect(ask("/account/name", { method: "POST", headers })).toBeNull();
});

it("leaves members, other pages and what an open form sends alone", () => {
  expect(ask("/account/name", { headers: { cookie: "bos_session=x" } })).toBeNull();
  expect(ask("/accounts")).toBeNull();
  expect(ask("/account/name", { method: "POST" })).toBeNull();
});
