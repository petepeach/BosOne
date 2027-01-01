import { describe, expect, it } from "vitest";
import { initial } from "@/lib/initial";
import { loginPath, reasonText, safePath, withNext } from "@/lib/return-to";

describe("the page to return to after login", () => {
  it.each(["/", "/account", "/groups/12?tab=a&b=ก#people", "/loginhelp"])("keeps %s", (path) => {
    expect(safePath(path)).toBe(new URL(path, "http://x").href.slice("http://x".length));
  });

  it.each([
    undefined, null, "", 5, ["/account"], "account", "https://example.com", "//example.com", "/\\example.com", "\\\\example.com",
    "/\t/example.com", "/\n/example.com", "/..//example.com", "/.//example.com", "/x/..//example.com", "javascript:alert(1)",
    " //example.com", "/login", "/login?next=/login", "/x/../login", `/${"a".repeat(1000)}`,
  ])("refuses %j", (path) => {
    expect(safePath(path)).toBeUndefined();
  });

  it("travels in the address, safely packed", () => {
    expect(loginPath("/groups/1?a=1&b=2", "join")).toBe("/login?for=join&next=%2Fgroups%2F1%3Fa%3D1%26b%3D2");
    expect(loginPath("/account")).toBe("/login?next=%2Faccount");
    expect(withNext("/signup", "//example.com")).toBe("/signup");
  });

  it("shows only reasons we wrote ourselves", () => {
    expect(reasonText("join")).toBe("เข้าสู่ระบบเพื่อเข้าร่วมก๊วน");
    for (const other of [undefined, "x", "toString", ["join"]]) expect(reasonText(other)).toBeUndefined();
  });
});

it.each([["มายด์", "ม"], ["เมย์", "ม"], ["mind", "M"], ["🏸 โอ", "อ"], ["🏸", "🏸"], ["", ""]])("the letter for %j is %j", (name, letter) => {
  expect(initial(name)).toBe(letter);
});
