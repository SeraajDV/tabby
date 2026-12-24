import { expect, it } from "vitest";
import { clerkKeylessDisabled } from "../lib/clerk-config";

it("disables temporary keyless setup when explicit Clerk keys are configured", () => {
  expect(clerkKeylessDisabled("configured-public-key")).toBe("true");
  expect(clerkKeylessDisabled("")).toBe("false");
  expect(clerkKeylessDisabled(undefined)).toBe("false");
});

it("preserves an explicit override without enabling keyless by default", () => {
  expect(clerkKeylessDisabled("configured-public-key", "false")).toBe("false");
  expect(clerkKeylessDisabled(undefined, "true")).toBe("true");
});
