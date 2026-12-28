import type { Campaign } from './game/campaign';
import { scheduled } from './game/campaign';
import { Duel } from './game/duel';
import { absent, cadets, first, imogen, neutral, xaden, type Fighter, type Input } from './game/fighters';
import { clamp, step, v } from './game/frame';
import { fadeFrom } from './game/motion';
import { Opponent } from './game/opponent';
import { exposed, lectern, look, patrol, place, shift, sight, walk, walkOn, walkTo, watchDuration } from './game/venue';
import { labels, type Device } from './input';
import { foley, keycap } from './mat';
import type { Stage, Setting } from './stage';
import { frame } from './studio';
import { substitution } from './world/call';

function legs(f: Fighter, p: Input, speed: number, stage: Stage, line?: number) {
  const factor = speed / Math.max(1, Math.hypot(p.x, p.y));
  const forward = Math.atan2(-p.x, p.y);
  f.guard = clamp(f.guard + step * (p.guard ? 5.47 : -4.92));
  const moving = Math.abs(p.x) + Math.abs(p.y) > 0.12;
  const yaw = moving ? forward : 0;
  const plant =
    line === undefined ? walk(f, p.x * factor, -p.y * factor, yaw) : walkOn(f, p.x * factor, -p.y * factor, yaw, line);
  if (plant) {
    stage.audio.play('step', clamp(f.pos.x * 0.15, -1, 1), speed * 0.29);
  }
}

function separate(a: Fighter, b: Fighter, space = 0.65) {
  const path = a.pos.clone().sub(b.pos);
  if (path.lengthSq() < space * space) a.pos.copy(b.pos).add(path.setLength(space));
}

function exit(f: Fighter) {
  fadeFrom(f, 0.34);
  f.move = 'ready';
  f.mode = 'walk';
  f.age = 0;
  f.guard = 0;
}

export const onDeck = [5, 1, 3] as const;

export function arrival(stage: Stage, c: Campaign): Setting {
  const view = frame(),
    final = c.week === 4;
  const me = place(0, -0.34, 4.76, 0, 'walk', final ? 3 : 0);
  const next = place(final ? xaden : imogen, -2.38, -2.56, -2.77);
  const [friend, player, opponent] = onDeck;
  const dain = final ? place(friend, 1.26, 2.221, 1.84) : place(friend, 1.82, 3.23, 1.09);
  const demo = new Duel({ player, opponent });
  Object.assign(demo.you, place(player, -1.081, 0.306, -1.295, 'spar'));
  Object.assign(demo.rival, place(opponent, 1.081, -0.306, Math.PI - 1.295, 'spar'));
  const booked = place(absent, 0.75, -1.37, 2.31, 'rest', 2);
  const pair = final ? [booked] : [demo.you, demo.rival];
  view.cast = [
    { fighter: me },
    { fighter: next },
    { fighter: dain, extra: true },
    ...pair.map(fighter => ({ fighter, extra: true }))
  ];
  view.shot = final ? 'quiet' : 'walk';
  const setting: Setting = { frame: view, track: 'gym' };
  const sick = c.night.spent.includes('risk');
  let called = false,
    exited = false,
    usher = false;
  const callAt = final ? 3.72 : 3.91;
  const clearAt = callAt + 2.62;
  function clear() {
    if (!exited) {
      for (const f of pair) exit(f);
      exited = true;
    }
    for (const [i, f] of pair.entries()) {
      const s = i ? 1 : -1;
      walkTo(f, s * 3.95, i ? -1.948 : 1.796, 2.24, s * 1.48);
      separate(me, f);
    }
    walkTo(next, 0, -1.124, 1.52, Math.PI);
  }
  function practice() {
    const a = neutral(),
      b = neutral(),
      t = demo.time;
    if (t < 0.53) a.y = b.y = 0.673;
    if (t > 0.64 && t < 0.66) a.strike = true;
    if (t > 0.74 && t < 1.19) b.guard = true;
    if (t > 1.36 && t < 1.39) b.power = true;
    if (t > 1.58 && t < 2.09) a.guard = true;
    if (t > 2.1 && t < 2.17) a.clinch = a.hold = true;
    if (t >= 2.17) {
      a.hold = true;
      b.guard = true;
      b.x = 1;
    }
    if (t >= 2.88 && t < 3.35) {
      a.y = -0.6;
      b.y = -0.53;
    }
    demo.tick(a, b);
    for (const e of demo.events) foley(stage, demo, e, 0.79);
    look(next, me.pos, 0.08, step);
  }
  setting.run = {
    kind: 'walk',
    title: final ? 'Fourth challenge' : 'Mat XI · Assessment',
    campaign: true,
    step(p) {
      const t = view.time;
      const line = t < callAt ? 2.76 : 1.124;
      legs(me, p, p.guard ? 1.16 : 2.04, stage, line);
      separate(me, dain);
      if (!final) look(dain, me.pos, 0, step);
      if (t > callAt && !called) {
        called = true;
        stage.audio.play(final ? 'volunteer' : 'name', -0.34);
      }
      if (final) {
        if (t > callAt - 0.54 && !usher) {
          usher = true;
          view.mood = 'quiet';
          setting.track = 'quiet';
          stage.audio.setScene('quiet');
        }
        view.progress = substitution(me, next, dain, booked, sick, t - callAt);
      } else if (t < callAt - 0.23) practice();
      else clear();
      if (t >= clearAt && me.pos.z <= 1.789 && Math.abs(me.pos.x) < 1.08) return 'enter';
    },
    hud(device) {
      const t = view.time,
        a = labels[device];
      let line = '',
        speaker = '';
      if (final) {
        if (!called) {
          speaker = 'Instructor';
          line = sick
            ? 'Vale, you’re ill. Off the mat. Who can take this bout?'
            : 'Vale, that ankle won’t hold. Off the mat. I need a replacement.';
        } else if (t < callAt + 1.88) {
          speaker = 'Xaden';
          line = 'I’ll take your place.';
        } else if (t < callAt + 5.68) {
          speaker = 'Dain';
          line = 'She’s a first-year, Riorson.';
        }
      } else if (!called) {
        speaker = 'Dain';
        line = 'Jack killed a boy on that mat. Promise me you’ll yield early.';
      } else if (t < callAt + 2.92) {
        speaker = 'Instructor';
        line = 'Violet Sorrengail! Mat eleven!';
      }
      const x = me.pos.x;
      const steer = x > 1 ? a.left : x < -1 ? a.right : a.forward;
      const tip = called
        ? `${keycap(steer)} Step onto the gold crest`
        : device === 'touch'
          ? `${keycap(a.move)} to move · Hold ${keycap(a.guard)}`
          : `${keycap(a.move)} Move · ${keycap(a.guard)} Guard`;
      return {
        task: called ? 'Face ' + cadets[next.id].name : final ? 'Wait for your pairing' : 'Watch the exchange',
        note: final ? (called ? 'Break his balance or escape' : 'Third Wing · Ellis Vale') : 'No weapons · No killing',
        line,
        speaker,
        tip
      };
    }
  };
  return setting;
}

export function sneak(stage: Stage): Setting {
  const view = frame();
  const me = place(0, 0, 2.92, 0, 'sneak'),
    watch = place(2, patrol.x, patrol.z, shift(0));
  view.shot = 'list';
  view.mood = 'night';
  view.cast = [{ fighter: me }, { fighter: watch, extra: true }];
  let seen = 0,
    reading = false,
    leaving = 0,
    hold = false;
  return {
    frame: view,
    track: 'night',
    run: {
      kind: 'sneak',
      title: 'After curfew',
      campaign: true,
      step(p) {
        hold = p.guard;
        legs(me, p, hold ? 1.18 : 2.02, stage);
        me.pos.z = clamp(me.pos.z, -3.23, 3.71);
        me.pos.x = clamp(me.pos.x, -3.38, 3.38);
        separate(me, watch);
        walk(watch, 0, 0, shift(view.time));
        reading = me.pos.distanceTo(lectern) < sight.reach;
        if (exposed(me.pos, view.time)) {
          const still = me.vel.length() < 0.14;
          seen += step * (hold ? (still ? -0.35 : 0.38) : 1.525);
        } else seen -= step * 1.84;
        seen = clamp(seen);
        leaving = p.tap ? leaving + step : 0;
        if (seen >= 1 || view.time >= watchDuration) return 'missed';
        if (leaving > 0.46) return 'skipped';
        if ((p.clinch || p.hold) && reading) return 'found';
      },
      hud(device) {
        const a = labels[device];
        const tip = reading
          ? device === 'touch'
            ? 'Tap ' + keycap('Read') + ' for your pairing'
            : keycap(a.clinch) + ' Read the pairing list'
          : device === 'touch'
            ? 'Hold ' + keycap('Creep') + ' to stay quiet'
            : `${keycap(a.move)} To the ledger · ${keycap(a.guard)} Creep`;
        return {
          task: reading ? 'The ledger is open' : 'Cross when the light turns',
          note:
            Math.ceil(watchDuration - view.time) +
            ' s · Hold ' +
            (device === 'touch' ? 'Leave to slip away' : a.tap + ' to leave'),
          alert: seen > 0.08 ? (hold ? 'Stay still in the light' : 'You’re in the light') : '',
          tip,
          meter: leaving > 0 ? leaving / 0.46 : seen > 0.01 ? seen : undefined
        };
      }
    }
  };
}

export function scout(stage: Stage, c: Campaign): Setting {
  const id = scheduled[c.week],
    view = frame();
  const d = new Duel({ player: 3, opponent: id, armed: true, difficulty: 1, seed: c.seed });
  const brain = new Opponent(d);
  view.duel = d;
  view.cast = [{ fighter: d.you }, { fighter: d.rival }];
  view.shot = 'watch';
  view.mood = 'night';
  let hand = 0;
  return {
    frame: view,
    track: 'night',
    run: {
      kind: 'watch',
      title: 'At the edge of the mat',
      campaign: true,
      reset: true,
      step(p) {
        const a = neutral();
        if (d.rival.move === 'jab' && d.rival.age > 0.12) hand = d.time + 0.25;
        if (c.week > 1) a.guard = d.time < hand;
        d.tick(a, brain.decide(d));
        for (const e of d.events) foley(stage, d, e, 0.82);
        if (d.result || view.time > 5.64 || ((p.clinch || p.strike) && view.time > 4.02)) return 'notes';
      },
      hud(device) {
        const options = device === 'touch' ? '' : ` · ${keycap(labels[device].retry)} Replay`;
        return {
          task: 'Watch ' + cadets[id].name,
          note: 'After-hours sparring',
          tip:
            [
              'Watch the feet and shoulders',
              'Which motion commits the blade?',
              'What follows the jab?',
              'Count the straight punches'
            ][c.week - 1] + options,
          you: 'Sawyer',
          other: first(id)
        };
      }
    }
  };
}

export function outside(stage: Stage, approach: typeof import('./world/ascent').approach, done = false): Setting {
  const view = frame();
  view.shot = 'outside';
  view.progress = done ? 1 : 0;
  const order = [0, -1, 1];
  view.cast = order.map((side, i) => {
    const path = approach(view.progress, side);
    const fighter = place([0, 1, 3][i], path.x, path.z - 4, side * 0.065, 'walk');
    return { fighter, extra: i !== 0 };
  });
  let waited = 0;
  const poseSquad = (dt: number) => {
    for (const [i, entry] of view.cast.entries()) {
      const f = entry.fighter,
        side = order[i];
      const path = approach(view.progress, side);
      const face = side * (0.06 + 0.53 * view.progress ** 2);
      const diff = path
        .clone()
        .sub(v(0, 0, 4))
        .sub(f.pos);
      const speed = diff.multiplyScalar(23).clampLength(0, 1.64);
      if (walk(f, speed.x, speed.z, face, dt) && !done) stage.audio.play('step', side * 0.69, i ? 0.34 : 0.61);
    }
  };
  if (done) return { frame: view, track: 'result', idle: poseSquad };
  return {
    frame: view,
    track: 'outside',
    run: {
      kind: 'outside',
      title: 'The ascent',
      campaign: true,
      step(input) {
        view.progress = clamp(view.progress + step * 0.301 * input.y);
        poseSquad(step);
        if (view.progress === 1) waited += step;
        else waited = 0;
        if (waited >= 2.43) return 'completed';
      },
      hud(device: Device) {
        const end = view.progress >= 1;
        return {
          task: end ? 'The Gauntlet' : 'Follow the squad',
          tip: end ? '' : keycap(labels[device].forward) + ' Walk to the edge',
          line: view.progress > 0.29 && view.progress < 0.896 ? 'That first climb? They call it practice.' : '',
          speaker: view.progress > 0.29 && view.progress < 0.896 ? 'Rhiannon' : ''
        };
      }
    }
  };
}
