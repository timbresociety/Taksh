import { createLimit } from "@/lib/pipeline/limit";
import { getProvider } from "@/lib/pipeline/provider";
import { createFixtureProvider } from "@/lib/pipeline/provider-fixture";

// One visitor can't spend the whole day's free allowance. Over the limit, games come from keywords.
const mayAsk = createLimit({ each: 30, all: 200, windowMs: 10 * 60 * 1000 });
const keywords = createFixtureProvider();
const visitorOf = (request) => request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";

// Errors reach the creator, so they say what happened without leaking provider internals.
export function route(handler) {
  return async (request) => {
    try {
      const body = await request.json();
      const { provider } = await getProvider();
      return Response.json(await handler(body, mayAsk(visitorOf(request)) ? provider : keywords));
    } catch (error) {
      const status = error.status ?? 502;
      return Response.json({ error: error.expose ? error.message : "The game generator did not respond. Try again." }, { status });
    }
  };
}

export function badRequest(message) {
  return Object.assign(new Error(message), { status: 400, expose: true });
}

export function requireText(value, name, max) {
  if (typeof value !== "string" || !value.trim()) throw badRequest(`Add ${name} first.`);
  if (value.length > max) throw badRequest(`Keep ${name} under ${max} characters.`);
  return value.trim();
}
