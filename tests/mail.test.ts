// @vitest-environment node
// How emails leave the site. Nothing is sent: the mail server and the answers of Resend are made up, and so is the key.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { alreadyMail, checkMailServer, confirmMail, mailProblem, resetMail, sendMail } from "@/lib/server/mail";

const smtp = vi.hoisted(() => ({ createTransport: vi.fn(), sendMail: vi.fn(), verify: vi.fn() }));
vi.mock("nodemailer", () => ({ createTransport: smtp.createTransport }));

const KEY = "re_made_up";
const LINK = "https://bos.example/verify/link?token=abc&next=%2Fgroups";
const answer = vi.fn<typeof fetch>();
const says = (status: number, body: unknown) => answer.mockResolvedValue(new Response(JSON.stringify(body), { status }));
const problem = (work: Promise<unknown>) => work.then(() => "no problem", mailProblem);

beforeEach(() => {
  vi.stubGlobal("fetch", answer);
  vi.stubEnv("SMTP_URL", `smtp://resend:${KEY}@smtp.resend.com:587?requireTLS=true`);
  vi.stubEnv("MAIL_FROM", "BOS <no-reply@example.com>");
  vi.stubEnv("RESEND_API_URL", "");
  smtp.createTransport.mockReturnValue({ sendMail: smtp.sendMail, verify: smtp.verify });
});
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each([
  ["confirm the email", confirmMail("mind", LINK)],
  ["confirm the email, signed up again", confirmMail("mind", LINK, true)],
  ["already has an account", alreadyMail("mind", LINK)],
  ["new password", resetMail("mind", LINK)],
])("Resend gets the email over https, not over SMTP: %s", async (_, mail) => {
  says(200, { id: "1" });
  await sendMail("person@example.com", mail);

  expect(smtp.createTransport).not.toHaveBeenCalled();
  expect(answer).toHaveBeenCalledTimes(1);
  const [address, request] = answer.mock.calls[0];
  expect(address).toBe("https://api.resend.com/emails");
  expect(request!.method).toBe("POST");
  const headers = new Headers(request!.headers);
  expect(headers.get("authorization")).toBe(`Bearer ${KEY}`);
  expect(headers.get("content-type")).toBe("application/json");
  // Resend refuses requests without this one, and Cloudflare does not add it by itself.
  expect(headers.get("user-agent")).toBeTruthy();
  const body = JSON.parse(String(request!.body));
  expect(Object.keys(body).sort()).toEqual(["from", "html", "subject", "text", "to"]);
  expect(body).toMatchObject({ from: "BOS <no-reply@example.com>", to: ["person@example.com"], subject: mail.subject });
  expect(body.text).toBe([...mail.lines, `${mail.button}: ${LINK}`].join("\n\n"));
  expect(body.html).toContain(`href="${LINK.replace("&", "&amp;")}"`);

  // The same email as through a mail server.
  vi.stubEnv("SMTP_URL", "smtp://127.0.0.1:54325");
  await sendMail("person@example.com", mail);
  expect(answer).toHaveBeenCalledTimes(1);
  expect(smtp.createTransport).toHaveBeenCalledWith("smtp://127.0.0.1:54325", { from: "BOS <no-reply@example.com>" });
  const { subject, text, html } = smtp.sendMail.mock.calls[0][0];
  expect({ subject, text, html }).toEqual({ subject: body.subject, text: body.text, html: body.html });
});

it("looks whether Resend works without sending anything", async () => {
  says(200, { data: [] });
  await checkMailServer();
  const [address, request] = answer.mock.calls[0];
  expect(address).toBe("https://api.resend.com/domains");
  expect(request!.method).toBe("GET");
  expect(request!.body).toBeUndefined();
  // The answer to a good key that may only send.
  says(401, { statusCode: 401, name: "restricted_api_key", message: "This API key is restricted to only send emails" });
  await checkMailServer();
  expect(smtp.createTransport).not.toHaveBeenCalled();
});

it("fails when Resend refuses, and says why", async () => {
  says(401, { statusCode: 401, name: "validation_error", message: "API key is invalid" });
  expect(await problem(checkMailServer())).toBe("RESEND_401: validation_error: API key is invalid");
  says(429, { name: "rate_limit_exceeded", message: "Too many requests." });
  expect(await problem(checkMailServer())).toBe("RESEND_429: rate_limit_exceeded: Too many requests.");
  // Only looking may be refused to a key that can send.
  says(401, { name: "restricted_api_key", message: "Not allowed" });
  expect(await problem(sendMail("person@example.com", resetMail("mind", LINK)))).toContain("RESEND_401: restricted_api_key");
  answer.mockResolvedValue(new Response("<html>Bad gateway</html>", { status: 502 }));
  expect(await problem(checkMailServer())).toBe("RESEND_502: no reason given");
  answer.mockRejectedValue(new TypeError("fetch failed", { cause: { code: "ENOTFOUND" } }));
  expect(await problem(checkMailServer())).toBe("ENOTFOUND: fetch failed");
});

it.each([
  // The same name as the answer to a good key that may only send, but with 403.
  ["restricted_api_key", "API key is not active"],
  ["suspended_api_key", "This API key is suspended"],
])("a key that is switched off counts as broken: %s", async (name, message) => {
  says(403, { statusCode: 403, name, message });
  expect(await problem(checkMailServer())).toBe(`RESEND_403: ${name}: ${message}`);
});

it("does not wait forever for Resend", async () => {
  says(200, { id: "1" });
  await checkMailServer();
  expect(answer.mock.calls[0][1]!.signal).toBeInstanceOf(AbortSignal);
});

it("fails when a setting is missing", async () => {
  vi.stubEnv("MAIL_FROM", "");
  expect(await problem(checkMailServer())).toBe("unknown: Missing setting: MAIL_FROM");
  expect(answer).not.toHaveBeenCalled();
});

it("the reason in the log has no email address, link or key", () => {
  const text = mailProblem(Object.assign(new Error(
    `550 <person@example.com> refused: only to owner.name+x@mail.example.com\nsee ${LINK} ${KEY} ${"aB3_".repeat(11)} ${Buffer.from(`\0resend\0${KEY}-and-more`).toString("base64")}`,
  ), { code: "EENVELOPE" }));
  expect(text).toMatch(/^EENVELOPE: 550 /);
  expect(text).not.toMatch(/@|example|token=|re_made|aB3_|\n/);
  // What the computer says about a key with a letter that cannot be sent.
  expect(mailProblem(new TypeError('Headers.append: "Bearer re_made_upก" is an invalid header value.'))).not.toContain("made_up");
  expect(mailProblem(new Error("x ".repeat(5000))).length).toBeLessThan(400);
  expect(mailProblem(undefined)).toBe("unknown: no reason given");
});
