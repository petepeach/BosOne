# BosOne

Web app in Thai for finding badminton courts and joining group sessions in Bangkok, on phone and computer. Built with Next.js, TypeScript and Supabase (the database).

So far it has:

- the home page, and the court list with a choice of 50 districts
- sign up with a username, confirming the email, and a sample privacy policy
- log in and out with a username, on several devices at once, and an account page
- creating a group session with one or more time periods, at `/groups/new`
- the list of open groups at `/groups`, the page of one group, and the nearest groups on the home page
- "my groups" at `/my-groups`: what you joined and what you organize, and for the organizer the people in each period at `/groups/<id>/manage`, where they add people by name, take them out and add them back
- changing a group at `/groups/<id>/edit`, also its periods, and cancelling it from its manage page before the first period starts
- joining and leaving a group, for each period on its own
- the shared base: menu, loading and error states, and the "page not found" page

## Run it

You need Node.js 22 or later, Docker, and the [Supabase CLI](https://supabase.com/docs/guides/local-development) 3 or later. The database and login system run on your computer, with made-up courts. Nothing connects to a hosted project.

```bash
npm ci
npm run db:start   # the first time downloads a few images and needs about 3 GB of disk
npm run db:env     # writes .env.local with the local addresses and test keys
npm run build
npm start
```

Open http://localhost:3000. Emails never leave your computer: read them at the mailbox address that `npm run db:env` prints. While changing code, use `npm run dev` instead of the last two commands. Stop the database with `npm run db:stop`.

To use another port, set it both times: `PORT=3180 npm run db:env`, then `PORT=3180 npm start`. The links in emails use the port from `db:env`.

`npm run db:reset` empties the database and builds it again from `supabase/`.

## Test it

```bash
npm run lint
npm run typecheck
npm test
npm run test:db                                  # rules and permissions inside the database
npx playwright install chromium webkit firefox   # first time only
npm run test:e2e
```

The last two need the local database and `.env.local`. The browser tests also need the made-up courts, so run `npm run db:reset` first if you changed them or if the database is older than the newest file in `supabase/migrations/`.

`npm run test:e2e` builds the app and tests it in Chromium, WebKit (Safari's engine) and Firefox, at phone and computer sizes. It uses port 3177 (or set `PORT`) and the next one, where sign up is closed, email does not work and there are no test pages. Tests of slow, failed and empty lists of courts and groups start their own copies of the app with a pretend database, from 100 ports higher. The app prints "Reading courts failed" during those tests. That is expected.

## Pages and forms that need login

- A page calls `await requireMember("/its-address")`. Guests go to login and come back. Add the page to `proxy.ts` as well, so that guests are sent on before the page starts loading.
- A server action calls `getMember()` itself, because login can end while a page is open. It answers `{ next: loginPath("/its-address"), keep: true }` to guests.
- A form gives `useAccountForm` a name and the id of the member as the third argument, so that what was typed is back after login, for that member only. `app/(pages)/demo-form` shows all three. It keeps simple text fields and lists, never passwords.

## Settings

`npm run db:env` writes all of these for your computer. A hosted site needs its own.

| Name | What it is |
| --- | --- |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Address and public key of the database |
| `SUPABASE_SECRET_KEY` | Full access to the database. Server only, never in a browser or in this repository |
| `SITE_URL` | Address of the site, used for the links in emails |
| `SMTP_URL`, `MAIL_FROM` | Mail server and sender |
| `SIGNUP_WITH_DRAFT_POLICY` | `yes` opens sign up while the privacy policy is still a sample. Leave it out on the real site |
| `TEST_PAGES` | `yes` opens `/demo-form`, a temporary form for testing what happens when login ends. Leave it out on the real site |

A hosted Supabase project must also have public sign ups switched off, as in `supabase/config.jsonc`, so that accounts are only created through our form.

## Where things are

- `app/` the home page, plus `error.tsx` and `not-found.tsx`, which every page uses
- `app/(pages)/` every page with the side or bottom menu. They share `loading.tsx`. The folder name is not part of the address
- `supabase/migrations/` the database tables and who may use them, and `supabase/tests/` their tests. Add a new file for each change
- `supabase/seed.sql` made-up courts
- `lib/court-data.ts` reads the courts. `lib/courts.ts` has the rules, such as which courts the home page recommends
- `components/home/scene.ts` the drawing at the top of the home page
- `components/site-shell.tsx` the menu around every page
- `lib/menu.ts` the menu buttons. Set `ready: true` when a page is finished to show its button
- `lib/thai-date.ts` dates with the Buddhist year and Thai time. Use it for every date and time
- `signup`, `verify`, `login`, `account` and `privacy` in `app/(pages)/` the account pages, and `app/account-actions.ts` what their forms call
- `lib/signup-rules.ts` the rules for each field
- `lib/signup-limits.ts` when an unconfirmed account is removed, and how many emails an address gets in a day
- `lib/return-to.ts` the page to open after login, and the sentence that says why login is needed
- `lib/opening-hours.ts` reads when a court opens and closes from its text. The group form and the server both use it
- `lib/group-rules.ts` the rules for a group and its periods. The database checks them again
- `lib/group-view.ts` what a page shows of a group: places left, and whether a period is open, full, started, past or cancelled
- `lib/join-rules.ts` what a person can do with the periods of a group, and the words for it. The database function `join_group` decides who gets the last place. Anything that changes the people, places or times of a group must lock its row in `groups` first, like `join_group` does
- `lib/manage-rules.ts` what the organizer can do with the people of a group, and the words for it. Ask `mayManage` before any change. People who were taken out are in the table `group_removed`, not in `group_people`
- `lib/edit-rules.ts` what the organizer can still change of a group, and the words for it. The database functions `edit_group` and `cancel_group` decide. A period that others joined is never deleted: it gets `cancelled_at`, so they can see what happened. `edited_at` is when the group last changed, and a form that saw an older one is refused
- `lib/server/group-views.ts` reads groups for a page. `accessTo` is the one place that decides who sees a group, its names and its contact
- `lib/server/` code that uses the secret key: accounts, login, groups, links and emails
- `lib/server/member.ts` who is logged in, and for how long
