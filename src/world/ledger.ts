import * as T from 'three';

import { clamp, v } from '../game/frame';
import { lectern, patrol, shift, sight } from '../game/venue';
import { bronze, candle, halo, surface, workshop, writingDesk } from './desk';

function watchLamp() {
  const lamp = new T.Group(),
    brass = bronze();
  const shop = workshop();
  shop.turned(
    brass,
    0,
    0,
    0,
    [
      [0, -0.349],
      [0.097, -0.349],
      [0.099, -0.327],
      [0.064, -0.304],
      [0.065, -0.282],
      [0, -0.282]
    ],
    8
  );
  shop.turned(
    brass,
    0,
    0,
    0,
    [
      [0, -0.168],
      [0.096, -0.168],
      [0.096, -0.157],
      [0.038, -0.126],
      [0.037, -0.112],
      [0.023, -0.092],
      [0, -0.092]
    ],
    8
  );
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    shop.rod(
      brass,
      v(0.072 * Math.cos(a), -0.33, 0.072 * Math.sin(a)),
      v(0.085 * Math.cos(a), -0.167, 0.085 * Math.sin(a)),
      0.007
    );
  }
  shop.part(new T.TorusGeometry(0.059, 0.008, 7, 27), brass, 0, -0.047, 0);
  shop.finish(lamp);
  const pane = new T.Mesh(
    new T.CylinderGeometry(0.073, 0.064, 0.128, 12),
    new T.MeshBasicMaterial({ color: new T.Color(4.8, 2.97, 1.22) })
  );
  const glow = halo(0.99);
  glow.material.opacity = 0.63;
  const light = new T.PointLight(0xffae58, 1.48, 1.91);
  for (const source of [pane, glow, light]) {
    source.position.y = -0.225;
    lamp.add(source);
  }
  return lamp;
}

// The watch sweeps a sector from his stance, independent of the arm swing.
// Its width and falloff end exactly at the test used by exposed().
function watchLight() {
  const patch = new T.PlaneGeometry(sight.radius * 2, sight.radius * 2);
  const light = new T.Mesh(
    patch,
    new T.ShaderMaterial({
      uniforms: { limit: { value: v(sight.radius, sight.near, sight.angle) } },
      vertexShader: `
      varying vec2 st;
      void main() {
        st = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
      fragmentShader: `
      varying vec2 st;
      uniform vec3 limit;
      void main() {
        float d=length(st);
        float a=abs(atan(st.x,st.y));
        if (d>limit.x || (a>limit.z && d>limit.y)) discard;
        float sector=1.-smoothstep(limit.z*.82,limit.z,a);
        float core=1.-smoothstep(.08,limit.y,d);
        float end=1.-smoothstep(limit.x*.65,limit.x,d);
        // A faint scatter at the very edge makes the limit readable in
        // a rider's shadow. The spotlight supplies the direct component.
        float gap=min((limit.z-a)*d,limit.x-d);
        float rim=1.-smoothstep(0.,.055,abs(max(gap,limit.y-d)));
        float glow=.12*core+(.017+.036*sector)*(.98+.08*end)+.078*rim;
        gl_FragColor=vec4(1.32,.65,.198,glow);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending
    })
  );
  light.rotation.x = -Math.PI / 2;
  light.position.y = 0.012;
  const beam = new T.Group();
  beam.position.copy(patrol);
  const sweep = new T.SpotLight(0xffb667, 30.6, sight.radius + 0.52, sight.angle, 0.19);
  sweep.position.set(0, 0.81, 0);
  sweep.target.position.set(0, 0.61, -2.93);
  sweep.castShadow = true;
  sweep.shadow.camera.near = 0.62;
  sweep.shadow.mapSize.set(512, 512);
  sweep.shadow.normalBias = 0.004;
  sweep.shadow.bias = -0.00026;
  sweep.shadow.radius = 2.8;
  sweep.shadow.focus = 1.63;
  beam.add(light, sweep, sweep.target);
  return beam;
}

function readingRoom() {
  const scene = new T.Scene();
  scene.background = new T.Color(0x100b0c);
  const moon = new T.DirectionalLight(0x9fcaff, 1.48);
  moon.position.set(-0.32, 1.38, -0.21);
  const room = new T.HemisphereLight(0xeed3bd, 0x965b40, 0.74);
  const edge = new T.DirectionalLight(0x8aaeff, 1.53);
  edge.position.set(-0.63, 0.56, -0.85);
  const glow = new T.SpotLight(0xffc16d, 0.78, 1.49, 1.25, 0.61);
  glow.position.copy(candle).add(v(-0.039, 0.047, 0.023));
  glow.target.position.set(0.014, surface, 0);
  glow.castShadow = true;
  glow.shadow.mapSize.set(1024, 1024);
  glow.shadow.camera.near = 0.032;
  glow.shadow.camera.far = 1.49;
  glow.shadow.normalBias = 0.00061;
  glow.shadow.bias = -0.00019;
  glow.shadow.radius = 2.6;
  scene.add(moon, edge, room, glow, glow.target);
  return { scene, glow };
}

export async function desk(timber: T.Texture) {
  // The words are painted with the same type as the readable margin note.
  await Promise.allSettled([
    document.fonts.load('600 48px "Cinzel Variable"'),
    document.fonts.load('italic 48px "Crimson Pro Variable"')
  ]);
  const reading = readingRoom();
  const table = writingDesk(timber);
  const hall = new T.Group();
  hall.visible = false;
  const lamp = watchLamp(),
    beam = watchLight();
  const arc = new T.Mesh(
    new T.RingGeometry(sight.reach - 0.016, sight.reach, 96, 1, -2.76, 2.38),
    new T.MeshBasicMaterial({ color: 0xffd491, transparent: true, opacity: 0.76, depthWrite: false })
  );
  arc.rotation.x = -Math.PI / 2;
  arc.position.copy(lectern);
  arc.position.y = 0.018;
  const lantern = new T.PointLight(0xffb152, 1.11, 2.51);
  lantern.position.copy(candle).add(lectern);
  hall.add(lamp, beam, arc, lantern);
  const aura = halo(0.32);
  aura.position.copy(candle);
  const fire = new T.Mesh(
    new T.LatheGeometry(
      [
        [0, -0.026],
        [0.006, -0.022],
        [0.009, -0.014],
        [0.009, -0.005],
        [0.005, 0.007],
        [0, 0.024]
      ].map(([r, y]) => new T.Vector2(r, y)),
      16
    ),
    new T.MeshBasicMaterial({ color: new T.Color(5.5, 3.6, 1.18) })
  );
  fire.position.copy(candle);
  table.group.add(fire, aura);

  function light(t: number) {
    const wave = 0.53 * Math.sin(t * 13) + 0.21 * Math.sin(t * 23) + 0.25 * Math.sin(t * 5);
    fire.rotation.z = wave * 0.21;
    fire.scale.y = 1 + 0.13 * wave;
    aura.material.opacity = 0.79 + 0.08 * wave;
    lantern.intensity = 1.12 + 0.13 * wave;
    reading.glow.intensity = 0.678 + 0.045 * wave;
  }
  function open(week: number) {
    hall.visible = week === 0;
    const dest = week === 0 ? hall : reading.scene;
    dest.add(table.group);
    if (week) table.group.position.set(0, 0, 0);
    else table.group.position.copy(lectern);
    table.open(week);
  }
  function read(camera: T.PerspectiveCamera, t: number) {
    const { aspect } = camera;
    const tall = aspect <= 1;
    camera.near = 0.029;
    camera.far = 3.1;
    camera.zoom = 1;
    camera.fov = tall ? clamp(44 / aspect, 47, 103) : 44.7 * clamp(1.61 / aspect, 0.87, 1.54);
    camera.position.set(0.018 + 0.021 * Math.sin(t * 0.121), surface + 0.683, 0.526 + 0.017 * Math.sin(t * 0.194));
    camera.lookAt(0, surface + 0.078, 0.041);
    const offset = tall ? 0 : 0.236 - 0.036 * clamp(aspect - 1.75);
    camera.setViewOffset(
      innerWidth,
      innerHeight,
      -innerWidth * offset,
      tall ? innerHeight * 0.279 : 0,
      innerWidth,
      innerHeight
    );
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    light(t);
  }
  function patrolAt(time: number, fist: T.Vector3, yaw: number, still: boolean) {
    lamp.position.copy(fist);
    lamp.rotation.y = yaw;
    lamp.rotation.z = still ? 0 : 0.077 * Math.sin(time * 2.55);
    beam.rotation.y = shift(time);
    arc.material.opacity = still ? 0.78 : 0.72 + 0.17 * Math.cos(time * 2.81);
    light(still ? 0 : time);
  }
  return { hall, scene: reading.scene, open, read, patrolAt };
}
