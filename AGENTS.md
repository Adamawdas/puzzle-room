# Puzzle Room - Project Architecture Guide

Reference guide to the architecture, files, and invariants of **Puzzle Room** (`v0.12.0`).

**Quick start for agents:**

- Read section 7 (Critical Invariants) before editing; use section 3 to find the right file.
- Never delete user files, saved data, assets, or features without explicit permission.
- After any code change run `npm test`. It needs `npm install` once (`test/net.test.js` imports `ws`). On NixOS without a global Node, enter `nix develop` first. `node test/logic.test.js` and `node test/booru.test.js` run without `node_modules`.
- Changes in `src/main/` usually need a matching change in `src/renderer/js/platform-mobile.js`, and new platform calls also go into `preload.cjs` and `platform.js`.
- Release version lives in `package.json`, `package-lock.json`, `src/shared/version.js`, `AndroidManifest.xml` (also bump `versionCode`), and `MainActivity.java`; also update `README.md` and this file.
- Keep this file in sync when files, defaults, limits, or commands change.

---

## 1. Overview & Stack

- **Platforms:**
  - **Desktop:** Electron 45 (Windows x64 portable `.exe` / `.zip`, macOS `.dmg`, Linux x64 & arm64 `.AppImage`, plus Nix flake in `flake.nix` / `package.nix`).
  - **Android / Mobile & Web:** Native Android WebView APK (`android/`, zero Gradle / zero Play Services, GrapheneOS / Vanadium compatible) backed by IndexedDB + in-process `RoomCore` (`src/renderer/js/platform-mobile.js`).
- **Language & Build:** Pure **ESM JavaScript** (`"type": "module"` in `package.json`), **no frontend frameworks and no bundling/transpilation step** - `src/renderer/index.html` loads `js/app.js` directly.
- **Runtime Dependencies:** `ws` (room WebSocket server), `mp4-muxer`, `webm-muxer` (timelapse video export, lazy-loaded so mobile WebView runs without Node/bundlers).
- **External Binaries:** `cloudflared` (pinned version verified by SHA-256 in `src/main/tunnel.js`) for internet multiplayer without VPN.
- **Localization:** Source strings are **English-native**. `src/renderer/js/i18n.js` is a zero-overhead no-op in default `en` mode (no `MutationObserver`) and translates live to `uk` or `ru` using `src/renderer/js/i18n-dict.js` (`[en, uk, ru]` tuples).

---

## 2. Architecture

```text
+--------------------------------------------------------------------+
| Desktop: Electron Main Process (Node.js) - src/main/               |
|  * Storage / ProfileStorage / profile-archive (.prprofile PRPF v1) |
|  * GalleryStorage (per-profile image/video gallery, packs, dedup)  |
|  * safe-fetch.js (SSRF-safe HTTP fetch + first-hop Auth headers)   |
|  * RoomHost (WebSocket server: 127.0.0.1 + optional LAN :47800,    |
|              Protocol 4 chunked binary transfers, 50 Hz coalesce)  |
|  * Jukebox (server queue, points, chunked uploads up to 40 MB)     |
|  * CloudflareTunnel (cloudflared)                                  |
+--------------------------------------------------------------------+
| Mobile: Android WebView + MainActivity.java + platform-mobile.js   |
|  * IndexedDB (kv, rooms, gallery, blobs) + in-process RoomCore     |
|  * PRPF v1 .prprofile export/import (CompressionStream + Android   |
|    ACTION_CREATE_DOCUMENT chunked saver)                           |
|  * AndroidBridge (/__fetch__ proxy, safe-area insets, clipboard)   |
+---------------^------------------------------------^---------------+
                | IPC / IndexedDB (platform.js)      | WebSocket / local://
+---------------+------------------------------------+---------------+
| Renderer (Chromium sandbox / Android WebView) - src/renderer/      |
|  * platform.js (adapter wrapping window.api or mobilePlatform)     |
|  * Lobby (Puzzles / Gallery tabs) / Profiles / Settings / Create   |
|  * Client (room state mirror) <-> Game (input, touch, loop, net)   |
|  * View (Canvas 2D) + WebGL2 Analytic Bezier Renderer (webgl.js,   |
|    curves.js, Early-Z depth pre-pass, half-res shadows, direct     |
|    <video> texture upload) + Canvas 2D fallback (sprites.js)       |
|  * SpatialHashGrid (spatial-grid.js) for O(1) picking              |
|  * WebAudio (sound.js, music.js) + <audio> (jukebox.js)            |
|  * WebCodecs VideoEncoder (video.js -> MP4/WebM)                   |
+--------------------------------------------------------------------+
                ^                                    ^
                +---------- src/shared/ -------------+
             Pure JS without DOM / Node / Electron:
   geometry, PRNG, room-logic, room-core, library, gallery, booru,
         profiles, holidays, image-analysis, version
```

**Networking model:** On desktop, a room runs as an authoritative WebSocket server (`RoomHost`, backed by `RoomCore`) inside the host's main process; the host connects to `ws://127.0.0.1:<port>/?k=<localKey>`, and peers connect over LAN/VPN or `trycloudflare.com` using `PROTOCOL_VERSION = 4` (chunked binary media transfer). On Android/Web, solo rooms run in-process via `LocalRoomSession` (`local://<id>`) using the same `RoomCore`, while multiplayer rooms join desktop hosts over standard WebSocket. All permission checks, snapping, anti-stacking validation, and rule locking (`lockRules`) happen authoritatively in `src/shared/room-logic.js` / `room-core.js`.

---

## 3. File Map

### Root, Scripts, Android, CI, Tests
- `package.json` - scripts and `electron-builder` configuration.
- `README.md` - user documentation, controls, storage, and build/test commands.
- `AGENTS.md` - this architecture guide (tracked in git).
- `flake.nix` / `package.nix` - Nix package (`checkPhase` runs the logic and booru tests, not `net.test.js`), desktop `devShell`, `devShells.android` (SDK 35, JDK 17, native `adb`, `qemu-user` for x86_64 `aapt2`/`zipalign` on `aarch64-linux`), overlay, and NixOS module.
- `.forgejo/workflows/release.yml` - Forgejo Actions release workflow on a `nixos` runner (`v*` tags and `workflow_dispatch`): runs the logic and booru tests, builds the signed APK, and publishes `PuzzleRoom-<version>-android.apk` and `SHA256SUMS.txt`. The tag must equal `v<package.json version>`. Desktop builds are published only on GitHub.
- `.github/workflows/release.yml` - GitHub Actions release workflow of the mirror `Adamawdas/puzzle-room` (git remote `github`): on a `v*` tag it runs `npm test` and publishes the Windows portable zip, Linux AppImages (x64, arm64), the APK and `SHA256SUMS.txt`. Without the `ANDROID_KEYSTORE_*` secrets every APK gets a new key and cannot update an installed one.
- `scripts/publish-forgejo-release.mjs` - creates or reuses the Forgejo release for a tag and uploads assets, replacing same-named ones.
- `scripts/fetch-cloudflared.mjs` - pre-downloads and SHA-256 verifies `cloudflared` (`linux x64/arm64`, `win32 x64`, `darwin`).
- `scripts/build-android.sh` - builds & signs Android APK via `aapt2`, `javac`, `d8`, `zipalign`, `apksigner` (supports CI release keystore via `ANDROID_KEYSTORE_PATH`/`PASS`/`ALIAS` env vars).
- `scripts/run-android.sh` - one-command Android build, `adb install -r` into the current Android user only, and app launch.
- `android/app/src/main/AndroidManifest.xml`, `res/values/styles.xml`, `java/fun/puzzleroom/app/MainActivity.java` - native Android WebView shell, virtual origin asset serving (`https://app.puzzleroom.local`), `/__fetch__` proxy, `WindowInsets` `--safe-*` CSS injection, `ACTION_OPEN_DOCUMENT` file chooser, chunked `ACTION_CREATE_DOCUMENT` file saver, and system Back handling.
- `test/logic.test.js`, `test/booru.test.js`, `test/net.test.js` - unit test suite (`npm test`).
- `test/e2e.mjs` - Electron end-to-end test suite (uses `window.__pr`).
- `test/web.mjs` - browser/mobile backend verification suite.
- `test/bench.mjs` - render benchmark on a 1000-piece board (`electron test/bench.mjs <image>`, results in `/tmp/bench.log`).

### `src/shared/` - Pure Shared Logic (No Node/DOM/Electron)
- `version.js` - `APP_VERSION`.
- `rng.js` - deterministic PRNG (`hashSeed`, `mulberry32`, `makeRng`).
- `geometry.js` - puzzle grid and cubic Bezier outline generator (`generatePuzzle`, `chooseGrid`, `CUT_STYLES`, `untangle`, `rotPoint`, `rotateGroupAround`). Coordinates are in source image pixels.
- `room-logic.js` - `Room` class, `PROTOCOL_VERSION = 4`, `BOARD_SCALE = 3.6`, `PILE_MIN = 5`, `DEFAULT_OPTIONS`, `CHEAT_KEYS`, `BOOL_OPTION_KEYS`, `RIGHTS`, snapping, pile detection, migrations (`migrateState`), URL parsing (`parseJoinUrl`), one-way `lockRules` enforcement.
- `room-core.js` - `RoomCore` shared session engine (authoritative message handling, 30s move undo, snapping, group sync) used by both desktop `RoomHost` and mobile `LocalRoomSession`.
- `sheet.js` - puzzles of many pictures (`puzzle.parts`, up to 40): all pictures lie on one room image (the sheet), `planSheet` places them, `roomGeometry` cuts each one and joins piece ids. Always use `roomGeometry` for a room, `progressOf` / `picturesOf` for progress, and `C.solved` instead of "one group left". `puzzle.cols` × `rows` is still the number of pieces. Start layouts `ring` | `heap` | `parts` (`puzzle.layout`), `potpack`. A guest must send `sheets: 1` in `hello` to join such a room. `state.sources` (never sent to players) links every picture to its gallery item and board tags: `linkPictures` in `room-logic.js` fills it, also for older rooms. For achievements such a puzzle counts once, with the themes of all pictures (`booruParts`), from `MIN_TAGGED_PICTURE` pieces per picture.
- `room-modes.js` - challenge modes of a room: `sticky` (two picked pieces until a join, `Room.pick` / `decks`, message `sticky`), `rot` (`rotLevel`: pieces fade in 10 minutes of play time after the last join, `group.fresh` / `options.rotAt`) and `anon` (`aliasOf`: the server replaces names, colours and cards; only chosen when the room is made). Achievements need `modeCounts`: the mode was on almost from the start (`rotAt`, `stickyAt`). Bulk layouts go through `batch`, which is not limited by `sticky`.
- `library-logic.js` - room statuses, folders, Gelbooru-style tag search, content ratings (`sfw`/`nsfw`/`nsfl`), filtering, sorting, grouping.
- `gallery-logic.js` - gallery model: MIME sniffing (images + videos), header parsing (`parseImageMeta`, animated detection), auto meta tags (`meta:animated`, `meta:highres`, `meta:wide`, ...), sidecar tag extraction, board info of a picture (`setBooruInfo`: `booruTags` keeps up to 400 tags for achievements, `item.tags` only 60 for display; `areBooruTagsCut` finds lists cut by versions up to 0.11.2), `INBOX_PACK_ID`, tag/pack sanitization, gallery filtering/sorting/counts.
- `booru.js` - unified Booru downloader, MD5 tag lookup, and URL resolver (`BooruQueue`, `resolveImageUrl`, `BOORU_SITES`) supporting all 8 boards (`e621`, `gelbooru`, `danbooru`, `rule34`, `safebooru`, `e926`, `yandere`, `konachan`) and 4 keyless open-access museum/space sources (`cma`, `met`, `nasa`, `wikimedia`), preview search (`searchBooruPage`), selected-post import (`importBooruPost`), rating filters (`any`/`sfw`/`nsfw`), API credentials (Rule34 and Gelbooru refuse requests without a key, `needsKey`), and background job queue. `askBoard` turns a refusal into an error instead of an empty result, `boardQuery` writes `sort:` / `order:` the way each board expects, and `explainEmpty` names unknown tags in `job.note`.
- `profile-logic.js` - profiles, XP rules, 1677 achievements (1187 of them After Dark) in 10 categories and six rarities (`mythic` is the top one), avatars, frames, banners, titles, friend cards and `PR1:...` friend codes, `applyProfileEvent`, `reconcileWithRooms` (also counts board tags that a completed room got later, once per room: `stats.booruRoomIds`, `lateBooruInfo` in `room-logic.js`; `adoptFoundTags` copies such tags to the room card). Limits: XP for new rooms 5 a day, for saved videos 3 a day; tag achievements give half XP (`achXp`); daily history is kept 1200 days.
- `progression.js` - level curve (`MAX_LEVEL`, `xpToNextLevel`, `levelFromXp`; levels up to 25 cost the same as in 0.11.2, and no level may ever cost more than before, or profiles would lose levels), the newer achievements (`withMoreAchievements`) and cosmetics. Must not import `profile-logic.js`.
- `play-style.js` - which parts of the game around the puzzles a profile shows (`profile.play`: `levels`, `ach`, `quests`, `events`, `look`, `pops`), ready styles, `shownResult`. Everything is counted while hidden. In the renderer use `playOn(id)` or the CSS classes `f-<id>` (hidden by `html.no-<id>`) for any new element of this kind.
- `big-picture.js` - the optional Big picture (`profile.big`, off by default): tiles for pieces and levels, bank, album.
- `extras.js` - level rewards that change the game: tables, sounds, melodies, finish effects. Only additions, never lock what was free. Ids must exist in `backgrounds.js`, `sound.js` and `finish-fx.js` (a test checks it).
- `board-roll.js` - random pictures from boards and museums: presets, score thresholds of every board (`SCORE_STEPS`), exclusions, `rollPost`. Wishes and own sets are kept in `profile.roll` (`rollData` / `saveRollData` in `profile.js`).
- `gallery-roll.js` - random pictures from the own gallery: wishes (`profile.roll.gal`), `galleryRollPool`, `drawItems`.
- `event-tiers.js` - three goals of every event (join, snaps, puzzles of 300+ pieces) with their achievements and reward cosmetics (`EVENT_TIERS`, `eventAchId`).
- `after-dark.js` - the larger part of the After Dark category: extra tag themes (183 with the second pack), theme names (`AD_THEMES`), series, pairings, sets, trials, cosmetics, counters (`countAfterDark`). `themeMatches` decides whether a picture fits a theme; `fur_*` themes also need a furry tag. Imports only `after-dark-themes.js`.
- `after-dark-themes.js` - the second pack as pure data: 149 themes (`PACK_THEMES`), 111 pairings (`PACK_COMBOS`), 19 sets (`PACK_SETS`). No imports. Adult characters only.
- `content-policy.js` - content rules in one place, other modules only import the checks. There is no tag-based ban. The whole After Dark category is hidden by default behind a secret code (`profile.afterDark`, `isAfterDarkCode`, `achHidden`; screens use `visibleAchievements`, `itemHidden`, `visibleLook`): counters run, but nothing is shown, given or sent to other players. The sources keep only hashes of the code. While closed the game is plain: ratings, safe mode, downloads, the online browser, API keys, `art` / `booru_*` / `museum_*` achievements and everything rated above `sfw` are out of sight, but stay on the disk (`shownItems`, `adultOpen` in `profile.js`, CSS class `ad-only`). Give the `ad-only` class or an `adultOpen()` check to any new element of this kind. Never write the code itself in the repository, never mention the hidden category in `README.md`, and keep the public totals there without it.
- `quests.js` - three daily quests and one weekly quest, plus an optional After Dark night quest (`profile.quests.night`, off by default), chosen by profile id and date, so nothing is stored but progress (`profile.quests`).
- `holidays.js` - seasonal calendar (27 events, Gregorian Easter via `gregorianEaster`), `HOLIDAYS`, `holidaysForDate`, `activeHoliday`, `holidayWindow`, `holidaySchedule`, XP bonuses and festive banner data.
- `image-analysis.js` - image complexity analyzer (`analyzeImageData`: detail, flat/solid-colour percentage, `recommendedMax` piece count) and smart gameplay randomizer (`RANDOM_INTENSITIES`, `rollSmartPuzzle`).

### `src/main/` - Electron Main Process (Node.js)
- `main.js` - Electron bootstrap, Linux Wayland `--disable-gpu-memory-buffer-video-frames` / NV12 zero-copy disable flags, portable mode (`portable.txt` -> `./data`), `BrowserWindow` (`sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`), IPC handlers.
- `preload.cjs` - `contextBridge.exposeInMainWorld('api', ...)`.
- `safe-fetch.js` - SSRF-safe HTTP fetch with redirect validation and first-hop `Authorization` header support.
- `host.js` - `RoomHost`: local and LAN WebSocket server (`DEFAULT_PORT = 47800`) wrapping `RoomCore`, `localKey` auth, chunked binary transfers, flood/size protection, 50 Hz coalescing & per-client backpressure, `timeline.jsonl` recording.
- `jukebox.js` - room music player server state, point balance, queue, chunked audio upload.
- `storage.js` - room file storage (`state.json`, `image.*`, `back.jpg`, `thumb.jpg`, `timeline.jsonl`, gallery-backed image references; `moveImageToGallery` links puzzles made before the gallery).
- `profile-storage.js` - profile storage (`profiles/profiles.json`, `profiles/avatars/`, `profiles/<id>/rooms/`, `profiles/<id>/gallery/`).
- `profile-archive.js` - `.prprofile` binary export/import (`PRPF` v1 + gzip blobs), including optional gallery & packs with SHA-256 dedup on merge.
- `gallery-storage.js` - `GalleryStorage`: per-profile image/video gallery (`index.json`, `files/`, `thumbs/`), file/folder/URL import, SHA-256 deduplication, sidecar tag merging, used-in-room tracking, background `BooruQueue` downloads & MD5 tag lookup.
- `tunnel.js` - `cloudflared` process manager, SHA-256 verification, `*.trycloudflare.com` URL parser.

### `src/renderer/` - Browser / WebView Renderer
- `index.html` - strict CSP and `<script type="module" src="js/app.js">`.
- `styles.css` - full application styling, theme CSS variables, HUD auto-hide, and unified `html.is-mobile` portrait + landscape responsive UI.
- **Core, Platform & Network:**
  - `js/platform.js` - platform adapter choosing `electronPlatform` (`window.api`) or `mobilePlatform` with `platform.caps` flags (`hostLan`, `tunnel`, `profiles`, `profileArchive`, `fileExport`, `nativeFullscreen`, `dataDir`, `gallery`, `mobile`, `booru`).
  - `js/platform-mobile.js` - Android/Web backend: IndexedDB storage, `LocalRoomSession` (`RoomCore`), PRPF v1 `.prprofile` export/import, gallery + `BooruQueue` via `AndroidBridge`.
  - `js/app.js` - initialization, Lobby <-> Game switching, `window.__pr` debug/E2E hook, Android `window.__prBack` handler.
  - `js/client.js` - WebSocket & `local://` client, chunked binary media reassembly, `<video>` puzzle playback (`videoDirect`), local state mirror, remote cursors/drags, EventEmitter.
  - `js/game.js` - main game controller: mouse/keyboard input (3 independent keyboard mouse keys: `grab`, `grabToggle`, `keyRmb`; smooth WASD/arrow pan), multi-touch gestures (drag-on-move `>7px` with zero timer grab, incremental 2-finger pan/pinch with 26px/14% zoom lock, `touchTapPlace` tap-to-teleport placement, draggable auto-fading Mobile FAB), HUD auto-hide, `F3` performance profiler overlay, Zen mode (`F2`), undo, animations, lock-to-centre snapping, completion events.
- **Rendering, Geometry & Picking:**
  - `js/curves.js` - cubic-to-quadratic de Casteljau splitter, per-piece `cMinY` sorting, conservative per-piece `innerBoxes`, flat `Float32Array` curve packer, JS Slug/Lengyel ray-crossing hit-test.
  - `js/webgl.js` - shared WebGL2 analytic quadratic Bezier piece renderer: `RGBA32F` curve/range+innerBox textures with bitmask `texelFetch`, Hardware Early-Z opaque `innerBox` depth pre-pass (`DEPTH_PREPASS_VERT`), exact sagitta capsule pre-reject + straight-segment fast path, half-res FBO soft shadows (`evalShadowFast` + `gl.invalidateFramebuffer`), optional Vogel-disk HQ shadows, single-pass `reaggie` border, direct GPU `<video>` texture upload, outer-contour and per-piece highlights, two-sided `FaceTransform`, `webglcontextlost` recovery.
  - `js/spatial-grid.js` - `SpatialHashGrid` with zero-allocation 32-bit integer cell keys for O(1) point and rectangle queries.
  - `js/view.js` - per-table viewport (`Canvas 2D` host + WebGL2 piece compositing with `directMode` during pan/video, per-piece frustum culling, cached `bgLayer` on video puzzles, Canvas 2D fallback, camera, hit-testing, 2D overlays).
  - `js/sprites.js` - Canvas 2D sprite atlas builder (fallback renderer and preview helpers) and procedural back tile generator.
  - `js/backgrounds.js` - procedural table textures (10 cached patterns, zoom-adaptive alpha-blended detail tiles for `tableTexRes: 'auto'`).
  - `js/box.js` - Box Mode lid, translucent bag, and pour animation.
  - `js/sorting.js` - auto-sorting (edges, color, shape), `potpack` + Kuhn-Munkres optimal grid arranging, `pack`, and `spread`.
- **HUD, Panels, Widgets:**
  - `js/panels.js` - table tree sidebar (with mobile close button), floating resizable mini-table windows, reference image preview.
  - `js/hud.js` - draggable HUD bars with `ResizeObserver` anti-collision layout and `--safe-*` safe-area inset awareness.
  - `js/extras.js` - Pocket (`K`), Minimap (`M`), Magnifier (`V`).
- **Lobby, Gallery, Profiles, Dialogs, Settings:**
  - `js/lobby.js` - lobby shell with `Puzzles` / `Gallery` tabs, room library screen (defaults to `In progress`), festive holiday banner.
  - `js/library-ui.js` - tags, folders, filter popovers, NSFW/NSFL controls, batch operations.
  - `js/gallery-ui.js` - `GalleryView`: packs sidebar (with `Inbox` hierarchy), tag cloud, Gelbooru-style search, used/unused filter, multi-select, batch edit, import (files, folders, URL, drag-and-drop, clipboard), Booru batch download & auto-tag queue drawer, "Make puzzle" from one item or a random pool.
  - `js/media-stage.js` - full-screen stage with zoom, pan, pinch and rotation, shared by the online browser and `js/gallery-viewer.js` (full-size gallery pictures and videos, opened by a click on a card).
  - `js/board-roll-ui.js` - the "Roll a picture" dialog (`ad-only`), `rollAndSave`, `boardWishLine`.
  - `js/gallery-roll-ui.js` - the "Random from the gallery" dialog, `drawFromGallery`, `galleryWishLine`. Every place that takes random pictures without a dialog must show such a line, so that the player sees the rules of the choice.
  - `js/thumb-loader.js` - `ThumbLoader`: batched on-demand gallery thumbnails with a size-limited LRU cache.
  - `js/booru-browser.js` - visual online preview browser for all boards and museum sources: lazy thumbnails, zoom/pan/rotate lightbox, single and batch import.
  - `js/create.js` - room creation modal (crop, grid preview, chaos slider, two-sided fit/rotation, rule presets and `lockRules`, Randomize / Custom count modes, Mystery mode, live image complexity analysis, gallery picture pool).
  - `js/create-pictures.js` - list of pictures in the creation dialog and `composeSheet`, which draws them on one sheet.
  - `js/dialogs.js` - chat, invite/network/tunnel, stats, room rules (presets, locked-rules UI), help, table editor, completion dialog.
  - `js/settings.js` - `localStorage` (`puzzleroom.settings.v2`), defaults, `settingsRev` & `mobileUiRev` migrations, 9 theme presets.
  - `js/settings-ui.js` - multi-tab settings modal (including HUD visibility toggles, `VSync (auto)` FPS cap, `F3` profiler toggle, mobile FAB & portrait grid controls).
  - `js/theme.js` - CSS variable, font, and `html.is-mobile` / `html.mob-cols-2` / `html.hide-mob-fab` class application.
  - `js/profile.js` - client profile manager, XP/achievement events, friends.
  - `js/play-ui.js` - play style picker, its profile tab, the welcome dialog of the first start.
  - `js/big-picture-ui.js` - Big picture tab, album, the block in the completion dialog, `advanceBig`.
  - `js/goals-ui.js` - pinned goals (`profile.goals`) and next level rewards.
  - `js/finish-fx.js` - effects of a completed puzzle (setting `finishFx`).
  - `js/events-ui.js` - `Events and quests` tab: quest list, calendar of events with goals and rewards; also `eventGoals` for the lobby banner.
  - `js/profile-ui.js` - profile modal, avatar cropper, cosmetics, activity calendar, friend cards, `.prprofile` export/import dialogs (gated by `platform.caps.profileArchive`).
- **Audio, Video, Utilities:**
  - `js/sound.js` - procedural WebAudio SFX synthesizer.
  - `js/music.js` - generative WebAudio background music.
  - `js/jukebox.js` - room music player UI and `<audio>` playback.
  - `js/video.js` - WebCodecs timelapse encoder (`MP4`/`WebM`, lazy-imports muxers).
  - `js/keys.js` - rebindable hotkey table (`ACTIONS`), `ZONE_ACTIONS`, `CONTROL_PRESETS`.
  - `js/rules.js` - toggleable helper list (`CHEATS`) and helper presets (`RULE_PRESETS`: `fair`, `normal`, `assisted`, `all`).
  - `js/i18n.js` & `js/i18n-dict.js` - English-native zero-cost i18n with live `uk`/`ru` translation.
  - `js/ui.js` - `el()`, toasts, modals, anchor-toggled context menus, formatters.
  - `js/icons.js` - 24x24 line SVG icons.

---

## 4. Platform Boundary (`platform.js` <-> `window.api` / `platform-mobile.js`)

All renderer calls into OS, disk, IndexedDB, or host networking go through `src/renderer/js/platform.js` with capability flags (`platform.caps`):

- **Rooms:** `listRooms`, `createRoom`, `deleteRoom`, `renameRoom`, `resetRoom`, `moveRoomImageToGallery`, `updateRoomMeta`, `batchRoomMeta`, `clearRoomFolder`, `openRoom`, `closeRoom`, `timeline`
- **Gallery & Booru:** `galleryList`, `galleryThumbs`, `galleryPickFiles`, `galleryPickFolder`, `galleryImportBuffers`, `galleryImportUrl`, `galleryReadFile`, `gallerySaveThumb`, `galleryUpdateMeta`, `galleryBatchMeta`, `galleryDelete`, `galleryMarkUsed`, `gallerySavePacks`, `galleryBooruQueueState`, `galleryBooruEnqueueDownload`, `galleryBooruEnqueueTag`, `galleryBooruPause`, `galleryBooruResume`, `galleryCancelBooru`, `galleryBooruRemove`, `galleryBooruClearDone`, `galleryBooruRecheck`, `galleryBooruSearch`, `galleryFetchPreview`, `galleryBooruImportPost`, `galleryBooruEnqueuePosts`, `onBooruProgress` (gated by `platform.caps.gallery` / `platform.caps.booru`)
- **Networking & Tunnel:** `lanStart`, `lanStop`, `lanStatus`, `tunnelStart`, `tunnelStop`, `tunnelStatus`, `onTunnelStatus` (gated by `platform.caps.hostLan` / `platform.caps.tunnel`)
- **Profiles & Archives:** `getProfiles`, `createProfile`, `switchProfile`, `saveProfile`, `saveProfileAvatar`, `deleteProfile`, `getProfileExportInfo`, `exportProfile`, `pickProfileImport`, `importProfile` (export/import gated by `platform.caps.profileArchive`)
- **Window & Files:** `toggleFullscreen`, `setZoom`, `copy`, `saveFile`, `showFile`, `info`, `openDataDir`

---

## 5. On-Disk Storage Layout

Desktop under `userData` (or `./data` next to the executable when `portable.txt` is present); Android/Web stores the same logical schema in IndexedDB (`puzzleroom_v1`: `kv`, `rooms`, `gallery`, `blobs`):
```text
<userData>/
├── profiles/
│   ├── profiles.json
│   ├── avatars/<profileId>.<ext>
│   └── <profileId>/
│       ├── rooms/
│       │   └── <roomId>/
│       │       ├── state.json
│       │       ├── image.<ext>
│       │       ├── back.jpg
│       │       ├── thumb.jpg
│       │       ├── timeline.jsonl
│       │       └── media/
│       └── gallery/
│           ├── index.json        (items, packs, tags, ratings, used history)
│           ├── jobs.json         (persisted Booru queue, never stores credentials)
│           ├── files/<id>.<ext>
│           └── thumbs/<id>.jpg
└── ... (Chromium localStorage UI settings)
```

---

## 6. Gameplay & UI Defaults Overview

- **Helper presets:** `RULE_PRESETS` in `rules.js`. Default for new rooms is `settings.defaultRulePreset` (`fair`).
- **Rule locking:** `options.lockRules` is one-way. When true, the server ignores attempts to unset it, re-enable any disabled helper (`CHEAT_KEYS` going `true -> false`), turn off `rotation`, `flip`, `noStacking`, or `fairLight`, loosen `snap`, or use `flipAllUp` while flipping is on.
- **User defaults:** `defaultRulePreset: 'fair'`, `defaultCreateMode: 'random'`, `showPuzzleNames: false`, `showGalleryNames: false`, `keyNavMode: 'wasd'`, `fpsCap: 0` (`VSync (auto)`), Lobby opens on `In progress` (`playing`). On mobile (`mobileUiRev`), `showProgress`/`showPieceCount`/`showPoints`/`showTimer`/`showZoomPill` default to `false` and `hudAutoHide`/`mobFabAutoFade` default to `true`; portrait phones show two cards in a row (`mobilePortraitCols: '2'`).
- **Keyboard mouse controls:** `grab` (hold LMB, `G` / Laptop `Space`), `grabToggle` (toggle pick/drop, `X`), `keyRmb` (hold RMB pan/menu, `C`). All rebindable in `keys.js`.
- **Rendering settings of note:** `seamStyle`, `hideCompletedSeams`, `highlightStyle` / `dragHighlight` (`outer` | `all` | `none`), `hoverHighlight` (off by default), `dragLift` (1 = no enlarge), `lockedDim` (0 = true colours), `smallOnTop`, `tableTexRes`, `rectStyle`, `assemblyStyle` / `assemblyFit`, `lockCenterSnap`, `hqShadows`, `showPerf` (`F3`). Changing defaults for existing users requires a `settingsRev` (or `mobileUiRev`) migration in `settings.js`.

---

## 7. Critical Invariants

1. **Deterministic cut compatibility:** `test/logic.test.js` pins `OLD_CUT_SUM` and validates conservative `innerBoxes`. Do not alter cut math in `src/shared/geometry.js` or `src/shared/rng.js` in ways that change legacy room geometry.
2. **Network protocol:** `PROTOCOL_VERSION = 4` in `src/shared/room-logic.js`. Increment on incompatible WebSocket message changes. Adding optional fields to `options` does not require a bump.
3. **English-native code & i18n:** Write all new source strings, comments, and docs in English (many older comments are still Russian; do not mass-translate them as a side effect) with no emojis in documentation and no em-dashes anywhere (use a plain hyphen `-`). Add any new user-facing English strings to `src/renderer/js/i18n-dict.js` (`[en, uk, ru]`); the unit test requires every achievement, cosmetic, category, and library label to be translated. Mark dynamic user text (nicknames, chat, room names, tags) with `data-notr`.
4. **Security boundaries:** Never insert user-controlled strings with `innerHTML`, keep CSP strict in `index.html`, preserve `sandbox: true` / `contextIsolation: true` / `nodeIntegration: false`, keep SSRF checks in `safe-fetch.js` / `MainActivity.java`, never persist API credentials into `jobs.json`, and validate `localKey`, permissions, and rule locks authoritatively.
5. **No JS JIT / external binary assumptions in renderer:** Avoid `new Function(...)` codegen and keep platform binaries and disk access behind `platform.js` (check `platform.caps`) so Android / GrapheneOS / Vanadium stays clean.
6. **Booru & defaults preservation:** Keep all 8 Booru boards (`e621`, `gelbooru`, `danbooru`, `rule34`, `safebooru`, `e926`, `yandere`, `konachan`), the 4 museum sources, rating filters, credentials, and user defaults intact across both desktop and mobile.
7. **Debug & E2E hook:** Preserve `window.__pr` in `src/renderer/js/app.js` for `test/e2e.mjs`.
8. **Rule locks are one-way:** never add a code path (client or server) that clears `options.lockRules` or re-enables locked helpers.
9. **Progression:** never remove or rename achievement and cosmetic ids, they are stored in profiles. A new frame needs a `.frame-<id>` rule in `styles.css`, a new event needs an `EVENT_TIERS` entry, and every new achievement must be reachable by events the game really sends (tests check all three).
10. **Inline gradients:** set banner/cosmetic gradients via `backgroundImage`, not the `background` shorthand, so CSS `background-repeat` / `background-size` rules are not reset.

---

## 8. Commands

```bash
npm install          # Once, before the commands below
npm start            # Launch Electron app
npm test             # Run unit tests (logic, booru, net)
npm run test:e2e     # Run E2E tests (on Linux wrap with xvfb-run)
npm run dist:win     # Portable Windows .zip
npm run dist:win-exe # Portable Windows .exe (x64)
npm run dist:mac     # macOS .dmg
npm run dist:linux   # Linux .AppImage

nix develop                 # Desktop dev shell (Node + Electron)
nix build path:. --no-link  # Build package and run unit tests in checkPhase
nix run path:.              # Run desktop app from the working tree

nix develop path:.#android -c bash scripts/build-android.sh  # Build signed Android APK
nix develop path:.#android -c bash scripts/run-android.sh    # Build, install via adb, and launch APK
```

E2E suites need arguments and an Electron binary (use `xvfb-run` on Linux):

```bash
xvfb-run ./node_modules/.bin/electron --no-sandbox --ozone-platform=x11 test/e2e.mjs <image> <output-dir>
xvfb-run ./node_modules/.bin/electron --no-sandbox --ozone-platform=x11 test/web.mjs <image> <output-dir>  # add --phone for a phone-sized window
```

- `--ozone-platform=x11` is required under Wayland: otherwise the window opens on the user's real desktop with a wrong size and mouse checks fail.
- Parallel runs need separate output folders and `xvfb-run -n <number>`; `e2e.mjs` uses port 47811, so run only one at a time.
- `e2e.mjs` runs without WebGL2 there and covers the Canvas 2D fallback. Add `--use-angle=swiftshader --enable-unsafe-swiftshader` to `web.mjs` to cover the WebGL2 renderer.
- The suites cut the app off from the sound server (`PULSE_SERVER`, `ALSA_CONFIG_PATH`, `mute-audio`): the game plays music and sounds, and the user would hear them. Do the same in any script that starts the app.
- Tests are in English. Cyrillic is left only where it is the subject: language switching, UTF-8 and case handling, and migration of old Russian saves.

> Use `path:.` with Nix while new files are untracked in git: plain `nix run .` / `nix build .` only see files tracked by git.

---

## 9. Performance Notes

- **Render loop** (`game.js` `loop`, `view.js` `render`): draws only when dirty or animating. Call `dirty()` for overlay-only changes (cursor, selection, drag) and `sceneChanged()` only when resting pieces change, because it invalidates the cached layer and the spatial grid.
- **Hot paths:** avoid per-frame DOM reads, `getImageData`, and full scans of `state.groups`; reuse `sortedGroups()` and `spatialGrid()`.
- **Measuring:** use the `F3` overlay in the app or `test/bench.mjs`; do not claim a speedup without before/after numbers.
- **Gallery thumbnails load on demand:** `galleryList` returns metadata only (`needsThumb` marks videos without a saved frame). `gallery-ui.js` builds cards in steps while scrolling and asks `galleryThumbs(ids)` for pictures near the screen through `ThumbLoader`. Do not put image data back into `galleryList`.
- **Known bottleneck:** `Storage.list()` in `storage.js` still reads every room thumbnail for the lobby. Pass `{ thumbs: false }` when only the room status is needed.
