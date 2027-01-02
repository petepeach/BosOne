import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { scene } from "@/components/home/scene";

test.each([
  ["tall-phone", true],
  ["tall-tablet", true],
  ["wide-low", false],
  ["wide", false],
])("the pencil picture %s is made from the drawing as it is now", (name, tall) => {
  const file = readFileSync(`components/home/lines/${name}.svg`, "utf8");
  const now = createHash("sha1").update(scene(tall)).digest("hex");
  expect(file.match(/data-scene="(\w+)"/)?.[1], "run: node scripts/draw-pencil.mjs").toBe(now);
});
