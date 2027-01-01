# BosOne

Web app in Thai for finding badminton courts and joining group sessions in Bangkok, on phone and computer. Built with Next.js, TypeScript and Supabase (the database).

So far it has:

- the home page, the court list with a choice of 50 districts or the courts nearest to you, and the page of each court with call and map buttons
- sign up with a username, confirming the email, and a sample privacy policy
- log in and out with a username, on several devices at once, and an account page to change your name or delete your account
- a forgotten password replaced through a link in an email
- pages for Admin to add, change, hide and show courts, at `/admin/courts`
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

Browsers give a position only on `localhost` or an `https` address. To try "near me" on a phone, use a preview with `https`.

## Test it

```bash
npm run lint
npm run typecheck
npm test
npm run test:db                                  # rules and permissions inside the database
npx playwright install chromium webkit firefox   # first time only
npm run test:e2e
npm run test:e2e:admin                           # not at the same time as the one above
```

The last three need the local database and `.env.local`. The browser tests also need the made-up courts, so run `npm run db:reset` first if you changed them or if the database is older than the newest file in `supabase/migrations/`.

`npm run test:e2e` builds the app and tests it in Chromium, WebKit (Safari's engine) and Firefox, at phone and computer sizes. It uses port 3177 (or set `PORT`) and the next one, where sign up is closed, email does not work, and there are no test pages and no key for the map. The map uses a made-up key, and the tests never call Google. Tests of slow, failed and empty court lists start their own copies of the app with a pretend database, on ports that are free. The app prints "Reading courts failed" during those tests. That is expected.

`npm run test:e2e:admin` tests the Admin pages. It adds courts that everyone sees for a moment, so it would disturb the tests that count the courts. Afterwards its courts stay in the database, hidden.

## Make someone Admin

There is no page for this. The person signs up first. Then run this in the database, with their username:

```sql
update public.profiles set is_admin = true
where id = (select user_id from public.usernames where username = 'their_username');
```

On your computer: `docker exec -it supabase_db_bosone psql -U postgres`. Use `false` to take it back. It works at once, without logging in again.

## Pages and forms that need login

- A page calls `await requireMember("/its-address")`. Guests go to login and come back. Add the page to `proxy.ts` as well, so that guests are sent on before the page starts loading.
- A server action calls `getMember()` itself, because login can end while a page is open. It answers `{ next: loginPath("/its-address"), keep: true }` to guests.
- A form gives `useAccountForm` a name as the third argument, so that what was typed is back after login. `app/(pages)/demo-form` shows all three. It keeps simple text fields and lists, never passwords.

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
| `GOOGLE_MAPS_EMBED_KEY` | Key of the Google Maps Embed API, for the map in a window on a court's page. Without it the map opens in a new tab. Visitors can see this key, so limit it in Google Cloud to this one API and to the address of the site. Never put it in this repository |

A hosted Supabase project must also have public sign ups switched off, as in `supabase/config.jsonc`, so that accounts are only created through our form.

## Where things are

- `app/` the home page, plus `error.tsx` and `not-found.tsx`, which every page uses
- `app/(pages)/` every page with the side or bottom menu. They share `loading.tsx`. The folder name is not part of the address
- `supabase/migrations/` the database tables and who may use them, and `supabase/tests/` their tests. Add a new file for each change
- `supabase/seed.sql` made-up courts
- `lib/court-data.ts` reads the courts. `lib/courts.ts` has the rules, such as which courts the home page recommends
- `lib/near.ts` distances and asking the browser for the position. The position stays in the browser: never send it to the server or save it
- `components/home/scene.ts` the drawing at the top of the home page
- `components/site-shell.tsx` the menu around every page
- `app/(pages)/courts/[id]/` the page of one court. The map opens in a window when `GOOGLE_MAPS_EMBED_KEY` is set
- `lib/menu.ts` the menu buttons. Set `ready: true` when a page is finished to show its button
- `lib/thai-date.ts` dates with the Buddhist year and Thai time. Use it for every date and time
- `signup`, `verify`, `login`, `forgot`, `account` and `privacy` in `app/(pages)/` the account pages, and `app/account-actions.ts` what their forms call
- `lib/signup-rules.ts` the rules for each field
- `lib/signup-limits.ts` when an unconfirmed account is removed, and how many emails an address gets in a day
- `lib/court-form.ts` the rules for what Admin types about a court, and the one form in which phone numbers and opening hours are kept. The database checks them again
- `lib/return-to.ts` the page to open after login, and the sentence that says why login is needed
- `lib/server/reset.ts` the links for a new password. It answers the same for every email address
- `lib/server/` code that uses the secret key: accounts, links and emails
- `lib/server/member.ts` who is logged in, and for how long
- `lib/server/own-site.ts` refuses orders that another site sends. Every route handler that changes something must ask it
- `supabase/migrations/20270101030000_delete_account.sql` deletes an account with everything that names its owner. A new table with personal data must be emptied too: point it to `profiles` with `on delete cascade`, or change `delete_account`
