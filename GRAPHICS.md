# Graphics and Motion

Start **Training**, highlight **Turn the rush** and watch the lead boot. Play the drill and choose **Review exchange**. Pause on the plant, tap the wrist and step through the fall. Click empty space or choose **Reset view** to see the two bodies together. [Controls](README.md#review-an-exchange) and [browser checks](VERIFICATION.md#graphics) cover the other ways to inspect the exchange.

## Review Against the Previous Release

Use `c148186` for the earlier build. The priority is to let a player read commitment, contact and recovery from the riders. The same questions apply in a close portrait, the standard camera, first person, a narrow landscape viewport and a replay.

| Area | What was hard to read | What changed |
| --- | --- | --- |
| Guard and tell | The front hand opened around empty air and the wrist separated from the wrap. The boot floated on dark sections of the mat. | Fitted finger chains close around the palm or handle. Both uniform meshes carry the cuff through the turn. The shadow under the boot follows the sole. |
| Throw and pin | A forearm could turn almost halfway around in a tick. The planted leg drifted as the other rider bridged. | The paired poses share a grip, planted points and elbow direction through the fall, escape and rise. The grounded camera checks the extremities at each pose. |
| Steel | A bright line was easy to lose against the windows. Full and empty slots looked similar. | The edge, bevel, guard, pommel and wrapped grip pick up different highlights. The individual sheath follows the moving belt and rolls away from the floor during a fall. |
| Faces and hair | Light crossed cheeks, eyes and leather with similar highlights. The four original opponents looked too much like their source riders. | Skin reflects a broad window and smaller glints. Eye caps follow the observed guard. Separate strand highlights, changed profiles, hairstyles, brows and wraps distinguish the fighters. |
| Exertion | A long exchange looked much like its first second. | Flushing, breath, skin sheen and chalk respond to the fighter. The boot, landing and strike throw off dust or sweat at the actual contact. |
| Hall | A busy crowd and flat floor competed with the two central silhouettes. | Seams, raised edges, standards, gallery, arches and the mountain outlook give the room depth. The lens keeps both riders in focus and softens the crowd. Cadets work different drills and turn toward an impact. |
| Night and preparation | The list and the notes relied on text. The patrol was hard to relate to its sight line. | Four illustrated pages open on a candlelit desk. The watchman's lamp moves with his hand and projects the sector used in the stealth check. |
| Menus and coaching | The same camera cut through a shoulder on narrow screens. Training asked players to picture a move from its name. | Each dialogue, portrait and two-person shot accounts for aspect ratio. The four drills demonstrate their own move. Captions and the bridge prompt leave room over a pin. |
| Arrival and substitution | A sideways walk could take Violet off screen. Vale stood the same way on both paths. | The camera follows Violet laterally and turns about her shoulder. She plants both boots while waiting for the call. Vale favours his left ankle or doubles over. Dain reaches out to object. The volunteer looks at Violet and moves his jaw to the four vowel peaks in the recorded line. |
| Results and review | The last pose was easy to miss. | The result frames the finish. A six-second recording supports quarter speed, orbit, seeking, picking a body part and clean PNG export. |
| Handoff | The launch court had little contrast against the valley. | Worn paving, torchlight, fluttering flags, mountain haze and academy windows carry the eye to the first log. The last camera preserves the opening angle from The Gauntlet. |

The assessment, night choices, opponent decisions, campaign saves and audio cues still use the game simulation. The four training examples run through it. The [review buffer](src/game/exchange.ts) stores the last six seconds at 120 Hz. Seeking reads into a separate view. The [contact debris](src/world/impact.ts) samples particle age from the selected instant. Background cadets and ambient light remain part of the live scene. They are incidental to a replay.

## Checking the Movement

The combat comparison uses the same inputs on both builds. For each of six exchanges, the sequence of simulation ticks, phases and final outcomes matched. The numbers below use joint transforms in world space. The closest point on a rendered finger or sleeve can differ from its joint.

| Measurement | Earlier | Revised |
| --- | ---: | ---: |
| Largest forearm rotation in one 120 Hz step during the escape | 156.9° | 7.9° |
| Lowest knee during the rise, relative to the mat | −88 mm | 83 mm |
| Pinned left boot travel in the right turn | 123 mm | 0 mm to the nearest mm |
| Largest distance from the controlling fist to the wrist joint in that pin | 115 mm | 58 mm |
| Maximum lift of the lower boot during that throw | 84 mm | 14 mm |
| Resting elbow height after the knockout | −87 mm | 57 mm |

Inspect each side of the pin. Reversing the turn changes the reach of the shoulder. In the other direction the same joint measurement reached 76 mm. The [rig checks](tests/grip.test.ts) exercise the solved joints, blades and recovery. A test of every armed and unarmed roster pair checks that a delayed counter remains viable. These are controlled exchanges. Use fresh-profile [campaign tests](VERIFICATION.md#playthroughs) to check real input timing and [performance tests](VERIFICATION.md#performance) to measure delivery.

## Light and Detail

The [lens](src/world/lens.ts) renders linear colour and depth into a half-float target with up to four samples where supported. Focus follows the farther fighter along the camera axis. Reduced buffers estimate the out-of-focus light and small highlights. Nearby surfaces get short-range occlusion. The far pass rejects the foreground silhouette, including hair and blades. Tone mapping and a small dither finish the image.

The [contact shadows](src/world/contact.ts) use the posed limbs and loose weapons in one instanced draw. They stay active when the device cannot run the lens. A separate layer keeps the head in the sun shadow in first person. Standing first person changes to an external shot for grappling.

**Auto** starts at High on desktop and Medium on touch. The [detail controller](src/world/detail.ts) measures sustained frame intervals and waits for several healthy windows before trying higher detail again. Manual settings stay fixed. Low uses a smaller drawing buffer, direct colour, lighter geometry and fewer background updates. On devices without compatible colour and depth samples, the renderer uses direct output. The moving crowd, distant lights, shadow detail and hair can differ across those paths.

On a limited connection the opening uses a small room atlas, the lighter uniforms and the heads for the first walk. The detailed room and faces arrive while the game is playable. A slower swap may briefly change the hair and silhouette during the walk. The two large leather textures keep their encoded samples during upload and expand to linear colour in the shader. Filtering happens in a different order on this path. In 14 matched 1440 by 900 frames the mean absolute channel difference was below 0.2 out of 255 in each comparison.

## Evidence and Limits

The local comparison at `showcase/graphics/index.html` includes 38 image pairs and four slow-motion exchanges. Thirteen close views use matching camera transforms, projection, time and pose selection. The floor comparison includes the new grip and joint positions. Gameplay views preserve the new compositions, so framing differs between releases. Across 1,313 sampled frames, both head centres, fists and boot positions stayed inside the third-person camera view. That check measures projected points. The side-by-side edit uses 835 of those frames and plays at 15 fps, a quarter of the capture rate. Use the recorded campaign for a real-time view.

The geometry still uses a 46-joint skeleton and approximates contact with sweeps. Sleeves, hair and straps can overlap at extreme review angles. The depth pass works from visible surfaces. Distant highlights can break up around very fine strands. The mobile and controller checks use emulation. Verify thermal behaviour, tactile controls and Safari audio on hardware before drawing conclusions about a particular phone.

See [the hall](HALL.md), [the ascent](ASCENT.md), [credits](public/credits.txt) and [source notices](notices/). Alpine terrain adapted from swissALTI3D, ©swisstopo.
