import { type Cause, type Difficulty, type Duel, type Rules } from './duel';
import { absent, cadets, duelist, fighter, heavy, imogen, wrestler, xaden, type Fighter } from './fighters';
import { clamp } from './frame';
import type { Exercise } from './opponent';

export const chapters = ['Assessment', 'First challenge', 'Second challenge', 'Third challenge', 'The substitute'];
export const scheduled = [imogen, heavy, duelist, wrestler, absent];
export const dates = ['First day', 'Week I', 'Week II', 'Week III', 'Week IV'];
export const checkpoints = [
  'arrival',
  'assessment',
  'ward',
  'rhiannon',
  'sawyer',
  'book',
  'plan',
  'morning',
  'substitute',
  'lesson',
  'debrief',
  'gate',
  'done'
] as const;
export type Checkpoint = (typeof checkpoints)[number];
export type Task = 'scout' | 'drill' | 'recover' | 'risk';
export type Effect = 'none' | 'tired' | 'absent' | 'unchanged';
export interface Night {
  list: 'unread' | 'found' | 'missed' | 'skipped';
  spent: Task[];
  studied: boolean;
  trained: boolean;
  effect: Effect;
  pending?: 'scout' | 'drill';
}
export interface RecordEntry {
  opponent: number;
  win: boolean;
  held?: boolean;
  cause: Cause;
  seconds: number;
  stats: Fighter['stats'];
  night: Night;
}
export interface Campaign {
  seed: number;
  at: Checkpoint;
  week: number;
  history: RecordEntry[];
  night: Night;
  strain: number;
  lessons: number;
  attention: number;
  run: number;
}

export const prepare = (): Night => ({ list: 'unread', spent: [], studied: false, trained: false, effect: 'none' });

export function start(seed = Math.floor(Math.random() * 0x3fffffff)): Campaign {
  return { seed, at: 'arrival', week: 0, history: [], night: prepare(), strain: 0, lessons: 0, attention: 0, run: 0 };
}

export const available = (c: Campaign, task: Task) =>
  c.at === 'plan' &&
  c.night.spent.length < 2 &&
  !c.night.spent.includes(task) &&
  (c.night.list === 'found' || task === 'drill' || task === 'recover') &&
  (task !== 'recover' || c.strain > 0);

export function spend(c: Campaign, task: Task) {
  if (!available(c, task)) return false;
  c.night.spent.push(task);
  if (task === 'recover') c.strain = 0;
  if (task === 'risk') c.attention++;
  return true;
}

// Every result is fixed before the night starts. Reloading cannot re-roll the
// risk. A missed bout calls up a reserve, never a win for Violet.
export function outcome(c: Campaign): Effect {
  if (c.week === 4) return 'absent';
  if (!c.night.spent.includes('risk')) return 'none';
  const draw = (Math.imul(c.seed ^ Math.imul(c.week, 733), 2654435761) >>> 0) % 100;
  return c.week !== 1 && draw < 21 ? 'absent' : draw >= 75 ? 'unchanged' : 'tired';
}

export function morning(c: Campaign) {
  if (c.at !== 'plan') return;
  c.night.effect = outcome(c);
  c.at = c.week === 4 ? 'substitute' : 'morning';
}

export function pairing(c: Campaign) {
  if (c.week === 4) return xaden;
  return c.night.effect === 'absent' ? absent : scheduled[c.week];
}

export function matchRules(c: Campaign, difficulty: Difficulty): Rules {
  const changed = pairing(c) !== scheduled[c.week];
  return {
    player: 0,
    opponent: pairing(c),
    armed: c.week > 0,
    lesson: c.week === 4,
    difficulty,
    tired: c.night.effect === 'tired',
    drill: !changed && c.night.trained,
    strain: c.strain,
    seed: c.seed + c.week * 211 + c.run
  };
}

export function noteBout(c: Campaign, d: Duel) {
  const outcome = d.result;
  if (!outcome || (c.week === 4 && !outcome.win) || c.history.length !== c.week || d.rival.id !== pairing(c))
    return false;
  c.history.push({
    opponent: d.rival.id,
    win: outcome.win,
    held: d.grip?.under === d.you,
    cause: outcome.cause,
    stats: { ...d.you.stats },
    seconds: d.time,
    night: structuredClone(c.night)
  });
  c.strain = clamp(0.127 + 0.036 * d.you.stats.damage + 0.155 * d.you.fatigue + (outcome.win ? 0 : 0.13), 0.12, 0.514);
  if (c.week === 0) c.at = 'ward';
  else if (c.week === 4) c.at = 'debrief';
  else nextNight(c);
  return true;
}

export function nextNight(c: Campaign) {
  c.week = c.history.length;
  c.night = prepare();
  c.at = 'book';
}

export function practicePlan(c: Campaign): Exercise {
  if (c.night.list !== 'found') return 'guard';
  return (['rush', 'rush', 'disarm', 'escape', 'guard'] as Exercise[])[c.week];
}

export function assessmentNote(c: Campaign) {
  const a = c.history[0];
  if (!a) return 'Rhiannon waits on the mat.';
  if (a.win) return 'You earned that win. Imogen won’t leave the same opening twice.';
  if (a.cause === 'yield' && !a.held)
    return a.stats.damage
      ? 'You got out before she took your arm. Let’s work on the hit that made you tap.'
      : 'You called it before she could hurt you. We can start here, where you get to try again.';
  if (a.cause === 'yield') return 'You tapped. She kept turning your arm. The healers put your shoulder back in place.';
  if (a.cause === 'submission')
    return 'She trapped your arm before you could turn. It took a healer to set your shoulder.';
  if (a.stats.misses > 0)
    return 'You were still reaching when she caught you. I heard your shoulder go from the next mat.';
  return 'She went straight through your guard. Dain got you to the healers before you could feel the break.';
}

export function causeText(cause: Cause) {
  return {
    submission: 'Submission',
    yield: 'Tap out',
    stoppage: 'Instructor’s call',
    knockout: 'Knockout',
    balance: 'Balance broken',
    escape: 'Hold escaped'
  }[cause];
}

export const labels: Record<Checkpoint, string> = {
  arrival: 'Beside the mat',
  assessment: 'Assessment',
  ward: 'Recovery',
  rhiannon: 'Rhiannon’s drill',
  sawyer: 'Sawyer’s drill',
  book: 'Book of Brennan',
  plan: 'Night watch',
  morning: 'Challenge',
  substitute: 'The substitute',
  lesson: 'Xaden’s lesson',
  debrief: 'After the bell',
  gate: 'The ascent',
  done: 'Results'
};
export const rivals = [
  {
    cue: 'The shoulder drops',
    simpleNote: 'When his shoulder drops, hold Guard to slip past the charge. Switch to Strike to pin him.',
    note: 'Wait for the lead boot to plant. Step across the rush and turn back for his arm.',
    wrong: 'The hand comes up'
  },
  {
    cue: 'The blade pulls back',
    simpleNote: 'The first twitch is a feint. Hold Guard as she draws the blade back to disarm her.',
    note: 'Let the false start pass. Raise your guard as the steel comes forward.',
    wrong: 'The first twitch'
  },
  {
    cue: 'Both hands reach',
    simpleNote: 'He grabs after the jab. Keep holding Guard to break his grip.',
    note: 'The jab is bait. Deflect the reach or brace and turn out of the grip.',
    wrong: 'The lead foot lifts'
  },
  {
    cue: 'A second straight',
    simpleNote: 'He punches twice. Hold Guard until you see an opening, then hold Strike to counter.',
    note: 'Block the first. Move off the line of the second before he can pull his hand back.',
    wrong: 'A long shoulder dip'
  }
];
export function pageName(c: Campaign) {
  return c.at === 'morning' ? cadets[pairing(c)].name : labels[c.at];
}

const statKeys = Object.keys(fighter(0, 0, 0).stats) as (keyof Fighter['stats'])[];

export function readCampaign(raw: unknown): Campaign | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Campaign;
  const number = (n: number) => Number.isSafeInteger(n) && n >= 0;
  if (
    !checkpoints.includes(c.at) ||
    !number(c.week) ||
    c.week > 4 ||
    !number(c.seed) ||
    !number(c.lessons) ||
    !number(c.attention) ||
    !number(c.run) ||
    !Number.isFinite(c.strain) ||
    c.strain < 0 ||
    c.strain > 1 ||
    !Array.isArray(c.history) ||
    c.history.length > 5
  )
    return null;
  const okNight = (n: Night) =>
    n &&
    ['unread', 'found', 'missed', 'skipped'].includes(n.list) &&
    Array.isArray(n.spent) &&
    n.spent.length <= 2 &&
    new Set(n.spent).size === n.spent.length &&
    (n.list === 'found' || !n.spent.some(t => t === 'scout' || t === 'risk')) &&
    n.spent.every(t => ['risk', 'drill', 'recover', 'scout'].includes(t)) &&
    typeof n.studied === 'boolean' &&
    typeof n.trained === 'boolean' &&
    (n.pending === undefined || ((n.pending === 'scout' || n.pending === 'drill') && n.spent.includes(n.pending))) &&
    ['tired', 'absent', 'none', 'unchanged'].includes(n.effect);
  if (
    !okNight(c.night) ||
    !c.history.every(
      a =>
        a &&
        number(a.opponent) &&
        cadets[a.opponent] &&
        okNight(a.night) &&
        a.stats &&
        typeof a.win === 'boolean' &&
        (a.held === undefined || typeof a.held === 'boolean') &&
        statKeys.every(k => number(a.stats[k])) &&
        Number.isFinite(a.seconds) &&
        a.seconds >= 0 &&
        ['submission', 'yield', 'knockout', 'stoppage', 'escape', 'balance'].includes(a.cause)
    )
  )
    return null;
  const later = ['ward', 'rhiannon', 'sawyer', 'debrief', 'gate', 'done'].includes(c.at);
  if (c.history.length !== c.week + Number(later)) return null;
  if (c.night.pending && c.at !== 'plan') return null;
  if (c.week === 0 && !['arrival', 'assessment', 'ward', 'rhiannon', 'sawyer'].includes(c.at)) return null;
  if (c.week > 0 && ['arrival', 'assessment', 'ward', 'rhiannon', 'sawyer'].includes(c.at)) return null;
  if (
    (c.week === 4 && c.at === 'morning') ||
    (c.week < 4 && ['substitute', 'lesson', 'debrief', 'gate', 'done'].includes(c.at))
  )
    return null;
  return c;
}
