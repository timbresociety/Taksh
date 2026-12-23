// What the small model chooses from. It answers short questions by picking names off these lists, and
// the functions here turn the picks into a game spec. The arithmetic, the ranges and the words the
// player reads about a change are all done in code, so an 8-billion-parameter model is enough.
import { CLOTH_COLOURS, DEFAULT_HERO, DEFAULT_RIVAL, HAIR, HAIR_COLOURS, SKIN_TONES, SPEC_VERSION, STYLES, WORLDS } from "../spec/contract.js";
import { STARTER_LOOKS } from "../spec/starter.js";
import { BOSSES } from "../templates/bosses.js";
import { defaultTuning, templateInfo } from "../templates/index.js";
import { retune, timeOrSpeed } from "./retune.js";

// One line each, in the words players use. The pitches on the shelf describe the moves instead.
export const GAME_LINES = {
  lane_runner: "endless runner: run forward, change lanes, jump over and duck under things; chases, escapes, trains, subway, parkour",
  hop: "jump from platform to platform: squat to charge and leap; frogs, kangaroos, clouds, stepping stones, rooftops",
  rally: "tennis: swing an arm to return a ball; badminton, table tennis, squash, any racket sport",
  pads: "punch training: hit pads as they light up; reflexes, a punching bag, a boxing coach, no opponent hitting back",
  bout: "a boxing match against an opponent who hits back: punch, lean and duck; karate, fist fights, wrestling",
  flyer: "fly by flapping both arms through gaps; birds, dragons, planes, superheroes flying",
  poses: "copy the pose a character strikes and hold it; dancing, statues, yoga standing up, Bollywood steps",
  guard: "step side to side to catch good things and dodge bad ones; a simple goalkeeper, dodgeball, dodging lasers or meteors",
  matka: "rhythm game: slash clay pots on a drum beat; drums, dhol, music with swords or sabers",
  harmonium: "play a tune by lifting hands and legs as notes arrive; piano, keyboard, guitar, dance mat",
  chop: "slice flying fruit with fast hands and avoid firecrackers; ninja, cooking, chopping vegetables",
  blades: "sword fight against raiders from every side, then a boss; knights, samurai, monsters, Ravana, demons, dragons to slay",
  keeper: "a football goalkeeper who saves shots at nine zones of a goal with hands, legs and squats; penalty shootout",
  oars: "row a boat race by pumping the arms and leaning to steer; kayak, canoe, rowing, dragon boat",
  rickshaw: "drive through traffic by running on the spot and leaning; car, bike, taxi, racing, delivery driver",
  handi: "climb a human tower by jumping, steady it, and smash the pot at the top; climbing, dahi handi, pyramids",
  circuit: "workout: many exercises called one at a time, counting reps; cardio, aerobics, fitness class, HIIT, squats, jumping jacks",
  sights: "shoot by aiming a circle with each hand; zombies, ghouls, guns, aliens, archery, grenades, then a boss",
  rangoli: "keep a ball bouncing on a tray to break a pattern of tiles; brick breaker, pong, pinball",
  dabba: "catch falling things with the hand of the right colour; tiffins, fruit falling, eggs, presents, juggling without objects",
  popup: "hit things that pop up before they hide; whack-a-mole, monkeys, reaction game, catching bugs or ghosts",
};

// Ideas the camera can't follow sit on the same list as the games, because a small model is much
// better at matching an idea to a line than at judging whether something is possible.
export const BLOCKERS = {
  floor_exercise: { line: "push-ups, planks, sit-ups, crawling, anything lying down or with hands on the floor", says: "floor exercises", sure: /\b(push|sit|press)[ -]?ups?\b|\bplanks?\b|\bcrunches\b/i },
  swimming: { line: "swimming: backstroke, butterfly, diving", says: "swimming strokes", sure: /\b(swim\w*|backstroke|breaststroke|butterfly stroke)\b/i },
  upside_down: { line: "handstands, cartwheels, backflips, somersaults, gymnastics", says: "inverted moves", sure: /\b(hand ?stands?|head ?stands?|back ?flips?|front ?flips?|cartwheels?|somersaults?)\b/i },
  second_person: { line: "two real people playing together: me and my friend, my sister and I, two players, multiplayer, co-op", says: "playing with a second person", sure: /\b(two|2)[ -]?players?\b|\bmultiplayer\b|\bco-?op\b|\b(against|versus|vs|with) (a friend|my (friends?|wife|husband|brother|sister|son|daughter|kids?|mom|mum|dad|partner|girlfriend|boyfriend))\b(?!')/i },
  held_object: { line: "real equipment in the hands: dumbbells, kettlebells, a real ball, a skipping rope", says: "tracking objects you hold", sure: /\b(dumbbells?|kettlebells?|barbells?)\b/i },
  fingers_or_face: { line: "fingers, typing, blinking, eyes, mouth, face or voice", says: "reading fingers, faces or voices" },
};

// Some words leave no doubt, so they don't wait on the model's opinion.
export const surelyBlocked = (words) => Object.values(BLOCKERS).find((blocker) => blocker.sure?.test(words));

// Whole people, so a model never has to match hair to a body.
const CAST = {
  sportswoman: { line: "a woman in sportswear", look: { body: "athlete-female", hair: "buns" } },
  sportsman: { line: "a man in sportswear", look: { body: "athlete-male", hair: "simple-parted" } },
  warrior_woman: { line: "a woman in a hooded ranger outfit: archer, elf, ninja, thief, warrior", look: { body: "ranger-female", hair: "long" } },
  warrior_man: { line: "a man in a hooded ranger outfit: archer, ninja, knight, warrior", look: { body: "ranger-male", hair: "simple-parted" } },
  farmer_woman: { line: "a woman in simple village clothes: farmer, grandmother, old woman", look: { body: "peasant-female", hair: "long" } },
  farmer_man: { line: "a man in simple village clothes: farmer, grandfather, old man", look: { body: "peasant-male", hair: "simple-parted" } },
  dabbawala: { line: "a Mumbai lunchbox carrier", look: { body: "dabbawala", hair: "none" } },
  fisherman: { line: "a Koli fisherman, sailor, pirate", look: { body: "fisherman", hair: "simple-parted" } },
};
const named = (names, values) => Object.fromEntries(names.map((name, index) => [name, values[index]]));
const CLOTHES = named(["red", "blue", "green", "yellow", "purple", "white", "navy", "black"], CLOTH_COLOURS);
const HAIR_TINTS = named(["black", "dark_brown", "brown", "ginger", "blond", "grey", "pink"], HAIR_COLOURS);
const SKINS = named(["light", "tan", "brown", "dark"], SKIN_TONES);
const PACES = { easier: "gentler overall", harder: "tougher overall", slower: "more time, slower things", faster: "less time, faster things" };

const ids = (items) => items.map((item) => item.id);
const bossGame = (template) => "boss" in template.tuning;
const lines = (table) => Object.entries(table).map(([id, value]) => `- ${id}: ${value.line ?? value}`).join("\n");

// The settings of one game, in units a person says out loud: seconds, never milliseconds.
const inSeconds = (field) => field.unit === "ms";
export function settingLines(template, tuning = defaultTuning(template)) {
  return Object.entries(template.tuning)
    .filter(([key]) => key !== "boss")
    .map(([key, field]) => {
      const say = (value) => (inSeconds(field) ? value / 1000 : value);
      return `- ${key}: ${field.label}, now ${say(tuning[key])}, from ${say(field.min)} to ${say(field.max)}${inSeconds(field) ? " seconds" : field.unit === "s" ? " seconds" : field.unit ? ` ${field.unit}` : ""}`;
    })
    .join("\n");
}

export const gamesText = () => lines(GAME_LINES);
export const blockersText = () => lines(BLOCKERS);

// Other words players use for each world and style, on top of the blurb the shelf shows.
const ALSO = {
  downtown: "city, urban, skyscrapers, streets", forest: "jungle, woods, nature, trees", station: "space station, spaceship, sci-fi, outer space, galaxy", moon: "space, lunar, planet, night sky",
  village: "medieval, feudal, castle, old town, countryside", sunset: "park, evening, dusk, garden", mumbai: "Bombay, Bandra, India, market, traffic", marine_drive: "beach, sea, ocean, coast, seaside, evening", diwali: "festival, night, lights, celebration",
  bright: "realistic, colourful", toon: "cartoon, anime, manga", neon: "cyberpunk, glowing, tron, disco", pixel: "retro, 8-bit, old arcade", comic: "comic book, superhero, noir, pop art", clay: "claymation, plasticine, stop motion",
};
const described = (items) => Object.fromEntries(items.map((item) => [item.id, `${item.blurb}; ${ALSO[item.id]}`]));

// Everything about a game except which one it is, as flat "kind:choice" names. One short list of picks
// that starts empty keeps a small model from filling in things nobody asked for.
const PICKS = {
  world: { lines: described(WORLDS) },
  style: { lines: described(STYLES) },
  hero: { about: "who the player is", lines: Object.fromEntries(Object.entries(CAST).map(([id, item]) => [id, item.line])) },
  hero_clothes: { ids: Object.keys(CLOTHES) },
  hero_hair: { ids: HAIR },
  hero_hair_colour: { ids: Object.keys(HAIR_TINTS) },
  hero_skin: { ids: Object.keys(SKINS) },
  rival: { about: "who the opponent is", same: "hero", ids: Object.keys(CAST) },
  rival_clothes: { ids: Object.keys(CLOTHES) },
  rival_hair: { ids: HAIR },
  rival_hair_colour: { ids: Object.keys(HAIR_TINTS) },
  boss: { about: "only in the sword and shooting games", lines: { ravana: "the ten-headed king", kumbhakarna: "the sleeping giant", serpent: "the sea serpent of the monsoon" } },
  pace: { lines: PACES },
};
const pickIds = (kind) => PICKS[kind].ids ?? Object.keys(PICKS[kind].lines);
const PICK_IDS = Object.keys(PICKS).flatMap((kind) => pickIds(kind).map((id) => `${kind}:${id}`));

export function picksText() {
  return Object.entries(PICKS).map(([kind, { about, same, lines: described, ids: plain }]) => {
    const head = `${kind}${about ? ` (${about})` : ""}`;
    if (same) return `${head}: the same people as ${same}`;
    return described ? `${head}:\n${Object.entries(described).map(([id, line]) => `- ${kind}:${id} = ${line}`).join("\n")}` : `${head}: ${plain.map((id) => `${kind}:${id}`).join(", ")}`;
  }).join("\n");
}

// Turns ["world:moon", "hero:fisherman"] into { world: "moon", hero: "fisherman" }. The first pick of a kind wins.
export function readPicks(picks) {
  const read = {};
  for (const pick of Array.isArray(picks) ? picks : []) {
    if (typeof pick !== "string" || !PICK_IDS.includes(pick)) continue;
    const [kind, id] = pick.split(":");
    read[kind] ??= id;
  }
  return read;
}

// A small model likes to restyle people nobody mentioned. A colour or a hairstyle has to be in the
// player's words, and in a change so does the person, unless they say they want to look like someone.
const ANOTHER_LOOK = /\b(make me|turn me|i want to be|look like|looks? like|dress(ed)?|wear\w*|outfit|clothes|costume|character|hero|rival|opponent)\b/i;
const COMMON = new Set(["woman", "man", "old", "sportswear", "simple", "village", "clothes", "outfit", "hooded", "lunchbox"]);
const wordsOf = (line) => line.toLowerCase().split(/[^a-z]+/).filter((word) => word.length > 2 && !COMMON.has(word));
export function groundPicks(read, words, { isChange = false, missing = [] } = {}) {
  const said = words.toLowerCase().replace(/gray/g, "grey").replace(/golden/g, "blond");
  const mentions = (line) => wordsOf(line).some((word) => new RegExp(`\\b${word}`).test(said));
  return Object.fromEntries(Object.entries(read).filter(([kind, id]) => {
    if (/_(clothes|hair|hair_colour|skin)$/.test(kind)) return id.split(/[_-]/).some((part) => said.includes(part));
    if (isChange && (kind === "hero" || kind === "rival")) return ANOTHER_LOOK.test(said) || mentions(CAST[id].line);
    // "Make it snow" is not a request for the nearest thing to snow.
    if (isChange && missing.length && (kind === "world" || kind === "style")) return mentions(`${id.replace("_", " ")} ${PICKS[kind].lines[id]}`);
    return true;
  }));
}

const text = (maxLength) => ({ type: "string", maxLength });
const choice = (values) => ({ type: "string", enum: values });
const object = (properties) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const missing = { type: "array", items: text(40), maxItems: 3 };
const picks = { type: "array", items: choice(PICK_IDS), maxItems: 8 };
const GAME_IDS = Object.keys(GAME_LINES);

// The order the fields come in matters: the model says what the body does before it picks a game.
export const GAME_SCHEMA = object({ moves: text(80), pick: choice([...GAME_IDS, ...Object.keys(BLOCKERS), "unclear"]), closest: choice(GAME_IDS), title: text(40) });
export const LOOK_SCHEMA = object({ picks, missing });
export const changeSchema = (template) => object({ game: choice(["keep", ...GAME_IDS]), picks, settings: settingsList(template), missing });

const settingsList = (template) => ({
  type: "array",
  maxItems: 4,
  items: object({ setting: choice(Object.keys(template.tuning).filter((key) => key !== "boss")), value: { type: "number" } }),
});

const labelOf = (table, value) => Object.entries(table).find(([, item]) => item === value)?.[0];
const castOf = (look) => Object.entries(CAST).find(([, item]) => item.look.body === look.body)?.[0];
const personLine = (look) => `${castOf(look)}, ${labelOf(CLOTHES, look.top) ?? "other"} clothes, ${labelOf(HAIR_TINTS, look.hairColour) ?? "other"} ${look.hair} hair, ${labelOf(SKINS, look.skinTone) ?? "other"} skin`;

export function currentText(spec) {
  const template = templateInfo(spec.template);
  return [
    `game: ${spec.template}`,
    `world: ${spec.skin.world}`,
    `style: ${spec.skin.style}`,
    `hero: ${personLine(spec.skin.hero)}`,
    `rival: ${personLine(spec.skin.rival)}`,
    bossGame(template) && `boss: ${BOSSES[spec.tuning.boss - 1].id}`,
    `settings:\n${settingLines(template, spec.tuning)}`,
  ].filter(Boolean).join("\n");
}

const pick = (table, key) => (typeof key === "string" && Object.hasOwn(table, key) ? table[key] : null);

function dress(look, order, who) {
  const cast = pick(CAST, order?.[who]);
  const top = pick(CLOTHES, order?.[`${who}_clothes`]);
  const hair = order?.[`${who}_hair`];
  const hairColour = pick(HAIR_TINTS, order?.[`${who}_hair_colour`]);
  const skinTone = pick(SKINS, order?.[`${who}_skin`]);
  return {
    ...look,
    ...cast?.look,
    ...(HAIR.includes(hair) && { hair }),
    ...(top && { top }),
    ...(hairColour && { hairColour }),
    ...(skinTone && { skinTone }),
  };
}

// Two people in the same clothes can't be told apart in a fight.
function tellApart(hero, rival) {
  if (hero.body !== rival.body || hero.top !== rival.top) return rival;
  return { ...rival, top: hero.top === CLOTHES.blue ? CLOTHES.red : CLOTHES.blue };
}

const clampTo = (field, value) => {
  const inRange = Math.min(field.max, Math.max(field.min, value));
  return field.whole ? Math.round(inRange) : Number(inRange.toFixed(3));
};

function applySettings(template, tuning, settings) {
  const next = { ...tuning };
  for (const item of Array.isArray(settings) ? settings : []) {
    const field = Object.hasOwn(template.tuning, item?.setting) && item.setting !== "boss" ? template.tuning[item.setting] : null;
    if (!field || typeof item.value !== "number" || !Number.isFinite(item.value)) continue;
    // Settings are shown in seconds, but a small model sometimes answers in milliseconds anyway.
    const saidInSeconds = inSeconds(field) && item.value * 1000 <= field.max * 10;
    next[item.setting] = clampTo(field, saidInSeconds ? item.value * 1000 : item.value);
  }
  return next;
}

function applyPace(template, tuning, pace) {
  if (!Object.hasOwn(PACES, pace)) return tuning;
  const fields = Object.entries(template.tuning).filter(([key]) => key !== "boss");
  const timed = fields.filter(([, field]) => timeOrSpeed(field));
  const aboutTime = pace === "slower" || pace === "faster";
  return retune(tuning, pace === "harder" || pace === "faster", aboutTime && timed.length ? timed : fields);
}

function applyBoss(template, tuning, boss) {
  const index = BOSSES.findIndex((item) => item.id === boss);
  return index >= 0 && bossGame(template) ? { ...tuning, boss: index + 1 } : tuning;
}

const asList = (tuning) => Object.entries(tuning).map(([key, value]) => ({ key, value }));
const validId = (items, id) => items.some((item) => item.id === id);
export const seedFrom = (words) => [...words].reduce((seed, letter) => (seed * 31 + letter.charCodeAt(0)) % 100000, 7);

const cleanTitle = (title) => (typeof title === "string" ? title.replace(/[\s"“”<>{}]+/g, " ").trim().slice(0, 40) : "");

// An order can come back from a browser, so everything in it is looked up, never trusted.
export function specFromOrder(order, templateId, idea, settings = []) {
  const template = templateInfo(templateId);
  const looks = STARTER_LOOKS[template.id];
  const world = validId(WORLDS, order?.world) ? order.world : looks.world;
  const style = validId(STYLES, order?.style) ? order.style : looks.style;
  const hero = dress(DEFAULT_HERO, order, "hero");
  const paced = applyPace(template, defaultTuning(template), order?.pace);
  const tuning = applyBoss(template, applySettings(template, paced, settings), order?.boss);
  return {
    specVersion: SPEC_VERSION,
    template: template.id,
    title: cleanTitle(order?.title) || `${WORLDS.find((item) => item.id === world).label} ${template.name}`,
    objective: template.pitch,
    seed: seedFrom(idea),
    skin: { world, style, hero, rival: tellApart(hero, dress(DEFAULT_RIVAL, order, "rival")) },
    tuning: asList(tuning),
  };
}

export function specFromChange(spec, change) {
  const next = structuredClone(spec);
  const template = templateInfo(change.game) ?? templateInfo(spec.template);
  if (template.id !== spec.template) {
    Object.assign(next, { template: template.id, objective: template.pitch, title: template.name, tuning: defaultTuning(template) });
  }
  if (validId(WORLDS, change.world)) next.skin.world = change.world;
  if (validId(STYLES, change.style)) next.skin.style = change.style;
  next.skin.hero = dress(spec.skin.hero, change, "hero");
  // Most games have no rival on screen, so dressing one would be a change nobody can see.
  if (template.rival) next.skin.rival = tellApart(next.skin.hero, dress(spec.skin.rival, change, "rival"));
  // A setting named in numbers beats a general "harder", so it is applied last.
  const settings = template.id === spec.template ? change.settings : [];
  next.tuning = applyBoss(template, applySettings(template, applyPace(template, next.tuning, change.pace), settings), change.boss);
  return next;
}

const joined = (parts) => (parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0]);

// Says what changed by looking at the two games, so the words can't claim more than happened.
export function describeChange(before, after) {
  const notes = [];
  const template = templateInfo(after.template);
  if (before.template !== after.template) notes.push(`This is ${template.name} now.`);
  if (before.skin.world !== after.skin.world) notes.push(`Moved to ${WORLDS.find((item) => item.id === after.skin.world).label}.`);
  if (before.skin.style !== after.skin.style) notes.push(`Drawn in the ${STYLES.find((item) => item.id === after.skin.style).label} style.`);
  for (const [who, says] of [["hero", "your character"], ["rival", "your rival"]]) {
    if (JSON.stringify(before.skin[who]) !== JSON.stringify(after.skin[who]) && (who === "hero" || template.rival)) notes.push(`New look for ${says}.`);
  }
  if (before.template === after.template) {
    if (before.tuning.boss !== after.tuning.boss) notes.push(`The boss is ${BOSSES[after.tuning.boss - 1].name}.`);
    const moved = Object.keys(template.tuning).filter((key) => key !== "boss" && Math.abs(before.tuning[key] - after.tuning[key]) > 0.0005);
    if (moved.length) {
      const names = moved.map((key) => template.tuning[key].label.toLowerCase());
      const harder = moved.map((key) => (after.tuning[key] > before.tuning[key]) === template.tuning[key].higherIsHarder);
      const verdict = harder.every(Boolean) ? "Harder now" : harder.some(Boolean) ? "Changed" : "Easier now";
      notes.push(names.length > 3 ? `${verdict}: ${names.length} settings changed.` : `${verdict}: ${joined(names)}.`);
    }
  }
  return notes.join(" ");
}

// Numbers are read here, because "30 seconds" and "one life" are easy for code and hard for a small model.
const NUMBERS = { a: 1, an: 1, one: 1, single: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, "forty-five": 45, forty: 40, fifty: 50, sixty: 60, ninety: 90 };
const COUNTED = { waves: "waves?", target: "points?", pots: "pots?", sets: "sets?", reps: "reps?", patterns: "patterns?", grenades: "grenades?", shots: "shots?", legs: "legs?", lives: "li(?:fe|ves)" };
const amountOf = (words, noun) => {
  const found = new RegExp(`\\b(?:(\\d+(?:\\.\\d+)?)[\\s-]*|(${Object.keys(NUMBERS).sort((x, y) => y.length - x.length).join("|")})[\\s-]+)(?:more\\s+)?(${noun})\\b`, "i").exec(words);
  if (!found || /more\s/i.test(found[0])) return null;
  return found[1] ? Number(found[1]) : NUMBERS[found[2].toLowerCase()];
};
export function readNumbers(template, words) {
  const settings = [];
  const seconds = amountOf(words, "s|secs?|seconds?");
  const minutes = amountOf(words, "m|mins?|minutes?");
  const length = minutes ? minutes * 60 + (seconds ?? 0) : seconds;
  // "2 seconds of warning" is about the warning, not the length of the round.
  if (length && template.tuning.durationS && !/warning|between|react/i.test(words)) settings.push({ setting: "durationS", value: length });
  for (const [key, noun] of Object.entries(COUNTED)) {
    const value = Object.hasOwn(template.tuning, key) ? amountOf(words, noun) : null;
    if (value !== null) settings.push({ setting: key, value });
  }
  return settings;
}

// "One life only" is about lives, so it should not also make everything else harder.
export const asksForPace = (words) => /hard|eas(y|ier)|tough|gentl|brutal|slow|fast|quick|tir|exhaust|bor(ed|ing)|challeng|difficult|keep up/i.test(words);

// A setting the model moved only counts if the player named it; "make it snow" is not about any of them.
const PLAIN = new Set(["time", "before", "between", "from", "share", "round", "each", "with"]);
export function namedSettings(template, settings, words) {
  const said = words.toLowerCase();
  const named = (key) => (template.tuning[key]?.label ?? "").toLowerCase().split(/[^a-z]+/).some((word) => word.length > 3 && !PLAIN.has(word) && said.includes(word.replace(/s$/, "")));
  return (Array.isArray(settings) ? settings : []).filter((item) => named(item?.setting));
}

// The model may only call something missing if the player asked for it and the menu doesn't have it.
const AVAILABLE = new Set([...ids(WORLDS), ...ids(STYLES), ...ids(BOSSES), ...Object.keys(CAST), ...Object.keys(CLOTHES), ...HAIR, ...Object.keys(HAIR_TINTS), ...Object.keys(GAME_LINES)].map((id) => id.replace(/[_-]/g, " ")));
export function readMissing(list, request, templateId, read = {}) {
  const asked = request.toLowerCase();
  const stem = (word) => word.replace(/(ing|ies|es|s|y)$/, "");
  // "Jungle" is covered once the forest is picked, and "zombies" by a game that has them.
  const covered = [GAME_LINES[templateId], ...Object.entries(read).map(([kind, id]) => PICKS[kind]?.lines?.[id])].filter(Boolean).join(" ").toLowerCase();
  return [...new Set((Array.isArray(list) ? list : [])
    .filter((item) => typeof item === "string")
    .map((item) => item.toLowerCase().replace(/[^\p{L}\p{N}' -]/gu, " ").replace(/_/g, " ").replace(/^\s*(an?|the)\s+/, "").replace(/\s+/g, " ").trim())
    .filter((item) => !/^(night|day|morning|evening|afternoon)( ?time)?$/.test(item))
    .filter((item) => item.length > 2 && item.length <= 40 && !AVAILABLE.has(item))
    .filter((item) => item.split(" ").some((word) => word.length > 2 && asked.includes(stem(word))))
    .filter((item) => !item.split(" ").some((word) => word.length > 3 && covered.includes(stem(word)))))].slice(0, 3);
}
