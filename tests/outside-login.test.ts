import { expect, test } from "vitest";
import { inLineApp, isWay, waysFrom } from "@/lib/outside-login";
import { loginFailedPath } from "@/lib/return-to";
import { checkName } from "@/lib/signup-rules";

test("knows the browser inside the LINE app", () => {
  const phone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
  expect(inLineApp(`${phone} Safari Line/15.2.0`)).toBe(true);
  expect(inLineApp("Mozilla/5.0 (Linux; Android 15) Chrome/140.0 Mobile Safari/537.36 Line/15.2.0/IAB")).toBe(true);
  for (const other of [`${phone} Version/18.0 Mobile Safari/604.1`, "Airline/2.0", "Online/1", null]) expect(inLineApp(other)).toBe(false);
});

test("only the ways in the setting are on, always in the same order", () => {
  expect(waysFrom("google, line")).toEqual(["line", "google"]);
  expect(waysFrom("facebook,google,line")).toEqual(["line", "google", "facebook"]);
  expect(waysFrom("line")).toEqual(["line"]);
  for (const nothing of [undefined, "", "made-up", "LINE", "Facebook"]) expect(waysFrom(nothing)).toEqual([]);
  for (const wrong of ["made-up", "toString", "", undefined]) expect(isWay(wrong)).toBe(false);
});

test("a failed login keeps the way back, and only inside this site", () => {
  expect(loginFailedPath()).toBe("/login?failed=1");
  expect(loginFailedPath("/account", "account")).toBe("/login?failed=1&for=account&next=%2Faccount");
  expect(loginFailedPath("https://example.com", "made-up")).toBe("/login?failed=1");
});

test("a name has 1 to 30 characters that can be seen", () => {
  expect(checkName("  มายด์\n ")).toEqual({ name: "มายด์", error: undefined });
  expect(checkName("ก".repeat(30)).error).toBeUndefined();
  expect(checkName("🏸".repeat(30)).error).toBeUndefined();
  expect(checkName("ก".repeat(31)).error).toBe("ชื่อที่แสดงยาวได้ไม่เกิน 30 ตัว");
  for (const empty of ["", "   ", "\u200b", null, 5]) expect(checkName(empty).error).toBe("ใส่ชื่อที่แสดง");
});
