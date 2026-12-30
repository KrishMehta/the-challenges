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
- The [Simple sparring tests](tests/simple.test.ts) follow the on-screen actions with a delay of 375 or 600 ms. They cover the campaign, all four lessons, older saves, a single tap from range, a held combination, overlapping inputs and a late escape. Leaving the controls idle must never earn the escape drill.
- The Classic and rendering tests cover the timing of a rush, early and late defence, misses, reversals, pins, escapes, disarms, throws, knockout landings, preparation, campaign outcomes and checkpoint validation. The belt test follows all three hilts through extraction on all three difficulties. The contact test checks the fist's forward travel after impact. The rig checks measure the boot, elbow, hilt and scabbard from the skinned pose. The other checks cover adaptive resolution, previews, gaze, exertion, seeking, both departures at the substitution, walking bounds and the six-second recording window. The arrival camera test checks 3,240 combinations of screen shape, position, lens, turn and lift.
- [The roster check](scripts/check-roster.ts) runs all 121 ordered pairs both armed and unarmed on a fixed Rider seed. In Simple, a simulated player following the visible prompts with a 500 ms delay won all 242 bouts using only Strike and Guard. In Classic, all 242 idle players lost, all 242 counter players won by submission and none of the repeated punches alone won. These results describe the scripted approaches on that seed.
- [The release check](scripts/release-check.mjs) fetches each file anonymously, refuses redirects, checks MIME type, cache and crawler headers and compares SHA-256 digests to the build. The page, its slash variant, 146 assets and a second page load make 149 checks on the domain. The standalone destination needs 148.

## Playthroughs

Use Chrome with WebGL 2. Run the [Simple sparring check](scripts/play-simple.mjs) against the local build. It tries a counter and pin, an escape, drawing and throwing a dagger, switching styles during a bout and a training drill. It uses keyboard and mouse events, emulated touch and a simulated standard controller. Screenshots go to `showcase/simple/`.

```sh
node scripts/play-simple.mjs
```

The following Playwright scripts select Classic for the original timed sequences. They use fresh profiles and start an ephemeral local server by default. To test production, append the full HTTPS game URL. The scripts read the screen and saved progress and send ordinary button presses, movement and pointer events. Timing still matters, so inspect the capture if a counter misses.

```sh
node scripts/play-campaign.mjs --review --sound
node scripts/play-campaign.mjs --risk
node scripts/play-campaign.mjs --drills
node scripts/play-sparring.mjs
node scripts/play-inputs.mjs
node scripts/play-touch-campaign.mjs
```

- The standard campaign yields during assessment, takes both friends' lessons, finds two lists, scouts two opponents, deliberately misses the third list and skips the fourth. It reloads a checkpoint, lets the substitute release a hold and escapes another. The script checks results, replay cancellation and return to training. Add `--review` to inspect the first formal bout at quarter speed, turn the camera and verify the checkpoint on return.
- `--risk` accepts the fictional risk each week. The campaign seed selects its effects. One recorded origin run produced a tired opponent, an unaffected opponent and a reserve in that order. The reserve won by submission. No absence awards a victory.
- `--drills` attempts to win the assessment and uses both preparation turns on scouting and practice each week. It reloads a pending drill, yields to the substitute and checks that yielding alone cannot complete his lesson. The tested run ended with four submissions and a balance break.
- `--video` saves a silent Playwright recording. `--sound` also requires `ffmpeg` and `ffprobe`. It mirrors the game's final stereo output in the test browser, then matches saved stills to the captured frames and combines the audio segments across page reloads. It never opens a microphone. The resulting `campaign.mp4`, `timing.json`, `run.json` and screenshots are in `showcase/clean/`, `showcase/risk/` or `showcase/drills/`. External runs add `live-` to the folder name.
- [Sparring](scripts/play-sparring.mjs) checks the four Training previews, settings, both guard drills with the mouse, all eleven rider choices and portraits, camera controls, drawing, throwing, reset, six tap-outs, rematches, a mirror bout and storage isolation. It plays a disarm backwards, focuses on a face, exports a frame and checks the save.
- [Input checks](scripts/play-inputs.mjs) use an emulated standard gamepad and Chrome multitouch events. Both profiles win the rush drill, switch view, spend one dagger, yield and reset. The tests also disconnect a controller during play, break a pin with two thumbs, seek through the hold, follow a hand and export a PNG.
- The [touch campaign](scripts/play-touch-campaign.mjs) uses the on-screen controls from assessment to results. It turns the viewport, loses to Imogen, plays both recovery drills and deliberately misses the first list. It checks that lifting the stick over the next menu leaves the two choices intact. It then wins the first formal challenge, reloads a mistaken observation and lets the substitute take all three daggers before escaping. It opens free sparring and returns to the saved results.

## Graphics

```sh
node scripts/check-graphics.mjs --all
node scripts/check-resources.mjs
node scripts/check-startup.mjs
node scripts/profile-renderer.mjs release
```

- [Check the renderer](scripts/check-graphics.mjs) at each detail setting, then arm, switch view, rematch and leave. The full run inspects 54 frames across six profiles including Chrome with floating-point attachments disabled. Inspect the reports and stills in `showcase/checks-<host>/`.
- [Count WebGL objects](scripts/check-resources.mjs) over repeated picker and review loops on desktop and landscape touch. Compare subsequent loops with the first populated cache. Live driver handles and sampled JavaScript heap size measure different things. Neither measures total GPU memory.
- [Check startup](scripts/check-startup.mjs) in five new Chrome contexts. The final run presses Begin on a limited connection, walks onto the mat with an emulated thumb and reaches the assessment during the texture swap. Entries under `showcase/startup-<host>/` include the menu, walking and first bout times, transfer counts, intervals and stills.
- [Measure GPU work](scripts/profile-renderer.mjs) on an otherwise idle GPU. The last argument names the report in `showcase/measure/`. WebGL timer queries measure drawing before browser compositing. This local check needs a driver that exposes `EXT_disjoint_timer_query_webgl2`. Use the frame measurements below for delivered animation intervals.

The first three checks accept an HTTPS game URL. To use a separate Playwright installation with matching browser binaries for the cross-engine checks, set `PW_MODULE` to the absolute path of its `index.mjs`. Run playback, graphics and timing checks separately.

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

### Graphics Update on 28 December 2026

The local release build through `38bd592` used the same Mac. These are individual passes through the production preview with fresh profiles. Chrome desktop ran at 59.9 fps in the two bouts (16.7 ms at the 95th percentile, 33.4 ms longest). Chrome touch ran at 59.9 fps, WebKit touch at 60.8 fps and Firefox desktop at 119.4 fps. With a fourfold CPU slowdown Chrome touch averaged 59.3 fps. Its first bout interval was 133.3 ms and its opening interval was 650 ms. The raw data includes those stalls.

In the separate 8 Mbps touch startup check, the menu appeared after 3.01 s and 2.70 MB. Begin registered at 3.42 s. Walking started at 4.83 s, the assessment at 11.36 s and the final uniform swap at 15.00 s. The longest intervals were 33 ms in 392 walking frames and 17 ms in 253 assessment frames. The initial models can play throughout the swap. An idle player on the same connection saw the detailed faces at 9.62 s and the full uniforms at 13.76 s.

The local GPU profile sampled 150 combat frames per setting. At 1920 by 1080 on High, median rendering was 7.01 ms and the 95th percentile was 10.59 ms. It varied between runs and resolutions. The separate 1440 by 900 sample reached 12.67 ms at the 95th percentile. See [graphics and motion](GRAPHICS.md) for the matched captures and tradeoffs.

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

[Deployment and rollback](deploy/README.md) describes both repositories. The original production release passed all 143 asset comparisons on the standalone origin and the public domain. The domain checks compared 48 routes including 41 static files, and the controlled desktop and phone captures retained all 42 homepage links. The Parapet, War Games and The Gauntlet loaded and paused using their own assets. Current release receipts stay beside the local captures under `showcase/`. The local visual comparison in `showcase/graphics/index.html` includes its own findings and test files. These captures are excluded from Git and the Vercel build.
