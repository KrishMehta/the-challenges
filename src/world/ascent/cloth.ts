import * as T from 'three';

import { blade, wing } from '../../emblem';

const columns = 18,
  rows = 30;
export type Flag = {
  mesh: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>;
  width: number;
  height: number;
  seed: number;
  awake: boolean;
  pole: number;
};

export function makeFlag(
  material: T.MeshStandardMaterial,
  width: number,
  height: number,
  seed: number,
  pole: number
): Flag {
  const geometry = new T.PlaneGeometry(width, height, columns, rows);
  // The animated grid hangs below its origin. Allow for wind in both horizontal axes.
  geometry.boundingSphere = new T.Sphere(
    new T.Vector3(0, -height * 0.5, 0),
    Math.hypot(width * 1.1, width * 0.85, height * 0.6)
  );
  const mesh = new T.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return { mesh, width, height, seed, pole, awake: false };
}

// Every standard uses the same grid and three wave frequencies. Expand
// sin(phase + offset) and cos(phase + offset) into a shared spatial basis.
// Only the six time-dependent terms need evaluating for each moving flag.
const weave = Array.from({ length: (columns + 1) * (rows + 1) }, (_, i) => {
  const u = (i % (columns + 1)) / columns,
    v = Math.floor(i / (columns + 1)) / rows,
    w = v * v;
  const lag = -v * 7.6,
    flutter = lag + u * 1.56,
    ripple = 1.7 * lag + u * 2.76;
  const bend = lag + u * Math.PI,
    fold = u * Math.PI * 5.21 + lag * 0.21,
    pin = Math.min(1, v * 6);
  return {
    v,
    sway: w * 0.32,
    flutterS: Math.cos(flutter) * 0.23,
    flutterC: Math.sin(flutter) * 0.23,
    rippleS: Math.cos(ripple) * 0.087,
    rippleC: Math.sin(ripple) * 0.087,
    x: u - 0.5 - 0.22 * v,
    xc: Math.cos(bend) * v * 0.08,
    xs: -Math.sin(bend) * v * 0.08,
    y: Math.abs(u - 0.5) * 0.62 * v ** 8 + w * 0.17,
    yc: Math.sin(lag) * w * 0.12,
    ys: Math.cos(lag) * w * 0.12,
    edge: v === 1 ? Math.sin(i * 375.3) * 0.036 : 0,
    z: Math.sin(u * Math.PI * 2.55 - v) * 0.059 * pin,
    zc: Math.sin(fold) * 0.067 * pin,
    zs: Math.cos(fold) * 0.067 * pin
  };
});

function animate({ mesh, width, height, seed, pole }: Flag, time: number, strength: number) {
  const pos = mesh.geometry.attributes.position;
  const phase = seed + time * 3.73;
  const s = Math.sin(phase),
    c = Math.cos(phase),
    s1 = Math.sin(1.7 * phase),
    c1 = Math.cos(1.7 * phase);
  const s2 = Math.sin(0.21 * phase),
    c2 = Math.cos(0.21 * phase);
  for (let i = 0; i < weave.length; i++) {
    const q = weave[i];
    const wave = s * q.flutterS + c * q.flutterC + s1 * q.rippleS + c1 * q.rippleC;
    const x = width * (q.x + c * q.xc + s * q.xs) + q.sway * wave;
    const y = -height * q.v + width * (q.y + c * q.yc + s * q.ys) + q.edge;
    const z = width * (q.z + c2 * q.zc + s2 * q.zs + q.v * strength * (wave + 0.32));
    // A crosswind can pull the leeward side across its staff. Let it
    // curl in front of the shaft while the five rings stay pinned.
    const contact =
      T.MathUtils.smoothstep(q.v, 0.08, 0.35) * (1 - T.MathUtils.smoothstep(Math.abs(x - pole), 0.091, 0.28));
    pos.setXYZ(i, x, y, z + Math.max(0, 0.121 - z) * contact);
  }
  pos.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
}

const view = new T.Frustum(),
  vp = new T.Matrix4(),
  bounds = new T.Sphere();

export function updateFlags(flags: Flag[], time: number, wind: number, camera: T.Camera, sun: T.DirectionalLight) {
  // Refresh both views before drawing. A standard behind the camera can
  // still cast a visible shadow onto the rider or the course.
  camera.updateWorldMatrix(true, false);
  view.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  sun.updateWorldMatrix(true, false);
  sun.shadow.updateMatrices(sun);
  const shadows = sun.shadow.getFrustum();
  const eye = camera.position;
  for (const [i, flag] of flags.entries()) {
    const { mesh, width, height } = flag,
      edge = mesh.position;
    mesh.visible = !(
      Math.abs(eye.z - edge.z) < 1.47 &&
      Math.abs(eye.x - edge.x) < width + 0.55 &&
      eye.y > edge.y - height - 0.74 &&
      eye.y < edge.y + 0.68
    );
    bounds.copy(mesh.geometry.boundingSphere!).translate(edge);
    if (!mesh.visible || (!view.intersectsSphere(bounds) && !shadows.intersectsSphere(bounds))) {
      flag.awake = false;
      continue;
    }
    // Always initialise the current pose on the first visible frame.
    if (flag.awake && eye.distanceToSquared(edge) > 3000 && Math.floor(time * 20 + i) % 3 !== 0) continue;
    flag.awake = true;
    animate(flag, time, 1 + wind * 0.15);
  }
}

export function flagTexture(row: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 1024;
  const c = canvas.getContext('2d')!;
  const dye = c.createLinearGradient(0, 0, 384, 0);
  for (const [step, hue] of [
    [0, '#151824'],
    [0.27, '#252b3b'],
    [0.48, '#19202d'],
    [0.78, '#232d40'],
    [1, '#151824']
  ] as const)
    dye.addColorStop(step, hue);
  c.fillStyle = dye;
  c.fillRect(0, 0, 384, 1024);
  c.strokeStyle = '#dfc08a';
  c.lineWidth = 3;
  c.strokeRect(18, 16, 348, 1060);
  c.strokeStyle = '#9c7340';
  c.lineWidth = 6;
  c.strokeRect(7, 7, 370, 1020);
  c.lineWidth = 2.5;
  c.strokeStyle = '#cda464';
  c.fillStyle = '#ceb17e';
  for (const side of [-1, 1]) {
    c.save();
    c.translate(192, 0);
    c.scale(side, 1);
    c.stroke(new Path2D('M0 80H109L174 145M0 60H75L111 20M174 945L146 913V768L173 729'));
    for (const y of [105, 335, 482, 629, 779]) {
      c.fill(new Path2D('M146 ' + y + 'l7 17-7 17-7-17Z'));
    }
    c.restore();
  }
  c.fillStyle = '#ecd09b';
  c.fill(new Path2D('M192 38L205 68L192 98L179 68Z'));
  c.save();
  c.translate(34, 145);
  c.scale(1.44, 1.44);
  c.fill(new Path2D(wing), 'evenodd');
  c.fill(new Path2D(blade), 'evenodd');
  c.translate(220, 0);
  c.scale(-1, 1);
  c.fill(new Path2D(wing), 'evenodd');
  c.restore();
  c.beginPath();
  c.moveTo(192, 343);
  c.lineTo(199, 425);
  c.lineTo(192, 467);
  c.lineTo(185, 425);
  c.closePath();
  c.fill();
  c.strokeStyle = '#d6b16d';
  c.lineWidth = 2.9;
  c.stroke(new Path2D('M192 472L284 556L192 640L100 556ZM192 687L218 719L192 751L166 719Z'));
  c.fillStyle = '#e1b77d';
  c.font = '72px "Cinzel Variable", Georgia, serif';
  c.textAlign = 'center';
  if (row % 2) {
    c.translate(384, 0);
    c.scale(-1, 1);
  }
  c.fillText(['I', 'II', 'III', 'IV', 'V'][row], 192, 583);
  c.strokeStyle = '#d7b479';
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(61, 638);
  c.lineTo(192, 844);
  c.lineTo(323, 638);
  c.stroke();
  c.lineWidth = 1.8;
  c.beginPath();
  c.moveTo(55, 646);
  c.lineTo(192, 862);
  c.lineTo(329, 646);
  c.stroke();
  const img = c.getImageData(0, 0, 384, 1024);
  let seed = 5654;
  for (let i = 0; i < img.data.length; i += 4) {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0;
    const v = (seed / 2147483647) * 0.32 + 1;
    const shade = (i % 8 === 0 ? 0.9 : 1) * v;
    for (let j = 0; j < 3; j++) img.data[i + j] *= shade;
  }
  c.putImageData(img, 0, 0);
  return canvas;
}

// The silk stitching picks up the warm rim light on both faces. The
// unstitched cloth scatters a much softer blue from the valley.
export function standardCloth(row: number) {
  const map = new T.CanvasTexture(flagTexture(row));
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const material = new T.MeshStandardMaterial({ map, roughness: 0.84, side: T.DoubleSide });
  material.customProgramCacheKey = () => 'court-standard';
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <metalnessmap_fragment>',
        `
        #include <metalnessmap_fragment>
        float thread=smoothstep(.044,.33,sampledDiffuseColor.r);
        metalnessFactor+=.54*thread;
        roughnessFactor-=.39*thread;
        `
      )
      .replace(
        '#include <opaque_fragment>',
        `
        float grazing=pow(1.-saturate(dot(normal,geometryViewDir)),2.);
        float rim=smoothstep(.03,.89,-dot(normal,mat3(viewMatrix)*vec3(.76,.233,-.54)));
        outgoingLight+=vec3(.041,.066,.124)*(.081+.72*grazing)*(1.-thread);
        outgoingLight+=vec3(.208,.118,.029)*thread*(.48+rim+.47*grazing);
        outgoingLight+=vec3(.016,.005,.002)*rim;
        #include <opaque_fragment>
        `
      );
  };
  return material;
}
