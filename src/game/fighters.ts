import { presets } from '../rider/pose';
import { front, ground, landmarks, right, v, type Form, type Landmarks, type Side, sides } from './frame';

export const heavy = 11;
export const duelist = 12;
export const wrestler = 13;
export const absent = 14;
export const xaden = 8;
export const imogen = 6;
export const cadets = [
  ...presets.map(({ name }, i) => ({ name, base: i })),
  { name: 'Bram Voss', base: 4 },
  { name: 'Nessa Tor', base: 1 },
  { name: 'Calder Rook', base: 5 },
  { name: 'Ellis Vale', base: 2 }
];
export const first = (id: number) => cadets[id].name.split(' ')[0];
const scales = [0.935, 1, 0.998, 1.018, 1.066, 1.012, 0.986, 1.028, 1.083, 1.096, 1.041, 1.104, 0.993, 1.053, 1.048];
export type Move =
  'ready' | 'jab' | 'cross' | 'rush' | 'hook' | 'feint' | 'evade' | 'reach' | 'stagger' | 'draw' | 'throw' | 'check';
export type Style = 'pressure' | 'rush' | 'read' | 'snare' | 'duel';
export const styles: Style[] = [
  'duel',
  'pressure',
  'duel',
  'snare',
  'rush',
  'read',
  'pressure',
  'snare',
  'read',
  'rush',
  'pressure',
  'rush',
  'duel',
  'snare',
  'pressure'
];
export type Mode = 'walk' | 'sneak' | 'spar' | 'view' | 'rest';
export type Attack = 'jab' | 'cross' | 'hook' | 'rush' | 'reach' | 'throw';
export const attacks = new Set<Move>(['jab', 'cross', 'hook', 'rush', 'reach', 'throw']);
export type Input = {
  x: number;
  y: number;
  guard: boolean;
  hold: boolean;
  tap: boolean;
  strike: boolean;
  striking: boolean;
  power: boolean;
  evade: boolean;
  clinch: boolean;
  fake: boolean;
  draw: boolean;
  toss: boolean;
};
export const neutral = (): Input => ({
  x: 0,
  y: 0,
  guard: false,
  hold: false,
  tap: false,
  strike: false,
  striking: false,
  power: false,
  evade: false,
  clinch: false,
  fake: false,
  draw: false,
  toss: false
});

export function fighter(id: number, z: number, yaw: number, knives = 0) {
  const scale = scales[id];
  const pos = v(0, 0, z);
  const gait = sides.map(side => {
    const foot = pos
      .clone()
      .addScaledVector(right(yaw), 0.2 * side * scale)
      .addScaledVector(front(yaw), -0.215 * side * scale);
    foot.y = ground(foot) + 0.086 * scale;
    return {
      foot,
      start: foot.clone(),
      goal: foot.clone(),
      yaw: yaw - side * 0.23,
      lift: 0,
      progress: 1,
      fromYaw: yaw
    };
  });
  return {
    id,
    scale,
    pos,
    yaw,
    gait,
    broad: presets[cadets[id].base].body === 'm',
    style: styles[id],
    vel: v(),
    mode: 'spar' as Mode,
    foot: 0,
    gaitClock: 0,
    cycle: 0,
    age: 0,
    lastStep: 1,
    move: 'ready' as Move,
    dir: front(yaw),
    aim: yaw,
    tossPoint: v(),
    wind: 0.3,
    duration: 0,
    active: 0.18,
    hit: false,
    evaded: false,
    locked: false,
    side: 1 as Side,
    lastHand: 1 as Side,
    dodge: 1 as Side,
    breath: 0,
    guard: 0,
    fatigue: 0,
    heat: 0,
    chalk: 0,
    scuff: 0,
    balance: 1,
    open: 0,
    impact: 0,
    guardAge: 0,
    freshGuard: false,
    steering: 0,
    offGuard: 1,
    staggerSide: 1 as Side,
    capacity: knives,
    blades: Array.from({ length: knives }, (_, i) => i),
    drawn: -1,
    beltPull: 0,
    cooldown: 0,
    parry: 0,
    slip: 0,
    reachBuffer: 0,
    chain: 0,
    hitTime: 0,
    contactPoint: v(),
    deflection: 0,
    sinceAction: 3,
    time: 0,
    form: null! as Form,
    points: null! as Landmarks,
    previous: null! as Landmarks,
    transition: null as Form | null,
    blendTime: 0,
    blendSpan: 0,
    focus: 0,
    stride: 0,
    stats: {
      strikes: 0,
      contacts: 0,
      guarded: 0,
      parries: 0,
      feints: 0,
      misses: 0,
      slips: 0,
      counters: 0,
      takedowns: 0,
      escapes: 0,
      lost: 0,
      draws: 0,
      throws: 0,
      taps: 0,
      reversals: 0,
      body: 0,
      heavy: 0,
      damage: 0
    }
  };
}
export type Fighter = ReturnType<typeof fighter>;

export function pose(f: Fighter, form: Form) {
  f.form = form;
  f.previous = f.points;
  f.points = landmarks(form, f.scale, f.broad);
  f.previous ??= f.points;
}
