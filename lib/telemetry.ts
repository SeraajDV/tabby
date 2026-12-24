const sensitive = /receipt|merchant|amount|balance|expense|note|prompt|authorization|cookie|password|token|email|phone|card/i;

export function scrubEvent<T extends { request?: { data?: unknown; query_string?: unknown; headers?: unknown; cookies?: unknown }; user?: unknown; contexts?: unknown; extra?: unknown; breadcrumbs?: unknown }>(event: T): T {
  if (event.request) {
    delete event.request.data;
    delete event.request.query_string;
    delete event.request.headers;
    delete event.request.cookies;
  }
  delete event.user;
  delete event.extra;
  delete event.breadcrumbs;
  if (event.contexts && typeof event.contexts === "object") {
    for (const key of Object.keys(event.contexts)) if (sensitive.test(key)) delete (event.contexts as Record<string, unknown>)[key];
  }
  return event;
}
