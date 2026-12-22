# Taksh

Type a game idea, or pick one of twenty-one games, then play it with your body through a webcam. Every game is a template, so its world, characters and art style can all be changed. Games are generated on 0G Private Computer, inside a TEE. A published game is an ENSv2 name on Sepolia, and its records are the game. Scores, shared games and each day's challenge are stored on Arkiv (see [Arkiv](#arkiv)).

Play it at https://taksh-8kq.pages.dev.

Hosting: the Next.js server (pages and `/api`) runs on Cloud Run (`taksh`, us-central1, scales to zero) straight from `.next/standalone`, and Cloudflare Pages (`taksh`) serves `public/` and `.next/static`, forwarding every other request to Cloud Run through `cloudflare/_worker.js`. A push to `main` is picked up by the deploy poller on the build machine (`~/cf-deploy/sites/taksh.sh`), which builds once and deploys both. Server keys are Cloud Run env vars: `gcloud run services update taksh --region us-central1 --update-env-vars KEY=value`.

## Run it

```bash
npm install
npm run setup          # copies the MediaPipe runtime and fetches the pose models into public/
cp .env.example .env.local   # add OG_API_KEY (or ANTHROPIC_API_KEY) for real generation
npm run build && npm start   # or: npm run dev
```

Open http://localhost:3000. The input lab is at `/debug`, and the hand cursor test at `/debug/cursor`. `/debug/rig` shows the characters, and `/debug/stage?template=hop&world=moon&style=toon` plays any combination with its bot, and `&tune=waves:1,boss:1` sets tuning, so a boss can be looked at straight away. `/debug/record` records a 60-second webcam clip of the moves, with cues on screen, to stand in for a camera in `scripts/camera-play.mjs` (convert it with `ffmpeg -i taksh-moves.mp4 -q:v 4 -f mjpeg clip.mjpeg`).

Without a key the app runs on fixtures and says so on screen. Fixtures match keywords against the game templates, so they exercise the runtime and UI but show nothing about how well a model reads an idea.

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests, plus regression tests on real-footage landmarks |
| `npm run models` | Lists the Claude models this project's credentials can reach |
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

### Using an iPhone as the camera

A laptop camera often sees only your head and shoulders. An iPhone across the room can see all of you. On a Mac, macOS Continuity Camera makes the phone an ordinary camera:

1. Sign in to the same Apple ID on both, with Wi-Fi and Bluetooth on.
2. Stand the phone up in landscape about two metres away, rear camera facing you, and lock it. macOS only shows the phone to browsers while it is in this pose, so a phone in your hand or flat on the desk won't appear.
3. Open Taksh in Safari. On the calibrate screen, choose the iPhone under **Camera**. The list updates by itself when the phone appears. The choice is saved in this browser, and if that camera is gone next time, Taksh opens the default one.

| Browser | iPhone camera |
|---|---|
| Safari on macOS 13+ | Yes, through Continuity Camera. Tested |
| Chrome on macOS | Not reliably. On the build Mac (macOS 26.5, Chrome 156) Chrome listed only the FaceTime camera while macOS and Safari had the iPhone. Use Safari |
| Any browser on Windows or Linux | No. Continuity Camera is Mac only |
| Safari on the iPhone itself | Not supported yet. The screen is too small to read from two metres back |

Players who never open the menu get the same front camera at 1280x720 and 30 fps as before.

## Model and prompts

Games are generated on **0G Private Computer** with `glm-5.3`, on the `private` trust tier. Request IDs, root hashes and a line-by-line check against the 0G prize text are in `docs/0g-judging.md`. Only TeeML providers can serve those requests, so the model runs inside a TEE and the prompt never leaves the enclave. The provider is `src/lib/pipeline/provider-0g.js`. It calls the 0G Router (`https://router-api.0g.ai/v1`, OpenAI-compatible) with plain `fetch` and needs no SDK.

The idea can also be spoken. "Say it" records up to 15 s in the browser, and `/api/transcribe` sends it to `whisper-large-v3` on the same private tier. The words land in the idea box to read and fix before "Make my game". A 4 s idea costs $0.00052. The button shows only when 0G is the provider. The route refuses non-audio and anything over 1 MB, and allows 20 a minute.

- **Order.** The app picks 0G when `OG_API_KEY` is set, then Claude, then labelled fixtures. `TAKSH_PROVIDER=0g|claude|fixture` forces one. `OG_MODEL` changes the model, which must have a TeeML provider. If 0G is set up but its check fails, `/api/status` says why in `fallbackReason`, and the app tries 0G again a minute later.
- **Receipts.** Every reply carries `x_0g_trace` with a request ID, the provider's on-chain address and the cost. The pipeline returns these as `traces`, and the brief and result screens show the call count, total cost and last request ID.
- **Request shape.** Strict JSON schema output, thinking off, and a price ceiling on every call (`X-0G-Provider-Max-Price-Usd-*`). A `402` (empty balance), `429` or `503` becomes a message the player can act on. `429`, `502` and `503` are retried once.
- **Today's challenge.** The first request of each UTC day sends that day's theme through the same generate pipeline on the private tier, validates the spec and stores it on Arkiv with 0G's request ID. The home card shows that ID. Everyone plays that one game and posts to that day's board. Code: `src/lib/daily/`.
- **Next level.** After a run, "Next level, designed by 0G" sends the game and the player's last 5 runs to `/api/level`. The model returns new tuning and a reason for each change, and the brief shows each setting's old and new value, the reason and the 0G request ID. A loss eases the level and a clean win makes it harder. Runs are kept in memory, so a reload starts the history again. Prompt: `prompts/level.v1.md`.
- **What breaks without 0G.** Taksh can't turn an idea into a game. You're left with 13 starter games and keyword fixtures. Today's challenge becomes a starter game picked from the date, the card says so, and no request ID is shown.

Eval on 2026-11-06 (`npm run eval -- --provider 0g`, 20 cases, saved in `evals/results/`):

| Setting | Passed | Generate time | Cost per game |
| --- | --- | --- | --- |
| Thinking on, no colour pattern | 7/20 | 21 to 113 s | about $0.014 |
| Thinking off, `#rrggbb` pattern in the schema | 17/20 | 5 to 12 s | about $0.003 |

With thinking on, 8 of 20 games failed validation on the first try, all because of colours that weren't `#rrggbb`. Each one needed a repair call. The three cases still failing are judgment calls. One idea got a question when it should have become a game, one became a game when it needed a question, and one became a game when it should have been marked unsupported.

- Prompts: `prompts/intent.v3.md`, `prompts/generate.v2.md`, `prompts/revise.v2.md`. Versions are set in `src/lib/pipeline/prompts.js`. The list of templates, worlds, styles and tuning ranges is injected from `src/lib/spec/contract.js`.
- The Claude path (`provider-claude.js`, default `claude-opus-5-5`) still works with `ANTHROPIC_API_KEY`. It hasn't been run since the colour pattern was added to the shared schema.

## 0G rivals in Counter Bout and Last Line

With 0G connected, the Counter Bout rival only throws shots its 0G brain planned. This is our Physical AI entry, written up against the track's requirements in `docs/physical-ai.md`. Every few seconds the browser sends the fight so far to `/api/rival/decide`: health, time left, and which recent shots the player dodged. `glm-5.3` on the private tier returns the next three shots, a taunt and a read on the player. Each decision costs about $0.0004 and takes 3 to 5 s. The rival asks again while one shot is still queued.

Last Line's striker works the same way. 0G picks which of the nine goal zones to shoot at next, from which zones the keeper saved and which went in. With no plan the striker waits rather than pick a zone itself.

- **Safe stop.** If 0G errors, takes over 9 s or sends no usable move, no plan arrives, so the rival keeps its guard up and throws nothing. It never makes up a shot. While any plan is on its way the rival keeps moving (footwork, a bob, a slow circle) so it never looks frozen, and the HUD says "Rival thinking on 0G…". That motion never picks or throws a shot.
- **Episode log.** `GameSession` records every step's dt, every move and every plan. At the end of a round, `/api/rival/episode` checks each plan against what 0G really returned (by request ID, single use), replays the round, and uploads it to 0G Storage on Galileo testnet. The result screen shows the root hash.
- **Player moves.** The player's keys come from the browser, so the server doesn't take the score on trust. It stores the score from its own replay. It also refuses a round if its decisions come from more than one round ID, if it stops before the round ended, if it leaves out a plan 0G served in time to be played (judged on the server clock), if the game clock runs ahead of the server clock (a fast-forwarded round), if it arrives more than 5 minutes after ending, or if more than 2 dodges land under 120 ms after the windup shows. While the rival guards for lack of a plan, punches don't land, so a browser that stops asking 0G gains nothing. A bot playing at human speed still gets through. Stopping that needs inputs signed on the server as they happen.
- **Ledger.** What 0G returned for each round is kept on Arkiv (`taksh.rival.decisions.v1`), so whichever server instance gets the upload can check it. A stored round gets a `taksh.rival.spent.v1` entity and can't be stored twice. Without `ARKIV_PRIVATE_KEY` the ledger stays in memory, which works on one server.
- **Replay.** `npm run replay-episode -- <rootHash>` downloads the episode with Merkle proof checking, plays it again from the seed, and exits 1 if the score differs.

First stored round (2026-11-06), writer `0x07996A4De073dD64219fb84e05FA048145802aa2`:

| | |
| --- | --- |
| Root hash | `0xd17bfb19d7ae5c2090b8a98aa81abf5e40466d1771372435e973d958aa9dcc7b` |
| Upload tx | [`0x4f56b07a…58bc76`](https://chainscan-galileo.0g.ai/tx/0x4f56b07ab69d300da7783ce7f6de9d398601d4ca33cf7cd7c0899cae0858bc76) |
| 0G decisions | `f3c65784-25cc-4088-a959-d6eda4a6eb5f`, `23aeeff2-d81b-4a5d-aa6d-6e6339d63471` |
| Replay | 873 steps, win, score 3000, matches the stored result |

The rival's second read was "Never dodges left; leads with same head-side tell." The test player never leaned right, and the rival kept throwing left.

## What was tested

**No person has played this on a webcam yet.** The FaceTime camera on the build machine was not used. Movement was tested by feeding video files to Chrome as a fake camera, which runs the real capture, local MediaPipe, calibration and gesture code.

**The exercises the new games depend on are only proven on synthetic bodies:** squat, lean, punch, hook, uppercut, swing, overhead reach, flap, arm pump, guard and all ten poses. Run the drill below before trusting them. Punches depend on MediaPipe's depth estimate, which is the weakest of these.

**Straight punches go at the screen.** The old rule was to never ask for a punch straight at the camera, because the camera reads depth worst, and to send punches out slightly to the side instead. The owner overrode it on 2026-11-07: a jab and a cross go toward the screen, as in real boxing, and Pad Rounds holds their pads in front of the player. Depth is still hard to read, so a punch also counts from what the image shows: from a guard, the elbow comes up fast behind the fist to shoulder height and the forearm looks short. A fist going out to the side from guard still counts too.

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

## Games as ENS names

Every published game is an ENSv2 subname on Sepolia, such as `moon-hop.taksh-games.eth`, and the game itself is stored in that name's text records. `/play/<name>` resolves the name through the ENS Universal Resolver on every visit, rebuilds the spec from the records, runs it through `src/lib/spec/validate.js` and loads it. There is no copy of a published game anywhere else, so a name that stops resolving is a game that stops loading.

`/name/<name>` shows what ENSv2 says about any name under .eth, read live on every visit (`inspectName` in `src/lib/ens/chain.js`): each registry on the way down from the .eth registry, the token's owner, expiry and role bitmap, whether the registry holding it is emancipated, its resolver, the owner's resolver roles, every record, and which text keys the Taksh server wallet may write. The play page, the publish panel and the rival's result panel link to it. `/play/<name>` for a name with no game, such as the rival's, opens it instead. `docs/ens-judging.md` maps each ENSv2 feature to its code and a Sepolia transaction.

Records on each game name:

| Key | Holds |
| --- | --- |
| `taksh.spec` | The spec as JSON, minus the five fields below that have their own record. About 400 bytes for a starter game |
| `taksh.template`, `taksh.world`, `taksh.style`, `taksh.title` | Single fields, readable in any ENS app. An owner who changes `taksh.world` to `moon` there moves the game to the moon |
| `description` | The objective |
| `url` | The `/play` link. Written only when the publishing server is public or `TAKSH_URL` is set, so no name points at localhost |

Names published before 2026-11-07 hold the whole spec in `taksh.spec`. They still load, and their single records still win.

What happens on publish, from the result screen:

1. The registrar wallet deploys a Permissioned Resolver for this one game through the Verifiable Factory. `initialize()` grants every resolver role to the creator and writes the text records in the same transaction. The registrar holds no role on it afterwards.
2. The registrar registers the label in the parent's UserRegistry, with the creator as owner, that resolver, and the same token roles the .eth registrar gives a registrant: set resolver, set subregistry, and transfer.

The creator enters an owner address when publishing. Left blank, the game goes to the parent name's owner. The private key stays in the API route (`src/app/api/ens/route.js`) and never reaches the browser.

Roles, all from ENSv2 Enhanced Access Control:

- The registrar wallet holds `ROLE_REGISTRAR` on the game registry and one text key on the rival's name, below. It can issue a new name. It can't change, remove or take back a published game.
- The parent owner holds only registrar and renew roles and their admins on the game registry, so the registry reports `isEmancipated() == true`. Nobody can unregister a game or swap its resolver except its owner.
- The parent name's own resolver has an ENSIP-26 `agent-context` record that describes the game generator and the record layout above.

Set it up:

```bash
# put ENS_PARENT_NAME, ENS_OWNER_PRIVATE_KEY and ENS_REGISTRAR_PRIVATE_KEY in .env.local
npm run ens:setup
```

The setup registers the parent through the ENSv2 ETH Registrar (commit, a 60 second wait, register), paid in Sepolia MockUSDC, which anyone can mint. It deploys the parent's resolver and the game registry, grants the registrar its one role and sends it 0.01 ETH for gas. Run it again and it skips whatever the chain shows as done. The owner key needs about 0.02 Sepolia ETH. A publish is two transactions, about 4.4M gas in all. Deploying the game's resolver proxy is 0.8M of it. The records are most of the rest: the Permissioned Resolver charges about 3,600 gas per byte of text plus 44k per record, measured on Sepolia, so the spec record no longer repeats fields that have their own record (that cut 14%). Registering the name is 0.6M. Sepolia gas was 17 wei on 2026-11-07, so a publish cost under 0.0000001 ETH; at 20 gwei it would be about 0.09 ETH.

Contract addresses come from the Sepolia (ENSv2) table at https://docs.ens.domains/learn/deployments and live in `src/lib/ens/chain.js`. The Universal Resolver address comes from viem, as the ENS docs ask. The parent name and keys come from env. Reads and writes try `ENS_RPC_URL` first, then two keyless public Sepolia RPCs, then viem's own, which rate limits under load. Each gets 8 seconds. Without the env, or with every RPC down, games still play, the result screen says publishing is unavailable, and `/play/<name>` says ENS could not be reached.

The publish route allows 10 publishes a minute across all callers and refuses a spec over 4 KB. A starter spec is about 600 bytes.

Tested on an anvil fork of Sepolia first: setup, two publishes, `/play/<name>` loading both, a taken name refused, and the role checks above read back from the contracts. Then on live Sepolia (2026-11-06):

| | |
| --- | --- |
| Parent | `taksh-games.eth`, registered in [`0x12128e2d…bb26ca`](https://sepolia.etherscan.io/tx/0x12128e2da3dc7986f88381e84a419883d86d3ec93aac658da49f38c813bb26ca), expires 2027-11-06 |
| Game registry | `0xcA36D4cAbC9A10d3fbeFDBc2D4CA7Fa5ce4ecD43`, `isEmancipated() == true` |
| First game | `mumbai-monsoon-bout.taksh-games.eth`, registered in [`0x1b70d81a…2b8e`](https://sepolia.etherscan.io/tx/0x1b70d81acfa561a7ffb04de9843e09f25277238e0b8874df7f4260f3fa9e2b8e), resolver `0x8c560120F72ceD142cdf19f67C3Fde5C28Bf0100` |
| Play | `/play/mumbai-monsoon-bout.taksh-games.eth` loads the game from its text records |

### The rival's own name

The 0G rival in Counter Bout has its own name, `rival.taksh-games.eth`, so the agent has an identity anyone can look up. Its Permissioned Resolver holds:

| Key | Holds |
| --- | --- |
| `agent-context` | ENSIP-26. What the rival is, how it decides on 0G, and where its rounds go |
| `agent-endpoint[web]`, `url` | Where to play it |
| `taksh.rival.model`, `taksh.rival.trust`, `taksh.rival.provider` | `glm-5.3`, `private`, and the 0G TEE provider's address |
| `taksh.rival.last-episode` | The 0G Storage root hash of the latest stored round |

The rival is also a namespace. `rival.taksh-games.eth` has its own UserRegistry, and every round stored on 0G Storage becomes a name under it: `round-<first 10 hex of the root hash>.rival.taksh-games.eth`. Each round name:

- belongs to the rival's owner, with no token roles, so it can't be transferred (a transfer reverts with `TransferDisallowed`), renewed or pointed at another resolver
- expires 30 days after the round
- uses the rival's resolver, with `taksh.round.episode` (the root hash) and `taksh.round.score` (the score the server replayed)

The round registry is emancipated. The owner key keeps only registrar and renew roles there, and the server wallet holds only `ROLE_REGISTRAR`, so nobody can take a round back before it expires.

The owner key holds every role on the rival's resolver. The server's registrar wallet holds `ROLE_SET_TEXT` on three resources, `keccak256` of `taksh.rival.last-episode`, `taksh.round.episode` and `taksh.round.score`, each granted with `grantSetterRoles`. After each stored round, the episode route registers the round's name, then sends one resolver `multicall` that writes the round's two records and points `taksh.rival.last-episode` at it. A `setText` from the same wallet on `agent-context` or any other key reverts with `EACUnauthorizedAccountRoles`. The grants cover every name this resolver serves, which is the rival's and its rounds', and no other.

Set it up after `ens:setup`, and run it again with `TAKSH_URL=<live url>` to point `agent-endpoint[web]` at the deploy. A rerun also adds the round registry and the two round grants to a rival set up before them:

```bash
npm run ens:rival
```

Live on Sepolia (2026-11-06), tested on an anvil fork first:

| | |
| --- | --- |
| Name | `rival.taksh-games.eth`, registered in [`0x50f56a05…175946`](https://sepolia.etherscan.io/tx/0x50f56a05616630fe272d2af00ae0a4787f9e2cc89b862d7c46289f8a36175946) |
| Resolver | `0xCaea9600A51CE2796816A04262A8ACBc8ECA059B` |
| One-key grant | [`0x7f1ff9e9…1edaa6`](https://sepolia.etherscan.io/tx/0x7f1ff9e928e3825f205e76dd73b2db8288696b438f7d804f8f314d6c7d1edaa6). `hasRoles` reads true for `last-episode`, false for `agent-context` |
| First pointer | [`0xf9413c69…f370a0`](https://sepolia.etherscan.io/tx/0xf9413c69e8527c64bd1283ca9b6c2c0d5afc0a77e9ca2117a99e65e91ef370a0), set to round `0x9ef7bb08…60b32c`, which `npm run replay-episode` plays back to the same score |
| Round registry | `0x1337DfE7216c2a2bD20378b2F7741155c8B70D5E`, deployed in [`0x5514041c…8719`](https://sepolia.etherscan.io/tx/0x5514041c8c36c2e4b6020a9b62cd2d34c0bffadd1e7750eb0198aabeec9a8719), attached in [`0xf26d9285…7ad9`](https://sepolia.etherscan.io/tx/0xf26d928546778d63e99205d440bb97967a26446054ca62781a9132d179d57ad9), `isEmancipated() == true` (2026-11-07) |
| First round name | `round-a56ccebb00.rival.taksh-games.eth`, registered by the server in [`0xb9d51652…4b06`](https://sepolia.etherscan.io/tx/0xb9d516527a908a6f5d0ad2c49cc0bd79d7e0447aa4caf387c17d124e5b8a4b06), records in [`0xec67edc0…6d61`](https://sepolia.etherscan.io/tx/0xec67edc01600f4d02dc98bbe529c92ddc36e64735fd6ccdc7e84b10d88ea6d61) |

## How it fits together

- `src/lib/spec`: the versioned `GameSpec` contract, its validator, revision comparison and starter specs.
- `src/lib/templates`: the games as pure logic with no drawing or camera, each with a bot, so they can all be played in a test.
- `src/lib/motion`: pose feed, calibration and gesture recognition. Thresholds scale to the player's torso length, or shoulder width when the hips are out of frame, and follow them as they drift closer or further. A punch reads the fist going out from guard, the elbow driving up fast behind a fist thrown at the camera, and MediaPipe's metric depth. A game listens only for the moves it binds, and arm games calibrate without seeing the legs.
- `src/lib/pipeline`: clarify, generate and revise, with validation and one repair attempt. Credentials stay on the server.
- `src/lib/stage`: the three.js renderer. `worlds.js` and `styles.js` are data plus one post-processing pass, `views/` draws each template, and `character.js` builds a rigged human whose 65-bone skeleton plays every clip in the animation library.

## Arkiv

Scores, shared games and the daily challenge are stored on Arkiv's Rabdi testnet (chain ID 7794095). When a round ends, the result screen reads the leaderboard live from Arkiv. You can narrow it to the same world and style, to this exact game (by spec hash), or to camera play only. Post your score and it becomes an entity, and the board reads again with your row in bold and your rank. "Publish this game" stores the whole spec as an entity. `/games` lists published games straight from Arkiv, filtered by game and by world, and `/games/<entity key>` opens one to play. Each score row and gallery card shows how many days Arkiv keeps it: 30 for a score, about 182 for a game.

Each UTC day has one challenge, a `taksh.daily.v1` entity holding the spec 0G made from the day's theme. The home card reads it and links to `/daily` to play. A daily round's score carries the date in an indexed `daily` column, so its result screen shows that day's board and your rank on it. `/daily/<date>` shows any day's board. Two server instances that race on the first request both serve the earliest entity.

Writes go through `/api/arkiv/scores` and `/api/arkiv/games`, signed on the server with `ARKIV_PRIVATE_KEY`. The key never reaches the browser. Reads keep only entities that wallet owns, because anyone can write entities with our schema tag. With no key the board still reads, and with the RPC down the game still plays and each page says why Arkiv is unavailable. Details are in `arkiv/`, starting with `arkiv/schema.md`.

Set `ARKIV_ACCESS_KEY` (free at https://hub.arkiv.network/access-keys) for anything past local testing. Without it the server uses the public endpoint, whose query budget runs out after about 1,000 queries per client address and then answers `429 ANON_COST_LIMITED` for about ten minutes. The app says so on every page when that happens. `npm run arkiv:probe` prints live counts, query times and the rate-limit headers.

Writer wallet: [`0x7b78f1303a0c4916B5c9F8A858CbC04F8f808E30`](https://rabdi.explorer.arkiv.network/address/0x7b78f1303a0c4916B5c9F8A858CbC04F8f808E30) (testnet dev wallet, fund it at https://hub.arkiv.network/faucet). Every Taksh entity is owned by it.

A query to run against testnet, the top ten scores across every game:

```bash
curl -s https://rpc.rabdi.db-chain.testnet.arkiv.network -H "content-type: application/json" \
  -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"arkiv_query\",\"params\":[\"arkiv.schema = str('taksh.scores.v1') AND \$owner = addr(0x7b78f1303a0c4916B5c9F8A858CbC04F8f808E30) ORDER BY score:i32 DESC\",{\"select\":{\"key\":true,\"attributes\":true,\"count\":true},\"limit\":\"0xa\"}]}"
```

Today's daily board (UTC date):

```bash
curl -s https://rpc.rabdi.db-chain.testnet.arkiv.network -H "content-type: application/json" \
  -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"arkiv_query\",\"params\":[\"arkiv.schema = str('taksh.scores.v1') AND daily = str('$(date -u +%F)') AND \$owner = addr(0x7b78f1303a0c4916B5c9F8A858CbC04F8f808E30) ORDER BY score:i32 DESC\",{\"select\":{\"key\":true,\"attributes\":true,\"count\":true},\"limit\":\"0xa\"}]}"
```

On 2026-11-06 at block 310695 the first query returned 8 scores, best first (flattened here):

```text
0xb67f88ad2f…  Firstmate QA       5654  chop  mumbai    keyboard  daily 2026-11-06
0xa101e1a7b4…  ketan              4210  hop   diwali    keyboard
0x2f6b5c9af1…  ketan              3000  bout  downtown  keyboard
…
```

If either answers `{"error":"ANON_COST_LIMITED"}`, the public endpoint's budget for your network is spent. Wait out the `Retry-After` (about ten minutes), put your access key in the path (`https://rpc.rabdi.db-chain.testnet.arkiv.network/<key>`), or send the same body to the Rabdi indexer, which answered `arkiv_query` with no budget on 2026-11-06: `https://indexer.rabdi.db-chain.testnet.arkiv.network/api/entity-explorer/rpc`.

The same board through the app: `curl 'http://localhost:3000/api/arkiv/scores?template=poses'`, or `?daily=2026-11-07` for a day. The response includes the exact query text sent to the node.

Live on Rabdi testnet (2026-11-06), written by `0x7b78f1303a0c4916B5c9F8A858CbC04F8f808E30`:

| What | Entity key | Tx |
| --- | --- | --- |
| Score, Sky Hop, 4210 | [`0xa101e1a7…282a8`](https://rabdi.explorer.arkiv.network/entity/0xa101e1a7b4a827df18d1fff911bc75d240c836080b490decd7ab78a9b87282a8) | [`0xccc8fc34…1b507`](https://rabdi.explorer.arkiv.network/tx/0xccc8fc34c2d2b937d1fdaf5e10f61c8ffe59f2922b12db4eba0bd4fd5251b507) |
| Published game, Chop Shop | [`0xf596b568…6485a`](https://rabdi.explorer.arkiv.network/entity/0xf596b5687d9e58f37928e08ed49096cec6f1594559720ec591b842b31c66485a) | [`0x2d4baa27…de8c4`](https://rabdi.explorer.arkiv.network/tx/0x2d4baa2784ec63feb0e374cc9f5fef560dc294a8d53d22e40348c9f6aa1de8c4) |
| Daily challenge, 2026-11-06, Mango Slice Fest (0G request `df9f68a1-05f9-4b82-9569-509c1e178412`) | [`0x7ed5ac24…53f3c`](https://rabdi.explorer.arkiv.network/entity/0x7ed5ac2484f8cceb77bb86d5dd8a50ed27128a33dd2962ddbf96136f59653f3c) | |
| Score on that day's board, 1234 | [`0x992e1076…b113b`](https://rabdi.explorer.arkiv.network/entity/0x992e107686ba05339aa39e2b9dd8cfa8dc50a4216b44b97979c8135b052b113b) | [`0x94845855…a4f2e`](https://rabdi.explorer.arkiv.network/tx/0x94845855a48a2a04636bf757ca94881b7f4207358dcfb51c3a506762e1ca4f2e) |

All were read back through the app: `GET /api/arkiv/scores?template=hop`, `GET /api/arkiv/games`, `GET /api/daily` and `GET /api/arkiv/scores?daily=2026-11-06`.

## Licence and AI use

MIT, see `LICENSE`. The code and docs were written with Claude Code, with a person choosing the design and reviewing the result. The Arkiv integration was written by a Claude agent working from Arkiv's docs, and `arkiv/friction.md` is its log. In the app, `glm-5.3` on 0G Private Computer turns a typed or spoken idea into a game spec and plans the Counter Bout rival's shots. Claude is the fallback model when no 0G key is set.

## Known limits

- None of the moves added for cardio and the rebuilt jab has been tried on a real person. They are tested on simulated bodies and on public footage of burpees and jumping jacks.
- Hand cursor lag and aim across the body have not been measured. Hands raised overhead leave the frame at normal playing distance.
- The base bodies come only in superhero proportions in the free tier, so sportswear is painted on in a shader, and the feet are painted rather than modelled as shoes.
- High knees and jumps are separate gestures, and both can bind to "up". A burpee counts when the hands reach the floor, not when the player stands back up.
- GPT and Google Flow image generation are not wired in. Art comes from the CC0 kits, and only 11 of the 82 CC0 Quaternius packs are in. See `assets/README.md`.
- The game rendering moved from Canvas 2D to three.js, because a human rig needs WebGL. The first load of a game fetches 12 to 15 MB of models.
- Pose inference runs on the main thread.
- The API routes have no rate limit, so add one before any public deployment. The Arkiv write routes allow one post every 4 seconds per client, held in memory on one server.
- Scores are what the browser reports. The server checks the spec is a real game, but it can't replay the round.
