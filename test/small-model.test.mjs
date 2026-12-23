// The small model's lists, what code does with its picks, and what happens when it can't answer.
// How well the real model reads an idea is measured by `npm run eval:small`, not here.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import worker from "../cloudflare/_worker.js";
import { createLimit } from "../src/lib/pipeline/limit.js";
import { BLOCKERS, GAME_LINES, GAME_SCHEMA, LOOK_SCHEMA, changeSchema, groundPicks, picksText, readMissing, readNumbers, readPicks } from "../src/lib/pipeline/menu.js";
import { clarifyIdea, generateGame, reviseGame } from "../src/lib/pipeline/pipeline.js";
import { SMALL_PROMPT_VERSIONS, readPrompt } from "../src/lib/pipeline/prompts.js";
import { SMALL_MODEL, askWorker, createSmallProvider } from "../src/lib/pipeline/provider-small.js";
import { STYLES, WORLDS } from "../src/lib/spec/contract.js";
import { starterSpec } from "../src/lib/spec/starter.js";
import { TEMPLATES, templateInfo } from "../src/lib/templates/index.js";

const quiet = () => {};
const game = (fields) => ({ moves: "punch", pick: "bout", closest: "bout", title: "Ring Kings", ...fields });
const look = (fields) => ({ picks: [], missing: [], ...fields });
const change = (fields) => ({ game: "keep", picks: [], settings: [], missing: [], ...fields });
// Answers each question by its schema, as the model would.
function stub({ game: gameReply = game(), look: lookReply = look(), change: changeReply = change() } = {}) {
  const asked = [];
  return createSmallProvider({ log: quiet, ask: async (question) => {
    asked.push(question);
    return structuredClone(question.schema === GAME_SCHEMA ? gameReply : question.schema === LOOK_SCHEMA ? lookReply : changeReply);
  } });
}
const make = async (idea, replies) => {
  const provider = stub(replies);
  const intent = await clarifyIdea({ idea }, provider);
  return { intent, built: await generateGame({ idea, brief: intent.brief }, provider) };
};

describe("the small model's lists", () => {
  it("has a line for every game and no others", () => {
    assert.deepEqual(Object.keys(GAME_LINES).sort(), TEMPLATES.map((template) => template.id).sort());
  });

  it("offers every world and style", () => {
    const { enum: picks } = LOOK_SCHEMA.properties.picks.items;
    for (const world of WORLDS) assert.ok(picks.includes(`world:${world.id}`), world.id);
    for (const style of STYLES) assert.ok(picks.includes(`style:${style.id}`), style.id);
    for (const pick of picks.filter((item) => /^(world|style|hero|boss|pace):/.test(item))) assert.ok(picksText().includes(pick), pick);
  });

  it("fills every blank in its prompts", async () => {
    const blanks = { game: ["games", "blockers"], look: ["picks"], change: ["games", "picks"] };
    for (const name of Object.keys(SMALL_PROMPT_VERSIONS)) {
      const found = [...(await readPrompt(name)).matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1]);
      assert.deepEqual(found, blanks[name]);
    }
  });

  it("the examples in its prompts only use picks that exist", async () => {
    for (const name of ["look", "change"]) {
      for (const [, pick] of (await readPrompt(name)).matchAll(/"(\w+:\w+)"/g)) assert.ok(LOOK_SCHEMA.properties.picks.items.enum.includes(pick), pick);
    }
  });
});

describe("an idea through the small model", () => {
  it("builds the game it picked, dressed as it picked", async () => {
    const { intent, built } = await make("box a man in red on the moon", { look: look({ picks: ["world:moon", "style:comic", "rival_clothes:red", "hero:fisherman", "pace:harder"] }) });
    assert.equal(intent.status, "ready");
    assert.equal(built.ok, true);
    assert.equal(built.source, "small");
    const { spec } = built;
    assert.equal(spec.template, "bout");
    assert.equal(spec.title, "Ring Kings");
    assert.deepEqual([spec.skin.world, spec.skin.style, spec.skin.hero.body, spec.skin.rival.top], ["moon", "comic", "fisherman", "#ff4f6d"]);
    assert.ok(spec.tuning.rivalHealth > templateInfo("bout").tuning.rivalHealth.default);
  });

  it("every game builds at every pace", async () => {
    for (const template of TEMPLATES) {
      for (const pace of ["easier", "harder", "slower", "faster"]) {
        const { built } = await make("x", { game: game({ pick: template.id }), look: look({ picks: [`pace:${pace}`] }) });
        assert.deepEqual(built.errors, [], `${template.id} ${pace}`);
        assert.equal(built.source, "small");
      }
    }
  });

  it("uses the game's own look when the idea names none", async () => {
    const { built } = await make("boxing");
    assert.equal(built.spec.skin.world, starterSpec("bout", 1).skin.world);
    assert.equal(built.spec.skin.style, starterSpec("bout", 1).skin.style);
  });

  it("keeps two fighters in the same clothes apart", async () => {
    const { built } = await make("x", { look: look({ picks: ["hero:sportsman", "hero_clothes:blue"] }) });
    assert.notEqual(built.spec.skin.hero.top, built.spec.skin.rival.top);
  });

  it("turns down what a camera can't follow and offers the closest game", async () => {
    for (const [pick, { says }] of Object.entries(BLOCKERS)) {
      const { intent, built } = await make("x", { game: game({ pick, closest: "circuit" }) });
      assert.equal(intent.status, "unsupported");
      assert.equal(intent.unsupported.requested, says);
      assert.match(intent.unsupported.closest, /Cardio Circuit/);
      assert.equal(built.spec.template, "circuit");
    }
  });

  it("does not need the model for words that leave no doubt", async () => {
    const provider = stub();
    for (const idea of ["a sit-up contest", "push ups for points", "backflip over lava", "two player tennis", "tennis against my wife", "lift dumbbells", "learn to swim"]) {
      assert.equal((await clarifyIdea({ idea }, provider)).status, "unsupported", idea);
    }
    for (const idea of ["flip pancakes", "badminton with my brother's ghost", "beat my rival", "walk the plankton path", "hold a pose"]) {
      assert.equal((await clarifyIdea({ idea }, provider)).status, "ready", idea);
    }
  });

  it("asks what the body does, and any answer it offers names its game", async () => {
    const provider = stub({ game: game({ pick: "unclear" }) });
    const asked = await clarifyIdea({ idea: "surprise me" }, provider);
    assert.equal(asked.status, "clarify");
    for (const clarification of asked.options) {
      const answered = await clarifyIdea({ idea: "surprise me", clarification }, provider);
      assert.equal(answered.status, "ready");
      assert.ok(clarification.includes(templateInfo(answered.brief.template).name));
    }
  });

  it("does not trust an order that comes back changed by a browser", async () => {
    const provider = stub();
    const order = { world: "constructor", style: 4, hero: "__proto__", hero_clothes: "toString", hero_hair: "mohawk", boss: "nobody", pace: "valueOf", title: "<img src=x onerror=1>".repeat(9) };
    const { ok, spec } = await generateGame({ idea: "x", brief: { template: "blades", order } }, provider);
    assert.equal(ok, true);
    assert.equal(spec.skin.world, "diwali");
    assert.doesNotMatch(spec.title, /[<>]/);
    assert.ok(spec.title.length <= 40);
  });
});

describe("numbers, read by code", () => {
  const read = (id, words) => Object.fromEntries(readNumbers(templateInfo(id), words).map((item) => [item.setting, item.value]));
  it("reads lengths, lives and counts", () => {
    assert.deepEqual(read("pads", "punch pads for 30 seconds"), { durationS: 30 });
    assert.deepEqual(read("bout", "boxing for two minutes"), { durationS: 120 });
    assert.deepEqual(read("guard", "45s with only one life"), { durationS: 45, lives: 1 });
    assert.deepEqual(read("blades", "I want five lives and 2 waves"), { waves: 2, lives: 5 });
    assert.deepEqual(read("rally", "first to seven points"), { target: 7 });
  });
  it("leaves other words alone", () => {
    assert.deepEqual(read("guard", "2 seconds of warning"), {});
    assert.deepEqual(read("guard", "give me two more lives"), {});
    assert.deepEqual(read("sights", "zombies with two pistols"), {});
    assert.deepEqual(read("pads", "first to seven points"), {});
  });
  it("keeps a number inside the game's range", async () => {
    const { built } = await make("boxing for 90 minutes");
    assert.equal(built.spec.tuning.durationS, templateInfo("bout").tuning.durationS.max);
  });
});

describe("a change through the small model", () => {
  const spec = starterSpec("bout", 1);
  const ask = (request, fields, from = spec) => reviseGame({ spec: from, request }, stub({ change: change(fields) }));

  it("changes only what was picked, and says what really changed", async () => {
    const result = await ask("the forest, and harder", { picks: ["world:forest", "pace:harder"] });
    assert.equal(result.ok, true);
    assert.equal(result.changeKind, "both");
    assert.match(result.changeSummary, /Moved to Wild Forest\./);
    assert.deepEqual(result.spec.skin.hero, spec.skin.hero);
    assert.equal(result.spec.skin.style, spec.skin.style);
  });

  it("changes the game and starts its settings afresh", async () => {
    const result = await ask("let me fly", { game: "flyer" });
    assert.equal(result.spec.template, "flyer");
    assert.equal(result.spec.skin.world, spec.skin.world);
    assert.match(result.changeSummary, /Wing Beat/);
  });

  it("ignores settings the player never named", async () => {
    const result = await ask("the forest", { picks: ["world:forest"], settings: [{ setting: "rivalHealth", value: 40 }] });
    assert.deepEqual(result.spec.tuning, spec.tuning);
    const named = await ask("less rival health", { settings: [{ setting: "rivalHealth", value: 60 }] });
    assert.equal(named.spec.tuning.rivalHealth, 60);
  });

  it("reads seconds or milliseconds for a setting shown in seconds", async () => {
    for (const value of [1.5, 1500]) assert.equal((await ask("a 1.5 second warning", { settings: [{ setting: "warningMs", value }] })).spec.tuning.warningMs, 1500);
  });

  it("says plainly what Taksh doesn't have, without a second try", async () => {
    const result = await ask("make it snow", { missing: ["snow"] });
    assert.equal(result.ok, false);
    assert.equal(result.attempts, 1);
    assert.match(result.message, /^Taksh doesn't have snow yet\./);
  });

  it("one life only leaves the other settings alone", async () => {
    const from = starterSpec("guard", 1);
    const result = await ask("one life only", { picks: ["pace:harder"] }, from);
    assert.deepEqual(result.spec.tuning, { ...from.tuning, lives: 1 });
    assert.match(result.changeSummary, /^Harder now: lives\.$/);
  });

  it("dressing a rival in a game without one changes nothing", async () => {
    const result = await ask("add sharks", { picks: ["rival:fisherman"], missing: ["sharks"] }, starterSpec("oars", 1));
    assert.equal(result.ok, false);
    assert.match(result.message, /sharks/);
  });

  it("every game takes every pace", async () => {
    for (const template of TEMPLATES) {
      for (const pace of ["easier", "harder", "slower", "faster"]) {
        const result = await ask(pace, { picks: [`pace:${pace}`] }, starterSpec(template.id, 1));
        assert.deepEqual(result.errors, [], `${template.id} ${pace}`);
      }
    }
  });

  it("the settings it may name belong to the game", () => {
    const names = changeSchema(templateInfo("hop")).properties.settings.items.properties.setting.enum;
    assert.deepEqual(names, ["durationS", "spacing", "width"]);
  });
});

describe("what the model calls missing", () => {
  it("only repeats things the player asked for that we don't have", () => {
    assert.deepEqual(readMissing(["dinosaur", "a volcano", "moon", "Dinosaur"], "a dinosaur chases me on the moon"), ["dinosaur"]);
    assert.deepEqual(readMissing(["zombies"], "shoot zombies", "sights"), []);
    assert.deepEqual(readMissing("snow", "snow"), []);
  });
  it("a place or creature we do have is not missing", () => {
    assert.deepEqual(readMissing(["jungle", "dinosaur"], "a dinosaur in the jungle", "lane_runner", { world: "forest" }), ["dinosaur"]);
  });
  it("does not move the game when what was asked for is missing", () => {
    const change = { isChange: true, missing: ["snow"] };
    assert.deepEqual(groundPicks({ world: "sunset" }, "make it snow", change), {});
    assert.deepEqual(groundPicks({ world: "forest" }, "a snowy forest", change), { world: "forest" });
  });
  it("does not restyle people nobody mentioned", () => {
    const read = { world: "moon", hero: "warrior_man", hero_hair: "long", rival_clothes: "red" };
    assert.deepEqual(groundPicks(read, "make it snow on the moon", { isChange: true }), { world: "moon" });
    assert.deepEqual(groundPicks(read, "box a man in red", { isChange: true }), { world: "moon", rival_clothes: "red" });
    assert.deepEqual(groundPicks({ hero: "warrior_man" }, "I want to look like a viking", { isChange: true }), { hero: "warrior_man" });
    assert.deepEqual(groundPicks({ hero_hair_colour: "grey", hero: "farmer_man" }, "an old farmer with gray hair", { isChange: true }), { hero_hair_colour: "grey", hero: "farmer_man" });
  });
  it("reads picks it knows and drops the rest", () => {
    assert.deepEqual(readPicks(["world:moon", "world:forest", "world:mars", "sky:blue", 7, null]), { world: "moon" });
  });
});

describe("when the small model can't answer", () => {
  it("falls back to keywords and says so", async () => {
    const provider = createSmallProvider({ log: quiet, ask: async () => { throw new Error("down"); } });
    const intent = await clarifyIdea({ idea: "punch pads" }, provider);
    const built = await generateGame({ idea: "punch pads", brief: intent.brief }, provider);
    assert.equal(intent.source, "fixture");
    assert.equal(built.ok, true);
    assert.equal(built.source, "fixture");
    assert.equal(built.spec.template, "pads");
  });

  it("stops asking until midnight UTC once the free allowance is used up", async () => {
    let time = Date.UTC(2026, 11, 23, 20);
    let calls = 0;
    const provider = createSmallProvider({ log: quiet, now: () => time, ask: async () => { calls += 1; throw Object.assign(new Error("3036"), { allowanceUsed: true }); } });
    await clarifyIdea({ idea: "punch pads" }, provider);
    const first = calls;
    await clarifyIdea({ idea: "punch pads" }, provider);
    assert.equal(calls, first);
    time = Date.UTC(2026, 11, 24, 0, 1);
    await clarifyIdea({ idea: "punch pads" }, provider);
    assert.ok(calls > first);
  });

  it("limits each visitor and everyone together", () => {
    let time = 0;
    const may = createLimit({ each: 2, all: 3, windowMs: 1000, now: () => time });
    assert.deepEqual([may("a"), may("a"), may("a"), may("b"), may("c")], [true, true, false, true, false]);
    time = 1000;
    assert.equal(may("a"), true);
  });
});

describe("the site's worker", () => {
  const post = (key, env, body = { model: SMALL_MODEL, input: {} }) => worker.fetch(new Request("https://taksh.psyblr.com/api/model", { method: "POST", headers: key ? { "x-model-key": key } : {}, body: JSON.stringify(body) }), env);
  const AI = { run: async () => ({ choices: [{ message: { content: '{"ok":true}' } }] }) };

  it("answers our server and nobody else", async () => {
    assert.equal((await post("secret", { MODEL_KEY: "secret", AI })).status, 200);
    assert.equal((await post("wrong", { MODEL_KEY: "secret", AI })).status, 404);
    assert.equal((await post(undefined, { AI })).status, 404);
  });

  it("passes on the code that says the allowance is used up", async () => {
    const env = { MODEL_KEY: "secret", AI: { run: async () => { throw new Error("3036: You have used up your daily free allocation of 10,000 neurons."); } } };
    const ask = askWorker({ url: "https://taksh.psyblr.com/api/model", key: "secret", send: (url, options) => worker.fetch(new Request(url, options), env) });
    await assert.rejects(ask({ system: "s", user: "u", schema: {} }), (error) => error.allowanceUsed === true);
  });

  it("carries a real answer back as data", async () => {
    const ask = askWorker({ url: "https://taksh.psyblr.com/api/model", key: "secret", send: (url, options) => worker.fetch(new Request(url, options), { MODEL_KEY: "secret", AI }) });
    assert.deepEqual(await ask({ system: "s", user: "u", schema: {} }), { ok: true });
  });
});
