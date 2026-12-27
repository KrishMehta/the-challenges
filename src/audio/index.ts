import { clips, decoderLead, takes, type Cue } from './clips';
import { gain, mixer, smooth } from './room';

export type { Cue };

// Score, nearby spectators, wind, distant activity, room reflections and score cutoff in Hz.
const scenes = {
  menu: [0.73, 0.16, 0.045, 0.65, 0.87, 10500],
  gym: [0.39, 0.23, 0.048, 1, 0.9, 8400],
  night: [0.51, 0, 0.087, 0, 0.81, 2600],
  fight: [0.32, 0.122, 0.035, 0.55, 0.8, 6600],
  quiet: [0, 0, 0.047, 0, 0.98, 3200],
  outside: [0.95, 0, 0.33, 0, 0.14, 12500],
  result: [0.74, 0, 0.23, 0, 0.24, 10900],
  pause: [0.22, 0.01, 0.019, 0, 0.18, 910]
} as const;

export type Scene = keyof typeof scenes;
type Track = 'mat' | 'watch' | 'gallery';
type PendingLine = { cue: Cue; pan: number; power: number; time: number };
const calls: Cue[] = ['hands', 'footwork', 'clear', 'change', 'again'];
const practice: Cue[] = ['punch', 'step', 'fall', 'punch', 'tap', 'scrape', 'block'];
const unit = (n: number) => Math.min(1, Math.max(0, n));
const choose = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)];
const random = () => Math.random() * 2 - 1;

async function track(name: Track) {
  const response = await fetch(import.meta.env.BASE_URL + 'sounds/' + name + '.mp3');
  if (!response.ok) throw new Error('Missing sound ' + name);
  return response.arrayBuffer();
}

export class Sound {
  private ctx?: AudioContext;
  private mix?: ReturnType<typeof mixer>;
  private scene: Scene = 'menu';
  private master = 0.86;
  private music = 0.63;
  private effects = 0.94;
  private bank?: AudioBuffer;
  private lead = 0;
  private waiting?: PendingLine;
  private activity?: number;
  private lastCall = -10;
  private called?: Cue;
  private speakingUntil = -1;
  private closed = false;
  private previous = new Map<Cue, number>();
  private last = new Map<Cue, number>();
  private voices = new Map<AudioBufferSourceNode, { cue: Cue; level: GainNode }>();
  private readonly preload =
    typeof window !== 'undefined' && window.AudioContext ? track('mat').catch(() => undefined) : undefined;

  /** Call from a keyboard, pointer or controller gesture. Loading never blocks the game. */
  unlock() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext) return;
    if (!this.ctx) {
      try {
        const ctx = new AudioContext({ latencyHint: 'interactive' });
        this.ctx = ctx;
        // Resume in this gesture, before either the network or a decoder can yield.
        ctx.onstatechange = () => this.deliverLine();
        this.onVisibility();
        this.mix = mixer(ctx);
        this.levels();
        this.balance();
        document.addEventListener('visibilitychange', this.onVisibility);
        this.nextActivity();
        let decoder: BaseAudioContext;
        try {
          decoder = new OfflineAudioContext(2, 1, matchMedia('(pointer: coarse)').matches ? 24000 : 32000);
        } catch {
          decoder = ctx;
        }
        for (const file of ['mat', 'gallery', 'watch'] as const) void this.load(file, decoder);
      } catch {
        // Browser audio can be unavailable even when the interface exists.
        this.dispose();
      }
    } else if (this.ctx.state !== 'running') this.onVisibility();
  }

  private onVisibility = () => {
    if (!this.ctx || this.closed) return;
    if (document.hidden) void this.ctx.suspend().catch(() => {});
    else void this.ctx.resume().catch(() => {});
  };

  private async load(name: Track, decoder: BaseAudioContext) {
    try {
      const bytes = name === 'mat' ? ((await this.preload) ?? (await track(name))) : await track(name);
      if (this.closed) return;
      const buffer = await decoder.decodeAudioData(bytes);
      if (!this.ctx || !this.mix || this.closed) return;
      if (name === 'mat') {
        this.bank = buffer;
        this.lead = decoderLead(buffer);
        this.deliverLine();
        return;
      }
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const length = name === 'watch' ? 69 : 25;
      source.loopStart = Math.min(1105 / 32000, Math.max(0, buffer.duration - length));
      source.loopEnd = Math.min(buffer.duration, source.loopStart + length);
      const input = gain(this.ctx, name === 'watch' ? this.mix.tone : this.mix.crowd, 0);
      source.connect(input);
      input.gain.setTargetAtTime(1, this.ctx.currentTime, 0.28);
      source.start(0, source.loopStart + (name === 'gallery' ? 5.8 : 0));
    } catch {
      // Missing music, speech and room ambience fail independently.
    }
  }

  private deliverLine() {
    if (!this.waiting || !this.bank || this.ctx?.state !== 'running' || document.hidden) return;
    const line = this.waiting;
    this.waiting = undefined;
    if (performance.now() - line.time < 5000) this.play(line.cue, line.pan, line.power);
  }

  setMix(master: number, music: number, effects: number) {
    this.master = unit(master);
    this.music = unit(music);
    this.effects = unit(effects);
    if (!this.master || !this.effects) this.waiting = undefined;
    this.levels();
  }

  private levels() {
    if (!this.mix || !this.ctx) return;
    const now = this.ctx.currentTime;
    smooth(this.mix.master.gain, this.master, 0.013, now);
    smooth(this.mix.music.gain, this.music, 0.028, now);
    smooth(this.mix.effects.gain, this.effects, 0.013, now);
  }

  setScene(scene: Scene) {
    if (scene === this.scene) return;
    this.scene = scene;
    this.waiting = undefined;
    const interrupt = scene === 'menu' || scene === 'pause';
    if (interrupt) {
      this.last.clear();
      this.speakingUntil = -1;
    }
    if (this.ctx && (interrupt || scene === 'quiet')) {
      const now = this.ctx.currentTime;
      for (const [source, { cue, level }] of this.voices) {
        if (!interrupt && cue !== 'cheer') continue;
        smooth(level.gain, 0, 0.006, now);
        source.stop(now + 0.045);
      }
    }
    this.balance();
  }

  private balance() {
    if (!this.ctx || !this.mix) return;
    const now = this.ctx.currentTime;
    const [score, crowd, wind, distant, room, cutoff] = scenes[this.scene];
    const fade = this.scene === 'quiet' || this.scene === 'pause' ? 0.074 : 0.35;
    for (const [channel, level] of [
      [this.mix.score, score],
      [this.mix.crowd, crowd],
      [this.mix.distant, distant]
    ] as const) {
      if (this.speakingUntil > now) {
        smooth(channel.gain, level * 0.25, 0.048, now);
        channel.gain.setTargetAtTime(level, this.speakingUntil, 0.31);
      } else smooth(channel.gain, level, fade, now);
    }
    smooth(this.mix.room.gain, room, 0.13, now);
    smooth(this.mix.wind.gain, wind, 0.45, now);
    smooth(this.mix.tone.frequency, cutoff, 0.23, now);
  }

  play(cue: Cue, pan = 0, power = 1) {
    if (!this.ctx || !this.mix || this.closed || document.hidden || !this.master || !this.effects || power <= 0) return;
    const now = this.ctx.currentTime;
    const line = cue === 'name' || cue === 'volunteer';
    // A gamepad may arrive before the browser accepts an audio gesture. Do not
    // queue an entire fight for the first frame in which the context can play.
    if (!this.bank || this.ctx.state !== 'running') {
      if (line) this.waiting = { cue, pan, power, time: performance.now() };
      return;
    }
    if (cue === 'cheer' && ['night', 'quiet', 'outside', 'pause'].includes(this.scene)) return;
    if (this.scene === 'pause' && cue !== 'select' && cue !== 'paper') return;
    if (now - (this.last.get(cue) ?? -10) < takes[cue][4]) return;
    this.last.set(cue, now);
    if (line) {
      this.speakingUntil = now + (cue === 'name' ? 3 : 1.08);
      this.balance();
    }
    this.trigger(cue, pan, unit(power), false);
  }

  private trigger(cue: Cue, pan: number, power: number, distant: boolean) {
    if (!this.ctx || !this.bank || !this.mix) return;
    const [variants, volume, speed, spread] = takes[cue];
    // Never play the same take twice in a row when alternates exist.
    let index = Math.floor(Math.random() * variants.length);
    if (index === this.previous.get(cue)) index = (index + 1) % variants.length;
    this.previous.set(cue, index);
    const [offset, duration] = clips[variants[index]];
    const source = this.ctx.createBufferSource();
    source.buffer = this.bank;
    const rate = speed + spread * (0.77 * random() + 0.46 * (0.5 - power));
    source.playbackRate.value = rate;
    const spatial = this.ctx.createStereoPanner();
    spatial.pan.value = Math.max(-1, Math.min(1, pan));
    const level = gain(this.ctx, spatial, volume * power);
    source.connect(level);
    spatial.connect(distant ? this.mix.far : this.mix.close);
    const line = cue === 'name' || cue === 'volunteer';
    const echo = line ? gain(this.ctx, this.mix.hall, 0.07) : null;
    if (echo) spatial.connect(echo);
    const now = this.ctx.currentTime;
    if (cue === 'throw' || cue === 'disarm') {
      spatial.pan.linearRampToValueAtTime(-0.8 * spatial.pan.value, now + (cue === 'throw' ? 0.2 : 0.38));
    }
    this.voices.set(source, { cue, level });
    source.onended = () => {
      this.voices.delete(source);
      source.disconnect();
      level.disconnect();
      spatial.disconnect();
      echo?.disconnect();
    };
    source.start(now, this.lead + offset / 1000, duration / 1000);
  }

  private nextActivity() {
    this.activity = window.setTimeout(
      () => {
        if (this.closed) return;
        this.background();
        this.nextActivity();
      },
      1700 + 2450 * Math.random()
    );
  }

  private background() {
    if (!this.ctx || !this.bank || document.hidden || this.ctx.state !== 'running') return;
    if (!this.master || !this.effects || !scenes[this.scene][3] || this.ctx.currentTime <= this.speakingUntil + 0.5)
      return;
    const pan = (Math.random() < 0.5 ? -1 : 1) * (0.48 + 0.43 * Math.random());
    if (this.ctx.currentTime - this.lastCall > 12 && Math.random() < 0.41) {
      this.called = choose(calls.filter(cue => cue !== this.called));
      this.trigger(this.called, pan, 0.105, true);
      this.lastCall = this.ctx.currentTime;
    } else if (Math.random() < 0.74) this.trigger(choose(practice), pan, 0.17, true);
  }

  dispose() {
    if (this.closed) return;
    this.closed = true;
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisibility);
    if (this.activity !== undefined) window.clearTimeout(this.activity);
    this.voices.clear();
    this.bank = undefined;
    if (this.ctx) {
      this.ctx.onstatechange = null;
      void this.ctx.close().catch(() => {});
    }
    this.ctx = undefined;
    this.mix = undefined;
  }
}
