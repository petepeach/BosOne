import { writeFileSync } from "node:fs";
import base from "./playwright.config";

const PORT = Number(process.env.PORT ?? 3177);
const [pretendLogin] = base.webServer as { command: string; url: string }[];

// On Cloudflare emails go through Resend. "npm run db:login" plays it, and puts them in the same mailbox.
// The copy without working email has a key that is switched off: Resend's answer to it looks most like the one to a good key.
const resend = (key: string) => ({
  SMTP_URL: `smtp://resend:${key}@smtp.resend.com:587?requireTLS=true`,
  RESEND_API_URL: `http://127.0.0.1:${PORT + 3}`,
});

/** The Cloudflare simulator with other settings than .env.local. It reads settings from files only, and the last file wins. */
const simulator = (port: number, settings: Record<string, string>) => {
  const file = `.dev.vars.test-${port}`;
  const all = { SITE_URL: `http://localhost:${PORT}`, ...settings };
  writeFileSync(file, Object.entries(all).map(([name, value]) => `${name}=${value}\n`).join(""));
  return {
    command: `npm run cf:preview -- --env-file ${file} --persist-to .wrangler/test-${port}`,
    url: `http://localhost:${port}`,
    timeout: 120_000,
    env: { PORT: String(port) },
  };
};

// The same browser tests on the copy for Cloudflare. Run `npm run cf:build` first.
const config: typeof base = {
  ...base,
  // These start their own copies with `next start`, so they say nothing about Cloudflare.
  testIgnore: ["admin.spec.ts", "faults.spec.ts", "group-faults.spec.ts"],
  projects: base.projects!.filter(({ name }) => name === "chrome-phone" || name === "safari-phone"),
  webServer: [
    pretendLogin,
    simulator(PORT, { ...resend("re_pretend"), FACEBOOK_GRAPH_URL: `http://127.0.0.1:${PORT + 3}`, GOOGLE_MAPS_EMBED_KEY: "test-key" }),
    simulator(PORT + 1, { SIGNUP_WITH_DRAFT_POLICY: "", TEST_PAGES: "", GOOGLE_MAPS_EMBED_KEY: "", ...resend("re_inactive") }),
  ],
};
export default config;
