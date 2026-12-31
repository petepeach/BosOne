# BosOne

Web app in Thai for finding badminton courts and joining group sessions in Bangkok, on phone and computer. Built with Next.js and TypeScript.

So far it has the shared base: menu, loading and error states, and the "page not found" page. The home and courts pages are temporary.

## Run it

You need Node.js 22 or later.

```bash
npm install
npm run build
npm start
```

Open http://localhost:3000. While changing code, use `npm run dev` instead of the last two commands.

## Test it

```bash
npm run lint
npm run typecheck
npm test
npx playwright install chromium webkit firefox   # first time only
npm run test:e2e
```

`npm run test:e2e` builds the app and tests it in Chromium, WebKit (Safari's engine) and Firefox, at phone and computer sizes. It prints "Demo: loading failed on purpose" many times. That is expected.

## Where things are

- `app/` pages, plus `loading.tsx`, `error.tsx` and `not-found.tsx`, which every page uses
- `components/site-shell.tsx` the menu around every page
- `lib/menu.ts` the menu buttons. Set `ready: true` when a page is finished to show its button
- `lib/thai-date.ts` dates with the Buddhist year and Thai time. Use it for every date and time
- `lib/demo.ts` and `components/demo-links.tsx` temporary, for trying slow and failed loading
