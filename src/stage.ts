import { Sound, type Scene } from './audio';
import { type Fighter, type Input } from './game/fighters';
import { front, step } from './game/frame';
import { conversationPose } from './world/portraits';
import { place, walk } from './game/venue';
import { Controls, focusDefault, type Device, type Mode } from './input';
import { Save } from './save';
import { frame, Studio, type SceneFrame } from './studio';
import { HUD, type Readout } from './hud';

export interface Run {
  kind: 'walk' | 'bout' | 'sneak' | 'watch' | 'outside';
  title: string;
  target?: string;
  reset?: boolean;
  skip?: boolean;
  armed?: boolean;
  simple?: boolean;
  campaign?: boolean;
  step: (p: Input) => string | undefined;
  hud: (device: Device, hints: boolean) => Readout;
}
export type Setting = { frame: SceneFrame; track: Scene; run?: Run; idle?: (dt: number) => void };
export function tableau(
  shot: 'view' | 'talk' | 'portrait' | 'book' | 'home',
  cast: Fighter[],
  track: Scene = 'menu'
): Setting {
  const scene = frame();
  scene.shot = shot;
  scene.mood = track === 'night' ? 'night' : 'day';
  scene.cast = cast.map(fighter => ({ fighter }));
  function idle(dt: number) {
    for (const f of cast) {
      if (cast.length < 2) walk(f, 0, 0, f.yaw, dt);
      else conversationPose(f, f === cast[0] ? cast[1] : cast[0], dt);
    }
  }
  idle(0);
  return { frame: scene, track, idle };
}
export function lobby() {
  const angle = -1.26;
  const seat = front(angle).multiplyScalar(0.599);
  return tableau('home', [
    place(0, -seat.x, -seat.z, angle, 'spar'),
    place(6, seat.x, seat.z, angle + Math.PI, 'spar')
  ]);
}

const screen = document.getElementById('screen')!;
const loader = document.getElementById('loader')!;
export function problem(e: unknown) {
  console.error(e);
  loader.hidden = false;
  loader.classList.remove('waiting');
  loader.innerHTML = `<div>The hall is unavailable</div>
    <p>Check your connection and make sure this browser supports WebGL 2. Your last saved checkpoint will stay here.</p>
    <button>Reload</button>`;
  loader.querySelector('button')!.onclick = () => location.reload();
}

export abstract class Stage {
  readonly save = new Save(matchMedia('(prefers-reduced-motion: reduce)').matches);
  readonly data = this.save.data;
  readonly prefs = this.data.settings;
  readonly audio = new Sound();
  readonly studio = new Studio(document.getElementById('vista') as HTMLCanvasElement, this.prefs);
  readonly input: Controls;
  readonly hud = new HUD();
  state?: Setting;
  page = 'boot';
  private busy = true;
  private loadId = 0;
  private clock = 0;
  private rest = 0;
  private onResize = false;
  private playing = false;

  constructor() {
    this.input = new Controls({
      mode: () => this.mode(),
      point: (x, y) => this.point(x, y),
      act: key => this.act(key),
      look: (dx, dy) => {
        if ((this.page === 'picker' || this.page === 'review') && this.state) this.state.frame.yaw += dx;
        else if (this.playing) this.studio.pivot(dx, dy);
      },
      zoom: d => {
        if ((this.page === 'picker' || this.page === 'review') && this.state)
          this.state.frame.zoom = Math.min(1, Math.max(0, this.state.frame.zoom + d));
      },
      input: device => this.device(device),
      unlock: () => this.audio.unlock()
    });
    screen.addEventListener('input', e => {
      const control = e.target as HTMLInputElement;
      const field = control.dataset.volume as 'volume' | 'score' | 'effects' | undefined;
      if (!field) return;
      this.prefs[field] = Number(control.value) / 100;
      control.nextElementSibling!.textContent = control.value;
      control.style.setProperty('--amount', control.value + '%');
      this.apply();
      this.save.write();
    });
    window.addEventListener('resize', () => {
      this.onResize = true;
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.playing) this.act('pause');
      this.clock = 0;
    });
    document.querySelector('canvas')!.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      this.busy = true;
      problem(new Error('WebGL context lost'));
    });
    document.addEventListener('fullscreenchange', () => this.device(this.input.device));
    window.addEventListener('pagehide', () => this.save.write());
    this.apply();
    requestAnimationFrame(t => this.update(t));
  }

  abstract act(key: string): void;
  abstract point(x: number, y: number): void;
  abstract device(device: Device): void;

  mode(): Mode {
    if (this.busy) return 'busy';
    if (this.playing) return 'play';
    return this.page === 'picker' || this.page === 'review' ? this.page : 'menu';
  }
  apply() {
    const p = this.prefs;
    this.audio.setMix(p.muted ? 0 : p.volume, p.score, p.effects);
    document.body.dataset.reduced = String(p.motion);
  }

  protected screen(page: string, html: string, focus?: string) {
    this.playing = false;
    this.input.reset();
    this.hud.hide();
    this.page = page;
    document.body.dataset.screen = page;
    screen.innerHTML = html;
    focusDefault(focus);
    if (this.state?.run) this.audio.setScene(page === 'result' ? 'gym' : 'pause');
  }

  protected play() {
    if (!this.state?.run) return;
    const state = this.state,
      run = state.run!;
    this.page = 'play';
    this.playing = true;
    this.rest = 0;
    this.clock = 0;
    this.input.reset();
    document.body.dataset.screen = 'play';
    this.audio.setScene(state.track);
    screen.innerHTML = '';
    this.hud.show(run);
    this.hud.update(run.hud(this.input.device, this.prefs.hints));
    if (document.hidden) this.act('pause');
  }

  // A highlighted lesson can change while its partner is loading. Keep
  // navigation active, and let a real bout supersede any pending preview.
  protected async preview(state: Setting, ready: (available: boolean) => void) {
    const ticket = ++this.loadId;
    try {
      if (!(await this.studio.use(state.frame)) || ticket !== this.loadId) return;
      this.state = state;
      this.audio.setScene(state.track);
      this.clock = 0;
    } catch {
      if (ticket === this.loadId) ready(false);
      return;
    }
    ready(true);
  }

  protected async mount(state: Setting, then: () => void = () => this.play()) {
    const ticket = ++this.loadId;
    this.busy = true;
    this.playing = false;
    this.hud.hide();
    this.input.reset();
    this.audio.setScene(state.track);
    loader.hidden = false;
    if (this.state) loader.classList.add('waiting');
    try {
      const active = await this.studio.use(state.frame);
      if (ticket !== this.loadId || !active) return;
      this.clock = 0;
      this.rest = 0;
      this.state = state;
      this.busy = false;
      then();
      loader.hidden = true;
      if (ticket === 1) performance.mark('hall-ready');
    } catch (e) {
      if (ticket === this.loadId) problem(e);
    }
  }
  protected replace(page: string, html: string, focus?: string) {
    this.screen(page, html, focus);
    if (this.state && !this.state.run) this.audio.setScene(this.state.track);
  }

  private update(now: number) {
    requestAnimationFrame(t => this.update(t));
    const elapsed = this.clock ? Math.min(0.115, Math.max(0, (now - this.clock) * 0.001)) : 0;
    this.clock = now;
    if (this.onResize) {
      this.studio.resize();
      this.onResize = false;
    }
    this.input.poll(elapsed);
    const state = this.state;
    if (this.busy || !state || document.hidden) return;
    const { frame, run } = state;
    if (this.playing && run) {
      if (innerWidth < innerHeight && matchMedia('(pointer:coarse)').matches) return;
      this.rest += elapsed;
      while (this.rest >= step) {
        this.rest -= step;
        frame.time += step;
        const action = run.step(this.input.tick());
        if (action) {
          this.act(action);
          return;
        }
      }
      this.hud.update(run.hud(this.input.device, this.prefs.hints));
    } else if (!run) {
      frame.time += elapsed;
      state.idle?.(elapsed);
    }
    this.studio.render(frame, this.playing || !run ? elapsed : 0);
  }
}
