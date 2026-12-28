# Tabby

Tabby is a personal receipt and expense tracker built with Next.js, Clerk and Convex. The interface is responsive, with restrained neo-brutalist accents. It defaults to ZAR.

## Start locally

1. Run `npm install` (also prepares local Tesseract worker, core and English language data in `public/ocr`).
2. Configure Clerk and Convex as described below; then run `npm run dev`.
3. Sign in, enter your current balance, add a manual expense or scan a receipt. Choose an existing photo or use your device camera to capture one. OCR runs in your browser and never sends the receipt to AI. You can choose whether to save the receipt image privately in Convex.

### Clerk and Convex

- In Clerk, create an application and a **Convex JWT template**. Set `CLERK_JWT_ISSUER_DOMAIN` in your Convex deployment to that template’s issuer URL.
- Set the Clerk publishable key and secret key from your Clerk dashboard in your local environment (`.env.local`); these are `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`.
- Set `NEXT_PUBLIC_CONVEX_URL` to your Convex deployment URL. The existing `npm run dev` starts both Convex and Next.js.
- Data access always derives the user from Clerk identity on the Convex server. Do not expose Clerk secrets or Convex secrets to the browser.
- Clerk’s temporary keyless setup is disabled automatically when `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` is configured. This avoids repeatedly syncing stale `.clerk/` credentials during development. Set `NEXT_PUBLIC_CLERK_KEYLESS_DISABLED=false` only if you intentionally want to opt back in.
- The app uses `@clerk/nextjs` for its Next.js integration and `@clerk/react` replaces the deprecated `@clerk/clerk-react` package.

### Optional Tabby AI

Set `OPENROUTER_API_KEY` in Convex environment variables to enable OpenRouter’s explicitly free `openrouter/free` router. No paid fallback is enabled. Free models and quotas can change; OpenRouter documents 20 requests/minute and 50/day for accounts below 10 credits purchased, and the free router may have intermittent availability. The app additionally caps a user at five requests per hour. Do not add credits unless you explicitly want to; when unavailable or unconfigured, clearly labeled rule-based insights remain available.

Sign in, open **Tabby AI**, check the AI opt-in and click **Get my insights**. The opt-in is per user. Use **Insights month** on that page to choose the period; it is shared with Overview and Expenses. If the free provider quota, a Tabby limit or temporary availability prevents AI from responding, the page explains why and offers **Try AI again** when appropriate. Rule-based insights remain available, and users do not need their own API key. Only aggregate spending/category totals, currency, period and balance (when set) are sent; no merchant names, notes, receipt text or images are sent. The Convex Agent component stores only these aggregate prompts/results in a private thread; prior prompts are not sent to the model as context. The advice is general budgeting information, not professional financial advice.

### Sentry

Set `NEXT_PUBLIC_SENTRY_DSN` in the Next.js environment to enable Sentry error capture. For source maps in CI, set `SENTRY_ORG`, `SENTRY_PROJECT` and `SENTRY_AUTH_TOKEN`; never expose the auth token to the browser. Client and server errors are captured; breadcrumbs, sensitive request fields and Session Replay are disabled. No default PII is collected. Traces sample at 100% in development and 10% in production. Sentry’s DSN is public, but the source-map token is not.

To verify, set a valid DSN and trigger a controlled error in a test environment; confirm the sanitized event in Sentry. Do not use real receipt data for a verification event.

## Finance behavior

- A balance is an explicitly entered snapshot. Expenses added after that snapshot are subtracted; older records do not change it. Editing or deleting an expense updates the derived balance if it was added after the snapshot. Re-entering a snapshot resets the reference point.
- Amounts are integer minor units (cents). ZAR is the default; the app also supports USD, EUR and GBP as a single account currency, selectable before expenses are recorded. No exchange-rate conversion or multi-currency accounting is provided.
- On **Overview** or **Expenses**, choose a month and click **Export CSV** to download all expenses for that month, regardless of the category filter or how many have been loaded. The UTF-8 file is named `tabby-expenses-YYYY-MM.csv` and includes date, merchant, category, amount (two decimal places), account currency and note, sorted newest date first. An empty month exports just the headers; receipt images and balance snapshots are not included.
- Receipt scanning supports JPG/PNG/WebP up to 10 MB and English OCR. Choose a photo from your device or use **Use camera** to capture a new one with the rear camera when available; browsers without camera capture can offer a file picker instead. The extracted merchant, date and amount are suggestions; always review them before saving. Ambiguous dates are interpreted as day/month/year for the ZAR default and can be corrected manually.
- No bank connections, shared accounts, recurring transactions or category budget limits are included.

## Development

- `npm run typecheck`
- `npm run lint`
- `npm test`
- `npm run build`
- `npx convex codegen --typecheck disable` regenerates committed Convex API types; `npx convex dev --once` pushes to your configured development deployment.

Use `npm run prepare:ocr` if OCR assets need to be regenerated manually. Tesseract files are copied from installed packages and are not committed.
