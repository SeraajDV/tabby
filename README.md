# Tabby

<p align="center">
  <img src="public/tabby.svg" alt="Tabby logo" width="96" />
</p>

<p align="center"><strong>Make every cent count.</strong><br />A personal receipt and expense tracker for seeing where your money goes.</p>

<p align="center"><a href="https://tabby-ai.vercel.app/"><strong>Open the live app</strong></a></p>

Tabby is a responsive web app built with Next.js, React, Clerk, and Convex. It combines a monthly spending overview, editable expenses, private receipt scanning, and optional budgeting insights. It defaults to South African rand (ZAR) and also supports USD, EUR, and GBP.

## Features

| Feature | What you can do |
| --- | --- |
| Monthly overview | See spending, expense counts, category totals, your top category, and recent activity. |
| Expense tracking | Add, edit, or delete expenses with a merchant, amount, date, category, and optional note. Filter by month and category. |
| Balance snapshots | Enter your current balance and track it against expenses added since that snapshot. |
| Receipt scanning | Choose an existing JPG, PNG, or WebP (up to 10 MB), or use your device camera when supported. English OCR runs in the browser. |
| Private receipt storage | Optionally attach a scanned image to an expense in Convex. Review suggested fields before saving. |
| CSV export | Download every expense for a selected month, independent of category filters and pagination. |
| Optional Tabby AI | Get budgeting suggestions from aggregate spending data, or use rule-based insights without AI. |

The categories are **Food & drink**, **Groceries**, **Transport**, **Shopping**, **Bills**, **Health**, **Entertainment**, and **Other**. Tabby is a single-user, single-currency tracker: there are no bank connections, shared accounts, recurring transactions, category budgets, or exchange-rate conversion.

## Getting started

### Prerequisites

- Node.js 22.13+ (22.x) or 24+ and npm 7+
- A [Clerk](https://clerk.com/) application
- A [Convex](https://www.convex.dev/) project/deployment

### 1. Install dependencies

```bash
git clone https://github.com/SeraajDV/tabby.git
cd tabby
npm install
```

Installation also runs `prepare:ocr` to copy the Tesseract worker, core, and English language data into `public/ocr/`. These generated assets are git-ignored; if they are missing, run `npm run prepare:ocr`.

### 2. Configure Clerk and Convex

1. In Clerk, create an application and a **Convex** JWT template. Copy its **issuer URL**; it is used by Convex to verify Clerk tokens. See the [Convex Clerk integration guide](https://docs.convex.dev/auth/clerk) if needed.
2. From the Clerk dashboard, copy the publishable key and secret key.
3. Create a Convex project/deployment if you do not already have one. If you need to initialize it locally, run `npx convex dev --once` and follow the prompts.
4. Set `CLERK_JWT_ISSUER_DOMAIN` in the **Convex deployment** to the issuer URL from step 1. You can use the Convex dashboard or run:

   ```bash
   npx convex env set CLERK_JWT_ISSUER_DOMAIN "https://your-clerk-issuer.example.com"
   ```

5. Create `.env.local` in the repository root for the Next.js app:

   ```dotenv
   NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
   CLERK_SECRET_KEY=sk_test_...
   NEXT_PUBLIC_CONVEX_URL=https://your-deployment.convex.cloud
   ```

   Use your Convex deployment URL, not the dashboard URL. Keep `.env.local` out of Git. The `NEXT_PUBLIC_` values are exposed to the browser; never put a secret in a `NEXT_PUBLIC_` variable.

6. Start the app:

   ```bash
   npm run dev
   ```

The dev script starts Convex and Next.js together. It currently binds Next.js to `192.168.56.1`, so open `http://192.168.56.1:3000` when that address is available on your machine. To use localhost instead, run these in separate terminals:

```bash
npx convex dev
```

```bash
npx next dev -H localhost
```

Then open `http://localhost:3000`. Clerk's temporary keyless setup is disabled automatically when `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` is configured; set `NEXT_PUBLIC_CLERK_KEYLESS_DISABLED=false` only if you intentionally want to opt back in.

## Using Tabby

1. Sign in, open **Overview**, and optionally set your balance. If you want a currency other than ZAR, choose it before recording any expenses.
2. Add an expense manually or open **Scan receipt**. Choose a photo or select **Use camera**; browsers that do not support camera capture may offer a file picker instead.
3. Review the suggested merchant, amount, and date, then save. Saving the receipt image is optional; it is checked by default when a scanned file is present.
4. Use **Expenses** to filter by month and category, or select an expense to edit or delete it.
5. Use **Export CSV** on Overview or Expenses to download the selected month. Open **Tabby AI** for optional budgeting insights.

### How money is tracked

- Amounts are stored as integer minor units (cents); expenses must be greater than zero and below 1,000,000 in the account currency.
- A balance is a manually entered snapshot, not a live bank balance. Only expenses added after the snapshot are subtracted; older records do not affect it. Editing or deleting an expense adjusts the balance only if it was added after the snapshot. Entering a new snapshot resets that reference point.
- The account currency can be changed only before expenses are recorded. No conversion is performed.
- Receipt scanning supports English OCR and suggests fields; it does not guarantee accurate extraction. Ambiguous dates are interpreted as day/month/year. Review or correct suggestions before saving.
- CSV exports are UTF-8 files named `tabby-expenses-YYYY-MM.csv`, sorted by date (newest first). Columns are `Date`, `Merchant`, `Category`, `Amount` (two decimals), `Currency`, and `Note`. An empty month exports headers only. Receipt images and balance snapshots are not included.

## Optional integrations

### Tabby AI (OpenRouter)

Rule-based insights work without a provider key or AI opt-in. To enable AI, set `OPENROUTER_API_KEY` in the **Convex deployment** (not `.env.local`):

```bash
npx convex env set OPENROUTER_API_KEY "your-openrouter-key"
```

Tabby requests only OpenRouter's explicitly free `openrouter/free` router; there is no paid fallback. Quotas and model availability can change. Tabby limits a user to five requests per hour and applies shared limits of 15 requests per minute and 40 per day. The interface explains provider or quota failures and offers retry when appropriate; rule-based insights remain available.

In **Tabby AI**, check the opt-in and select **Get my insights**. Consent is per user; the selected insights month is shared with Overview and Expenses. The provider receives only the selected month, currency, aggregate spending and category totals, and available balance when set. It does **not** receive merchant names, notes, receipt text, or images. The Convex Agent component stores aggregate prompts and results in a private thread; previous messages are not sent to the model as context. Advice is general budgeting information, not professional financial advice.

### Sentry

Set `NEXT_PUBLIC_SENTRY_DSN` in the Next.js environment to enable error capture. For source maps in CI, also set `SENTRY_ORG`, `SENTRY_PROJECT`, and `SENTRY_AUTH_TOKEN`; never expose the auth token to the browser. The DSN is public, but the source-map token is a secret.

Client and server errors are captured; breadcrumbs and sensitive request fields are removed, default PII collection is not enabled, and Session Replay is not enabled. Trace sampling is 100% in development and 10% in production. To verify, use a valid DSN and a controlled error in a test environment, not real receipt data.

## Development

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Convex and Next.js together. |
| `npm run typecheck` | Run the TypeScript compiler without emitting files. |
| `npm run lint` | Run ESLint. |
| `npm test` | Run the Vitest test suite. |
| `npm run build` | Type-check and build Next.js for production. |
| `npm start` | Serve an existing production build. |
| `npm run prepare:ocr` | Regenerate local OCR assets. |
| `npx convex codegen --typecheck disable` | Regenerate committed Convex API types. |
| `npx convex dev --once` | Push backend functions to your configured development deployment once. |

For production, use the appropriate Clerk and Convex deployment settings, configure the environment variables above for the hosting platform, and deploy the Convex backend separately when needed. The default `npm start` serves a build; it does not start Convex.

### Project structure

```text
app/          Next.js App Router, layout, and global styles
components/   Dashboard components: scanner, AI insights, CSV export, Convex provider
convex/       Schema, finance functions, authentication config, and AI action
lib/          Finance and receipt parsing, AI response helpers, telemetry
public/       App icon and generated OCR assets (git-ignored)
scripts/      OCR asset preparation
tests/        Vitest tests
```
