# BosOne

Web app in Thai for finding badminton courts and joining group sessions in Bangkok, on phone and computer. Built with Next.js, TypeScript and Supabase (the database).

So far it has:

- the home page, the court list with a choice of 50 districts or the courts nearest to you, and the page of each court with call and map buttons
- sign up with a username, confirming the email, and a sample privacy policy
- log in and out with a username, on several devices at once, and an account page to change your name or delete your account
- after 10 wrong passwords for one username, a wait of 15 minutes
- deleting an account cancels what has not started of the groups you organize, takes you out of what has not started of others, and says so first. Periods that had started show "a deleted user" in your place
- log in with LINE, Google or Facebook, and choose a name the first time
- a forgotten password replaced through a link in an email
- pages for Admin to add, change, hide and show courts, at `/admin/courts`
- creating a group session with one or more time periods, at `/groups/new`
- the list of open groups at `/groups`, the page of one group, and the nearest groups on the home page
- "my groups" at `/my-groups`: what you joined and what you organize, and for the organizer the people in each period at `/groups/<id>/manage`, where they add people by name, take them out and add them back
- changing a group at `/groups/<id>/edit`, also its periods, and cancelling it from its manage page before the first period starts
- joining and leaving a group, for each period on its own
- Admin sees the people and the contact of every group, and manages it like its organizer
- Admin hides a group, such as one with a bad name, and shows it again. Only people in the group and Admin still see it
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

To try LINE, Google and Facebook, also run `npm run db:login` in a second window. It plays all of them on your computer: you make up a person, and can cancel or let it break down. Your browser warns once about its home-made certificate. Run it again after `npm run db:start`. It needs `openssl`.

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

`npm run test:e2e` builds the app and tests it in Chromium, WebKit (Safari's engine) and Firefox, at phone and computer sizes. It uses port 3177 (or set `PORT`) and the next three: one where sign up is closed, email does not work, and there are no test pages and no key for the map, and two for the pretend LINE, Google and Facebook. If `.env.local` is older than this, run `npm run db:env` again. The map uses a made-up key, and the tests never call Google. Tests of slow, failed and empty lists of courts and groups start their own copies of the app with a pretend database, on ports that are free. The app prints "Reading courts failed" during those tests. That is expected.

`npm run test:e2e:admin` tests the Admin pages. It adds courts that everyone sees for a moment, so it would disturb the tests that count the courts. Afterwards its courts stay in the database, hidden.

## Cloudflare

The hosted site runs on Cloudflare Workers. [OpenNext](https://opennext.js.org/cloudflare) turns the normal build into a Worker, and `wrangler.jsonc` describes it. The Worker is called `bos-sit`, and runs near Singapore to be close to the database. `npm run dev`, `build` and `start` do not use any of this.

### Try it on your computer

This runs the site in Cloudflare's simulator. It needs no Cloudflare account, and nothing goes online.

```bash
npm run db:start
npm run db:env
npm run cf:build     # again after every change to the code
npm run cf:preview
```

Open http://localhost:3000 and stop it with Ctrl+C. It reads `.env.local`. For another port, set it as in "Run it": `PORT=3180 npm run db:env`, then `PORT=3180 npm run cf:preview`. Settings typed in front of the command do not reach the simulator, only those in `.env.local` do.

`npm run test:e2e:cf` runs most browser tests in the simulator, in Chromium and WebKit at phone size, with a pretend Resend. Run `npm run cf:build` first. The tests with a slow or broken database, and the Admin pages, only run on the normal build.

### Put it online

Only the owner does this. In Cloudflare, connect this repository to the Worker `bos-sit`, with:

| Field | Value |
| --- | --- |
| Production branch | `main` |
| Build command | `npm run cf:build` |
| Deploy command | `npx opennextjs-cloudflare deploy` |

Type the settings into the Worker itself ("Variables and Secrets"), not into the build. They stay there when a new version goes online. [Settings](#settings) says what each one is.

| Kind | Names |
| --- | --- |
| Secret | `SUPABASE_SECRET_KEY`, `SMTP_URL`, `FACEBOOK_APP_SECRET` |
| Not secret | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SITE_URL`, `MAIL_FROM`, `LOGIN_WITH`, `FACEBOOK_APP_ID`, `GOOGLE_MAPS_EMBED_KEY` |
| Not secret, only while the privacy policy is a sample | `SIGNUP_WITH_DRAFT_POLICY` |
| **Never set** | `TEST_PAGES`, `FACEBOOK_GRAPH_URL`, `RESEND_API_URL`, `MAILBOX_URL`, `NEXTJS_ENV` |

- Emails go through [Resend](https://resend.com). `SMTP_URL` is `smtp://resend:<API key>@smtp.resend.com:587?requireTLS=true`. The site takes the key out of it and sends over https, because sending to a mail server failed on Cloudflare. Another mail server than `smtp.resend.com` is used directly, and may not work there.
- `MAIL_FROM` looks like `BOS <no-reply@your-domain>`, without quotation marks around it.
- When an email cannot be sent, the log of the Worker says why, after "Sending an email failed", "Sending a reset link failed" or "Asking for a new password failed". `wrangler.jsonc` keeps the log on for errors, and off for page visits.
- `npm run cf:build` leaves the settings of `.env.local` out of the Worker. `opennextjs-cloudflare build` alone would put them in, with the secret key. Always use the npm command.
- OpenNext calls its support for `proxy.ts` experimental. After an update of Next.js or OpenNext, run `npm run test:e2e:cf` before merging.
- The free plan allows 10 ms of computing for each page. Cloudflare shows the real numbers under the Worker's metrics.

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
- A form gives `useAccountForm` a name and the id of the member as the third argument, so that what was typed is back after login, for that member only. `app/(pages)/demo-form` shows all three. It keeps simple text fields and lists, never passwords.

## Calling a server action

A page can stay open while the site is updated. Its server actions are then unknown to the server, and the person must load the page again. So everything that calls a server action uses `components/failed-note.tsx`:

- `whyFailed(error, "...")` in the `catch` gives the message, and `<FailedNote>` shows it, with a button to load the page again when that helps. `useAccountForm` does the first part itself. Never send again by itself: that could save things twice.
- What was typed must still be there afterwards. `useAccountForm` does this when it gets a name as its third argument, on pages for guests without the id of a member. Other screens call `useKeepOnReload`. Never keep a password.
- Add the form or button to `e2e/site-updated.spec.ts`. The Admin pages are in `e2e/admin.spec.ts`.

## Settings

`npm run db:env` writes all of these for your computer. A hosted site needs its own.

| Name | What it is |
| --- | --- |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Address and public key of the database |
| `SUPABASE_SECRET_KEY` | Full access to the database. Server only, never in a browser or in this repository |
| `SITE_URL` | Address of the site, used for the links in emails |
| `SMTP_URL`, `MAIL_FROM` | Mail server and sender. With the server `smtp.resend.com` emails go through the https address of Resend instead |
| `RESEND_API_URL` | Only for tests: where the pretend Resend answers. Leave it out on a hosted site |
| `SIGNUP_WITH_DRAFT_POLICY` | `yes` opens sign up while the privacy policy is still a sample. Leave it out on the real site |
| `LOGIN_WITH` | The other ways to log in that are ready: `line`, `google` and `facebook`, with commas between them. Only these get a button. Their buttons also wait until sign up is open |
| `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET` | The app at Meta, needed when `LOGIN_WITH` names `facebook`. With these our server refuses a key that Facebook gave to another app. Server only, never in a browser or in this repository |
| `FACEBOOK_GRAPH_URL` | Only on your computer: where the pretend Facebook answers. Leave it out on a hosted site |
| `TEST_PAGES` | `yes` opens `/demo-form`, a temporary form for testing what happens when login ends. Leave it out on the real site |
| `GOOGLE_MAPS_EMBED_KEY` | Key of the Google Maps Embed API, for the map in a window on a court's page. Without it the map opens in a new tab. Visitors can see this key, so limit it in Google Cloud to this one API and to the address of the site. Never put it in this repository |

### LINE, Google and Facebook on a hosted site

Set this up in the Supabase project, after its migrations have run:

1. Add custom providers named exactly `custom:line` and `custom:google`, with the scopes `openid profile` and "allow users without an email". **Never ask for `email`, and do not use the built-in Google provider:** Supabase joins accounts that have the same email, and here each way to log in is its own account. The database refuses a login that brings an email.
2. Set the site URL to `<SITE_URL>/login/back`, and allow the same address as a redirect URL.
3. Switch public sign ups on. LINE, Google and Facebook need it. The database refuses every account that is not made through our form or one of them, so do this only after the migrations.

Facebook needs other values than LINE and Google. Its provider is an OAuth2 one (manual configuration), named exactly `custom:facebook`:

| Field | Value |
| --- | --- |
| Authorization URL | `https://www.facebook.com/v27.0/dialog/oauth` |
| Token URL | `https://graph.facebook.com/v27.0/oauth/access_token` |
| UserInfo URL | `<SITE_URL>/login/facebook/person`. Supabase cannot read the answer of Facebook itself, so our site translates it. Supabase must be able to open this address, so it cannot be behind a password |
| Scopes | `public_profile` only, never `email` |
| Allow users without an email | on |
| PKCE | off. Meta describes it only for its OpenID login, which Supabase cannot use |

In the Facebook app, add the callback URL that Supabase shows as a valid OAuth redirect URI, and leave "Require App Secret" off. Give the site the same app ID and secret as Supabase, see Settings. Put `facebook` in `LOGIN_WITH` only when Meta allows everyone to log in, not just the people with a role in the app. Before that, add Facebook's own logo to the button in `app/(pages)/login/page.tsx`: download it from Meta, because its rules do not allow drawing it again.

## Where things are

- `app/` has `error.tsx` and `not-found.tsx`, which every page uses
- `app/(home)/` the home page and its menu on top, which says "log in" to guests
- `app/(pages)/` every page with the side or bottom menu. They share `loading.tsx`. The folder name is not part of the address
- `supabase/migrations/` the database tables and who may use them, and `supabase/tests/` their tests. Add a new file for each change
- `supabase/seed.sql` made-up courts
- `lib/court-data.ts` reads the courts. `lib/courts.ts` has the rules, such as which courts the home page recommends
- `lib/near.ts` distances and asking the browser for the position. The position stays in the browser: never send it to the server or save it
- `wrangler.jsonc`, `open-next.config.ts`, `public/_headers` and `scripts/cloudflare-no-env.mjs` are only for Cloudflare
- `components/home/scene.ts` the drawing at the top of the home page. Its pencil version is in `components/home/lines/`: run `node scripts/draw-pencil.mjs` after a change in the drawing
- `components/site-shell.tsx` the menu around every page
- `components/use-early-press.ts` for a button that must also work when it is pressed before the page is ready
- `app/(pages)/courts/[id]/` the page of one court. The map opens in a window when `GOOGLE_MAPS_EMBED_KEY` is set. Without a position the button is off
- `components/courts/map-credit.tsx` names the open map data that the positions come from. Keep it while that data is used
- `components/show-more.tsx` shows a long list ten at a time, with a button for ten more. Use it for other lists too: `useShown` says how many to show, `showFirst` starts again when the list is sorted or chosen anew. The number is kept in the history of the browser, so Back shows as many as before
- `lib/menu.ts` the menu buttons. Set `ready: true` when a page is finished to show its button
- `lib/thai-date.ts` dates with the Buddhist year and Thai time. Use it for every date and time
- `signup`, `verify`, `login`, `forgot`, `account` and `privacy` in `app/(pages)/` the account pages, and `app/account-actions.ts` what their forms call
- `lib/signup-rules.ts` the rules for each field
- `lib/signup-limits.ts` when an unconfirmed account is removed, and how many emails an address gets in a day
- `lib/login-limits.ts` how many wrong passwords one username gets, and how long the wait is. The database function `take_login_try` counts, before anyone looks at the password. It counts usernames that nobody has in the same way, so the answer does not tell who has an account
- `lib/delete-account.ts` what a person reads before they delete their account
- `lib/court-form.ts` the rules for what Admin types about a court, and the one form in which phone numbers and opening hours are kept. The database checks them again
- `lib/return-to.ts` the page to open after login, and the sentence that says why login is needed
- `lib/court-price.ts` the two forms of a price: one price, or a price for each time. Older text in another form still shows
- `lib/opening-hours.ts` reads from its text when a court opens and closes. The group form and the server both use it
- `lib/group-rules.ts` the rules for a group and its periods. The database checks them again
- `lib/group-view.ts` what a page shows of a group: places left, and whether a period is open, full, started, past or cancelled
- `lib/join-rules.ts` what a person can do with the periods of a group, and the words for it. The database function `join_group` decides who gets the last place. Anything that changes the people, places or times of a group must lock its row in `groups` first, like `join_group` does
- `lib/manage-rules.ts` what the organizer can do with the people of a group, and the words for it. Ask `mayManage` before any change. People who were taken out are in the table `group_removed`, not in `group_people`
- `lib/edit-rules.ts` what the organizer can still change of a group, and the words for it. The database functions `edit_group` and `cancel_group` decide. A period that others joined is never deleted: it gets `cancelled_at`, so they can see what happened. `edited_at` is when the group last changed, and a form that saw an older one is refused
- `lib/server/group-views.ts` reads groups for a page. `accessTo` is the one place that decides who sees a group, its names and its contact, and who may change it. The database checks a change again: every function that changes a group takes the person who asks and starts with `lock_managed_group`, which locks the group and refuses everyone but the organizer and Admin. Functions without that person cannot be called by the server. A hidden group does not exist for anyone outside it: `accessTo` leaves it out of every page, and `join_group` refuses them
- `lib/outside-login.ts` and `lib/server/outside.ts` log in with LINE, Google and Facebook. `scripts/pretend-login.mjs` plays them on your computer
- `lib/server/reset.ts` the links for a new password. It answers the same for every email address
- `lib/server/` code that uses the secret key: accounts, login, groups, links and emails
- `lib/server/member.ts` who is logged in, and for how long
- `lib/server/own-site.ts` refuses orders that another site sends. Every route handler that changes something must ask it
- `supabase/migrations/20270101110000_delete_account_groups.sql` deletes an account with everything that names its owner, and settles their groups, all or nothing. It locks every group of that person first, in the order of their ids: do the same in anything else that changes several groups. A new table with personal data must be emptied too: point it to `profiles` with `on delete cascade`, or change `delete_account`. A table that is forgotten makes deleting fail
- `groups.organizer_id` is null when the organizer deleted their account, and `group_people.deleted_role` marks a place of someone who did
