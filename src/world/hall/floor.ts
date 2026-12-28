import * as T from 'three';
import { patrol, sight } from '../../game/venue';
import { leatherColour } from '../albedo';
import { bay, endWall } from './masonry';
import { air, type Air } from './air';

// Fold a clean portion of the same hide into a finer grain on the hero mat.
// Match the signs of the tangent-space slopes across each mirrored edge.
const grain = /* glsl */ `
  if (detail > 1.5) {
    vec2 tile = vMapUv * 13.;
    vec2 part = fract(tile) - .5;
    vec2 sampleUV = .269 + .183 * abs(part);
    vec2 pores = textureGrad(normalMap, sampleUV, .183*dFdx(tile), .183*dFdy(tile)).xy - .5;
    vec2 fade = smoothstep(vec2(0.),vec2(.045),min(abs(part),.5-abs(part)));
    normal = normalize(normal + tbn * vec3(pores * sign(part) * fade * 3.9, 0.));
    roughnessFactor += 1.07 * pores.x;
    diffuseColor.rgb *= 1. + 1.6 * (pores.x + pores.y);
  }
`;

// A broad, blurred reflection of the windows in the rubbed wax. Project
// into the actual tracery mask. The ceiling contributes no reflected sky.
const sheen = /* glsl */ `
  if (detail > .5) {
    vec3 N = transformNormalByInverseViewMatrix(normal,viewMatrix);
    vec3 V = normalize(cameraPosition-vHall);
    vec3 ray = reflect(-V,N);
    float path = (vHall.z + ${endWall}) / max(.24, -ray.z);
    vec2 opening = (vHall.xy + path * ray.xy) / vec2(${bay},14.) + vec2(.5,0.);
    float sky = textureLod(openings,opening,4.05+2.4*material.roughness).r;
    float toward = smoothstep(.23,.74,-ray.z)*smoothstep(.01,.14,opening.y);
    float glancing = pow(1.-clamp(dot(N,V),0.,1.),3.);
    vec3 reflection = mix(vec3(.65,.77,1.),vec3(.12,.24,.48),night);
    outgoingLight += reflection*sky*toward*(.03+.31*glancing)*(1.08-material.roughness);
  }
`;

// Only the patrol uses a spotlight on the hall floor. The watchman
// tests a horizontal sector. Project it onto the actual leather so the
// studs, raised seams, moving shadow and scuffed finish stay visible.
const watch = /* glsl */ `
  vec2 towardLamp = vec2(${patrol.x},${patrol.z})-vHall.xz;
  vec2 bearing = inverseTransformDirection(spotLight.direction,viewMatrix).xz;
  float planar = max(.001,length(towardLamp));
  float cosine = dot(towardLamp/planar,normalize(bearing));
  float sector = smoothstep(${Math.cos(sight.angle)},${Math.cos(sight.angle * 0.84)},cosine) * step(planar,${sight.radius});
  float close = 1. - smoothstep(.34,${sight.near},planar);
  float beam = max(sector,close) * (1. - .84 * smoothstep(3.86,${sight.radius},planar));
  float brass = exp2(-abs(cosine-.974)*222.) + .42*exp2(-abs(cosine-.942)*118.);
  float ribs = 1. - .17*brass*smoothstep(.74,2.1,planar);
  directLight.color = spotLight.color * (beam * ribs * 1.71 / (2.63 + .19*planar*planar));
  directLight.visible = beam > 0.;
`;

// Stagger the ends of the planks. The small iron pins and the worn joints
// are filtered in world space so they disappear cleanly in the distance.
const timber = /* glsl */ `
  vec2 size = vec2(.319,4.16);
  vec2 grid = vHall.xz / size;
  grid.y += fract(floor(grid.x) * .5857864);
  vec2 id = floor(grid);
  vec2 edge = (.5 - abs(fract(grid)-.5)) * size;
  float variation = fract(dot(id,vec2(.27233,.531241)));
  float crack = min(edge.x,edge.y);
  float aa = max(.0008,length(fwidth(vHall.xz)));
  float detailFade = 1.-smoothstep(.01,.057,aa);
  float groove = 1.-smoothstep(.001-.4*aa,.005+.5*aa,crack);
  float pin = 1.-smoothstep(.007-.43*aa,.009+.43*aa,length(edge-vec2(.042,.049)));
  float worn = smoothstep(.001,.006,crack) * (1.-smoothstep(.006,.016,crack));
  float height = .63*diffuseColor.r + .18*smoothstep(0.,.005,crack) + .068*worn;
  diffuseColor.rgb *= .88 + .22*variation + (.41*worn-.83*groove-.68*pin)*detailFade;
  metalnessFactor = .62 * pin * detailFade;
  roughnessFactor -= .19 * smoothstep(.025,.22,diffuseColor.r) + .35 * pin * detailFade;
  vec3 dx = normalize(dFdx(-vViewPosition)), dy = normalize(dFdy(-vViewPosition));
  vec3 slope = dFdx(height)*dx + dFdy(height)*dy;
  normal = normalize(normal - detailFade*slope);
`;

function floorMaterial(map: T.Texture, atmosphere: Air, normal: T.Texture | null, central: boolean) {
  const mat = new T.MeshStandardMaterial({
    fog: false,
    map,
    normalMap: normal,
    roughness: normal ? 0.78 : 0.9,
    normalScale: new T.Vector2(1.46, 1.46),
    color: normal ? (central ? 0xf6f7fb : 0xc9c9cb) : 0xc6af99
  });
  mat.customProgramCacheKey = () => 'hall-floor-' + (central ? 'centre' : normal ? 'outer' : 'wood');
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, atmosphere);
    shader.vertexShader =
      'varying vec3 vHall;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      #include <project_vertex>
      vec4 floorPosition = vec4(transformed,1.);
      #ifdef USE_INSTANCING
        floorPosition = instanceMatrix * floorPosition;
      #endif
      vHall = (modelMatrix * floorPosition).xyz;
    `
      );
    const light = T.ShaderChunk.lights_fragment_begin
      .replace(
        'getSpotLightInfo( spotLight, geometryPosition, directLight );',
        'getSpotLightInfo( spotLight, geometryPosition, directLight );\n' + watch
      )
      .replace(
        'getDirectionalLightInfo( directionalLight, directLight );',
        `getDirectionalLightInfo( directionalLight, directLight );
      #if UNROLLED_LOOP_INDEX == 0
        directLight.color *= mix(.094 + .906 * daylight(vHall), .52, night);
      #endif`
      );
    shader.fragmentShader =
      'varying vec3 vHall;\n' +
      air +
      shader.fragmentShader
        .replace('#include <map_fragment>', normal ? leatherColour : '#include <map_fragment>')
        .replace('#include <lights_fragment_begin>', light)
        .replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\n' +
            (normal
              ? `
        ${central ? grain : ''}
        float foil = smoothstep(.145,.41,diffuseColor.g);
        roughnessFactor -= .17 * smoothstep(.03,.23,diffuseColor.r) + .075*foil;
        metalnessFactor = .19 * foil;
      `
              : timber)
        )
        .replace(
          '#include <opaque_fragment>',
          `
        vec2 offset = abs(mod(vHall.xz + ${bay / 2}, ${bay}) - ${bay / 2});
        float rim = max(offset.x, offset.y);
        ${normal ? sheen : 'outgoingLight *= .42 + .58 * smoothstep(4.17,4.39,rim);'}
        float wall = max(abs(vHall.z) - 13.6, abs(vHall.x) - 31.);
        #if NUM_SPOT_LIGHTS > 0
          outgoingLight *= vec3(.67,.73,.81);
        #endif
        outgoingLight *= (1. - .75 * smoothstep(.6,4.6,wall));
        outgoingLight = haze(outgoingLight,vHall);
        #include <opaque_fragment>
      `
        );
  };
  return mat;
}

// Keep the playing surface at y=0. Only the last centimetres curl over
// the bound side of the padded frame, catching a thin rolling highlight.
function cushion() {
  const mat = new T.PlaneGeometry(8.4, 8.4, 5, 5).rotateX(-Math.PI / 2);
  const { position, normal, uv } = mat.attributes;
  const span = [-4.2, -4.194, -4.177, 4.177, 4.194, 4.2];
  const slope = [-1.9, -0.56, 0, 0, 0.56, 1.9];
  const inset = [0.015, 0.005, 0, 0, 0.005, 0.015];
  const n = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    const x = i % 6,
      z = Math.floor(i / 6);
    n.set(slope[x], 1, slope[z]).normalize();
    position.setXYZ(i, span[x], -Math.max(inset[x], inset[z]), span[z]);
    normal.setXYZ(i, n.x, n.y, n.z);
    uv.setXY(i, 0.5 + span[x] / 8.4, 0.5 - span[z] / 8.4);
  }
  return mat;
}

export function floors(group: T.Group, maps: Record<string, T.Texture>, atmosphere: Air) {
  maps.deck = maps.timber.clone();
  maps.deck.repeat.set(74 / 2.94, 37 / 4.94);
  const deck = new T.Mesh(
    new T.PlaneGeometry(74, 37).rotateX(-Math.PI / 2),
    floorMaterial(maps.deck, atmosphere, null, false)
  );
  deck.receiveShadow = true;
  deck.position.y = -0.045;
  deck.name = 'Timber floor';
  group.add(deck);
  const cut = cushion();
  const center = new T.Mesh(cut, floorMaterial(maps.leather, atmosphere, maps['leather-n'], true));
  center.name = 'Mat XI';
  center.receiveShadow = true;
  group.add(center);
  const others = new T.InstancedMesh(cut, floorMaterial(maps.leather, atmosphere, maps['leather-n'], false), 20);
  const frame = new T.InstancedMesh(
    new T.BoxGeometry(8.395, 0.034, 8.395),
    new T.MeshBasicMaterial({ color: 0x2a1b16 }),
    21
  );
  others.name = 'Flanking mats';
  frame.name = 'Bound edges';
  let k = 0,
    n = 0;
  const m = new T.Matrix4();
  for (let j = -1; j <= 1; j++)
    for (let i = -3; i <= 3; i++) {
      frame.setMatrixAt(k++, m.makeTranslation(i * bay, -0.0315, j * bay));
      if (j || i) {
        const dye = [0xd8caba, 0xf8f2e9, 0xdce5fa, 0xefe3db][(i + 3 * j + 8) % 4];
        others.setColorAt(n, new T.Color(dye));
        others.setMatrixAt(n++, m.makeTranslation(i * bay, 0, j * bay));
      }
    }
  center.renderOrder = others.renderOrder = frame.renderOrder = 22;
  deck.renderOrder = 23;
  group.add(others, frame);
}
