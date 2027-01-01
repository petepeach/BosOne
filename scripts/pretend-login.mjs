// A pretend LINE, Google and Facebook for development and tests, next to the local database. Nothing here is used by a hosted site.
// Each person is made up on its page, and nothing is remembered: the "code" it sends back is the person.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createServer as createPlainServer } from "node:http";
import { createServer } from "node:https";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const PORT = Number(process.env.PORT ?? 3177) + 2;
// Our own server asks Facebook who someone is, and only here it does so without https: it would not trust our certificate.
const GRAPH = new URL(process.env.FACEBOOK_GRAPH_URL ?? `http://127.0.0.1:${PORT + 1}`);
const KEY = "supabase/.temp/pretend-login-key.pem";
const CERTIFICATE = "supabase/.temp/pretend-login.pem";
const run = (command, args, input) => execFileSync(command, args, { encoding: "utf8", input, stdio: ["pipe", "pipe", "inherit"] });

// Supabase only talks to providers over https, so make a certificate for this computer and let its login service trust it.
if (!existsSync(CERTIFICATE)) {
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "365", "-keyout", KEY, "-out", CERTIFICATE,
    "-subj", "/CN=BOS pretend login", "-addext", "subjectAltName=DNS:localhost,DNS:host.docker.internal"], { stdio: "ignore" });
}
const api = new URL(process.env.SUPABASE_URL);
if (!["127.0.0.1", "localhost"].includes(api.hostname)) throw new Error("Only for the database on this computer");
const project = run("docker", ["ps", "--filter", `publish=${api.port}`, "--format", "{{.Names}}"]).trim().replace("supabase_kong_", "");
const auth = `supabase_auth_${project}`;
const trusted = "/etc/ssl/certs/pretend-login.pem";
let known = "";
try {
  known = execFileSync("docker", ["exec", auth, "cat", trusted], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
} catch {}
if (known !== readFileSync(CERTIFICATE, "utf8")) {
  run("docker", ["cp", CERTIFICATE, `${auth}:${trusted}`]);
  run("docker", ["restart", auth]);
  for (let tries = 0; !(await fetch(`${api.origin}/auth/v1/health`).then((r) => r.ok, () => false)); tries++) {
    if (tries > 60) throw new Error("The login service did not start again");
    await new Promise((done) => setTimeout(done, 500));
  }
}
// The same providers as on a hosted project: no email is asked for, and none is needed. Supabase asks our site about people from Facebook.
run("docker", ["exec", "-i", `supabase_db_${project}`, "psql", "-q", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres"], `
  insert into auth.custom_oauth_providers
    (provider_type, identifier, name, client_id, client_secret, scopes, pkce_enabled, email_optional, authorization_url, token_url, userinfo_url)
  select 'oauth2', 'custom:' || lower(name), name, name, 'pretend', scopes, pkce, true,
    'https://localhost:${PORT}/', 'https://host.docker.internal:${PORT}/token', 'https://host.docker.internal:${PORT}' || person
  from (values
    ('LINE', '{openid,profile}'::text[], true, '/person'),
    ('Google', '{openid,profile}', true, '/person'),
    ('Facebook', '{public_profile}', false, '/login/facebook/person')
  ) provider (name, scopes, pkce, person)
  on conflict (identifier) do update set scopes = excluded.scopes, pkce_enabled = excluded.pkce_enabled,
    authorization_url = excluded.authorization_url, token_url = excluded.token_url, userinfo_url = excluded.userinfo_url;
`);

const person = (request) => JSON.parse(Buffer.from(request.headers.authorization.slice(7), "base64url").toString());
const escape = (text) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const page = (query) => `<!doctype html><html lang="th"><meta name="viewport" content="width=device-width"><title>Pretend ${escape(query.get("client_id") ?? "")}</title>
<body style="font:17px/1.6 system-ui;max-width:420px;margin:40px auto;padding:0 20px"><h1>Pretend ${escape(query.get("client_id") ?? "")}</h1>
<form action="/answer" style="display:grid;gap:14px">
<input type="hidden" name="to" value="${escape(query.get("redirect_uri") ?? "")}"><input type="hidden" name="state" value="${escape(query.get("state") ?? "")}">
<input type="hidden" name="app" value="${escape(query.get("client_id") ?? "")}">
<label>Account <input name="sub" value="person-1" required></label>
<label>Name <input name="name" value="Mind Demo"></label>
<label>Email, if it sends one anyway <input name="email"></label>
<button name="do" value="yes">Allow</button><button name="do" value="no">Cancel</button><button name="do" value="broken">Break down</button>
</form>`;

createServer({ key: readFileSync(KEY), cert: readFileSync(CERTIFICATE) }, async (request, response) => {
  const { pathname, searchParams: query } = new URL(request.url, "https://localhost");
  const json = (status, body) => response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
  if (pathname === "/token") {
    let body = "";
    for await (const part of request) body += part;
    const code = new URLSearchParams(body).get("code");
    return code === "broken" ? json(500, { error: "server_error" }) : json(200, { access_token: code, token_type: "bearer", expires_in: 60 });
  }
  if (pathname === "/person") return json(200, person(request));
  if (pathname === "/login/facebook/person") {
    // Plays the https address of our site: passes the question of Supabase on to the app.
    const { authorization } = request.headers;
    const answer = await fetch(new URL(pathname, process.env.SITE_URL), { headers: { authorization } }).catch(() => null);
    return response.writeHead(answer?.status ?? 502, { "content-type": "application/json" }).end(await answer?.text());
  }
  if (pathname === "/answer") {
    const back = new URL(query.get("to"));
    back.searchParams.set("state", query.get("state"));
    // Facebook calls the account "id", and adds "#_=_" to the address it sends people back to.
    const facebook = query.get("app") === "Facebook";
    if (facebook) back.hash = "_=_";
    const who = { [facebook ? "id" : "sub"]: query.get("sub"), name: query.get("name") || undefined };
    if (query.get("email")) Object.assign(who, { email: query.get("email"), email_verified: true });
    if (query.get("do") === "no") back.searchParams.set("error", "access_denied");
    else back.searchParams.set("code", query.get("do") === "broken" ? "broken" : Buffer.from(JSON.stringify(who)).toString("base64url"));
    return response.writeHead(302, { location: back.href }).end();
  }
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(page(query));
}).listen(PORT, () => console.log(`Pretend LINE, Google and Facebook: https://localhost:${PORT}`));

// The part of Facebook that our server asks: only the fields in the question, and the id.
createPlainServer((request, response) => {
  const { pathname, searchParams: query } = new URL(request.url, GRAPH);
  let who;
  try {
    who = pathname === "/me" && person(request);
  } catch {}
  if (!who) return response.writeHead(401, { "content-type": "application/json" }).end('{"error":{"code":190}}');
  const { id, ...rest } = who;
  const fields = (query.get("fields") ?? "name").split(",");
  const answer = { ...Object.fromEntries(Object.entries(rest).filter(([field]) => fields.includes(field))), id };
  // "no-id" is a person to test an answer without an account.
  response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(id === "no-id" ? { name: rest.name } : answer));
}).listen(Number(GRAPH.port), "127.0.0.1");
