// OpenNext copies everything in .env.local into the code that goes to Cloudflare: test settings and secret keys.
// This empties that copy. On Cloudflare the settings come from Cloudflare, in the local copy from `npm run cf:preview`.
import { writeFileSync } from "node:fs";

const modes = ["production", "development", "test"];
writeFileSync(".open-next/cloudflare/next-env.mjs", modes.map((mode) => `export const ${mode} = {};\n`).join(""));
