// Writes .env.local for the local database that supabase/config.jsonc describes.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const config = readFileSync("supabase/config.jsonc", "utf8");
const smtpPort = config.match(/"smtp_port":\s*(\d+)/)[1];
const status = JSON.parse(execFileSync("supabase", ["status", "--output", "json"], { encoding: "utf8" }));
// This one comes from a person, not from the local database, so it stays.
const old = existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "";
const mapKey = old.match(/^GOOGLE_MAPS_EMBED_KEY=(.*)$/m)?.[1] ?? "";

writeFileSync(
  ".env.local",
  `SUPABASE_URL=${status.API_URL}
SUPABASE_PUBLISHABLE_KEY=${status.PUBLISHABLE_KEY}
SUPABASE_SECRET_KEY=${status.SECRET_KEY}
SITE_URL=http://localhost:${process.env.PORT ?? 3000}
SMTP_URL=smtp://127.0.0.1:${smtpPort}
MAIL_FROM="BOS <no-reply@example.com>"
SIGNUP_WITH_DRAFT_POLICY=yes
LOGIN_WITH=line,google,facebook
# Only on this computer: asks the pretend Facebook of "npm run db:login" who someone is.
FACEBOOK_GRAPH_URL=http://127.0.0.1:${Number(process.env.PORT ?? 3177) + 3}
FACEBOOK_APP_ID=Facebook
FACEBOOK_APP_SECRET=pretend
# Only for tests: opens /demo-form.
TEST_PAGES=yes
# Only for tests: the page that shows every email sent on this computer.
MAILBOX_URL=${status.MAILPIT_URL}
# Empty: the map opens in a new tab. See .env.example.
GOOGLE_MAPS_EMBED_KEY=${mapKey}
`,
);
console.log(`.env.local now points to ${status.API_URL}. Mailbox: ${status.MAILPIT_URL}`);
