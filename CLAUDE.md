# BosOne

Web app in Thai for finding badminton courts and joining group sessions, on phone and computer. This repository holds the code. Requirements, designs and decisions are in the private project wiki; your ticket or your own instructions tell you how to reach it.

## Read little

- Start from the ticket. Open only the wiki pages it names, and only the sections you need. Some pages are very long.
- List a page's headings first, then print one section. Save the page to a temporary file outside this repository:

  ```bash
  grep -n '^#' page.md
  awk -v h='### S-04 ' '/^#/{p=0} index($0,h)==1{p=1} p' page.md
  ```

- Search code before opening whole files. Skip generated files, lock files and build folders.
- Screen work: read the rules of that one page and the look section, and open only that page's pictures. Build from the approved UI version named in the ticket.
- Don't read again what is already in the ticket's comments. End your own comment with what is done, what is left and which files matter, so the next run can start there.

## Rules

- **This repository is public.** No secrets, personal data, company content, wiki text or internal links in code, commits, pull requests or comments.
- Work on a new branch from the latest `main` and open a pull request. Only the owner merges and releases to production.
- Change only what the ticket asks for, with tests in the same pull request.
- If the ticket and the wiki disagree, ask the owner.

## Commands

- Install: `npm install`
- Run: `npm run dev`
- Database for development (Docker): `npm run db:start && npm run db:env`
- Check: `npm run lint && npm run typecheck && npm test && npm run test:db`
- Browser tests: `npm run test:e2e` (first time: `npx playwright install chromium webkit firefox`)

## Keep this file short

It is read on every run. Put only what every task needs here.
