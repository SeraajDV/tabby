"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { Sentry.captureException(error); }, [error]);
  return <html lang="en"><body><main className="landing"><div><h1>Something went a little sideways.</h1><p>Try again. Your saved data is still there.</p><button className="button primary" onClick={reset}>Try again</button></div></main></body></html>;
}
