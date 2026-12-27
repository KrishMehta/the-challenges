import * as T from 'three';

import { lectern, patrol, shift } from '../game/venue';

export function desk() {
  const group = new T.Group(),
    table = new T.Group();
  table.position.copy(lectern);
  group.add(table);
  const map = new T.TextureLoader().load(import.meta.env.BASE_URL + 'hall/timber.webp');
  map.colorSpace = T.SRGBColorSpace;
  const timber = new T.MeshStandardMaterial({ map, color: 0x67442b, roughness: 0.71 });
  const brass = new T.MeshStandardMaterial({ color: 0xd5a967, metalness: 0.41, roughness: 0.47 });
  const cover = new T.MeshStandardMaterial({ color: 0x52271e, roughness: 0.56 });
  const parchment = new T.MeshStandardMaterial({ color: 0xe6d498, roughness: 0.98, emissive: 0x372814 });
  function box(x: number, y: number, z: number, w: number, h: number, d: number, mat: T.Material) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    m.castShadow = m.receiveShadow = true;
    m.position.set(x, y, z);
    table.add(m);
    return m;
  }
  box(0, 0.911, 0, 1.72, 0.096, 0.753, timber);
  box(0, 0.744, 0, 1.621, 0.236, 0.636, timber);
  for (const x of [-0.739, 0.739]) {
    for (const z of [-0.264, 0.264]) {
      box(x, 0.36, z, 0.086, 0.816, 0.086, timber);
      box(x, 0.116, z, 0.099, 0.049, 0.099, brass);
    }
    box(x, 0.196, 0, 0.075, 0.071, 0.476, timber);
  }
  box(0, 0.24, 0, 1.545, 0.068, 0.071, timber);
  box(0, 0.982, 0, 0.648, 0.037, 0.471, cover);
  for (const s of [-1, 1]) {
    box(s * 0.146, 1.019, 0, 0.291, 0.064, 0.422, parchment).rotation.z = s * 0.083;
    for (let i = 0; i < 8; i++)
      box(s * 0.156, 1.068, i * 0.04 - 0.13, 0.172 + 0.026 * Math.cos(i), 0.002, 0.004, cover).rotation.z = s * 0.081;
  }
  for (let j = 0; j < 3; j++)
    box(-0.51, 0.998 + j * 0.063, -0.094, 0.281, 0.061, 0.39, j === 1 ? timber : cover).rotation.y = -0.18 + j * 0.276;
  const fire = new T.MeshBasicMaterial({ color: 0xffdfa1 });
  const candle = new T.Mesh(new T.CylinderGeometry(0.039, 0.048, 0.21, 10), parchment);
  candle.position.set(0.532, 1.06, -0.055);
  table.add(candle);
  box(0.529, 0.974, -0.055, 0.189, 0.026, 0.161, brass);
  const flame = new T.Mesh(new T.SphereGeometry(0.022, 10, 6), fire);
  flame.position.set(0.534, 1.204, -0.055);
  table.add(flame);
  const ring = new T.Mesh(
    new T.RingGeometry(0.831, 0.846, 66),
    new T.MeshBasicMaterial({ color: 0xfdcf78, transparent: true, opacity: 0.68, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 0.019, 0.479);
  table.add(ring);
  const lantern = new T.Group();
  lantern.position.copy(patrol);
  const wedge = new T.CircleGeometry(5.48, 42, Math.PI / 2 - 0.445, 0.89);
  const glow = new T.Mesh(
    wedge,
    new T.ShaderMaterial({
      vertexShader:
        'varying vec2 st; void main(){st=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 st;
      void main(){
        float d = length(st);
        float edge=1.-smoothstep(.29,.445,abs(atan(st.x,st.y)));
        float strength=(1.-smoothstep(.5,5.5,d))*.38+.065;
        gl_FragColor=vec4(1.,.667,.301,(.4+.6*edge)*strength);
      }`,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false
    })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.013;
  const light = new T.Mesh(new T.CylinderGeometry(0.068, 0.074, 0.168, 8), fire);
  light.position.set(0.338, 0.741, -0.162);
  lantern.add(light, glow);
  for (const y of [0.636, 0.843]) {
    const end = new T.Mesh(new T.CylinderGeometry(0.071, 0.091, 0.056, 8), brass);
    end.position.copy(light.position);
    end.position.y = y;
    lantern.add(end);
  }
  group.add(lantern);
  group.visible = false;
  return {
    group,
    update(t: number, visible: boolean) {
      group.visible = visible;
      if (!visible) return;
      lantern.rotation.y = shift(t);
      flame.scale.y = 1.81 + 0.26 * Math.sin(t * 18);
      ring.material.opacity = 0.64 + 0.22 * Math.cos(t * 3);
    }
  };
}
