import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import { clerkKeylessDisabled } from "./lib/clerk-config";

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_CLERK_KEYLESS_DISABLED: clerkKeylessDisabled(
      process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
      process.env.NEXT_PUBLIC_CLERK_KEYLESS_DISABLED,
    ),
  },
  // The build script runs TypeScript 7 before Next.js. Next still needs the
  // older TypeScript compiler API for configuration and editor tooling.
  typescript: {
    ignoreBuildErrors: true,
  },
  allowedDevOrigins: ['192.168.56.1'],
};

export default withSentryConfig(nextConfig, { org: process.env.SENTRY_ORG, project: process.env.SENTRY_PROJECT, silent: !process.env.CI, sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN } });
