// Scores the small model on ideas and change requests in plain words, against the keyword reader it
// replaces. Needs MODEL_URL and MODEL_KEY in .env.local; see README.
//
//   npm run eval:small                    the model the site uses
//   npm run eval:small -- --keywords      the keyword reader
//   npm run eval:small -- --model <id>    another Workers AI model
//   npm run eval:small -- --cases evals/plain-words-unseen.json   ideas nobody tuned the prompts on
//   npm run eval:small -- --only 'boat|box'                       just the matching ideas
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { clarifyIdea, generateGame, reviseGame } from "../src/lib/pipeline/pipeline.js";
import { createFixtureProvider } from "../src/lib/pipeline/provider-fixture.js";
import { SMALL_MODEL, askWorker, createSmallProvider } from "../src/lib/pipeline/provider-small.js";
import { starterSpec } from "../src/lib/spec/starter.js";
import { templateInfo } from "../src/lib/templates/index.js";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const args = process.argv.slice(2);
const keywords = args.includes("--keywords");
const model = args.includes("--model") ? args[args.indexOf("--model") + 1] : SMALL_MODEL;

const only = args.includes("--only") ? new RegExp(args[args.indexOf("--only") + 1]) : null;
const spent = { neurons: 0, calls: 0, ms: [] };
const failures = [];
async function send(url, options) {
  const startedAt = Date.now();
  const response = await fetch(url, options);
  const body = await response.clone().json().catch(() => ({}));
  spent.calls += 1;
  spent.neurons += body.usage?.neurons ?? 0;
  spent.ms.push(Date.now() - startedAt);
  return response;
}
const small = () => createSmallProvider({ model, ask: askWorker({ url: process.env.MODEL_URL, key: process.env.MODEL_KEY, model, send }), log: (line) => failures.push(line) });
const provider = keywords ? createFixtureProvider() : small();

// Which way the game's own settings moved, as each setting's higherIsHarder says.
function pace(before, after) {
  const { tuning } = templateInfo(after.template);
  return Object.entries(tuning).filter(([key]) => key !== "boss").reduce((sum, [key, field]) => sum + Math.sign(after.tuning[key] - before[key]) * (field.higherIsHarder ? 1 : -1), 0);
}

function misses(spec, before, want, missing) {
  const out = [];
  const oneOf = (key, got) => want[key] && !want[key].includes(got) && out.push(`${key} ${got}`);
  oneOf("games", spec.template);
  oneOf("world", spec.skin.world);
  oneOf("style", spec.skin.style);
  if (want.who && !spec.skin.hero.body.includes(want.who)) out.push(`hero ${spec.skin.hero.body}`);
  if (want.heroTop && spec.skin.hero.top !== want.heroTop) out.push(`hero top ${spec.skin.hero.top}`);
  if (want.rivalTop && spec.skin.rival.top !== want.rivalTop) out.push(`rival top ${spec.skin.rival.top}`);
  if (want.easier && pace(before, spec) >= 0) out.push("not easier");
  if (want.harder && pace(before, spec) <= 0) out.push("not harder");
  for (const [key, value] of Object.entries(want.tuning ?? {})) if (spec.tuning[key] !== value) out.push(`${key} ${spec.tuning[key]}`);
  if (want.missing && !new RegExp(want.missing).test((missing ?? []).join(" "))) out.push(`missing said [${missing ?? ""}]`);
  // Saying "Taksh has no eagle" is honest. Saying it has no tennis would not be, so cases can name what exists.
  if (want.has && missing?.some((item) => new RegExp(want.has).test(item))) out.push(`called missing: ${missing}`);
  return out;
}

const cases = JSON.parse(await readFile(args.includes("--cases") ? args[args.indexOf("--cases") + 1] : "evals/plain-words.json", "utf8"));
if (only) for (const kind of Object.keys(cases)) cases[kind] = cases[kind].filter((item) => only.test(item.idea ?? item.request));
const rows = [];
const defaults = (id) => Object.fromEntries(Object.entries(templateInfo(id).tuning).map(([key, field]) => [key, field.default]));

for (const want of cases.ideas) {
  const intent = await clarifyIdea({ idea: want.idea }, provider);
  const built = await generateGame({ idea: want.idea, brief: intent.brief }, provider);
  const wrong = built.ok ? misses(built.spec, defaults(built.spec.template), want, intent.brief.order?.missing) : [`invalid: ${built.errors[0]}`];
  if (intent.status !== "ready") wrong.unshift(`status ${intent.status}`);
  rows.push(["idea", want.idea, wrong, built.spec?.title]);
}
for (const [kind, status] of [["blocked", "unsupported"], ["vague", "clarify"]]) {
  for (const { idea } of cases[kind]) {
    const intent = await clarifyIdea({ idea }, provider);
    rows.push([kind, idea, intent.status === status ? [] : [`${intent.status}, ${intent.brief.template}`], intent.unsupported?.requested]);
  }
}
for (const want of cases.changes) {
  const before = starterSpec(want.from, 1);
  const revised = await reviseGame({ spec: before, request: want.request }, provider);
  let wrong;
  if (want.same) wrong = revised.ok ? [`changed: ${revised.changeSummary}`] : misses(before, before.tuning, want, revised.missing);
  else wrong = revised.ok ? misses(revised.spec, before.tuning, want, revised.missing) : [revised.errors[0]];
  // Whatever the player did not mention has to stay as it was.
  if (revised.ok && !want.games && revised.spec.template !== want.from) wrong.push(`became ${revised.spec.template}`);
  if (revised.ok && !want.world && revised.spec.skin.world !== before.skin.world) wrong.push(`world became ${revised.spec.skin.world}`);
  if (revised.ok && !want.style && revised.spec.skin.style !== before.skin.style) wrong.push(`style became ${revised.spec.skin.style}`);
  rows.push(["change", `${want.from}: ${want.request}`, wrong, revised.changeSummary]);
}

for (const [kind, words, wrong, note] of rows) console.log(`${wrong.length ? "FAIL" : "pass"}  ${kind.padEnd(7)} ${words}  ->  ${wrong.join("; ") || note || ""}`);
const passed = (kind) => `${rows.filter((row) => row[0] === kind && !row[2].length).length}/${rows.filter((row) => row[0] === kind).length} ${kind}`;
console.log(`\n${keywords ? "keyword reader" : model}: ${rows.filter((row) => !row[2].length).length}/${rows.length} passed (${["idea", "blocked", "vague", "change"].map(passed).join(", ")})`);
if (spent.calls) {
  const sorted = spent.ms.sort((a, b) => a - b);
  console.log(`${spent.calls} calls, ${(spent.neurons / spent.calls).toFixed(1)} neurons each, median ${sorted[sorted.length >> 1]} ms, slowest ${sorted.at(-1)} ms`);
}
for (const line of failures) console.log(`fell back: ${line}`);
