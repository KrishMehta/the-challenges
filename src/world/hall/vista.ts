import * as T from 'three';
import { sequence } from './masonry';

const finish = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;
const air = /* glsl */ `
  uniform float night;
  const vec3 sun = normalize(vec3(.565,.395,-1.));
  vec3 cloud(vec3 ray) {
    float hot = max(dot(ray,sun),0.);
    vec3 mist = mix(vec3(.78,.85,1.0), vec3(1.65,1.08,.65), pow(hot, 4.));
    return mist + vec3(1.5,.73,.32)*pow(hot,40.);
  }
`;

export async function vista(group: T.Group, maps: Record<string, T.Texture>, night: T.IUniform<number>) {
  const random = sequence(26783);
  const airMap = new T.DataTexture(
    Uint8Array.from({ length: 64 * 64 }, () => 255 * random()),
    64,
    64,
    T.RedFormat
  );
  airMap.wrapS = airMap.wrapT = T.RepeatWrapping;
  airMap.magFilter = T.LinearFilter;
  airMap.minFilter = T.LinearMipmapLinearFilter;
  airMap.generateMipmaps = true;
  airMap.needsUpdate = true;
  const sky = new T.Mesh(
    new T.BoxGeometry(2, 2, 2),
    new T.ShaderMaterial({
      uniforms: { night, airMap: { value: airMap } },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
      varying vec3 vDir;
      void main(){
        vDir = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
      }`,
      fragmentShader: `
      varying vec3 vDir;
      uniform sampler2D airMap;
      ${air}
      void main() {
        vec3 ray = normalize(vDir);
        vec2 q = ray.xy / max(.32,-ray.z) * vec2(.091,.283);
        float wisps = texture2D(airMap,q).r*.47 + texture2D(airMap,q*1.92).r*.29
          + texture2D(airMap,q*3.96).r*.16 + texture2D(airMap,q*8.03).r*.08;
        float warm = pow(max(dot(ray,sun),0.), 5.);
        float horizon = smoothstep(-.15,.79,ray.y);
        vec3 c = mix(vec3(.76,.94,1.19),vec3(.094,.277,.59),sqrt(horizon));
        c += smoothstep(.43,.8,wisps) * mix(vec3(.7,.75,.79),vec3(.81,.62,.46),warm);
        c += vec3(1.51,.64,.16) * warm;
        float radius = length(ray - sun);
        c += vec3(7.,4.,1.5)*exp(-radius*13.);
        vec3 evening = mix(vec3(.051,.093,.178),vec3(.006,.014,.042), smoothstep(0.,.36,ray.y));
        evening += smoothstep(.47,.8,wisps) * vec3(.017,.022,.039);
        gl_FragColor = vec4(mix(c, evening, night), 1.);
        ${finish}
      }`
    })
  );
  sky.name = 'Valley sky';
  sky.frustumCulled = false;
  sky.renderOrder = 200;
  group.add(sky);
  const file = await fetch(import.meta.env.BASE_URL + 'hall/alps.bin');
  if (!file.ok) throw new Error('Alpine backdrop unavailable');
  const h = new Int16Array(await file.arrayBuffer());
  if (h.length !== 3 * 129 * 33) throw new Error('Unexpected alpine grid');
  // A reduced sector of the supplied swissALTI3D relief. The panoramic depth
  // range stays outside the camera's playable 3D scale.
  for (const [i, name] of ['ridge5', 'ridge0', 'ridge1'].entries()) {
    const xyz: number[] = [],
      uv: number[] = [],
      indices: number[] = [];
    for (let row = 0; row <= 32; row++)
      for (let col = 0; col <= 128; col++) {
        const u = col / 128,
          v = row / 32;
        const a = ((u + i - 1.48) * Math.PI) / 3;
        const r = 970 + v * 2130;
        const idx = row * 129 + col;
        const elevation = (h[i * 129 * 33 + idx] / 16) * 0.82 - 70;
        xyz.push(r * Math.sin(a), row ? elevation : Math.min(-260, elevation), -r * Math.cos(a));
        uv.push(u, 1 - v);
        if (col && row) indices.push(idx - 130, idx - 129, idx - 1, idx - 1, idx - 129, idx);
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(indices);
    const mountain = new T.Mesh(
      g,
      new T.ShaderMaterial({
        uniforms: {
          night,
          ridge: { value: maps[name] },
          stone: { value: maps['stone-low'] },
          airMap: { value: airMap }
        },
        side: T.DoubleSide,
        vertexShader: `
        varying vec2 vUv;
        varying vec3 vRay;
        void main(){
          vRay = position - cameraPosition;
          vUv = uv;
          vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * vRay, 1.);
          gl_Position = vec4(clip.xy, clip.w * (1. - .024 / length(vRay)), clip.w);
        }`,
        fragmentShader: `
        uniform sampler2D ridge;
        uniform sampler2D stone;
        uniform sampler2D airMap;
        varying vec2 vUv;
        varying vec3 vRay;
        ${air}
        void main(){
          vec3 ray = normalize(vRay);
          vec3 rock = texture2D(ridge, vUv).rgb;
          vec3 world = vRay+cameraPosition;
          vec2 p=vec2(vUv.x*10.+world.y*.0007,world.y*.0052+dot(world.xz,vec2(.0035,-.0012)));
          vec3 layer=texture2D(stone,p).rgb;
          float snow=smoothstep(.09,.46,rock.b);
          rock *= 1. + (1.-.65*snow)*clamp((layer.r-.265)*2.16,-.53,.62);
          float fog = 1.-smoothstep(-.086,.32,ray.y);
          vec2 q = vec2(ray.x*.13,ray.y*.88);
          float cloudlet = texture2D(airMap,q).r * .71 + texture2D(airMap,q*2.27).r * .29;
          float bank = smoothstep(.23,.78,cloudlet)*fog;
          float distanceHaze = .043 + .14*fog + .081*vUv.y + .097*bank;
          vec3 r = mix(rock * 1.79 + vec3(.038,.052,.081), cloud(ray) * vec3(.64,.73,.91), distanceHaze);
          vec3 moon = rock * vec3(.095, .149, .267) + vec3(.003, .007,.018);
          moon += vec3(.008,.022,.042)*(fog+.66*bank);
          gl_FragColor = vec4(mix(r,moon,night), 1.);
          ${finish}
        }`
      })
    );
    mountain.name = 'High ridges';
    // The relief is kilometres away and is projected without the normal
    // near and far limits. Enclose its angular sector at hall scale so
    // Three can cull it when the camera points at the gallery.
    const mid = ((i - 0.98) * Math.PI) / 3;
    g.boundingSphere = new T.Sphere(new T.Vector3(33 * Math.sin(mid), 3, -33 * Math.cos(mid)), 27);
    mountain.renderOrder = 185;
    group.add(mountain);
  }
}
