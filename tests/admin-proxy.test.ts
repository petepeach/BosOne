// @vitest-environment node
import { NextRequest } from "next/server";
import { expect, it } from "vitest";
import { proxy } from "@/proxy";

const ask = (path: string, init?: { method?: string; headers?: Record<string, string> }) =>
  proxy(new NextRequest(`http://localhost${path}`, init)).headers.get("location");

it("AC-CS-014-2: sends a guest from every Admin page to login, which knows where to go back", () => {
  for (const path of ["/admin/courts", "/admin/courts/new", "/admin/courts/3"]) {
    expect(ask(path)).toBe(`http://localhost/login?next=${encodeURIComponent(path)}`);
  }
});

it("leaves people with a login, other pages and what an open form sends alone", () => {
  expect(ask("/admin/courts", { headers: { cookie: "bos_session=x" } })).toBeNull();
  expect(ask("/administrator")).toBeNull();
  // The server action answers this itself, and keeps what was typed.
  expect(ask("/admin/courts/new", { method: "POST" })).toBeNull();
});
