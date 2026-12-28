# Tabby

A personal receipt and expense tracker for seeing where your money goes.

**Live demo:** https://tabby-seven-zeta.vercel.app

## Overview

Tabby is a responsive single-user expense tracker with a monthly overview, editable expenses, in-browser receipt scanning and optional budgeting insights. It defaults to South African rand (ZAR) and also supports USD, EUR and GBP.

## Features

- Monthly overview: spending total, expense count, category totals, top category and recent activity.
- Add, edit and delete expenses (merchant, amount, date, category, note); filter by month and category.
- Categories: Food & drink, Groceries, Transport, Shopping, Bills, Health, Entertainment, Other.
- Balance snapshots tracked against later expenses.
- Receipt scanning with English OCR in the browser (JPG, PNG, WebP up to 10 MB, or camera), with optional private receipt image storage.
- CSV export of a selected month.
- Tabby AI: opt-in budgeting suggestions from aggregate spending (via OpenRouter), with rule-based insights as a fallback and per-user rate limits.
- Optional Sentry error reporting.

There are no bank connections, shared accounts, recurring transactions or currency conversion.

## Tech stack

- Next.js 16, React 19, TypeScript, Tailwind CSS 4
- Convex (database, functions, rate limiter, agent component)
- Clerk (authentication)
- Tesseract.js (OCR), Vercel AI SDK with OpenRouter
- Sentry, Vitest

## Getting started

Requires Node.js 22.13+ (or 24+) and npm.

```sh
npm install
npm run dev
```

`npm install` also runs `prepare:ocr`, which copies OCR assets into `public/ocr/` (git-ignored).

Set up a Clerk application with a Convex JWT template and a Convex deployment (`npx convex dev`).

Environment variables (names only):

- Next.js (`.env.local`): `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CONVEX_URL`
- Convex deployment: `CLERK_JWT_ISSUER_DOMAIN`, and optionally `OPENROUTER_API_KEY` for Tabby AI
- Optional Sentry: `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`

Note: the `dev` script binds Next.js to `192.168.56.1`. To use localhost, run `npx convex dev` and `npx next dev -H localhost` in separate terminals.

Other commands:

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm start
```

## Project structure

- `app/`: App Router layout and pages
- `components/`: scanner, AI assistant, CSV export, Convex provider
- `convex/`: schema, finance functions, AI actions, auth config
- `lib/`: finance and receipt parsing, assistant helpers, telemetry
- `scripts/`: OCR asset preparation
- `tests/`: Vitest tests

## Deployment

Deployed on Vercel. Configure the environment variables above on the host and deploy the Convex backend separately.
