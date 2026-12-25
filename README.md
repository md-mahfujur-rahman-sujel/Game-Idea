# Little Batch Works

An endless 3D food tycoon. Start with one stand, fix the slowest step, hire a crew, outcook rivals, and take the business from town to town. The shared Vite + Three.js codebase builds for web, Windows Electron, and Android Capacitor.

![A street of food shops with the management panel](docs/town.jpg)

![A cook-off: guests, stoves and dishes](docs/cook-off.jpg)

## The tycoon

- **Lines.** Each town has eight product lines, and each line grows, makes and sells. The slowest of the three steps sets its income. Steps double at levels 10, 25, 50, 75, 100 and every 50 after.
- **Six kinds of food, six rules.** Fruit wants a fast farm and frozen food a fast shop. Drinks like taps, baking fills trays, sweets love upgrades, and savoury pots like to be left to simmer.
- **Cook-offs.** 45 seconds at three stoves: cook what guests want, serve at the golden moment, keep a streak. You can also send the crew.
- **Town events.** Dry spells, broken oven, rival stalls, parades and builders’ fairs each need a different answer.
- **A story.** A letter in every new town, and two stories for each of the 12 crew.
- **Choices.** Fashion changes every two minutes, and the next one is always shown. Crew have a favourite food and a skill to trigger. Support buildings help the two lines beside them and refund in full.
- **Challenges.** Contracts, golden guests and two-way dilemmas pay golden spoons. Losing never takes anything away.
- **Towns.** Reaching the town goal earns stars for permanent perks and a choice of three new towns, each with its own menu, taste, scenery and rule. There is no last town.
- **Away.** A town keeps earning at half rate for up to 8 hours, more with perks. The daily gift has no streak. There are no ads or purchases.

The code is in `src/empire/`: `data.js` (content and balance), `sim.js` (rules, no DOM), `cookoff.js` and `cookui.js` (the cook-off), `events.js`, `story.js`, `music.js`, `scene.js` (3D town), `ui.js` and `app.js`. To measure pacing with a bot:

```bash
node scripts/pace-empire.mjs 40 7        # 40 towns, seed 7
node scripts/pace-empire.mjs calibrate   # new town goals after a balance change (about a minute)
```

## Classic mode

The original conveyor-routing game is still on the home screen as Classic puzzles. The seven-stage opening campaign teaches basic production, split routing, merging, and a wheat-to-tart bakery chain before Town mode unlocks. Town mode keeps the workshop layout and progress, grows through an uncapped level track, and continues with repeatable saga chapters. Weekly goals, fast-delivery bonuses, and optional Rush Hour add variety without order failure. Story progress, weekly goals, the active saga chapter, and Rush Hour timers are stored in the local save.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
```

## Build and preview

```bash
npm run build      # static output in dist/
npm run preview    # serve the production build
```

## Put it online

- **GitHub Pages:** in the repository, open Settings > Pages and set Source to “GitHub Actions”. Every push to `main` then tests, builds and publishes the game (`.github/workflows/pages.yml`).
- **Any other host:** run `npm run build` and upload the `dist/` folder. It uses relative paths, so it also works in a subfolder.

## Native builds

```bash
npm run build:windows   # Windows x64 NSIS installer and portable .exe in release/
npm run build:android   # APK in release/Little-Batch-Works.apk
```

The Android build needs Android Studio's SDK and a Java 21+ JDK installed. On Windows, the script detects the usual Android SDK folder and a modern JDK under `Program Files`; on other systems, configure `ANDROID_HOME` and `JAVA_HOME`. With no signing variables set, it produces a debug-signed APK for sideloading. To make a release-signed APK, set `LBW_ANDROID_KEYSTORE`, `LBW_ANDROID_STORE_PASSWORD`, `LBW_ANDROID_KEY_ALIAS`, and `LBW_ANDROID_KEY_PASSWORD` before running the same command. Android and Windows keep a JSON mirror of the shared save document in their app-private data folders.

The build is fully offline: voxel models are built from Three.js geometry, all audio is synthesised with WebAudio, and there are no network requests or third-party assets.

## Test and validate

```bash
npm test             # unit tests, plus a full playthrough of every campaign map
npm run check:levels # validate levels, recipes, reachability and budget headroom
npm run check        # tests, level validation and a production build in one pass
```

The suite uses Node's built-in test runner, so it needs no extra dependencies. The level checker reads the same authored data the game ships and fails on unknown items or buildings, overlapping preplaced pieces, broken fixed-belt lines, unreachable orders, and levels whose required buildings cost more than their starting coins. CI runs the same commands on every push and pull request. `tests/campaign.test.mjs` builds a working line on each of the seven campaign maps from its starting coins and plays it to completion, so a balance change that makes a map unwinnable fails the suite.

## Controls

| Action | Input |
| --- | --- |
| Place / select | Click or tap |
| Rotate placement | `R` or the rotate button |
| Cancel placement | `Esc` |
| Pan | Arrow keys outside the focused world, touch drag, right/middle mouse drag, or the camera cluster |
| Move the keyboard world cursor | Arrow keys when the world canvas is focused |
| Place / select at keyboard cursor | `Enter`; focus the world with `G` |
| Rotate the 3D world around its vertical axis | Horizontal left-drag; two-finger twist on touch |
| Zoom | `+` / `-`, mouse wheel, or the camera cluster |
| Pause / resume | `Space` or `P` |
| Simulation speed | `1`, `2` |
| Mute | `M` |
| Toggle hints | `H` |
| Workshop report | `I` or the chart button in the top bar / mobile rail |

Touch controls are available through the on-screen HUD. On short landscape screens the three panels collapse into a bottom sheet rail, the camera opens close to the workshop so tiles are large enough to tap, and a small bar offers rotate and cancel while placing.

Machines that are blocked show a red triangle, and machines that have waited more than five seconds show a dotted sign. Both can be turned off in Settings. The counter accepts belts from all four sides.

## Project layout

```
index.html            app shell (#game canvas, #ui overlay, rotate prompt)
public/               static files copied into the build (robots.txt)
src/main.js           controller: boot, save lifecycle, fixed tick, input, routing
src/core/             grid directions, level state, deterministic simulation, objectives, save, audio, diagnostics
src/data/             buildings/recipes, items, authored levels
src/render/           Three.js voxel world and model builder
src/ui/               DOM menus, HUD, dialogs, original SVG icon set
src/styles.css        design system and responsive layout
tests/                Node unit tests for simulation, state, objectives, reports and saves
scripts/              authored-content validator
.github/workflows/    CI: test, validate and build
prd.md                canonical product requirements (v4.9)
```

## Classic Town extras

- **Swap order:** each slot on the Town order board can be swapped for a new order once a day, free.
- **Recipe book:** opens from the Town panel and lists every recipe made so far. A recipe earns Town XP the first time it is made.
- **Earnings while away** can be turned off in Settings. The setting covers the tycoon and Classic Town.

## Save data

Progress is stored locally in one versioned document: IndexedDB first, with a localStorage fallback. The active level and Town workshop layout are saved separately so leaving Town mode does not erase its layout. Ordered v1-to-v5 migrations preserve existing progress and add Town goals, router buffers, fruit-tart tracking, and Rush Hour state. A previous-good backup slot is kept, and saved state is sanitised before it is trusted. There is no account and no network sync. Settings on the home screen can export the save to a `.json` file, import one, or reset all progress.

## Internal reference material

`reference/` is an internal mood reference only. It is never bundled, published, or shipped in any build, installer, or store listing, and packaging must exclude that directory. Artists must not trace it. All names, characters, buildings, layouts, signage, iconography, and branding in the game are original.
