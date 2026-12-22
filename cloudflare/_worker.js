// Cloudflare Pages serves the static files (/_next/static, /assets, /mediapipe, /previews) itself;
// _routes.json keeps those requests away from this worker. Everything else (pages and /api) goes
// to the Next.js server on Cloud Run, which renders on demand and holds the server-only keys.
const DEFAULT_ORIGIN = "https://taksh-988658347444.us-central1.run.app";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = env.SERVER_ORIGIN || DEFAULT_ORIGIN;
    const headers = new Headers(request.headers);
    headers.set("x-forwarded-host", url.host);
    headers.set("x-forwarded-proto", url.protocol.replace(":", ""));
    // The Arkiv write throttle keys on the first x-forwarded-for entry, so it must be the visitor.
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
