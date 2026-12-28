import * as Sentry from "@sentry/nextjs";
import { scrubEvent } from "./lib/telemetry";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled: Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN),
  tracesSampleRate: process.env.NODE_ENV === "development" ? 1 : 0.1,
  beforeSend: scrubEvent,
  beforeBreadcrumb: () => null,
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
