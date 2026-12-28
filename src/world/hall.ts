import * as T from 'three';
import { shadowOnly } from './contact';
import { crowd } from './hall/cadets';
import { illuminate, sunlight } from './hall/air';
import { architecture } from './hall/architecture';
import { decor } from './hall/decor';
import { floors } from './hall/floor';
import { vista } from './hall/vista';

export type HallMood = 'day' | 'night' | 'quiet';

function daylight(scene: T.Scene) {
  const sun = new T.DirectionalLight(0xffdaa9, 6.15);
  sun.name = 'Daylight through the south wall';
  sun.position.set(0.565, 0.395, -1).multiplyScalar(17.9);
  sun.castShadow = true;
  const shadow = sun.shadow;
  shadow.camera.layers.enable(shadowOnly);
  Object.assign(shadow.camera, { left: -6.3, right: 6.3, bottom: -5.8, top: 5.8, near: 12, far: 32 });
  shadow.camera.updateProjectionMatrix();
  shadow.bias = -0.000095;
  shadow.normalBias = 0.006;
  shadow.radius = 1.72;
  // The high left lancets put a cool edge on dark sleeves when the
  // opponent is standing between the player and the open doors.
  const edge = new T.DirectionalLight(0xadceff, 1.28);
  edge.position.set(-1.12, 0.36, -0.68);
  const fill = new T.DirectionalLight(0xd6e6ff, 1.72);
  fill.position.set(-0.55, 0.43, 1.08);
  const bounce = new T.HemisphereLight(0xd4e5ff, 0xba8a71, 1.38);
  const fog = new T.FogExp2(0x8795ac, 0.016);
  scene.background = new T.Color(0xece1cf);
  scene.fog = fog;
  scene.add(sun, sun.target, fill, edge, bounce);
  const day = {
    sun: new T.Color(0xffdaa9),
    fill: new T.Color(0xd6e6ff),
    edge: new T.Color(0xadceff),
    fog: new T.Color(0x8795ac)
  };
  const dusk = {
    sun: new T.Color(0x8ebeff),
    fill: new T.Color(0xffc892),
    edge: new T.Color(0x9cbafb),
    fog: new T.Color(0x313856)
  };
  return (q: number, k: number) => {
    const side = q < 1 ? 768 : q < 2 ? 1280 : 2048;
    if (shadow.mapSize.x !== side) {
      shadow.mapSize.set(side, side);
      shadow.map?.dispose();
      shadow.map = null;
    }
    sun.color.copy(day.sun).lerp(dusk.sun, k);
    sun.intensity = 6.15 - k * 2.53;
    edge.color.copy(day.edge).lerp(dusk.edge, k);
    edge.intensity = 1.15 - k * 0.24;
    fill.color.copy(day.fill).lerp(dusk.fill, k);
    fill.intensity = 1.62 + k * 1.19;
    bounce.intensity = 1.43 - k * 0.43;
    fog.color.copy(day.fog).lerp(dusk.fog, k);
  };
}

/** One persistent venue. All metres are measured from the face of mat XI. */
export function createHall(scene: T.Scene) {
  const group = new T.Group();
  group.name = 'Basgiath sparring gym';
  scene.add(group);
  const night = { value: 0 };
  const atmosphere = sunlight(night);
  const lighting = daylight(scene);
  const maps: Record<string, T.Texture> = {};
  const loader = new T.TextureLoader();
  const loads = [
    'granite-low',
    'stone-low',
    'timber',
    'leather',
    'leather-n',
    'standard',
    'ridge5',
    'ridge0',
    'ridge1'
  ].map(
    name =>
      new Promise<void>((resolve, reject) => {
        const t = (maps[name] = loader.load(
          import.meta.env.BASE_URL + 'hall/' + name + '.webp',
          () => {
            if (name === 'timber') maps.deck.needsUpdate = true;
            resolve();
          },
          undefined,
          reject
        ));
        if (name !== 'leather-n') t.colorSpace = T.SRGBColorSpace;
        if (!name.startsWith('ridge')) t.wrapS = t.wrapT = T.RepeatWrapping;
        t.anisotropy = name.startsWith('leather') ? 8 : 2;
      })
  );
  let cadets: Awaited<ReturnType<typeof crowd>> | undefined;
  const ready = Promise.all([
    ...loads,
    vista(group, maps, night),
    crowd(group, atmosphere).then(update => {
      cadets = update;
    })
  ]).then(() => {});
  const { materials, lights, flags } = architecture(group, maps);
  for (const mat of materials) illuminate(mat, atmosphere);
  floors(group, maps, atmosphere);
  const effects = decor(group, maps.standard, flags, lights, atmosphere);
  const shadow = new T.Color(0x68758d),
    clear = new T.Color(0xffffff);
  let initialized = false;
  function update(
    dt: number,
    timeSeconds: number,
    camera: T.PerspectiveCamera,
    quality: number,
    mood: HallMood = 'day',
    reaction = 0,
    focus = 0,
    separation = 0
  ) {
    const target = mood === 'night' ? 1 : 0;
    night.value = initialized ? T.MathUtils.damp(night.value, target, 3.7, dt) : target;
    initialized = true;
    lighting(quality, night.value);
    for (const mat of materials) mat.color.copy(clear).lerp(shadow, night.value);
    atmosphere.airTime.value = timeSeconds;
    atmosphere.detail.value = quality;
    effects(timeSeconds, quality);
    cadets?.(dt, timeSeconds, camera, quality, mood === 'quiet', reaction, focus, separation);
  }
  lighting(1, 0);
  return { group, ready, update, timber: maps.timber };
}
