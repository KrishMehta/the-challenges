# Verification

Run these checks from the game checkout with Node.js 24. Use a fresh local build when comparing a release. Browser captures, logs and build output are excluded from Git.

## Build and Simulation

```sh
npm ci --no-fund --no-audit
npm run build:production
node --import tsx scripts/check-roster.ts
node scripts/release-check.mjs
```

- `npm run build:production` runs `npm test`, `npm run test:assets`, the TypeScript check and the Vite production build. The asset check validates the riders, joint weights, textures and hall. The packaging step limits the output to the game page and its assets.
- The 31 tests cover the timing of a rush, early and late defence, misses, reversals, pins, escapes, disarms, throws, knockout landings, preparation, campaign outcomes and checkpoint validation. The belt test follows all three hilts through extraction on all three difficulties. The contact test checks the fist's forward travel after impact.
- [The roster check](scripts/check-roster.ts) runs all 121 ordered pairs twice, armed and unarmed. Three simulated players stand idle, repeat an advancing strike or use delayed defence and counters. On the fixed Rider seed, all 242 idle players lost, all 242 counter players won by submission and none of the repeated punches alone won. This establishes a path through the matchups on that seed. It does not measure player win rates.
- [The release check](scripts/release-check.mjs) fetches each file anonymously, refuses redirects, checks MIME type, cache and crawler headers and compares SHA-256 digests to the build. The page, its slash variant, 143 assets and a second page load make 146 checks on the domain. The standalone destination needs 145.

## Playthroughs

Use Chrome with WebGL 2. These scripts use Playwright in fresh profiles. They start an ephemeral local server by default. To test production, append the full HTTPS game URL. The scripts read the screen and saved progress and send ordinary button presses, movement and pointer events. Timing still matters, so inspect the capture if a counter misses.

```sh
node scripts/play-campaign.mjs --sound
node scripts/play-campaign.mjs --risk
node scripts/play-campaign.mjs --drills
node scripts/play-sparring.mjs
node scripts/play-inputs.mjs
node scripts/play-touch-campaign.mjs
```

- The standard campaign yields during assessment, takes both friends' lessons, finds two lists, scouts two opponents, deliberately misses the third list and skips the fourth. It reloads a checkpoint, lets the substitute release a hold and escapes another. The script checks results, replay cancellation and return to training.
- `--risk` accepts the fictional risk each week. The campaign seed selects its effects. One recorded origin run produced a tired opponent, an unaffected opponent and a reserve in that order. The reserve won by submission. No absence awards a victory.
- `--drills` attempts to win the assessment and uses both preparation turns on scouting and practice each week. It reloads a pending drill, yields to the substitute and checks that yielding alone cannot complete his lesson. The tested run ended with four submissions and a balance break.
- `--video` saves a silent Playwright recording. `--sound` also requires `ffmpeg` and `ffprobe`. It mirrors the game's final stereo output in the test browser, then matches saved stills to the captured frames and combines the audio segments across page reloads. It never opens a microphone. The resulting `campaign.mp4`, `timing.json`, `run.json` and screenshots are in `showcase/clean/`, `showcase/risk/` or `showcase/drills/`. External runs add `live-` to the folder name.
- [Sparring](scripts/play-sparring.mjs) checks both guard drills with the mouse, all eleven rider choices and portraits, camera controls, drawing, throwing, reset, six tap-outs, rematches, a mirror bout and storage isolation.
- [Input checks](scripts/play-inputs.mjs) use an emulated standard gamepad and Chrome multitouch events. Both profiles win the rush drill, switch view, spend one dagger, yield and reset. The tests also disconnect a controller during play and break a pin with two thumbs.
- The [touch campaign](scripts/play-touch-campaign.mjs) uses the on-screen controls from assessment to results. It turns the viewport, loses to Imogen, plays both recovery drills and deliberately misses the first list. It checks that lifting the stick over the next menu leaves the two choices intact. It then wins the first formal challenge, reloads a mistaken observation and lets the substitute take all three daggers before escaping. It opens free sparring and returns to the saved results.

## Performance

```sh
node scripts/measure.mjs
node scripts/measure.mjs --touch --limited
node scripts/measure.mjs --touch --slow-cpu
node scripts/measure.mjs --touch --webkit
node scripts/measure.mjs --desktop --firefox
```

`--webkit` and `--firefox` require the matching Playwright browser installations. Chrome's `--limited` profile applies 8 Mbps download throughput and 75 ms latency. `--slow-cpu` applies a fourfold Chrome CPU slowdown. The touch profile uses 844 by 390 CSS pixels at DPR 2. The desktop profile uses 1440 by 900 at DPR 1.

Reports under `showcase/measure/` contain the browser version, graphics renderer, transfer sizes, drawing buffer size and raw animation intervals. `hall-ready` marks the first interactive menu with a lightweight pair. `riders-ready` marks the close-up swap if it occurs before the player leaves. The menu-to-spar interval also includes the picker and automated button presses. The frame figures use browser animation timestamps across two sparring exchanges. First-frame delays and long intervals remain in the raw samples.

These measurements use a Mac with an Apple M5 Pro. Touch, CPU throttling and gamepad tests are emulations. Physical phone GPU, thermal behavior, mobile Safari audio, actual controller latency and speaker balance require hardware checks. The first-person camera is for standing combat. Two-person holds use an external camera. Collision uses posed landmarks and sweeps, so loose cloth and hair can still overlap in close contact.

### Public Build on 27 December 2026

These are individual fresh-profile runs on the public domain at `e49f1d7`. Chrome transferred about 3.2 MB by the interactive menu. The detailed fighters appeared at 1.86 s on desktop and 1.96 s on the unrestricted touch profile. Menu time starts at navigation. Frame times are from active sparring.

| Profile | Menu | FPS | Median | 95th percentile | Longest |
| --- | ---: | ---: | ---: | ---: | ---: |
| Chrome desktop | 1.02 s | 60.0 | 16.7 ms | 16.7 ms | 16.8 ms |
| Chrome touch | 1.26 s | 59.9 | 16.7 ms | 16.7 ms | 33.3 ms |
| Chrome touch at 8 Mbps | 3.87 s | 60.0 | 16.7 ms | 16.7 ms | 16.8 ms |
| Chrome touch at 4× CPU slowdown | 1.39 s | 59.6 | 16.7 ms | 16.7 ms | 83.3 ms |
| WebKit touch | 9.43 s | 61.0 | 17 ms | 19 ms | 31 ms |
| WebKit touch repeat | 0.90 s | 61.0 | 17 ms | 19 ms | 26 ms |
| Firefox desktop | 1.15 s | 119.8 | 8.3 ms | 9.8 ms | 25 ms |

Opening the armed picker and starting a bout took another 1.40 s on desktop Chrome and 7.29 s on the limited connection. WebKit took 27.84 s for that transition on its slowest run and 2.14 s on repeat. Three additional WebKit starts reached the public menu in 0.63, 0.66 and 0.90 s. The initial delay remains unexplained. The CPU-limited Chrome run also showed a 600 ms interval in the menu and one 83 ms interval in a bout. The averages do not guarantee consistent pacing on a physical phone.

## Release Evidence

[Deployment and rollback](deploy/README.md) describes both repositories. The original production release passed all 143 asset comparisons on the standalone origin and the public domain. The domain checks compared 48 routes including 41 static files, and the controlled desktop and phone captures retained all 42 homepage links. The Parapet, War Games and The Gauntlet loaded and paused using their own assets. Current release receipts stay beside the local captures under `showcase/`.
