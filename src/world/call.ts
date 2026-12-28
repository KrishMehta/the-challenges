import { type Fighter, pose } from '../game/fighters';
import { clamp, delta, ease, fist, heading, mix, q, sides, spatial, step, wave, type Side } from '../game/frame';
import { look, walk, walkTo } from '../game/venue';

type Direction = [number, number, number];

// Stage the hand-off between Vale and Riorson on the playable mat.
// Apply these changes only to fresh standing poses, before a bout.
function gesture(
  f: Fighter,
  side: Side,
  [x, y, z]: Direction,
  [fx, fy, fz]: Direction,
  [px, py, pz]: Direction,
  curl: number,
  amount: number
) {
  const hand = f.form.hands[side < 0 ? 0 : 1];
  const { pt, dir } = spatial(f.pos, f.yaw, f.scale);
  hand.point.lerp(pt(x, y, z), amount);
  hand.rotation.slerp(fist(side, dir(fx, fy, fz), dir(px, py, pz)), amount);
  hand.pole.lerp(dir(side * 0.63, -0.67, 0.31), amount);
  hand.curl = mix(hand.curl, curl, amount);
}

function withdraw(f: Fighter, sick: boolean, sinceCall: number) {
  const form = f.form;
  const { dir } = spatial(f.pos, f.yaw, f.scale);
  const weight = 1 - 0.4 * ease(0.11, 1.13, sinceCall);
  if (sick) {
    const catchBreath = wave(0.32, 0.7, 0.98, 1.66, f.time % 2.94);
    const hunch = weight * (0.29 + 0.16 * catchBreath);
    form.hip.y -= 0.1 * hunch;
    form.spine.multiply(q(-hunch * 0.84));
    form.chest.multiply(q(-hunch, 0.052 * weight, 0.053 * weight));
    form.neck.multiply(q(-hunch * 1.134));
    form.head.multiply(q(-hunch * 1.13, -0.12 * weight));
    form.breath += 0.6 * weight;
    form.strain += hunch;
    gesture(f, 1, [-0.047, 1.079 - hunch * 0.08, -0.166], [-1, -0.28, 0.3], [0, 0, 1], 0.338, weight);
    gesture(f, -1, [-0.119, 1.036, -0.401], [0.45, -0.35, -1], [0.86, -0.42, 0.135], 0.274, weight * catchBreath);
  } else {
    // Let the right leg take weight while the left heel hangs clear.
    const stepping = ease(-1.608, -1.245, sinceCall);
    const favour = weight * (1 - stepping * (0.39 - 0.32 * f.stride));
    form.hip.addScaledVector(dir(1, -0.31, 0), favour * 0.082);
    form.spine.multiply(q(-0.165 * favour, 0, -0.101 * favour));
    form.chest.multiply(q(-0.27 * favour, -0.148 * favour, -0.123 * favour));
    form.head.multiply(q(-0.243 * favour, 0.254 * favour, -0.096 * favour));
    const lifted = 1 - stepping;
    form.feet[0].point.addScaledVector(dir(0.007, 0.101, 0.138), lifted * lifted);
    form.feet[0].rotation.multiply(q(-0.396 * lifted * lifted));
    form.strain += 0.392 * favour;
    gesture(f, -1, [-0.184, 0.7, -0.218], [0.24, -1, 0.33], [1, 0, 0], 0.29, favour);
    gesture(f, 1, [0.44, 1.116, -0.23], [0.68, -0.25, -1], [0, -1, 0], 0.315, favour);
  }
  pose(f, form);
}

function volunteer(f: Fighter, violet: Fighter, sinceCall: number) {
  const form = f.form;
  const look = ease(-0.548, 0.013, sinceCall);
  const turn = clamp(delta(heading(f.pos, violet.pos) - f.yaw), -0.99, 0.99) * look;
  const settled = ease(1.76, 2.3, sinceCall);
  const breathe = Math.sin(f.time * 2.031);
  form.chest.multiply(q(0, turn * 0.263 - 0.146 * settled));
  form.neck.multiply(q(0, turn * 0.644));
  form.head.multiply(q(-0.056 * look - 0.061 * settled, turn, -0.032 * settled));
  // The Breathe shape on this rig opens the jaw by a tenth of its
  // range. Match the four vowel attacks in the recorded volunteer cue.
  form.speech =
    1.78 * wave(0.012, 0.102, 0.145, 0.224, sinceCall) +
    1.49 * wave(0.19, 0.296, 0.324, 0.381, sinceCall) +
    0.84 * wave(0.383, 0.447, 0.469, 0.532, sinceCall) +
    1.47 * wave(0.561, 0.627, 0.695, 0.851, sinceCall);
  // Open a hand towards the departing rider. Relax the shoulders as he
  // comes to rest. His hands stay empty throughout this last approach.
  const offer = wave(-0.43, 0.048, 0.365, 0.923, sinceCall);
  gesture(f, -1, [-0.463, 1.207, -0.291], [-0.58, -0.07, -0.88], [0.84, 0.66, -0.18], 0.243, offer);
  for (const side of sides) {
    const i = side === 1 ? 1 : 0;
    form.hands[i].point.y += settled * (0.021 + 0.007 * breathe);
    form.hands[i].curl += settled * (0.18 + side * 0.065 + 0.029 * breathe);
  }
  pose(f, form);
}

function protest(f: Fighter, sinceCall: number) {
  const intent = wave(0.12, 0.557, 2.52, 3.312, sinceCall);
  if (!intent) return;
  const form = f.form;
  const warning = wave(1.287, 1.962, 2.174, 2.912, sinceCall);
  form.spine.multiply(q(-0.122 * intent));
  form.head.multiply(q(-0.051 * intent, 0, 0.04 * intent));
  gesture(
    f,
    1,
    [0.172, 1.114 + warning * 0.209, -0.431 - warning * 0.223],
    [0.136, 0.72, -1],
    [0, 0, -1],
    0.147,
    intent
  );
  gesture(f, -1, [-0.297, 0.83, -0.146], [-0.063, -1, -0.09], [1, 0, 0], 0.735, intent);
  pose(f, form);
}

export function substitution(
  violet: Fighter,
  xaden: Fighter,
  dain: Fighter,
  vale: Fighter,
  sick: boolean,
  sinceCall: number
) {
  look(dain, sinceCall < 0 ? violet.pos : xaden.pos, 0, step);
  if (sinceCall < 0) {
    // Put the raised boot back down before turning toward the open wall.
    walk(vale, 0, 0, mix(2.31, 4.714, ease(-1.274, 0.1, sinceCall)));
    look(xaden, vale.pos, 0, step);
  } else {
    const speed = sick ? 1.32 : 1.248 + 0.34 * vale.stride;
    walkTo(vale, 3.95, -1.948, speed, 1.48);
    walkTo(xaden, 0, -1.124, 1.52, Math.PI);
  }
  withdraw(vale, sick, sinceCall);
  volunteer(xaden, violet, sinceCall);
  protest(dain, sinceCall);
  return ease(-0.54, 1.845, sinceCall);
}
