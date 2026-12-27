import * as T from 'three';
import { bay } from './masonry';
import { air, type Air } from './air';

function floorMaterial(map: T.Texture, atmosphere: Air, normal: T.Texture | null, central: boolean) {
  const mat = new T.MeshStandardMaterial({
    fog: false,
    map,
    normalMap: normal,
    roughness: normal ? 0.71 : 0.9,
    normalScale: new T.Vector2(1.2, 1.2),
    color: normal ? (central ? 0xf6f7fb : 0xc9c9cb) : 0xc6af99
  });
  mat.customProgramCacheKey = () => 'hall-floor-' + Number(!!normal);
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
    const light = T.ShaderChunk.lights_fragment_begin.replace(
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
        .replace('#include <lights_fragment_begin>', light)
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        roughnessFactor -= .18 * smoothstep(.035,.36, diffuseColor.r);
      `
        )
        .replace(
          '#include <opaque_fragment>',
          `
        vec2 offset = abs(mod(vHall.xz + ${bay / 2}, ${bay}) - ${bay / 2});
        float rim = max(offset.x, offset.y);
        ${normal ? '' : 'outgoingLight *= .42 + .58 * smoothstep(4.17,4.39,rim);'}
        float wall = max(abs(vHall.z) - 13.6, abs(vHall.x) - 31.);
        outgoingLight *= (1. - .75 * smoothstep(.6,4.6,wall));
        outgoingLight = haze(outgoingLight,vHall);
        #include <opaque_fragment>
      `
        );
  };
  return mat;
}

export function floors(group: T.Group, maps: Record<string, T.Texture>, atmosphere: Air) {
  maps.deck = maps.timber.clone();
  maps.deck.repeat.set(74 / 4.7, 37 / 4.7);
  const deck = new T.Mesh(
    new T.PlaneGeometry(74, 37).rotateX(-Math.PI / 2),
    floorMaterial(maps.deck, atmosphere, null, false)
  );
  deck.receiveShadow = true;
  deck.position.y = -0.045;
  deck.name = 'Timber floor';
  group.add(deck);
  const cut = new T.PlaneGeometry(8.4, 8.4).rotateX(-Math.PI / 2);
  const center = new T.Mesh(cut, floorMaterial(maps.leather, atmosphere, maps['leather-n'], true));
  center.name = 'Mat XI';
  center.receiveShadow = true;
  group.add(center);
  const others = new T.InstancedMesh(cut, floorMaterial(maps.leather, atmosphere, maps['leather-n'], false), 20);
  const frame = new T.InstancedMesh(
    new T.BoxGeometry(8.395, 0.049, 8.395),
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
      frame.setMatrixAt(k++, m.makeTranslation(i * bay, -0.026, j * bay));
      if (j || i) others.setMatrixAt(n++, m.makeTranslation(i * bay, 0, j * bay));
    }
  center.renderOrder = others.renderOrder = frame.renderOrder = 22;
  deck.renderOrder = 23;
  group.add(others, frame);
}
