import { Duel, type Beat } from './duel';
import { pose, type Fighter } from './fighters';
import { clamp, step } from './frame';

// Combat creates a fresh Form at each pose change. Retain those solved poses
// and copy the mutable parts of the rig, including individual belt slots.
function rider(f: Fighter) {
  return {
    form: f.form,
    pos: f.pos.clone(),
    vel: f.vel.clone(),
    yaw: f.yaw,
    time: f.time,
    move: f.move,
    age: f.age,
    cycle: f.cycle,
    impact: f.impact,
    heat: f.heat,
    chalk: f.chalk,
    scuff: f.scuff,
    blades: f.blades.slice(),
    drawn: f.drawn,
    beltPull: f.beltPull
  };
}
function restore(f: Fighter, sample: ReturnType<typeof rider>) {
  Object.assign(f, sample);
  pose(f, sample.form);
}

const labels: Partial<Record<Beat, string>> = {
  slip: 'Sidestep',
  clinch: 'Grip',
  fall: 'Takedown',
  escape: 'Escape',
  parry: 'Parry',
  reversal: 'Reversal',
  block: 'Block',
  disarm: 'Disarm',
  throw: 'Throw',
  catch: 'Deflection',
  release: 'Release',
  tap: 'Tap',
  punch: 'Contact'
};

function sample(d: Duel, replay: Duel) {
  const h = d.grip;
  const actor = (f: Fighter) => (f === d.you ? replay.you : replay.rival);
  const mark = d.events.find(e => e.kind === 'disarm' || e.kind === 'tap') ?? d.events.find(e => labels[e.kind]);
  return {
    time: d.time,
    reaction: d.reaction,
    you: rider(d.you),
    rival: rider(d.rival),
    grip: h && { ...h, origin: h.origin.clone(), top: actor(h.top), under: actor(h.under) },
    loose: d.loose.map(a => ({
      ...a,
      by: actor(a.by),
      p: a.p.clone(),
      axis: a.axis.clone(),
      velocity: a.velocity.clone()
    })),
    label: mark && labels[mark.kind]
  };
}

// Keep the last six seconds in memory only. Rewinding must never run an
// opponent a second time, rescore a lesson or touch the campaign checkpoint.
export class Exchange {
  readonly view: Duel;
  private readonly frames: ReturnType<typeof sample>[] = [];
  private next = 0;

  constructor(private live: Duel) {
    this.view = new Duel(live.rules);
    this.record();
  }

  record() {
    this.frames[this.next] = sample(this.live, this.view);
    this.next = (this.next + 1) % (Math.round(6 / step) + 1);
  }

  get last() {
    return this.frames.length - 1;
  }

  private at(index: number) {
    return this.frames[(this.next + clamp(Math.round(index), 0, this.last)) % this.frames.length];
  }

  seek(index: number) {
    const frame = this.at(index),
      d = this.view;
    restore(d.you, frame.you);
    restore(d.rival, frame.rival);
    d.time = frame.time;
    d.reaction = frame.reaction;
    d.grip = frame.grip;
    d.loose.length = 0;
    d.loose.push(...frame.loose);
  }

  marks() {
    const out: { tick: number; label: string }[] = [];
    for (let tick = 0; tick <= this.last; tick++) {
      const { label } = this.at(tick);
      if (label) out.push({ tick, label });
    }
    return out;
  }
}
