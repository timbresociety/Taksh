# Taksh

Type a game idea, or pick one of twenty-one games, then play it with your body through a webcam. Every game is a template, so its world, characters and art style can all be changed.

Play it at https://taksh.psyblr.com.

Hosting: the Next.js server (pages and `/api`) runs on Cloud Run (`taksh`, us-central1, scales to zero) straight from `.next/standalone`, and Cloudflare Pages (`taksh`) serves `public/` and `.next/static`, forwarding every other request to Cloud Run through `cloudflare/_worker.js`. A push to `main` is picked up by the deploy poller on the build machine (`~/cf-deploy/sites/taksh.sh`), which builds once and deploys both. Server keys are Cloud Run env vars: `gcloud run services update taksh --region us-central1 --update-env-vars KEY=value`.

## Run it

```bash
npm install
npm run setup          # copies the MediaPipe runtime and fetches the pose models into public/
cp .env.example .env.local   # add MODEL_URL and MODEL_KEY to use the small model
npm run build && npm start   # or: npm run dev
```

Open http://localhost:3000. The input lab is at `/debug`, and the hand cursor test at `/debug/cursor`. `/debug/rig` shows the characters, and `/debug/stage?template=hop&world=moon&style=toon` plays any combination with its bot, and `&tune=waves:1,boss:1` sets tuning, so a boss can be looked at straight away.

Without a model the app matches keywords in the idea and says so on screen.

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests, plus regression tests on real-footage landmarks |
| `npm run models` | Lists the Claude models this project's credentials can reach |
| `npm run eval:small` | Scores the small model on plain-words ideas; `-- --keywords` scores the keyword reader |
| `npm run eval` | Runs the prompt set through the pipeline and saves results to `evals/results/` |
| `npm run eval -- --model <id>` | Runs the same set on a second model |
| `npm run e2e` | Plays every game with real key presses in headless Chrome, across every world and style, and measures the picture. Needs a server on port 3100: `npx next start -p 3100` |
| `npm run assets` | Rebuilds `public/assets` from the source packs. See `assets/README.md` |
| `npm run previews` | Recaptures the stills on the game shelf and pickers from the real renderer. Needs a running app: `PORT=3100 npm run previews`, or `ONLY=game-keeper` for one still |
| `npm run replay -- <trace.json>` | Replays a trace saved from the input lab |
| `npm run world:check -- <world>` | Checks a world's data, its road and its picture in every game and style, and writes a contact sheet to `e2e-shots/`. Needs a running app: `PORT=3100 npm run world:check -- mumbai` |

## The games

Each game is an original template with its own name, characters, art and levels. Each input is the nearest range-of-motion exercise.

| Template | Game | Your body | Keys |
| --- | --- | --- | --- |
| `lane_runner` | Local Dash | Side step, jump, squat, run on the spot | `←` `→` `↑` `↓` `F` |
| `hop` | Sky Hop | Squat to charge, stand to launch | Hold `Space` |
| `rally` | Baseline Rally | Overhead reach to toss, arm swing | `W` `A` `D` |
| `pads` | Pad Rounds | Jab, cross, hook, uppercut | `J` `K` `U` `I` |
| `bout` | Counter Bout | Punches, side lean, squat | `J` `K` `A` `D` `S` |
| `flyer` | Wing Beat | Lateral arm raise, then beat down | `Space` |
| `poses` | Mirror Match | Hold the pose your character shows | `1` to `0` |
| `guard` | Lane Guard | Side step, run on the spot | `←` `→` `F` |
| `matka` | Matka Beats | Slash left and right, jump and duck, on the beat | `←` `→` `↑` `↓` |
| `harmonium` | Harmonium Hop | One hand up, one leg lift | `D` `F` `J` `K` |
| `chop` | Chop Shop | Fast hand swipes through tossed fruit | `Space`, pointer aims |
| `blades` | Blade March | Slash left and right, jump, duck, guard, then a boss | `←` `→` `↑` `↓` `Space` |
| `keeper` | Last Line | Nine zones of a goal, one move each: a hand up on the diagonal, an arm out, a leg out, both hands up, fists to the chin, squat | `Q` `W` `E` / `A` `S` `D` / `Z` `X` `C` |
| `oars` | Koli Race | Pump your arms to row, bend sideways to steer | `Space`, hold `←` `→` |
| `rickshaw` | Auto Rally | Run on the spot for throttle, bend sideways to steer | `Space`, hold `←` `→` |
| `handi` | Dahi Handi | Jump to climb the tower, both hands up to steady it, jump from the top to smash the pot | `Space` `H` |
| `circuit` | Cardio Circuit | Twenty six exercises called one at a time, covering the whole move library | The key shown for each exercise |
| `sights` | Twin Sights | Ghouls walk up the road; each hand's aim circle shoots the ones on its own half of the screen, squat for a grenade, jump the rolling drum, then a boss | Pointer aims anywhere, `F` sends a sight to each half, `G` `Space` |
| `rangoli` | Rangoli Breaker | A tray on each hand keeps the ball in play until the pattern breaks | Pointer aims, `←` `→` |
| `dabba` | Dabba Catch | A hand reaches falling tiffins of its colour, and keeps clear of trouble | Pointer aims, `Space` |
| `popup` | Pop-Up Patrol | A hand reaches monkeys in windows and potholes before they hide | Pointer aims, `Space` |

Moves are locked to a small set that reads well from far back on a laptop camera: side step, jump, squat, one hand up, both hands up, one leg lift, slash in four directions, punch, guard and running on the spot. New games are built from these.

The first round of each game teaches its moves. A character shows each one on a loop with its key, with a white skeleton over it: the thick limb is the one that moves, and a thin line is the path it takes. The same white skeleton stands over the player's camera picture at their size, and their own tracked skeleton is yellow, so they match one to the other. A live meter shows how close they are, and a move that nearly fires is set to that player's range. In the boxing games the hero's arms follow the player's arms.

### Inputs

A game reads the body in five ways. There are no clicks, because the tracker can't see fingers, so anything aimed fires by itself.

| Input | What it reads | Used for |
| --- | --- | --- |
| Button | One move, fired once per rep | Every exercise the character can show, from a squat to a wood chop |
| Hold | How long a pose lasts | Squat to charge, guard to block |
| Speed | Beats per second over the last 1.5 s, on three limbs only: running legs, flapping arms, pumping arms | Going faster |
| Tilt | Leaning left or right, from -1 to 1 | Steering |
| Cursor | Each hand as its own pointer, or nothing when that hand is lost | Aiming, swiping, catching, with one hand or both |

`src/lib/motion/catalogue.js` lists every recorded clip against the move it shows. Mountain climbers, plank jacks, push-ups, sit-ups, bear crawls and inchworms are left out on purpose, because a front camera can't read them.

To add a world, follow [docs/new-world.md](docs/new-world.md).

A spec is `template + skin + tuning`. The skin picks one of nine worlds (downtown, forest, station, moon, village, sunset, mumbai, marine_drive, diwali), one of six art styles (bright, toon, neon, pixel, comic, clay), and the look of the hero and rival. Tuning is a set of bounded numbers per template. Levels come from a seed, so a model only ever chooses from these lists and can't produce something unplayable.

The camera only works on `http://localhost` or an HTTPS address. The `Network` address Next.js prints is plain HTTP, so browsers block the camera there. Another device needs an HTTPS address.

## The small model

A player types an idea, or asks for a change on the look screen or after a round, and **Llama 3.1 8B on Cloudflare Workers AI** sets the game up from what Taksh already has. It never writes a spec. It answers short questions by picking names off a list, and code does the rest:

1. **Which game?** One of the twenty-one, or one of the things a webcam can't follow (push-ups, two players), or "unclear", which asks the player one question.
2. **What does it look like?** A list of picks such as `world:moon` or `hero:fisherman`, empty when the idea says nothing about looks. Anything asked for that Taksh doesn't have is named, and the player is told.
3. **Code** reads the numbers ("30 seconds", "one life"), turns "harder" into settings inside each game's ranges, drops picks the player never mentioned, checks the spec, and writes the sentence about what changed by comparing the two games.

The lists are in `src/lib/pipeline/menu.js` and the prompts are `prompts/game.v1.md`, `look.v1.md` and `change.v1.md`. A new game needs a line in `GAME_LINES`; a test fails without it.

- **Cost:** nothing. The free plan gives 10,000 neurons a day; a new game takes about 12 and a change about 7, so roughly 800 games a day. It can't run up a bill: when the allowance is gone, Workers AI refuses until midnight UTC.
- **When it can't answer** (allowance used up, slow, or down), games come from keywords in `provider-fixture.js`, and the look screen says so. One visitor gets 30 requests in ten minutes before the same thing happens (`src/app/api/_shared.js`).
- **Where it runs:** the server on Cloud Run calls `/api/model` on the site's own Cloudflare worker, which holds the AI binding (`wrangler.jsonc`). Both hold the same secret, `MODEL_KEY`. The server also needs `MODEL_URL=https://taksh.psyblr.com/api/model`.

| `npm run eval:small`, 2026-12-23 | Small model | Keywords |
| --- | --- | --- |
| Ideas and changes used while writing the prompts | 57 of 68 | 14 of 68 |
| New ideas and changes, not used for tuning (`--cases evals/plain-words-unseen.json`) | 35 of 40 | 15 of 40 |

A call takes about 0.4 seconds. The scores are each set's first full run on these prompts; small fixes in code followed. On an earlier, longer form, Llama passed 51 of 68, Mistral Small 24B 30 (its answers often ran past the length limit, at ten times the cost) and Granite 4 Micro 3B 28 (it invented looks nobody asked for). Gemma 4 reasons before it answers, and its run was not finished. Llama 3.1 8B is not in Cloudflare's model catalogue any more, though it still runs, so if the logs show code 5028 pick another `SMALL_MODEL` and run the eval.

Setting `ANTHROPIC_API_KEY` without `MODEL_URL` uses Claude through the older `*.v2.md` prompts instead. That path has never been run with a real key.

## What was tested

**No person has played this on a webcam yet.** The FaceTime camera on the build machine was not used. Movement was tested by feeding video files to Chrome as a fake camera, which runs the real capture, local MediaPipe, calibration and gesture code.

**The exercises the new games depend on are only proven on synthetic bodies:** squat, lean, punch, hook, uppercut, swing, overhead reach, flap, arm pump, guard and all ten poses. Run the drill below before trusting them. Punches depend on MediaPipe's depth estimate, which is the weakest of these.

| Movement | Evidence | Result |
| --- | --- | --- |
| Burpee | Real footage, two people | 7 of 7 counted once, none lost tracking |
| Hand out | Real footage, arms during jumping jacks | Fires, but this is not a deliberate punch test |
| Step left and right | Real person's image panned by ffmpeg | Correct order, small sway ignored |
| Jump | Real person's image panned by ffmpeg | 2 of 2 |
| Kick, high knee | Synthetic bodies only | Passes in tests, unproven on real movement |
| Every new exercise above | Synthetic bodies only | Passes in tests, unproven on real movement |
| Holds and hovering count once | Synthetic bodies, confirmed to fail without hysteresis | Pass |

Also confirmed on the production build:

- Keyboard flow: every game played with real key presses, each in a different world and style so all nine worlds and six styles are covered, with each picture measured so a blank canvas fails. Also a full round, a revision with a measured change, an idea setting its world and style, one clarifying question, and an unsupported idea both accepted and changed.
- Camera flow on footage, through Lane Guard: calibration, tracking through a full round with no false pause, revise, and replay without recalibrating. The footage is burpees and jumping jacks, so it proves the path, not the new exercises. The pause and resume check from the first slice was not repeated on the new stage.
- Pose tracking reported 27 to 31 frames per second and about 15ms inference on the GPU delegate. Those figures came from headless Chrome on the build machine and a 640x360 feed. Measure again on the demo laptop.

## Measure on the demo laptop

1. Open `/debug`, start the camera, and stand two to three metres back.
2. Run the drill. Each move is prompted three times by default, or six for steadier numbers, and the lab shows how long it will take. "Core moves", "Cardio moves" and "Last Line moves" pick a set. The table counts missed inputs, double counts, wrong moves and moves between prompts.
3. Save the trace. It holds what was prompted, when, what fired, and the totals. A trace can be replayed with `npm run replay`. Traces are for local debugging and record a real body, so keep them in `traces/`, which git ignores. `test/traces/` holds only landmarks from openly licensed footage.
4. Tune `THRESHOLDS` in `src/lib/motion/gestures.js` if needed.
5. Open `/debug/cursor` and touch the 24 dots. It reports dots reached, dots missed and average time for each hand, on its own side and across the body, plus how much a still hand wobbles. Results save as `taksh-drill-cursor-*.json`, which git ignores.

## How it fits together

- `src/lib/spec`: the versioned `GameSpec` contract, its validator, revision comparison and starter specs.
- `src/lib/templates`: the games as pure logic with no drawing or camera, each with a bot, so they can all be played in a test.
- `src/lib/motion`: pose feed, calibration and gesture recognition. Thresholds scale to the player's torso length, or shoulder width when the hips are out of frame, and follow them as they drift closer or further. A punch reads MediaPipe's metric depth and the arm looking short in the image. A game listens only for the moves it binds, and arm games calibrate without seeing the legs.
- `src/lib/pipeline`: clarify, generate and revise, with validation and one repair attempt. Credentials stay on the server.
- `src/lib/stage`: the three.js renderer. `worlds.js` and `styles.js` are data plus one post-processing pass, `views/` draws each template, and `character.js` builds a rigged human whose 65-bone skeleton plays every clip in the animation library.

## Known limits

- None of the moves added for cardio and the rebuilt jab has been tried on a real person. They are tested on simulated bodies and on public footage of burpees and jumping jacks.
- Hand cursor lag and aim across the body have not been measured. Hands raised overhead leave the frame at normal playing distance.
- The base bodies come only in superhero proportions in the free tier, so sportswear is painted on in a shader, and the feet are painted rather than modelled as shoes.
- High knees and jumps are separate gestures, and both can bind to "up". A burpee counts when the hands reach the floor, not when the player stands back up.
- GPT and Google Flow image generation are not wired in. Art comes from the CC0 kits, and only 11 of the 82 CC0 Quaternius packs are in. See `assets/README.md`.
- The game rendering moved from Canvas 2D to three.js, because a human rig needs WebGL. The first load of a game fetches 12 to 15 MB of models.
- Pose inference runs on the main thread.
- The request limit is kept in one server's memory, so it resets when Cloud Run scales to zero.
- The small model can still pick the wrong game. The player can always change it or choose from the shelf.
