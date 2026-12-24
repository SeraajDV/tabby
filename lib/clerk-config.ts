export function clerkKeylessDisabled(configuredKey?: string, explicitSetting?: string) {
  return explicitSetting ?? (configuredKey ? "true" : "false");
}
