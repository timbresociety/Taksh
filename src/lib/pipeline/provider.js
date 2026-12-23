// Picks the provider once per server process: the small model when its address and key are set, then
// Claude, then keywords. TAKSH_PROVIDER=fixture forces keywords.
import { checkClaude, createClaudeProvider } from "./provider-claude.js";
import { createFixtureProvider } from "./provider-fixture.js";
import { askWorker, createSmallProvider } from "./provider-small.js";

let cached = null;

export async function getProvider() {
  cached ??= resolveProvider();
  return cached;
}

async function resolveProvider() {
  if (process.env.TAKSH_PROVIDER === "fixture") {
    return { provider: createFixtureProvider(), reason: "TAKSH_PROVIDER is set to fixture." };
  }
  const { MODEL_URL, MODEL_KEY } = process.env;
  if (MODEL_URL && MODEL_KEY) return { provider: createSmallProvider({ ask: askWorker({ url: MODEL_URL, key: MODEL_KEY }) }), reason: null };
  const check = await checkClaude();
  if (check.ok) return { provider: createClaudeProvider({ model: check.model }), reason: null };
  return { provider: createFixtureProvider(), reason: check.reason };
}
