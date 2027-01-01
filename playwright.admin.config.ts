import base from "./playwright.config";

// These tests add courts that everyone sees for a moment, so they cannot run beside the tests that count the courts.
const config = { ...base, testIgnore: undefined, testMatch: "admin.spec.ts" };
export default config;
