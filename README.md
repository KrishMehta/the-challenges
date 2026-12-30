# The Challenges

[Play The Challenges](https://krishvmehta.com/the-challenges) · [Controls](#controls) · [Local installation](#local-installation) · [Technical architecture](#technical-architecture)

## Overview

The Challenges is a single-player sparring game. Guide Violet from her unarmed assessment to the foot of the Gauntlet. Scout opponents after curfew, practise counters and review the last six seconds of each bout from any angle. The game uses TypeScript, Three.js and WebGL 2.

This is an unofficial fan game inspired by Rebecca Yarros’s *Fourth Wing*. It has no affiliation with or endorsement from the author or publisher.

## Gameplay Screenshots

[![Violet steps across Bram’s path as he drives forward on the sparring mat](docs/images/sidestep.jpg)](https://krishvmehta.com/the-challenges)

| Armed sparring | After curfew |
| --- | --- |
| [![A first-person view of a drawn dagger and an opponent in the training hall](docs/images/first-person.jpg)](docs/images/first-person.jpg) | [![A guard’s lantern sweeps the hall between Violet and the ledger](docs/images/night-watch.jpg)](docs/images/night-watch.jpg) |

Alpine terrain adapted from swissALTI3D, ©swisstopo.

## Play Online

Open [krishvmehta.com/the-challenges](https://krishvmehta.com/the-challenges) in a browser with WebGL 2 and hardware acceleration. Choose **Begin** for the assessment or **Training** for a guided first exchange. Play in landscape on a phone.

**Continue** restores the last checkpoint. Reloading during a fight restarts that bout and keeps your choices and pending drills. The game saves to `the-challenges.v1` in local storage on the current origin. If storage is unavailable, the menu says **Session only**.

### Controls

**Simple** sparring is the default for new and returning players. Hold **Strike** to step into range, chain punches and finish a pin. Tap for one attack. When the red bar appears, hold **Guard** to block, sidestep a charge or escape a hold. Switch to **Strike** on green and keep holding through the fall.

| Action | Keyboard or mouse | Standard gamepad | Touch in landscape |
| --- | --- | --- | --- |
| Strike, counter or pin | J or left click | X | Strike |
| Guard or escape | Shift, K or right click | LT | Guard |

Movement and daggers are optional on the mat. Move up to close the distance or sideways to circle. In armed bouts, use **Draw** to switch from punches to cuts. Step back to throw. The fighters face each other automatically.

#### Full Controls

Change **Sparring** in Pause or Settings to switch between Simple and Classic without restarting. Classic gives you manual control over distance, attack timing and grappling. The keyboard and controller shortcuts below also work in Simple. The extra touch buttons appear in Classic.

| Action | Keyboard or mouse | Standard gamepad | Touch in landscape |
| --- | --- | --- | --- |
| Move | W A S D or arrow keys | Left stick | Stick |
| Guard, brace or creep | Shift, K or right click | LT | Guard or Creep |
| Strike or cut | J or left click | X | Hit or Cut |
| Hook or rush from range | L | Y | Drive |
| Feint | F | B | Feint |
| Dodge or bridge | Direction + Space | Direction + A | Dodge or Bridge |
| Grip, turn or read the ledger | E | RB | Grip or Read |
| Draw a dagger | Q | LB | Draw |
| Throw a dagger | G | RT | Throw |
| Yield or leave the watch | Hold T | Hold D-pad down | Hold Yield or Leave |
| Look around | Middle drag or Alt + drag | Right stick | Drag clear of controls |
| Switch standing view | C | Click right stick | Eye |
| Retry | R | View | Circular arrow |
| Pause | Esc | Menu | Pause |
| Menu selection | Arrows, Enter and Esc | D-pad, A and B | Tap |

In Classic, hold Grip and steer to turn a clinch or maintain a pin. A thrown or stripped dagger is gone for that bout. With no steel left, strikes use fists. First person switches out to show both riders during a grapple.

## Features

### Game Modes

- **Begin** starts the assessment. Each night you have up to two choices. Find the ledger to scout a particular opponent, or practise and recover without a name. Watch a spar, identify the tell and remember it in the morning. A successful drill gives a little more time to counter a familiar opponent.
- **Training** previews each of four repeatable drills. Reset at any time.
- **Free sparring** lets you choose both riders from the eleven portraits and select armed or unarmed play. Drag to rotate the model. Use the wheel or controller triggers to zoom.

Results stay on screen. Replay asks before replacing the campaign. Training, free sparring and revisiting the course leave the results available.

### First Exchange

Choose **Training** and **Turn the rush**. In Simple, hold Guard as Bram charges. When he passes, switch to Strike to catch his arm. Keep holding until the pin bar fills. In **Break a hold**, let your partner grab you, then hold Guard until you’re free.

In Classic, dodge sideways after the front boot plants, hold Grip and steer across him. Follow the shoulder he lifts. To escape on your back, turn toward the rising shoulder and bridge as you lift.

### Review an Exchange

Choose **Review exchange** on a bout result. Scrub the last six seconds or use the marks to find a contact. Click or tap a rider's head, chest, belt, hand or boot to pause and follow that part through the move. Click empty space to release it. **Save frame** downloads a PNG at the current drawing resolution without the controls.

| Action | Keyboard or mouse | Standard gamepad | Touch in landscape |
| --- | --- | --- | --- |
| Play or pause | Space | Select Play or Pause | Play or Pause |
| Turn or zoom | Drag, wheel, Q and E, minus and plus | Right stick or triggers | Drag across or up |
| Cycle focus | C | Click right stick | Tap the rider |
| Seek | Drag or step with comma and period | LB or RB for marks | Drag the timeline |
| Change speed | Select the speed | X | Tap the speed |
| Centre | Reset view | Y | Reset view |
| Play from start | R | View | Rewind and play |
| Return to result | Esc | B | Result |

The review opens at half speed. Switch to quarter or normal speed to check timing. Reduced motion starts paused at the last mark. The recording lives in memory until you leave the bout. Reviewing a submission or escape leaves your progress and score intact.

### Settings

**Settings** includes Cadet, Rider and Wingleader difficulty, camera, coaching, reduced motion, detail and three volume controls. Difficulty changes at the next bell. The browser may require a tap or key press before it plays sound.

## Technical Architecture

| Source | Responsibility |
| --- | --- |
| [Bout](src/game/duel.ts) and [opponent](src/game/opponent.ts) | Footwork, attack timing, fatigue, recovery and reactions to delayed observations |
| [Grappling](src/game/grapple.ts) and [weapons](src/game/weapons.ts) | Clinches, throws, pins, escapes and dagger contact |
| [Campaign](src/game/campaign.ts) and [scouting](src/game/scouting.ts) | Night choices, the ledger, drills and the next opponent |
| [Input](src/input.ts), [Simple sparring](src/game/simple.ts) and [saves](src/save.ts) | Device controls, assisted footwork and grips, preferences and campaign checkpoints |
| [Rider rig](src/rider/rig.ts) and [motion](src/game/motion.ts) | Joint poses, hand and foot placement and contact landmarks |
| [Recording](src/game/exchange.ts) and [review](src/review.ts) | Recent poses, contact marks, camera focus and frame export |
| [Training hall](HALL.md), [mountain approach](ASCENT.md) and [sound](SOUND.md) | Architecture, lighting, scenery, room response and spatial audio |

## Physics and Rendering

The [duel](src/game/duel.ts) advances at 120 Hz. The [rig](src/rider/rig.ts) and the contact tests use the same posed landmarks. Sweeps test fists, cutting edges and thrown points between frames. Distance, posture, fatigue, commitment and recovery determine openings. The [opponent](src/game/opponent.ts) works from delayed observations. [Grappling](src/game/grapple.ts) uses a shared frame for the fall, pin, bridge, tap and recovery. The fighters use procedural animation and inverse kinematics.

The [hall](src/world/hall.ts) uses light projected through the gym windows, baked shading and moving shadows around the mat. The [mountain approach](src/world/ascent.ts) takes the player outside for the final walk. See [Graphics and Motion](GRAPHICS.md) for rendering options and visual checks.

## Local Installation

Install Node.js 24 and npm. Run these commands from the project root.

```sh
npm ci
npm run dev
```

Open [the local game](http://127.0.0.1:5173/) or use the address Vite prints if the port is busy. All models, textures, fonts and sound are local to the game. The generated uniforms are included. The optional [uniform workshop](scripts/attire.py) uses a separate copy of the source material.

## Testing

Run the simulation and asset tests, then build and preview the game.

```sh
npm run build:production
npm run preview
```

Open [the production preview](http://127.0.0.1:4173/the-challenges). Set `PORT` to change the preview port. For individual checks, run `npm test` or `npm run test:assets`. See [Verification](VERIFICATION.md) for browser tests, capture options and performance measurements.

### Production Build

`npm run build:production` runs both test suites and `npm run build`. The build checks TypeScript and writes `dist/the-challenges.html` and `dist/assets/the-challenges/`. Check the release locally, then compare it with the public route.

```sh
node scripts/release-check.mjs
node scripts/release-check.mjs https://krishvmehta.com/the-challenges
```

See [Deployment and Rollback](deploy/README.md) for the Vercel project and domain routes.

## Asset Credits

The eleven riders, AI-generated portraits, 46-joint rig, insignia, typography and terrain are adapted from [The Gauntlet](https://github.com/KrishMehta/the-gauntlet). The sparring uniforms, gym and choreography were made for this game. See the [distributed credits](public/credits.txt) for the full notices. Keep the terrain credit with published images of the landscape.

### Story Sources

The campaign takes its sequence from the [chapters 5 to 8 summary](https://www.sparknotes.com/lit/fourth-wing/section2/) and [chapter 9 summary](https://empyreanseriesfanclub.com/fourth-wing-chapter-9-summary/). The [campus description](https://empyreanseriesfanclub.com/riders-quadrant-campus/) informed the hall. The dialogue and compressed weekly schedule are original. The player can beat Imogen, yield early or need treatment.

Bram Voss fills the physical mismatch associated with Oren. Nessa Tor, Calder Rook and Ellis Vale are the other original cadets. The optional fictional poisoning choice is abstract. It can tire an opponent, have no effect or bring in a reserve. The final substitution has a cause on either route. Violet must escape or unbalance the volunteer to finish. The campaign ends on the approach to the course.

## Licence

The [MIT licence](LICENSE) covers my original code. It excludes the characters, dialogue, artwork, models, music and other game assets. See [Third-Party Notices](THIRD_PARTY_NOTICES.md) for the scope and the terms for individual materials.

## Fourth Wing Games

[Play the collection](https://krishvmehta.com/#games) or browse the five repositories in story order. Each game runs independently and keeps its own saves.

[The Parapet](https://github.com/KrishMehta/the-parapet) · **The Challenges** · [The Gauntlet](https://github.com/KrishMehta/the-gauntlet) · [Squad Battle](https://github.com/KrishMehta/squad-battle) · [War Games](https://github.com/KrishMehta/war-games)
