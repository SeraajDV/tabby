import * as Sentry from "@sentry/nextjs";
import { scrubEvent } from "./lib/telemetry";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled: Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN),
  tracesSampleRate: 0.05,
  beforeSend: scrubEvent,
  beforeBreadcrumb: () => null,
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
