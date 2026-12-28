# The Approach to The Gauntlet

The squad crosses the last five metres of the launch court. The two leading cadets step aside as Violet reaches the rotating log. The court, gate and walk are original staging for *The Challenges*. On a 16:10 or wider screen the final camera uses *The Gauntlet*'s starting position, shoulder offset, pitch and 56.5° vertical field of view. On narrower screens the lens widens to keep the flanking cadets in view.

## Scene

Load [`createAscent(quality)`](src/world/ascent.ts) for the handoff. Put the riders in its `scene`. Each frame, pass elapsed seconds and the player's walking progress (0 to 1) to `update(dt, time, camera, progress, quality, reducedMotion)`. Use `approach(progress)` for Violet and `approach(progress, -1)` and `approach(progress, 1)` for the squad. The landing is at Y = 0 and the course runs along negative Z.

Only walking changes the framing. Reduced motion keeps the camera angle fixed and slows the moving scenery. Switching motion settings preserves the current positions of the wheel, flags and circling birds. The course beyond the landing is scenery. The exterior owns no navigation, saves or combat state. Call `dispose()` when discarding the scene. The caller keeps ownership of the rider meshes.

## Rendering

The local [scene assets](public/ascent) load from `import.meta.env.BASE_URL`. The renderer uses ACES filmic tone mapping at exposure 1. The sky and the court share a low sun. Ice catches the direct light above the mist, and the academy windows stay lit in the same rooms as the camera pans. A single instanced mesh draws six choughs between the court and the keep.

The stage uses the four visible ridge sectors (5, 0, 1, 2) and a crop of the valley's conifer positions. Neighbouring sectors share elevation samples at each seam. [The ridge mesh](src/world/ascent/range.ts) uses samples on both sides of each seam to keep lighting continuous. During the walk, each sector renders only the range of angular strips that can enter the camera view.

The quality levels (0, 1, 2) change ridge sampling, valley detail, tree density, academy geometry, particles and shadow resolution. High traces shallow relief in [the paving](src/world/ascent/surfaces.ts) without moving the floor under the squad's feet. Medium and low keep the same worn stone, mortar and damp patches. Low projects the parapet and posts onto the paving when shadow maps are off. Starting on low also reduces the cliff mesh and texture filtering.

To check the handoff, stand still at the threshold, walk forward, then stop on the court. The wheel, axle, flags, grass and fire should keep moving while the camera stays still. Compare the angle of the rotating log, the first four stone columns and the academy on the right with the opening practice view of *The Gauntlet*. Check both motion settings and a wide landscape screen. Switch quality at the gate and halfway across the court to check the skyline and shadow edges.

## Credits

**Alpine terrain adapted from swissALTI3D, ©swisstopo.** Keep this credit with published views of the terrain. The scenery combines and reshapes [Swiss elevation data](https://www.swisstopo.admin.ch/en/height-model-swissalti3d) into a fictional mountain range. See the [swisstopo terms](https://www.swisstopo.admin.ch/en/terms-of-use-free-geodata-and-geoservices).

Krish Mehta supplied *The Gauntlet*'s academy, valley, terrain bakes, weather, materials, insignia, obstacle artwork and source code. The exterior adapts its rendering code under the [MIT licence](notices/Gauntlet-MIT.txt). The artwork and third-party materials retain their [separate terms](notices/Gauntlet-notices.md).

The [source credits](notices/Gauntlet-credits.txt) give the authors and links for the [Poly Haven CC0](https://polyhaven.com/license) scans and textures. This scene uses Dark Rock 02, Lichen Rock, Rough Wood, Knotted Pine Bark, Rusty Metal 02, Granite Wall, Cobblestone Large 01, Rock 01, Fern 02, Boulder 01 and Cliff Side.

The supplied `paving.webp` height map comes from the Cobblestone Large 01 normal map via *The Gauntlet*'s `tools/paving.mjs`. The supplied `fern.webp` retains the Fern 02 leaf mask for cutouts. Both files load with the exterior.
