// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";

it("the settings of this computer never go into the Worker", () => {
  const folder = mkdtempSync(join(tmpdir(), "bos-"));
  const file = join(folder, ".open-next/cloudflare/next-env.mjs");
  try {
    mkdirSync(join(folder, ".open-next/cloudflare"), { recursive: true });
    writeFileSync(file, 'export const production = {"SUPABASE_SECRET_KEY":"secret","TEST_PAGES":"yes"};\n');
    execFileSync(process.execPath, [resolve("scripts/cloudflare-no-env.mjs")], { cwd: folder });
    // OpenNext reads these three names.
    expect(readFileSync(file, "utf8")).toBe("export const production = {};\nexport const development = {};\nexport const test = {};\n");
  } finally {
    rmSync(folder, { recursive: true });
  }
  expect(JSON.parse(readFileSync("package.json", "utf8")).scripts["cf:build"]).toContain("node scripts/cloudflare-no-env.mjs");
});

it("the public Cloudflare file holds no settings, and keeps those typed in at Cloudflare", () => {
  const text = readFileSync("wrangler.jsonc", "utf8");
  const config = JSON.parse(text.replace(/^\s*\/\/.*$/gm, ""));
  expect(config).toMatchObject({ name: "bos-sit", keep_vars: true, placement: { region: "aws:ap-southeast-1" } });
  expect(config).not.toHaveProperty("vars");
  // The log stays on after a deploy, but not for every visit, and never holds the secret part of a link.
  expect(config.observability).toEqual({
    enabled: true,
    redact_query_string: true,
    logs: { enabled: true, invocation_logs: false },
  });
});
