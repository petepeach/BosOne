import coreWebVitals from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";

const config = [
  ...coreWebVitals,
  ...typescript,
  { ignores: [".next/**", ".open-next/**", ".wrangler/**", ".playwright/**", "test-results/**", "playwright-report/**", "next-env.d.ts"] },
];

export default config;
