import { type Cue } from './audio';
import { chapters, causeText, matchRules, pairing, scheduled } from './game/campaign';
import { Exchange } from './game/exchange';
import { Duel, escapeSpace, type Event, type Rules } from './game/duel';
import { cadets, first, heavy, imogen, type Input } from './game/fighters';
import { clamp, step } from './game/frame';
import { Opponent, pinSide } from './game/opponent';
import { Observation } from './game/scouting';
import { finishBalance, SimpleSparring } from './game/simple';
import { look, place } from './game/venue';
import type { Readout } from './hud';
import { labels, type Device } from './input';
import { actions, button, exercises, link, panel, report, simpleTips, type Drill } from './menus';
import type { Setting, Stage } from './stage';
import { frame } from './studio';

export type Card =
  { mode: 'match' | 'free' } | { mode: 'training' | 'friend' | 'drill'; lesson: Drill; opponent: number };
export const keycap = (s: string) => `<kbd>${s}</kbd>`;
const cues = new Set([
  'step',
  'scrape',
  'breath',
  'swing',
  'punch',
  'block',
  'parry',
  'clinch',
  'fall',
  'escape',
  'tap',
  'cheer',
  'draw',
  'throw',
  'disarm',
  'bell',
  'catch'
]);
export function foley(stage: Stage, d: Duel, e: Event, power = 1) {
  let cue: string = e.kind;
  const by = e.by;
  if (cue === 'guard' || cue === 'miss' || cue === 'feint') return;
  if (cue === 'clatter') cue = 'disarm';
  if (cue === 'parry' && d.other(by).drawn === -1 && !d.events.some(a => a.kind === 'disarm')) cue = 'block';
  if (cue === 'slip') cue = 'whoosh';
  if (cue === 'release' || cue === 'reversal') cue = 'strain';
  if (cue === 'hurt') cue = 'grunt';
  if (!cues.has(cue) && !['whoosh', 'strain', 'grunt'].includes(cue)) return;
  stage.studio.contact(d, e);
  const pos = by.points.chest.clone().project(stage.studio.camera);
  const force = e.kind === 'punch' || e.kind === 'step' || e.kind === 'clatter' ? e.value : 1;
  stage.audio.play(cue as Cue, clamp(pos.x, -1, 1), power * force);
}

function achievement(lesson: Drill, d: Duel) {
  const s = d.you.stats;
  if (lesson === 'guard') return s.parries > 0;
  if (lesson === 'disarm') return d.rival.stats.lost > 0;
  if (lesson === 'escape') return s.escapes > 0 && !d.grip;
  const defended = s.slips > 0 || (d.simple && (s.guarded > 0 || d.rival.stats.misses > 0));
  return defended && s.counters > 0 && d.result?.win && d.result.cause === 'submission';
}
const praise: Record<Drill, string> = {
  rush: 'You stopped the charge, caught the arm and kept the far shoulder down.',
  guard: 'You caught the hand on the way in. Step into the opening for a grip.',
  escape: 'Your hips turned before the grip could tighten. Now you can get back to your feet.',
  disarm: 'The blade is on the leather. Watch the free hand while you close.'
};

function drillTip(lesson: Drill, d: Duel) {
  if (d.simple) return simpleTips[lesson];
  if (lesson !== 'rush' || !d.result?.win) return exercises[lesson].tip;
  if (!d.you.stats.slips)
    return d.you.stats.damage
      ? 'You held the pin, but the charge landed. Step to the side when the front boot plants.'
      : 'You got the pin. Try stepping aside and letting the charge miss before you take the arm.';
  return 'You stepped clear. This time, catch the arm before your partner recovers.';
}

function feedback(d: Duel, bridged: boolean) {
  const s = d.you.stats,
    r = d.rival.stats;
  if (d.result?.cause === 'yield') return 'You tapped out. You can come back to this exchange at any time.';
  if (d.final && d.result?.win) {
    if (d.result.cause === 'balance') return 'You found the gap under his arm and made him move his feet.';
    const finish = bridged
      ? 'You bridged into the rising shoulder and made room to turn.'
      : 'You braced and turned your hips to clear his grip.';
    return s.lost === 3 ? 'He took all three daggers. ' + finish : finish;
  }
  if (d.result?.win) {
    if (s.slips && s.counters) return 'You used the miss to take the arm and stayed with the turn.';
    if (r.lost) return 'Once the dagger was loose, you closed the distance.';
    if (s.parries) return 'Your guard left a clear path inside.';
    if (s.reversals) return 'You turned a loose grip against your opponent.';
    if (d.result.cause === 'stoppage') return 'The instructor called the match before the blade could go any farther.';
    if (d.result.cause === 'knockout')
      return 'The last blow found an opponent already off balance. The healers take over.';
    return 'You held the shoulder down through the last attempt to roll.';
  }
  if (d.simple)
    return d.result?.cause === 'submission'
      ? 'Hold Guard as soon as you’re grabbed. Keep holding until you’re back on your feet.'
      : 'Hold Guard when your opponent attacks. Switch to Strike when you see an opening.';
  if (s.misses > 1) return 'You reached too far. One more step would have put the wrist in range.';
  if (r.reversals) return 'They turned your grip. Keep holding and steer across their feet.';
  if (s.lost) return 'You lost the wrist. Draw inside an opening, or keep both hands free.';
  if (d.result?.cause === 'submission')
    return 'You can brace and turn on your feet. Once pinned, bridge toward the raised shoulder.';
  return 'Give their first attack space, then take the arm before they recover.';
}

export class Bout {
  readonly duel: Duel;
  readonly exchange: Exchange;
  readonly brain: Opponent;
  readonly setting: Setting;
  private until = 0;
  private caption = '';
  private speaker = '';
  private alert = '';
  private expires = 0;
  private linger = 0;
  private readCount = 0;
  private previous = -10;
  private nextLook = 0;
  private exhausted = false;
  private bridge = false;
  private firstStep = true;
  readonly lesson?: Drill;
  earned = false;
  readonly study?: Observation;
  private readonly title: string;

  constructor(
    private stage: Stage,
    readonly card: Card
  ) {
    const { prefs, data } = stage;
    const c = data.campaign;
    const match = card.mode === 'match';
    this.lesson = 'lesson' in card ? card.lesson : undefined;
    const options: Partial<Rules> = match
      ? matchRules(c!, prefs.difficulty)
      : card.mode === 'free'
        ? { ...data.free, difficulty: prefs.difficulty, seed: 307 + data.record.played }
        : {
            opponent: 'opponent' in card ? card.opponent : 1,
            difficulty: 0,
            drill: true,
            armed: this.lesson === 'disarm'
          };
    const d = (this.duel = new Duel(options));
    if (prefs.simple) d.simple = new SimpleSparring(d.rules.difficulty, this.lesson);
    this.exchange = new Exchange(d);
    this.brain = new Opponent(d, this.lesson ?? 'fight');
    const view = frame();
    view.shot = 'duel';
    view.duel = d;
    view.cast = [{ fighter: d.you }, { fighter: d.rival }];
    if (match) {
      view.cast.push(
        { fighter: place(1, -3.07, -3.98, -0.87), extra: true },
        { fighter: place(5, 3.05, -4, 0.86), extra: true }
      );
    }
    if (d.final) view.mood = 'quiet';
    const night = card.mode === 'friend' || card.mode === 'drill';
    if (night) view.mood = 'night';
    const title = (this.title = this.lesson
      ? exercises[this.lesson].title
      : match
        ? chapters[c!.week]
        : 'Free sparring');
    if (match && c!.night.studied && scheduled[c!.week] === pairing(c!)) this.study = new Observation();
    this.setting = {
      frame: view,
      track: d.final ? 'quiet' : night ? 'night' : 'fight',
      run: {
        kind: 'bout',
        title,
        reset: true,
        campaign: match || night,
        skip: !!this.lesson,
        armed: d.rules.armed,
        simple: prefs.simple,
        step: p => {
          const next = this.step(p);
          this.exchange.record();
          return next;
        },
        hud: (device, hints) => this.readout(device, hints)
      }
    };
  }

  setSimple(simple: boolean) {
    this.duel.simple = simple ? new SimpleSparring(this.duel.rules.difficulty, this.lesson) : undefined;
    this.setting.run!.simple = simple;
  }

  private say(line: string, speaker = 'Xaden', length = 2.9) {
    this.caption = line;
    this.speaker = speaker;
    this.until = this.duel.time + length;
  }
  private mark(text: string, length = 0.92) {
    this.alert = text;
    this.expires = this.duel.time + length;
  }

  private respond(e: Event) {
    const d = this.duel;
    const player = e.by === d.you;
    foley(this.stage, d, e);
    if (e.kind === 'punch' || e.kind === 'fall') this.stage.studio.hit(e.value);
    switch (e.kind) {
      case 'block':
        if (d.simple) this.mark(player ? 'Blocked' : 'Guarded');
        break;
      case 'punch':
        if (d.simple && player) this.mark(d.rival.balance < finishBalance ? 'Off balance' : 'Hit');
        break;
      case 'parry':
        if (!d.events.some(a => a.kind === 'disarm')) this.mark(player ? 'Deflected' : 'Parried');
        break;
      case 'slip':
        if (player) this.mark('Clear of the line');
        break;
      case 'miss':
        if (player) this.mark('Out of reach');
        break;
      case 'close':
        if (player) this.mark('Step back to throw', 1.4);
        break;
      case 'catch':
        this.mark('Blade deflected');
        break;
      case 'escape':
        this.mark(player ? 'Grip broken' : 'Grip lost');
        break;
      case 'reversal':
        this.mark(player ? 'You reversed the hold' : 'Turned against you');
        break;
      case 'disarm':
        this.mark(player ? 'Wrist stripped' : d.you.blades.length ? 'Dagger lost' : 'Last dagger lost', 1.24);
        break;
      case 'fall':
        this.stage.audio.play('cheer', 0.1, 0.58);
        break;
      case 'warn':
        this.say('Enough. Hand off the hilt.', 'Instructor');
        break;
    }
    if (!d.final) return;
    if (e.kind === 'disarm' && !player) {
      this.say(
        [
          'No steel left. You still have your hips. Turn them.',
          d.you.stats.draws > 1
            ? 'You reached for the next hilt. Keep your elbow in.'
            : 'Two gone. Turn that hip away from me.',
          d.you.stats.draws
            ? 'I saw the blade come up. I only needed your wrist.'
            : 'You left your belt open. Now you’re down to two.'
        ][d.you.blades.length]
      );
    } else if (e.kind === 'catch' && !player) this.say('Your eyes went to my chest before you threw.');
    else if (e.kind === 'release') {
      this.say(
        this.bridge
          ? 'Your bridge moved my shoulder. Take your hips with it.'
          : 'I gave you that arm back. Next time, make space for it.'
      );
      this.bridge = false;
    } else if (e.kind === 'miss' && player && d.time > this.until)
      this.say('From that far away? Get your foot in first.');
    else if (e.kind === 'clinch' && player && d.time > this.until)
      this.say('Now step through. Waiting lets me turn you.');
    else if (e.kind === 'parry' && player) this.say('There. His weight would be on that hand. Take it.');
  }

  private step(p: Input) {
    const d = this.duel;
    if (this.firstStep) {
      this.firstStep = false;
      if (!this.lesson) this.stage.audio.play('bell', -0.45, 0.62);
      if (d.final) this.say('Dain. I can answer for myself.', 'Violet', 1.95);
      else if (this.card.mode === 'match' && d.rival.id === imogen)
        this.say('My family stood in front of your mother. Now you get to stand in front of me.', 'Imogen', 4.45);
    }
    if (d.result || this.earned) {
      this.linger += step;
      d.settle();
      for (const e of d.events) foley(this.stage, d, e);
      if (this.linger > (this.earned && this.lesson !== 'disarm' && this.lesson !== 'rush' ? 0.56 : 0.876))
        return 'finish';
      return;
    }
    const cpu = this.brain.decide(d);
    d.tick(p, cpu);
    this.study?.update(d);
    if (d.grip?.bridged) this.bridge = true;
    if (d.final && !d.simple && this.brain.reads > this.readCount) {
      this.readCount = this.brain.reads;
      if (d.time > this.previous + 2.14) {
        this.previous = d.time;
        this.say(
          d.previous === 'reach'
            ? 'Same reach. I only have to wait for that wrist.'
            : d.previous === 'throw'
              ? 'Twice in a row? I’m already watching that hand.'
              : 'Same attack again, Violence. Show me a feint.'
        );
      }
    }
    for (const e of d.events) this.respond(e);
    if (this.lesson) this.earned = !!achievement(this.lesson, d);
    if (!d.simple && d.you.fatigue > 0.835 && !this.exhausted) {
      this.mark('Breathe · lower your guard', 1.55);
      this.exhausted = true;
    } else if (d.you.fatigue < 0.58) this.exhausted = false;
    if (d.time >= this.nextLook && this.setting.frame.cast.length > 2) {
      this.nextLook = d.time + 0.033;
      const at = d.you.pos.clone().lerp(d.rival.pos, 0.5);
      for (const { fighter } of this.setting.frame.cast.slice(2)) look(fighter, at, d.reaction, 0.033);
    }
    if (!this.lesson && this.duel.result?.win && !d.final) this.stage.audio.play('cheer', -0.2, 0.83);
  }

  private simpleCoach(device: Device, simple: SimpleSparring): Readout {
    const d = this.duel,
      h = d.grip;
    const strike = keycap(device === 'touch' ? 'Strike' : labels[device].strike);
    const guard = keycap(labels[device].guard);
    switch (simple.prompt(d)) {
      case 'wait':
        if (this.lesson === 'escape') return { tip: 'Let your partner grab you' };
        return { tip: `Hold ${guard} to defend`, action: 'guard' };
      case 'guard':
        return {
          tip: `Hold ${guard} to ${d.rival.move === 'rush' ? 'sidestep' : 'block'}`,
          action: 'guard',
          meter: d.rival.hit || !d.rival.wind ? 1 : clamp(d.rival.age / d.rival.wind)
        };
      case 'counter':
        return {
          tip: `Hold ${strike} to counter`,
          action: 'strike',
          meter: clamp(Math.max(d.rival.open, d.you.slip, d.you.parry) / simple.tuning.opening)
        };
      case 'pin':
        return {
          tip: `Hold ${strike} to ${d.final ? 'turn' : 'pin'}`,
          action: 'strike',
          meter: h?.phase === 'pin' ? h.pressure : undefined
        };
      case 'escape':
        return {
          tip: `Hold ${guard} to escape`,
          action: 'guard',
          meter: h?.phase === 'pin' ? clamp(h.space / escapeSpace) : undefined
        };
      case 'rise':
        return { tip: 'Back to your feet' };
      case 'down':
        return {};
      case 'ready':
        return {
          tip: device === 'touch' ? `Hold ${strike} to attack` : `Hold ${strike} to attack · ${guard} to defend`
        };
    }
  }

  private coach(device: Device) {
    const d = this.duel,
      me = d.you,
      r = d.rival,
      h = d.grip;
    const a = labels[device],
      k = (s: keyof typeof a) => keycap(a[s]);
    const opp = first(r.id);
    const touch = device === 'touch';
    if (h) {
      const dir = pinSide(h.age, h.weak);
      const toward = dir > 0 ? k('right') : k('left');
      const us = h.top === me;
      if (touch) {
        if (h.phase === 'tie')
          return us ? `Keep ${k('clinch')} · Turn ${k('side')}` : `Hold ${k('guard')} · Turn ${k('side')}`;
        if (h.phase === 'cast')
          return us ? `Keep ${k('clinch')} through the fall` : `Hold ${k('guard')} before landing`;
        if (h.phase === 'pin')
          return us
            ? `Keep ${k('clinch')} · Follow ${toward}`
            : `Turn ${toward} · ${h.bridged ? 'Hold ' + k('guard') : k('guard') + ' then ' + keycap('Bridge')}`;
      }
      if (h.phase === 'tie')
        return us ? `Hold ${k('clinch')} and turn ${k('side')}` : `Brace ${k('guard')} and turn out ${k('side')}`;
      if (h.phase === 'cast')
        return us ? `Keep holding ${k('clinch')} through the fall` : `Brace ${k('guard')} before landing`;
      if (h.phase === 'pin')
        return us
          ? `Hold ${k('clinch')} · Follow the lift ${toward}`
          : `Brace ${k('guard')} · Turn ${toward}${!h.bridged ? ' · Bridge ' + k('evade') : ''}`;
      if (h.phase === 'rise') return 'Find your feet';
      return '';
    }
    if (touch && me.move === 'stagger') return `Recover · Hold ${k('guard')}`;
    if (me.move === 'stagger') return `Recover · Guard ${k('guard')}`;
    if ((r.open > 0.03 || me.slip > 0.03 || me.parry > 0.03) && me.move !== 'reach') {
      return (d.distance > 1.215 ? `Close ${k('forward')} · ` : '') + `Hold ${k('clinch')} to catch the arm`;
    }
    if (me.move === 'reach') return `Keep ${k('clinch')} held · Steer ${k('side')}`;
    if (this.lesson === 'escape') return `Let ${opp} close · Guard and turn when caught`;
    if (this.lesson === 'guard') return `Raise ${k('guard')} as the fist comes forward`;
    if (this.lesson === 'disarm') return `Time ${k('guard')} to the cut to strip the blade`;
    if (this.lesson === 'rush' || (r.move === 'rush' && this.card.mode === 'match' && !d.rules.armed)) {
      return `Wait for the boot · Sidestep ${k('side')} + ${k('evade')}`;
    }
    if (d.final)
      return touch ? 'Break free or catch him off balance' : `Escape a hold or turn his weight · Feint ${k('fake')}`;
    const reminder = this.study?.reminder(d);
    if (reminder)
      return (
        reminder + ' · ' + (r.id === heavy ? `Sidestep ${k('side')} + ${k('evade')}` : `Time your guard ${k('guard')}`)
      );
    if (touch) {
      if (me.drawn >= 0) return `${keycap('Cut')} up close · ${k('toss')} at range`;
      if (d.repeats > 1) return `${k('fake')} to draw a reaction`;
      if (me.blades.length && d.time < 3.8) return `${k('draw')} for steel · ${k('guard')} to block`;
      return `${k('guard')} to block · ${k('clinch')} up close`;
    }
    if (d.time < 2.71 && me.blades.length && me.drawn < 0)
      return `Draw ${k('draw')} · Throw ${k('toss')} · Guard ${k('guard')}`;
    if (me.drawn >= 0) return `Cut ${k('strike')} · Throw ${k('toss')} · Guard ${k('guard')}`;
    if (d.repeats > 1) return `Change the rhythm · Feint ${k('fake')} · Grip ${k('clinch')}`;
    if (d.time > 9 && d.distance > 1.72) return `Step in ${k('forward')} · Rush ${k('power')} · Sidestep ${k('evade')}`;
    return `Guard ${k('guard')} · Strike ${k('strike')} · Grip ${k('clinch')}`;
  }

  private objective() {
    const d = this.duel;
    if (this.lesson) {
      if (!d.simple) return exercises[this.lesson].goal;
      return {
        rush: 'Stop the rush and pin',
        guard: 'Block the hook',
        disarm: 'Disarm your partner',
        escape: 'Escape the hold'
      }[this.lesson];
    }
    if (d.final) return 'Break his balance or escape';
    if (d.simple) return d.rules.armed ? 'Win by pin or blade' : 'Pin your opponent';
    return d.rules.armed ? 'Armed · Force a submission' : 'Unarmed · No killing';
  }

  private readout(device: Device, hints: boolean): Readout {
    const d = this.duel,
      me = d.you,
      h = d.grip,
      a = labels[device];
    const done = this.earned || d.result;
    const line = this.until > d.time && (!done || this.speaker === 'Instructor');
    const reminder = d.simple && hints && !done ? this.study?.reminder(d) : '';
    const reset = device === 'touch' ? 'Tap ↻ to reset' : a.retry + ' · Reset';
    const yieldHint = device === 'touch' ? '' : 'Hold ' + a.tap + ' to yield';
    let advice: Readout = {};
    if (!done && d.tapTime > 0) advice = { tip: 'Hold to tap out', meter: clamp(d.tapTime / 0.575) };
    else if (!done && (hints || this.lesson))
      advice = d.simple ? this.simpleCoach(device, d.simple) : { tip: this.coach(device) };
    return {
      title: device === 'touch' && this.card.mode === 'free' ? this.title + ' · ' + first(d.rival.id) : this.title,
      task: this.objective(),
      note: reminder || (this.lesson ? reset : yieldHint),
      you: first(me.id),
      other: first(d.rival.id),
      steel: d.rules.armed ? me.blades.length : undefined,
      drawn: me.drawn !== -1,
      hideBlade: !!d.simple && !!(this.lesson || h || done),
      ...advice,
      line: line ? this.caption : '',
      speaker: line ? this.speaker : '',
      alert: done
        ? this.earned
          ? 'Lesson learned'
          : causeText(d.result!.cause)
        : this.expires > d.time
          ? this.alert
          : '',
      grip: 'Grip',
      go: h?.phase === 'pin' && h.top !== me ? 'Bridge' : 'Dodge'
    };
  }

  summary() {
    const d = this.duel;
    if (this.lesson) {
      const end = this.card.mode === 'training';
      const title = this.earned ? 'Well read' : 'Try the exchange again';
      const options =
        button('retry', 'Again', !this.earned) +
        button('leave', end ? 'Training menu' : this.earned ? 'Continue' : 'Leave drill', this.earned);
      return panel(
        first(d.rival.id) + ' · ' + this.title,
        title,
        report(this.earned ? praise[this.lesson] : drillTip(this.lesson, d), first(d.rival.id)) +
          actions(options + button('inspect', 'Review exchange')) +
          link('home', 'Main menu')
      );
    }
    const win = d.result!.win;
    const s = d.you.stats;
    const title =
      d.final && win
        ? 'Lesson learned'
        : d.result!.cause === 'yield'
          ? 'You yielded'
          : first(win ? d.you.id : d.rival.id) + ' wins';
    const count = (n: number, one: string, many = one + 's') => n + ' ' + (n === 1 ? one : many);
    const score = `<p class="fine">${d.time.toFixed(1)} s · ${count(s.parries, 'parry', 'parries')} · ${count(s.counters, 'counter')} · ${count(s.escapes, 'escape')}</p>`;
    const match = this.card.mode === 'match';
    const next = match && (!d.final || win) ? button('next', 'Continue', win || !d.rules.armed) : '';
    return panel(
      cadets[d.rival.id].name + ' · ' + causeText(d.result!.cause),
      title,
      report(
        this.study?.applied && win && d.result?.cause === 'submission'
          ? this.study.applied + ' You held the pin.'
          : feedback(d, this.bridge)
      ) +
        (this.study?.applied && (!win || d.result?.cause !== 'submission')
          ? '<p class="fine">' + this.study.applied + '</p>'
          : '') +
        score +
        actions(
          next +
            button('retry', match ? 'Retry' : 'Rematch', !match || (!win && d.rules.armed)) +
            (match ? '' : button('free', 'Change riders')) +
            button('inspect', 'Review exchange')
        ) +
        link('home', 'Main menu')
    );
  }
}
