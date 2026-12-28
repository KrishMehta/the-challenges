# The Challenges

[Play The Challenges](https://krishvmehta.com/the-challenges) in a WebGL 2 browser. This unofficial single-player fan game follows Violet from her unarmed assessment to the first view of the Gauntlet. It runs independently of the other games.

## Setup

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open the local address Vite prints. To test the release layout, run the following commands and visit [the local game](http://127.0.0.1:4173/the-challenges).

```sh
npm run build:production
npm run preview
```

The build writes `dist/the-challenges.html` and `dist/assets/the-challenges/`. Set `PORT` to change the preview port. All models, textures, fonts and sound are local to the game.

## First Exchange

Choose **Training** and **Turn the rush**. Watch the front boot. If you step as soon as the shoulder drops, Bram can adjust. Move to one side and dodge after the boot plants. When he passes, hold Grip and steer across him. Keep the grip through the fall and shift toward the shoulder he lifts. Letting go gives him room to turn.

On defence, release your guard between attacks. Raise it as the hand comes forward to deflect. If caught, brace and turn. On your back, turn toward the rising shoulder and bridge as you lift. On a phone you can steer with your left thumb and use Guard, then Bridge, with your right.

## Controls

Move relative to the opponent during a bout. Up closes distance. Left and right circle. The fighters face each other automatically. Use the left stick or movement keys to walk between scenes.

| Action | Keyboard and mouse | Standard controller | Landscape touch |
| --- | --- | --- | --- |
| Move | WASD or arrows | Left stick | Stick |
| Guard, brace or creep | Shift, K or right click | LT | Guard or Creep |
| Strike or cut | J or left click | X | Hit or Cut |
| Hook or rush from range | L | Y | Drive |
| Feint | F | B | Feint |
| Dodge or bridge | Direction + Space | Direction + A | Dodge or Bridge |
| Grip, turn or read the ledger | E | RB | Grip or Read |
| Draw or throw | Q or G | LB or RT | Draw or Throw |
| Yield or leave the watch | Hold T | Hold D-pad down | Hold Yield or Leave |
| Look around | Middle drag or Alt + drag | Right stick | Drag clear of controls |
| Switch standing view | C | Click right stick | Eye |
| Retry | R | View | Circular arrow |
| Pause | Esc | Menu | Pause |
| Menu selection | Arrows, Enter and Esc | D-pad, A and B | Tap |

Hold Grip and steer to turn a clinch or maintain a pin. A thrown or stripped dagger is gone for that bout. Step back before throwing. With no steel left, strikes use fists. First person switches out to show both riders during a grapple.

## Review an Exchange

Choose **Review exchange** on a bout result. Scrub the last six seconds or use the marks to find a contact. Click or tap a rider's head, chest, belt, hand or boot to pause and follow that part through the move. Click empty space to release it. **Save frame** downloads a PNG at the current drawing resolution without the controls.

| Action | Keyboard and mouse | Standard controller | Touch |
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

## Modes and Saves

- **Begin** starts the assessment. Each night you have up to two choices. Find the ledger to scout a particular opponent, or practise and recover without a name. Watch a spar, identify the tell and remember it in the morning. A successful drill gives a little more time to counter a familiar opponent.
- **Training** shows the move as you highlight each of four repeatable drills. Reset at any time. **Free sparring** lets you choose both riders from the eleven portraits and select armed or unarmed play. Drag to rotate the model. Use the wheel or controller triggers to zoom.
- **Settings** includes Cadet, Rider and Wingleader difficulty, camera, coaching, reduced motion, detail and three volume controls. Difficulty changes at the next bell. The browser may require a tap or key press before it plays sound.
- **Continue** restores a checkpoint. Reloading during a fight restarts that bout. Choices and pending drills survive a reload. Saves use only `the-challenges.v1` in local storage on the current origin. If storage is unavailable, the menu says **Session only**.
- Results stay on screen. Replay asks before replacing the campaign. Training, free sparring and revisiting the course leave the results available.

## Combat and Story

The [duel](src/game/duel.ts) advances at 120 Hz. The [rig](src/rider/rig.ts) and the contact tests use the same posed landmarks. Sweeps test fists, cutting edges and thrown points between frames. Distance, posture, fatigue, commitment and recovery determine openings. The [opponent](src/game/opponent.ts) works from delayed observations. [Grappling](src/game/grapple.ts) uses a shared frame for the fall, pin, bridge, tap and recovery. The fighters use procedural animation and inverse kinematics.

The campaign takes its sequence from the supplied [chapters 5 to 8 summary](https://www.sparknotes.com/lit/fourth-wing/section2/) and [chapter 9 summary](https://empyreanseriesfanclub.com/fourth-wing-chapter-9-summary/). The [campus description](https://empyreanseriesfanclub.com/riders-quadrant-campus/) informed the hall. Dialogue, fight choreography and the compressed weekly schedule are original. The player can beat Imogen, yield early or need treatment.

Bram Voss fills the physical mismatch associated with Oren. Nessa Tor, Calder Rook and Ellis Vale fill the other unsupplied roles. The optional fictional poisoning choice is abstract. It can tire an opponent, have no effect or bring in a reserve. The final substitution has a cause on either route. Violet must escape or unbalance the volunteer to finish. The campaign ends on the approach to the course.

## Checks and Credits

See [graphics and motion](GRAPHICS.md) for the visual review and rendering options. See [verification](VERIFICATION.md) for the simulation, browser tests, capture options and measured performance. See [deployment and rollback](deploy/README.md) for the private repository and domain split.

The eleven riders, portraits, 46-joint rig, insignia, typography and terrain are adapted from the supplied *The Gauntlet* project. [The uniform workshop](scripts/attire.py) works from a local copy of the supplied sources. The generated uniforms are included. No workshop or adjacent repository is required for an ordinary build.

See [the hall](HALL.md), [the mountain approach](ASCENT.md), [sound](SOUND.md), [credits](public/credits.txt) and [source notices](notices/). This independent fan game is inspired by *Fourth Wing* by Rebecca Yarros. It has no affiliation with or endorsement from the author or publisher.
