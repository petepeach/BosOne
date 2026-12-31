// Only for the temporary courts page: lets a tester see the loading and error states.
// Remove together with components/demo-links.tsx when the real courts page is built.
const SLOW_MS = 3000;
export const FAIL_MS = 8000;

export type DemoParams = { demo?: string | string[]; failUntil?: string | string[] };

export async function runDemo({ demo, failUntil }: DemoParams) {
  if (demo === "slow") await new Promise((resolve) => setTimeout(resolve, SLOW_MS));
  if (typeof failUntil === "string" && Date.now() < Number(failUntil)) {
    throw new Error("Demo: loading failed on purpose");
  }
}
