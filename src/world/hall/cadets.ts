import * as T from 'three';
import type { Air } from './air';
import { bay, sequence } from './masonry';
import { section, contactShadows } from './section';
import type { Stance } from './stance';

interface Foot {
  from: T.Vector3;
  point: T.Vector3;
  goal: T.Vector3;
  base: T.Vector3;
  started: number;
}

function boot(): Foot {
  return { from: new T.Vector3(), point: new T.Vector3(), goal: new T.Vector3(), base: new T.Vector3(), started: -10 };
}

interface Cadet {
  boots: [Foot, Foot];
  touched: number;
  x: number;
  y: number;
  z: number;
  face: number;
  broad: boolean;
  scale: number;
  width: number;
  skin: number;
  hair: number;
  style: number;
  beat: number;
  phase: number;
  drill: number;
  role: number;
  attention: number;
  glance: number;
  startled: number;
}

const { sin, cos, PI, atan2 } = Math;
const { smoothstep, clamp } = T.MathUtils;

function enrol() {
  const random = sequence(754);
  const cadets: Cadet[] = [];
  function add(x: number, z: number, face: number, role = 0, beat = 0, phase = 0, height = 0) {
    const broad = random() < 0.49;
    cadets.push({
      x,
      z,
      face,
      y: height,
      broad,
      boots: [boot(), boot()],
      touched: -10,
      scale: 0.92 + 0.103 * random() + Number(broad) * 0.057,
      width: 0.936 + random() * 0.146,
      skin: 0.39 + 0.69 * Math.sqrt(random()),
      hair: 0.28 + 2.23 * random() ** 3,
      style: Math.floor(random() * 5),
      role,
      beat,
      drill: phase,
      phase: role ? phase : random() * PI * 2,
      attention: 0,
      glance: 0,
      startled: random()
    });
    return cadets[cadets.length - 1];
  }
  for (let i = -3; i <= 3; i++)
    for (let j = -1; j <= 1; j++) {
      if (i === 0 && j === 0) continue;
      const x = i * bay,
        z = j * bay;
      const phase = random() * 8;
      const beat = 0.67 + random() * 0.31,
        a = random() * PI;
      if (Math.abs(i) > 1 && random() < 0.28) continue;
      for (const side of [-1, 1]) add(x, z, a, side, beat, phase);
      for (let k = 0; k < 2 + Math.floor(random() * 3); k++) {
        const heading = k * 1.79 + phase;
        const r = 3.5 + random() * 0.42;
        add(x + r * sin(heading), z + r * cos(heading), heading, 0, beat, phase);
      }
    }
  // Watching from the aisle. Leave the centre of the approach to Violet.
  let index = 0;
  const styles = [1, 2, 4, 3, 5, 2, 0, 3, 5, 1, 3, 4, 2, 0, 1, 5, 4, 3, 1, 2];
  const variation = sequence(547);
  function spectator(x: number, z: number, face: number) {
    const q = variation() - 0.5;
    const p = add(x + 0.18 * q, z + 0.35 * q, face, 0, 0, 0, -0.045);
    p.broad = (index + Math.floor(index / 5)) % 2 === 0;
    p.scale = 0.978 + 0.12 * q + Number(p.broad) * 0.064;
    p.width = 0.915 + 0.172 * variation();
    p.style = styles[index++];
    if (p.style === 1 || p.style === 5) p.face += 0.39 * q;
  }
  for (const side of [-1, 1]) {
    for (const dir of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const z = dir * (1.78 + j * 0.952);
        const x = side * (5.29 + random() * 0.48);
        spectator(x, z, atan2(x, z) + side * dir * (j - 1) * 0.31);
      }
      const x = side * (1.42 + (dir === 1 ? 1.43 : 0));
      const z = 5.62 * dir;
      spectator(x, z, atan2(x, z) - 0.24 * side * dir);
      spectator(x + side * 0.93, z - 0.23, atan2(x, z) + 0.38 * side * dir);
    }
  }
  for (let j = 0; j < 20; j++) {
    const x = (j - 9.5) * 2.68 + random() * 1.1;
    add(x, 14.96, atan2(x, 15), 0, 0, 0, 5.32);
  }
  return cadets;
}

const wave = (t: number, a: number, b: number, c: number, d: number) => smoothstep(t, a, b) * (1 - smoothstep(t, c, d));
const motion: Stance = {
  guard: 0,
  shift: 0,
  lean: 0,
  slip: 0,
  strike: 0,
  duck: 0,
  turn: 0,
  pitch: 0,
  nod: 0,
  alert: 0,
  look: 0,
  style: 0,
  relax: 0,
  left: new T.Vector3(),
  right: new T.Vector3(),
  exhale: 0
};

// Move a single foot at a time, keeping the other planted in world space.
// Reset the contacts of off-camera cadets before they re-enter the frustum.
function step(p: Cadet, t: number, x: number, z: number, yaw: number) {
  const c = cos(yaw),
    s = sin(yaw),
    k = p.scale * p.width;
  let maxError = 0.115 ** 2;
  let next: Foot | undefined;
  let midStep = false;
  for (let i = 0; i < 2; i++) {
    const side = i * 2 - 1;
    const boot = p.boots[i];
    const width = side * (0.13 + 0.056 * p.startled + 0.065 * motion.guard);
    const lead = p.role && sin(p.drill) < 0 ? -1 : 1;
    const depth = lead * side * (0.037 + 0.058 * sin(p.phase) + 0.16 * motion.guard);
    boot.base.set(x + (width * c + depth * s) * k, 0, z + (depth * c - width * s) * k);
    if (p.touched + 0.18 < t || p.touched > t) {
      boot.point.copy(boot.base);
      boot.goal.copy(boot.base);
      boot.started = t - 1;
    }
    const u = clamp((t - boot.started) / 0.182, 0, 1);
    if (u < 1) {
      midStep = true;
      boot.point.lerpVectors(boot.from, boot.goal, u * u * (3 - 2 * u));
    } else boot.point.copy(boot.goal);
    const error = boot.point.distanceToSquared(boot.base);
    if (error > maxError) {
      maxError = error;
      next = boot;
    }
    const xx = (boot.point.x - x) / k,
      zz = (boot.point.z - z) / k;
    const target = i ? motion.right : motion.left;
    target.set(xx * c - zz * s, 0.089 + 0.044 * sin(u * PI), xx * s + zz * c);
  }
  if (!midStep && next) {
    next.from.copy(next.point);
    next.goal.lerpVectors(next.point, next.base, 1.24);
    next.started = t;
  }
  p.touched = t;
}

export async function crowd(group: T.Group, atmosphere: Air) {
  const { night } = atmosphere;
  const response = await fetch(import.meta.env.BASE_URL + 'hall/cadets.bin');
  if (!response.ok) throw new Error('Cadet models unavailable');
  const stream = new DataView(await response.arrayBuffer());
  const fitted = section(group, stream, 0, false, atmosphere);
  const broad = section(group, stream, fitted.cursor, true, atmosphere);
  const distantFitted = section(group, stream, broad.cursor, false, atmosphere, true);
  const distantBroad = section(group, stream, distantFitted.cursor, true, atmosphere, true);
  if (distantBroad.cursor !== stream.byteLength) throw new Error('Unexpected cadet data');
  const people = enrol();
  const shadows = contactShadows(group, atmosphere, people.length);
  const vp = new T.Matrix4(),
    frustum = new T.Frustum(),
    ball = new T.Sphere();
  let lastImpact = -10;
  return function update(
    dt: number,
    t: number,
    camera: T.PerspectiveCamera,
    quality: number,
    quiet: boolean,
    reaction: number,
    focus: number,
    separation: number
  ) {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    if (reaction > 0.43 && t > lastImpact + 1.1) lastImpact = t;
    const view = camera.matrixWorld.elements;
    for (const p of people) {
      const pivotRate = (1.15 + 0.42 * p.startled) * dt;
      p.attention = clamp(p.attention + (quiet ? pivotRate : -pivotRate), 0, 1);
      const sq = p.x * p.x + p.z * p.z;
      if (quality < 1 && (p.y > 0 || sq > 340)) continue;
      let opacity = 1;
      if (p.y !== 0 || sq < 440) opacity -= smoothstep(night.value, 0.03 + 0.2 * p.startled, 0.7 + 0.29 * p.startled);
      if (opacity <= 0.005) continue;
      ball.center.set(p.x, p.y + 0.86, p.z);
      ball.radius = p.role ? 2.35 : 1.24;
      if (!frustum.intersectsSphere(ball)) continue;
      // Give the orbiting camera a clear path behind the fighters. Fade
      // anyone close enough to cross the lens before removing that instance.
      const dx = p.x - view[12],
        dy = p.y + 0.86 - view[13],
        dz = p.z - view[14];
      const distance = dx * dx + dy * dy + dz * dz;
      if (distance < 9 || focus > 0) {
        const lateral = Math.abs(view[0] * dx + view[1] * dy + view[2] * dz);
        const clearance = Math.max(smoothstep(lateral, 1.35, 1.68), smoothstep(distance, 5.4, 9));
        opacity *= smoothstep(distance, 2.1, 3.8) * clearance;
        // A narrow view can put the camera in the next bay. Clear the
        // entire sightline to both fighters, even beyond the near fade.
        if (focus > 0 && p.y < 1) {
          const depth = -(view[8] * dx + view[9] * dy + view[10] * dz);
          const margin = (p.role ? 1.45 : 0.51) + clamp(depth / focus, 0, 1) * (0.71 + separation * 0.5);
          opacity *= Math.max(
            smoothstep(depth, focus - 0.33, focus + 0.67),
            smoothstep(lateral, margin, margin + 0.45)
          );
        }
        if (opacity <= 0.005) continue;
      }
      const w = p.phase + t * 1.7;
      const path = t - lastImpact - p.startled * 0.38;
      const react = wave(path, 0, 0.19, 0.46, 0.96) * (0.32 + 0.68 * p.startled);
      motion.exhale = sin(w * 1.52);
      motion.shift = 0.037 * sin(0.62 * w);
      motion.lean = 0.014 * sin(0.47 * w);
      motion.slip = 0.041 * sin(0.74 * w);
      motion.style = p.style;
      motion.look = 0.21 * sin(w * 0.67) + 0.044 * sin(w * 1.43) + 0.25 * wave((w + 2) % 14, 1.9, 2.26, 3.2, 3.68);
      motion.turn = 0.1 * cos(w * 0.63);
      motion.strike = motion.guard = motion.duck = 0;
      motion.relax = wave((t + p.phase * 3) % 10.3, 1.4, 1.9, 2.6, 3.16);
      motion.alert = react;
      let x = p.x,
        z = p.z,
        yaw = p.face;
      const a = smoothstep(p.attention, 0.12 * p.startled, 1);
      motion.relax *= 1 - a;
      motion.look *= 1 - 0.87 * a;
      motion.turn *= 1 - 0.68 * a;
      motion.pitch = motion.nod = 0;
      if (!p.role) {
        // Settle over one leg, then take the weight on the other heel.
        // The hip and shoulders counter-rotate while the boots stay put.
        const settle = 1 - 0.74 * a;
        const rest = settle * (0.59 * sin(0.24 * w + p.phase) + 0.46 * cos(3 * p.phase));
        motion.shift += 0.067 * rest;
        motion.slip += 0.095 * rest;
        motion.turn += settle * (0.245 * sin(2 * p.phase) - 0.18 * rest);
        motion.pitch = settle * (-0.027 - 0.063 * sin(2.5 * p.phase) - 0.056 * motion.relax);
        motion.nod = -0.097 + 0.055 * cos(0.63 * w + 0.61 * p.phase) - 0.051 * motion.relax;
        if (p.style === 3) motion.nod -= 0.22 * motion.relax;
        if (p.y > 0) motion.nod -= 0.21;
      }
      // The outer spectators watch their own pair. Let a few look over
      // at a loud exchange in the centre before everyone turns in silence.
      if (!p.role && p.beat) {
        const beat = ((t * p.beat + p.drill) % 3.84) - 0.21 * p.startled;
        const response = p.startled < 0.39 ? wave(beat, 1.59, 1.78, 1.95, 2.31) : wave(beat, 2.26, 2.43, 2.59, 2.93);
        motion.alert = Math.max(0.28 * react, (1 - a) * (0.34 + 0.51 * p.startled) * response);
        motion.lean += 0.058 * motion.alert;
        motion.shift -= 0.038 * motion.alert;
      }
      if (p.role) {
        // Reciprocal feint, cross and slip. A pair shares a clock and a
        // centre of rotation. Stagger the transfer of weight into each step.
        const cycle = (t * p.beat + p.phase) % 7.68;
        const beat = cycle % 3.84;
        const lead = cycle < 3.84 ? 1 : -1;
        const attack = lead === p.role;
        const stance = sin(p.drill) < 0 ? -1 : 1;
        const lock = 1 - a;
        const step = wave(beat, 0.21, 0.74, 2.11, 2.62);
        const jab = wave(beat, 0.62, 0.84, 0.88, 1.15) * (0.69 + 0.31 * cos(p.drill));
        const cross = wave(beat, 1.32, 1.58, 1.62, 1.95);
        const counter = wave(beat, 2.04, 2.27, 2.31, 2.55);
        const feint = wave(beat, 0.15, 0.31, 0.38, 0.5);
        const answer = attack ? counter : jab + cross;
        const r = 0.865 - 0.329 * step * lock + 0.028 * answer;
        const bearing =
          p.face + lock * (0.38 * cos((2 * PI * cycle) / 7.68) + 0.29 * lead * wave(beat, 2.59, 3.13, 3.37, 3.84));
        yaw = bearing + (p.role < 0 ? PI : 0);
        x += sin(bearing) * p.role * r;
        z += cos(bearing) * p.role * r;
        motion.guard = lock;
        motion.alert *= 0.19;
        motion.strike = stance * lock * (attack ? -0.51 * feint - jab + cross : counter);
        motion.shift += 0.063 * motion.strike;
        motion.lean += lock * (0.041 + 0.053 * Math.abs(motion.strike) - 0.17 * answer);
        motion.turn += lock * (-0.34 * stance + 0.22 * motion.strike);
        motion.duck = lock * (attack ? 0.46 : 0.84) * answer;
        motion.slip += lock * stance * (attack ? 0.21 * counter : -0.37 * jab + 0.23 * cross);
        motion.look *= 0.16;
      }
      const gaze = atan2(x, z) - yaw;
      const delta = atan2(sin(gaze), cos(gaze));
      // Keep the turn continuous when a sparring cadet faces away from XI.
      const turns = a < 0.01 || p.touched + 0.18 < t ? 0 : Math.round((p.glance - delta) / (2 * PI));
      p.glance = delta + 2 * PI * turns;
      if (p.y < 0) motion.look += 0.81 * (1 - a) * delta;
      yaw += p.glance * a * 0.76;
      motion.look += (a * 0.24 + (1 - a) * react * 0.21) * clamp(p.glance, -1.8, 1.8);
      step(p, t, x, z, yaw);
      // Choose detail by original bay. A moving camera never swaps the
      // silhouette of a person already in view.
      const near = (quality > 0 && p.y < 0) || (quality > 1 && sq < 55);
      const batch = near ? (p.broad ? broad : fitted) : p.broad ? distantBroad : distantFitted;
      batch.submit(motion, x, p.y, z, yaw, p.scale, p.width, p.skin, p.hair, opacity, p.startled);
      if (p.y < 1) shadows.submit(x, p.y, z, yaw, p.scale * p.width, opacity, p.boots, motion);
    }
    fitted.flush();
    broad.flush();
    distantFitted.flush();
    distantBroad.flush();
    shadows.flush();
  };
}
