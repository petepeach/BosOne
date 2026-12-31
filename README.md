# BosOne

Web app in Thai for finding badminton courts and joining group sessions in Bangkok, on phone and computer. Built with Next.js, TypeScript and Supabase (the database).

So far it has the home page, the court list with a choice of 50 districts, the courts nearest to you, and the shared base: menu, loading and error states, and the "page not found" page.

## Run it

You need Node.js 22 or later, Docker, and the Supabase CLI (`brew install supabase/tap/supabase`).

```bash
npm install
npm run db:start   # a temporary database in Docker with made-up courts. The first time takes a while and needs about 3 GB of disk
npm run db:env     # writes its address and key to .env.local, which git ignores
npm run build
npm start
```

Open http://localhost:3000. While changing code, use `npm run dev` instead of the last two commands.

The database uses ports 54321 and 54322. `npm run db:reset` empties it and builds it again from `supabase/`. `npm run db:stop` stops only this project's containers.

Browsers give a position only on `localhost` or an `https` address. To try "near me" on a phone, use a preview with `https`.

## Test it

```bash
npm run lint
npm run typecheck
npm test
npm run test:db    # who may read and change courts
npx playwright install chromium webkit firefox   # first time only
npm run test:e2e
```

`npm run test:e2e` builds the app and tests it in Chromium, WebKit (Safari's engine) and Firefox, at phone and computer sizes. It needs the database with its made-up courts, so run `npm run db:reset` first if you changed them. Tests of slow, failed and empty loading start their own copy of the app with a pretend database. The app prints "Reading courts failed" during those tests. That is expected.

## Where things are

- `app/` the home page, plus `error.tsx` and `not-found.tsx`, which every page uses
- `app/(pages)/` every page with the side or bottom menu. They share `loading.tsx`. The folder name is not part of the address
- `supabase/migrations/` the database tables and who may use them. Add a new file for each change
- `supabase/seed.sql` made-up courts
- `lib/court-data.ts` reads the courts. `lib/courts.ts` has the rules, such as which courts the home page recommends
- `lib/near.ts` distances and asking the browser for the position. The position stays in the browser: never send it to the server or save it
- `components/home/scene.ts` the drawing at the top of the home page
- `components/site-shell.tsx` the menu around every page
- `lib/menu.ts` the menu buttons. Set `ready: true` when a page is finished to show its button
- `lib/thai-date.ts` dates with the Buddhist year and Thai time. Use it for every date and time
