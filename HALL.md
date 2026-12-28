# The Sparring Gym

Run the asset checks from the project root with Node 24.

```sh
node scripts/hall/check.mjs
```

The game ships all twelve hall files in `public/hall/`. Play and production builds use those files directly. The check verifies the texture dimensions and container lengths, the relief grid, and the vertex indices, normals, weights and joints of all four background models.

## Room and Lighting

[createHall](src/world/hall.ts) builds one persistent scene. Wait for `hall.ready` before the first frame. On slow connections the first frame uses a 56,640-byte atlas with a small copy of each surface. After the first paint, `hall.refine()` loads the original materials, starting with the mat. Call `hall.update(dt, timeSeconds, camera, quality, mood, reaction, focus, separation)` after positioning the camera. Both time values use seconds. The last two arguments are the distance to the camera target and separation between the fighters (m). They let the crowd step out of the sightline in narrow views.

The floor is 74 m by 37 m. Seven columns and three rows of 8.4 m mats leave 2 m aisles. The middle mat is XI, with its top at the world origin. The bevel starts 23 mm inside each edge. The doors face the mountains along negative Z. The gallery, window tracery, oak doors, training racks and distant watchtowers are an original interpretation of the gym.

[floor.ts](src/world/hall/floor.ts) sets staggered plank joints, nail heads and edge wear in world space. The mats share a leather texture and a tangent-space normal map. The recessed wing roundel, corner tooling and seams affect the relief as well as the colour. On medium and high, the waxed hide reflects a blurred projection of the windows. On high, mat XI also uses a smaller repeat of clean leather grain.

The light mask in [air.ts](src/world/hall/air.ts) follows the openings in [architecture.ts](src/world/hall/architecture.ts). A directional shadow map covers the central fight. The room combines baked vertex shading, projected sunlight, lantern pools and drifting dust. Keep the two files aligned when changing the windows or sun angle.

The `quiet` mood turns the other cadets toward XI and lowers their guards. The `night` mood blends to moonlight and torchlight and clears the nearest mats. A reaction above 0.43 draws attention to the central exchange. Cadets watching a different mat also respond to their local drill.

## Rendering Budget

- **High (2)** uses the detailed aisle models, a 2048-pixel shadow map and light shafts sampled through the window mask.
- **Medium (1)** reduces shadow resolution to 1280 pixels and reserves detailed models for the immediate aisle.
- **Low (0)** keeps the reduced models, drops distant groups and gallery spectators, limits dust to 480 points and approximates the shafts with directional haze. The game renderer disables shadow mapping on this tier.

The background models use a 16-joint projection of the supplied 46-joint skeleton. Individual bone palettes, planted feet, arm targets and gaze changes share up to four instanced draws. A fifth draw projects a contact shadow under each boot and fades it as the foot lifts. Spectators shift their weight, check their wraps and turn their heads and shoulders to follow the exchange. The outer pairs follow timed practice drills and cannot damage the player.

The two near cuts preserve the eye and lip geometry. The distant cuts reduce each cadet to fewer than 1,900 triangles. Both levels bake curled fingers into the gloves. The cadets use two head shapes with per-instance changes to the profile, hair and skin tone. The limited cuts and simplified garments show at close range.

## Rebuilding the Art

Run `npm ci` once. The optional scripts below replace their own outputs in `public/hall/`. To compare a fresh set safely, set `HALL_OUTPUT` to another directory. The example assumes a sibling copy of The Gauntlet.

```sh
export HALL_OUTPUT=.work/hall-rebuild
node scripts/hall/textiles.mjs
node scripts/hall/cadets.mjs
node scripts/hall/vista.mjs ../the-gauntlet
node scripts/hall/atlas.mjs
node scripts/hall/check.mjs
diff -rq public/hall "$HALL_OUTPUT"
unset HALL_OUTPUT
```

- [textiles.mjs](scripts/hall/textiles.mjs) uses Playwright with local Google Chrome to draw the insignia from [emblem.ts](src/emblem.ts), stamp the stitched leather, bake its normal map and weave the standard. The noise, scuffs and weave use a fixed seed.
- [cadets.mjs](scripts/hall/cadets.mjs) needs the WebP command line tool `dwebp` on the system path. It reads the two low-detail sparring uniforms, head meshes 1 and 4, eye maps, face maps and leather from `public/rider/`. It reshapes the heads, fits gloves and reduces the meshes with meshoptimizer. [groom.mjs](scripts/hall/groom.mjs) casts rays from inside each head to fit the short crop and pinned bun without separate opacity maps. The binary contains the near fitted, near broad, far fitted and far broad cuts, in that order.
- [vista.mjs](scripts/hall/vista.mjs) reads the supplied Gauntlet assets at `public/world/relief.bin`, sectors 5, 0 and 1 of `public/world/ridge*.webp` and the granite, stone and timber maps in `public/materials/`. It samples every second column and fourth row of the three visible elevation sectors. Supply the path to the read-only reference project explicitly.

[atlas.mjs](scripts/hall/atlas.mjs) packs the nine finished WebP maps using [atlas.ts](src/world/hall/atlas.ts). Run it last. Each tile is unpacked separately for independent sampling and texture repeats.

The checked-in files reproduced byte for byte with Chrome 159 and `dwebp` 1.6.0 on macOS. Different browser and WebP versions can change encoded bytes.

## Credits

The academy insignia and rider source models come from the supplied Gauntlet project. Alpine terrain adapted from [swissALTI3D](https://www.swisstopo.admin.ch/en/height-model-swissalti3d), ©swisstopo. Elevations and viewing angles are altered for the fictional landscape.

The supplied material maps use [Granite Wall](https://polyhaven.com/a/granite_wall) by Dimitrios Savva and [Rough Wood](https://polyhaven.com/a/rough_wood) and [Rock 01](https://polyhaven.com/a/rock_01) by Rob Tuytel, available from Poly Haven under CC0.
