import { describe, expect, it } from "vitest";
import { signedUpBefore } from "@/lib/messages";
import { checkSignup, maskEmail } from "@/lib/signup-rules";
import { alreadyMail, confirmMail } from "@/lib/server/mail";

const good = { username: "mind_01", displayName: "มายด์", email: "mind@example.com", password: "12345678" };
const errorsOf = (change: Partial<Record<keyof typeof good, unknown>>) => checkSignup({ ...good, ...change }).errors;
const RULE = "ใช้ได้เฉพาะ a-z, 0-9 และ _ ยาว 3-20 ตัว";

describe("sign up rules", () => {
  it("accepts a correct form", () => expect(errorsOf({})).toEqual({}));

  it("asks for every empty field", () => {
    const { errors } = checkSignup({ username: " ", displayName: "  ", email: "", password: "" });
    expect(errors).toEqual({
      username: "ใส่ username",
      displayName: "ใส่ชื่อที่แสดง",
      email: "ใส่อีเมล",
      password: "ใส่รหัสผ่าน",
    });
    const nothing = checkSignup({ username: null, displayName: undefined, email: {}, password: 5 });
    expect(Object.keys(nothing.errors)).toHaveLength(4);
  });

  it.each(["ab", "a".repeat(21), "mind 01", "mind-01", "มายด์", "mind.01", "min\u212A", "a\nb"])(
    "refuses the username %j",
    (username) => expect(errorsOf({ username })).toEqual({ username: RULE }),
  );
  it.each(["abc", "a".repeat(20), "___", "123"])("accepts the username %j", (username) =>
    expect(errorsOf({ username })).toEqual({}),
  );
  it("saves the username and email in small letters, without spaces around them", () => {
    const { values } = checkSignup({ ...good, username: " Mind_01 ", email: " Mind@Example.com " });
    expect(values).toMatchObject({ username: "mind_01", email: "mind@example.com" });
  });

  it("counts every typed character of the display name, up to 30", () => {
    expect(errorsOf({ displayName: "ก".repeat(30) })).toEqual({});
    expect(errorsOf({ displayName: "กี่".repeat(10) })).toEqual({});
    expect(errorsOf({ displayName: "😀".repeat(30) })).toEqual({});
    const long = { displayName: "ชื่อที่แสดงยาวได้ไม่เกิน 30 ตัว" };
    expect(errorsOf({ displayName: "ก".repeat(31) })).toEqual(long);
    expect(errorsOf({ displayName: "กี่".repeat(10) + "ก" })).toEqual(long);
    expect(errorsOf({ displayName: "\u200b\u200b" })).toEqual({ displayName: "ใส่ชื่อที่แสดง" });
  });

  it.each(["mind", "mind@", "@example.com", "mind@example", "a b@example.com", "a@b@example.com", "a,b@example.com", "a@example..com", `${"a".repeat(250)}@example.com`])(
    "refuses the email %j",
    (email) => expect(errorsOf({ email })).toEqual({ email: "รูปแบบอีเมลไม่ถูกต้อง" }),
  );

  it("needs a password of 8 characters that also fits the password store", () => {
    expect(errorsOf({ password: "1234567" })).toEqual({ password: "รหัสผ่านต้องมีอย่างน้อย 8 ตัว" });
    expect(errorsOf({ password: "รหัสผ่าน" })).toEqual({});
    expect(errorsOf({ password: "a".repeat(72) })).toEqual({});
    expect(errorsOf({ password: "a".repeat(73) }).password).toContain("ยาวเกินไป");
    expect(errorsOf({ password: "ก".repeat(25) }).password).toContain("ยาวเกินไป");
  });
});

it("hides most of the email address", () => {
  expect(maskEmail("mind@example.com")).toBe("m•••@example.com");
  expect(maskEmail("a@example.com")).toBe("a•••@example.com");
});

it("emails name the account, so a stranger's sign up is easy to spot", () => {
  expect(confirmMail("mind_01", "x").lines.join()).toContain('"mind_01"');
  expect(confirmMail("mind_01", "x", true).lines.join()).toContain(signedUpBefore("mind_01"));
  expect(alreadyMail("mind_01", "x").lines.join()).toContain('"mind_01"');
  expect(alreadyMail(null, "x").lines.join()).not.toContain("null");
});
