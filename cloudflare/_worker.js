// Cloudflare Pages serves the static files (/_next/static, /assets, /mediapipe, /previews) itself;
// _routes.json keeps those requests away from this worker. Everything else (pages and /api) goes
// to the Next.js server on Cloud Run, which renders on demand and holds the server-only keys.
const DEFAULT_ORIGIN = "https://taksh-988658347444.us-central1.run.app";
const MODEL_PATH = "/api/model";

// The small model runs here, on Workers AI, because this worker can reach it without an account token.
// Only our own server may ask: it sends MODEL_KEY, a secret both sides hold.
async function askModel(request, env) {
  if (request.method !== "POST" || !env.MODEL_KEY || request.headers.get("x-model-key") !== env.MODEL_KEY) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const { model, input } = await request.json();
  try {
    return Response.json(await env.AI.run(model, input));
  } catch (error) {
    // Workers AI starts its messages with a code: 3036 means the day's free allowance is used up.
    const message = String(error?.message ?? error);
    return Response.json({ error: message.slice(0, 300), code: Number(/\b(\d{4})\b/.exec(message)?.[1] ?? 0) }, { status: 502 });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === MODEL_PATH) return askModel(request, env);
    const origin = env.SERVER_ORIGIN || DEFAULT_ORIGIN;
    const headers = new Headers(request.headers);
    headers.set("x-forwarded-host", url.host);
    headers.set("x-forwarded-proto", url.protocol.replace(":", ""));
    // The first x-forwarded-for entry is the visitor, not Cloudflare.
    const visitor = request.headers.get("cf-connecting-ip");
    if (visitor) headers.set("x-forwarded-for", visitor);
    const hasBody = request.method !== "GET" && request.method !== "HEAD";
    return fetch(new URL(url.pathname + url.search, origin), {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      redirect: "manual",
    });
  },
};
