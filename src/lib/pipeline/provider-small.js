// The small model: Llama 3.1, 8 billion parameters, on Cloudflare Workers AI. It picks from the lists
// in menu.js and code does the rest. Any failure, from a daily allowance that has run out to an
// answer that makes no sense, falls back to reading keywords, so a player always gets a game.
import { TEMPLATES, templateInfo } from "../templates/index.js";
import {
  BLOCKERS, GAME_SCHEMA, LOOK_SCHEMA, asksForPace, blockersText, changeSchema, currentText, describeChange, gamesText, groundPicks, namedSettings, picksText,
  readMissing, readNumbers, readPicks, specFromChange, specFromOrder, surelyBlocked,
} from "./menu.js";
import { readPrompt } from "./prompts.js";
import { createFixtureProvider } from "./provider-fixture.js";

export const SMALL_MODEL = "@cf/meta/llama-3.1-8b-instruct-fp8-fast";
const TIMEOUT_MS = 12000;
const MAX_TOKENS = 300;

const tag = (name, value) => `<${name}>\n${value.replace(/[<>]/g, " ")}\n</${name}>`;
const namedGame = (words = "") => TEMPLATES.find((template) => words.toLowerCase().includes(template.name.toLowerCase()));

// Four games that feel nothing like each other, for an idea that could be any of them.
const QUESTION = "What should your body be doing in this game?";
const ANSWERS = [["lane_runner", "Running and dodging"], ["bout", "Boxing a rival"], ["poses", "Copying poses"], ["chop", "Slicing with my hands"]];

const fill = async (name, parts) => Object.entries(parts).reduce((prompt, [key, value]) => prompt.replace(`{{${key}}}`, value), await readPrompt(name));

// Two short questions at once: which game, and what it looks like.
async function readOrder({ idea, clarification }, ask) {
  const words = [idea, clarification].filter(Boolean).join(". ");
  const user = tag("idea", words);
  const gamePrompt = await fill("game", { games: gamesText(), blockers: blockersText() });
  const lookPrompt = await fill("look", { picks: picksText() });
  const [game, look] = await Promise.all([
    ask({ system: gamePrompt, user, schema: GAME_SCHEMA }),
    ask({ system: lookPrompt, user, schema: LOOK_SCHEMA }),
  ]);
  const named = namedGame(clarification);
  const blocked = named ? null : surelyBlocked(words) ?? BLOCKERS[game.pick];
  const template = named ?? templateInfo(blocked || (clarification && !templateInfo(game.pick)) ? game.closest : game.pick);
  const status = blocked ? "unsupported" : template ? "ready" : "clarify";
  const chosen = template ?? TEMPLATES[0];
  const read = groundPicks(readPicks(look.picks), words);
  const order = { ...read, title: game.title, missing: readMissing(look.missing, words, chosen.id, read) };
  return {
    status,
    brief: { template: chosen.id, world: order.world, style: order.style, goal: chosen.pitch, order },
    question: status === "clarify" ? QUESTION : "",
    options: status === "clarify" ? ANSWERS.map(([id, label]) => `${label} (${templateInfo(id).name})`) : [],
    unsupported: { requested: blocked?.says ?? "", closest: "" },
  };
}

// The order already says everything, so building the game needs no model at all.
async function buildSpec({ idea, clarification, brief }) {
  const template = templateInfo(brief?.template);
  if (!brief?.order || !template) throw new Error("The brief did not come from the small model.");
  const words = [idea, clarification].filter(Boolean).join(". ");
  return specFromOrder(brief.order, template.id, words, readNumbers(template, words));
}

async function changeSpec({ spec, request }, ask) {
  const template = templateInfo(spec.template);
  const system = await fill("change", { games: gamesText(), picks: picksText() });
  const answer = await ask({ system, user: `<game>\n${currentText(spec)}\n</game>\n\n${tag("request", request)}`, schema: changeSchema(template) });
  const numbers = readNumbers(template, request);
  const read = groundPicks(readPicks(answer.picks), request, { isChange: true, missing: answer.missing ?? [] });
  const change = { ...read, game: answer.game, settings: [...namedSettings(template, answer.settings, request), ...numbers] };
  if (numbers.length && !asksForPace(request)) delete change.pace;
  const next = specFromChange(spec, change);
  const rules = next.template !== spec.template || JSON.stringify(next.tuning) !== JSON.stringify(spec.tuning);
  const look = next.title !== spec.title || JSON.stringify(next.skin) !== JSON.stringify(spec.skin);
  return {
    changeKind: rules && look ? "both" : look ? "look" : rules ? "gameplay" : "none",
    changeSummary: describeChange(spec, next),
    missing: readMissing(answer.missing, request, next.template, read),
    spec: { ...next, tuning: Object.entries(next.tuning).map(([key, value]) => ({ key, value })) },
  };
}

const STAGES = { intent: readOrder, generate: buildSpec, revise: changeSpec };

// Tomorrow's allowance starts at midnight UTC, so there is no point asking again before then.
const nextAllowance = (now) => new Date(now).setUTCHours(24, 0, 0, 0);

export function createSmallProvider({ ask, model = SMALL_MODEL, backup = createFixtureProvider(), now = Date.now, log = console.error } = {}) {
  let restUntil = 0;
  return {
    source: "small",
    model,
    async complete(call) {
      // A repair would send the same words to the same model, so it goes to the keywords instead.
      if (!call.input.repair && now() >= restUntil) {
        try {
          return { data: await STAGES[call.stage](call.input, ask) };
        } catch (error) {
          if (error.allowanceUsed) restUntil = nextAllowance(now());
          log(`small model, ${call.stage}: ${error.message}`);
        }
      }
      const reply = await backup.complete(call);
      return { ...reply, source: backup.source, model: backup.model };
    },
  };
}

// The site's own Cloudflare worker holds the model; see cloudflare/_worker.js. The key only stops
// strangers from spending the day's free allowance.
export function askWorker({ url, key, model = SMALL_MODEL, send = fetch }) {
  return async ({ system, user, schema }) => {
    const response = await send(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-model-key": key },
      body: JSON.stringify({
        model,
        input: {
          messages: [{ role: "system", content: system }, { role: "user", content: user }],
          response_format: { type: "json_schema", json_schema: schema },
          max_tokens: MAX_TOKENS,
          temperature: 0,
        },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const reply = await response.json();
    if (!response.ok) throw Object.assign(new Error(reply.error ?? `status ${response.status}`), { allowanceUsed: reply.code === 3036 });
    const content = reply.choices?.[0]?.message?.content;
    if (!content) throw new Error("The model returned nothing.");
    return JSON.parse(content);
  };
}
