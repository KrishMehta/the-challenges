import { readCampaign, type Campaign } from './game/campaign';
import type { Difficulty } from './game/duel';
import { clamp } from './game/frame';

export const key = 'the-challenges.v1';

export interface Preferences {
  difficulty: Difficulty;
  simple: boolean;
  view: 'third' | 'first';
  motion: boolean;
  hints: boolean;
  quality: 'auto' | 'low' | 'medium' | 'high';
  volume: number;
  score: number;
  effects: number;
  muted: boolean;
}
export interface Journal {
  campaign: Campaign | null;
  settings: Preferences;
  record: { won: number; played: number; lessons: string[] };
  free: { player: number; opponent: number; armed: boolean };
}

export function journal(reduced = false): Journal {
  return {
    campaign: null,
    settings: {
      difficulty: 1,
      simple: true,
      view: 'third',
      motion: reduced,
      hints: true,
      quality: 'auto',
      volume: 0.86,
      score: 0.63,
      effects: 0.94,
      muted: false
    },
    record: { won: 0, played: 0, lessons: [] },
    free: { player: 0, opponent: 8, armed: false }
  };
}

export function restore(raw: string | null, reduced = false): Journal {
  const out = journal(reduced);
  try {
    if (!raw) return out;
    const data = JSON.parse(raw),
      src = data.settings ?? {};
    for (const name of ['hints', 'motion', 'muted', 'simple'] as const)
      if (typeof src[name] === 'boolean') out.settings[name] = src[name];
    for (const name of ['volume', 'score', 'effects'] as const)
      if (Number.isFinite(src[name])) out.settings[name] = clamp(src[name]);
    if ([0, 1, 2].includes(src.difficulty)) out.settings.difficulty = src.difficulty;
    if (src.view === 'first') out.settings.view = 'first';
    if (['auto', 'low', 'medium', 'high'].includes(src.quality)) out.settings.quality = src.quality;
    for (const name of ['player', 'opponent'] as const) {
      const n = data.free?.[name];
      if (Number.isInteger(n) && n >= 0 && n < 11) out.free[name] = n;
    }
    if (typeof data.free?.armed === 'boolean') out.free.armed = data.free.armed;
    for (const name of ['won', 'played'] as const)
      if (Number.isSafeInteger(data.record?.[name])) out.record[name] = Math.max(0, data.record[name]);
    if (Array.isArray(data.record?.lessons))
      out.record.lessons = data.record.lessons.filter((n: unknown) => typeof n === 'string');
    out.campaign = readCampaign(data.campaign);
  } catch {
    return out;
  }
  return out;
}

export class Save {
  data: Journal;
  temporary = false;

  constructor(reduced: boolean) {
    try {
      this.data = restore(localStorage.getItem(key), reduced);
    } catch {
      this.temporary = true;
      this.data = journal(reduced);
    }
  }

  write() {
    try {
      localStorage.setItem(key, JSON.stringify(this.data));
      this.temporary = false;
    } catch {
      this.temporary = true;
    }
  }
}
