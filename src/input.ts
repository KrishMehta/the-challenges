import { neutral, type Input } from './game/fighters';
import { clamp } from './game/frame';

export const labels = {
  keyboard: {
    move: 'W A S D',
    forward: 'W',
    left: 'A',
    right: 'D',
    side: 'A / D',
    back: 'S',
    guard: 'Shift',
    clinch: 'E',
    strike: 'J',
    power: 'L',
    evade: 'Space',
    fake: 'F',
    draw: 'Q',
    toss: 'G',
    tap: 'T',
    pause: 'Esc',
    retry: 'R',
    view: 'C'
  },
  pad: {
    move: 'Left stick',
    forward: '↑',
    left: '←',
    right: '→',
    side: '← / →',
    back: '↓',
    guard: 'LT',
    clinch: 'RB',
    strike: 'X',
    power: 'Y',
    evade: 'A',
    fake: 'B',
    draw: 'LB',
    toss: 'RT',
    tap: '↓ D-pad',
    pause: 'Menu',
    retry: 'View',
    view: 'RS'
  },
  touch: {
    move: 'Stick',
    forward: '↑',
    left: '←',
    right: '→',
    side: '← / →',
    back: '↓',
    guard: 'Guard',
    clinch: 'Grip',
    strike: 'Hit',
    power: 'Drive',
    evade: 'Dodge',
    fake: 'Feint',
    draw: 'Draw',
    toss: 'Throw',
    tap: 'Yield',
    pause: 'Pause',
    retry: 'Retry',
    view: 'View'
  }
};
export type Device = keyof typeof labels;
export type Key = keyof typeof labels.keyboard;
export type Mode = 'busy' | 'menu' | 'play' | 'picker' | 'review';
const canOrbit = (mode: Mode) => mode === 'picker' || mode === 'review';
type Act = Exclude<Key, 'move' | 'side'>;
type Handlers = {
  mode: () => Mode;
  act: (what: string) => void;
  look: (x: number, y: number) => void;
  zoom: (amount: number) => void;
  point: (x: number, y: number) => void;
  input: (device: Device) => void;
  unlock: () => void;
};
const keys: Record<string, Act> = {
  KeyA: 'left',
  KeyD: 'right',
  KeyS: 'back',
  KeyW: 'forward',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowDown: 'back',
  ArrowUp: 'forward',
  KeyK: 'guard',
  ShiftLeft: 'guard',
  ShiftRight: 'guard',
  KeyE: 'clinch',
  KeyT: 'tap',
  KeyQ: 'draw',
  KeyG: 'toss',
  KeyJ: 'strike',
  KeyL: 'power',
  Space: 'evade',
  KeyF: 'fake',
  KeyC: 'view',
  Escape: 'pause',
  KeyR: 'retry'
};
const pad: Partial<Record<number, Act>> = {
  0: 'evade',
  1: 'fake',
  2: 'strike',
  3: 'power',
  4: 'draw',
  5: 'clinch',
  6: 'guard',
  7: 'toss',
  8: 'retry',
  9: 'pause',
  11: 'view',
  12: 'forward',
  13: 'tap',
  14: 'left',
  15: 'right'
};
const axis = (x = 0) => Math.sign(x) * clamp((Math.abs(x) - 0.16) / 0.84);
const target = (el: EventTarget | null) =>
  el instanceof Element ? el.closest<HTMLElement>('[data-action], [data-pad], input, a') : null;
export const selected = () => document.querySelector<HTMLElement>('#screen .selected');
export function focusItem(el?: HTMLElement | null, scroll = true) {
  if (!el || el.matches(':disabled')) return;
  const old = selected();
  if (old !== el) {
    old?.classList.remove('selected');
    el.classList.add('selected');
    if (el.dataset.demo) el.dispatchEvent(new Event('preview', { bubbles: true }));
  }
  if (scroll) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function choices() {
  return [...document.querySelectorAll<HTMLElement>('#screen button:not(:disabled),#screen input,#screen a')].filter(
    el => el.offsetWidth && el.offsetHeight
  );
}
export function focusDefault(name?: string) {
  const items = choices();
  focusItem(
    items.find(item => name && item.dataset.action === name) ??
      items.find(item => item.hasAttribute('data-focus')) ??
      items[0],
    false
  );
}
function travel(horizontal: number, vertical: number) {
  const items = choices();
  const active = selected();
  if (!active || !items.length) return focusDefault();
  if (horizontal && active instanceof HTMLInputElement && active.type === 'range') {
    active.value = String(Number(active.value) + horizontal * Number(active.step));
    active.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  const a = active.getBoundingClientRect(),
    ax = a.x + a.width / 2,
    ay = a.y + a.height / 2;
  let best = Infinity,
    next: HTMLElement | undefined;
  for (const el of items) {
    const b = el.getBoundingClientRect(),
      x = b.x + b.width / 2 - ax,
      y = b.y + b.height / 2 - ay;
    const forward = x * horizontal + y * vertical;
    const side = Math.abs(x * vertical - y * horizontal);
    if (forward <= 5 || (horizontal && side > Math.max(b.height, a.height) * 0.69)) continue;
    const score = vertical ? forward + side * 0.044 : forward + side * 0.81;
    if (score < best) {
      best = score;
      next = el;
    }
  }
  if (!next && vertical) next = items[vertical > 0 ? 0 : items.length - 1];
  focusItem(next);
}

export class Controls {
  private pressedAction: HTMLElement | null = null;
  private held = new Map<string, Act>();
  private pressed = new Set<Act>();
  private prev = new Set<number>();
  private lastPad = -1;
  private repeat = '';
  private centerStick = false;
  private next = 0;
  private padX = 0;
  private padY = 0;
  private stick?: { id: number; x: number; y: number; r: number; knob: HTMLElement };
  private touchX = 0;
  private touchY = 0;
  private drag?: { id: number; x: number; y: number; travel: number };
  device: Device = matchMedia('(pointer:coarse)').matches ? 'touch' : 'keyboard';

  constructor(private handlers: Handlers) {
    document.body.dataset.device = this.device;
    window.addEventListener('keydown', e => this.keyDown(e));
    window.addEventListener('keyup', e => this.held.delete(e.code));
    window.addEventListener('blur', () => this.reset());
    document.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('pointerdown', e => this.down(e));
    document.addEventListener('pointermove', e => this.move(e));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      document.addEventListener(type, e => this.up(e));
    document.addEventListener(
      'wheel',
      e => {
        if (canOrbit(this.handlers.mode()) && !(e.target as Element).closest('.panel')) {
          e.preventDefault();
          this.handlers.zoom(-clamp(e.deltaY, -60, 60) * 0.0025);
        }
      },
      { passive: false }
    );
    document.addEventListener('focusin', e => focusItem(target(e.target)));
    document.addEventListener('click', e => {
      const item = target(e.target);
      // A touch released after the HUD disappears can click the new panel
      // underneath. Keyboard and controller activations have zero detail.
      if (e.detail > 0 && item !== this.pressedAction) return;
      if (item?.dataset.action && !item.matches(':disabled') && this.handlers.mode() !== 'busy') {
        this.handlers.unlock();
        this.handlers.act(item.dataset.action);
      }
    });
  }
  reset() {
    this.centerStick =
      this.centerStick || Math.hypot(this.padX, this.padY) > 0.47 || [12, 13, 14, 15].some(i => this.prev.has(i));
    this.pressedAction = null;
    this.held.clear();
    this.pressed.clear();
    if (this.stick) this.stick.knob.style.transform = '';
    this.stick = this.drag = undefined;
    this.touchX = this.touchY = this.padX = this.padY = 0;
    document.querySelectorAll('[data-pad].held').forEach(el => el.classList.remove('held'));
  }
  private deviceType(which: Device) {
    if (this.device === which) return;
    this.device = which;
    document.body.dataset.device = which;
    this.handlers.input(which);
  }
  private press(action: Act, source: string) {
    if (action === 'pause' || action === 'view' || action === 'retry') {
      this.handlers.act(action);
      return;
    }
    this.held.set(source, action);
    this.pressed.add(action);
  }
  private keyDown(e: KeyboardEvent) {
    if (e.altKey || e.metaKey || e.ctrlKey || e.isComposing || e.code === 'Tab') return;
    this.handlers.unlock();
    this.deviceType('keyboard');
    const mode = this.handlers.mode();
    if (mode === 'busy') return;
    const action = keys[e.code];
    if (mode === 'play') {
      if (!action) return;
      e.preventDefault();
      if (!e.repeat) this.press(action, e.code);
      return;
    }
    if (mode === 'review') {
      const reviewKey: Record<string, string> = { Space: 'toggle', Comma: 'earlier', Period: 'later', KeyC: 'feature' };
      if (reviewKey[e.code]) {
        e.preventDefault();
        if (!e.repeat || e.code === 'Comma' || e.code === 'Period') this.handlers.act(reviewKey[e.code]);
        return;
      }
    }
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) selected()?.click();
      return;
    }
    if (e.code === 'Escape' || e.code === 'Backspace') {
      e.preventDefault();
      if (!e.repeat) this.handlers.act('back');
      return;
    }
    if (canOrbit(mode) && ['KeyQ', 'KeyE', 'Minus', 'Equal'].includes(e.code)) {
      e.preventDefault();
      if (e.code === 'KeyQ' || e.code === 'KeyE') this.handlers.look(e.code === 'KeyQ' ? -0.179 : 0.179, 0);
      else this.handlers.zoom(e.code === 'Equal' ? 0.085 : -0.085);
      return;
    }
    if (action === 'retry' && !e.repeat) {
      e.preventDefault();
      this.handlers.act('retry');
      return;
    }
    if (action === 'forward' || action === 'back' || action === 'left' || action === 'right') {
      e.preventDefault();
      travel(
        Number(action === 'right') - Number(action === 'left'),
        Number(action === 'back') - Number(action === 'forward')
      );
    }
  }
  private down(e: PointerEvent) {
    const el = target(e.target),
      type = e.pointerType === 'mouse' ? 'keyboard' : 'touch';
    this.handlers.unlock();
    this.deviceType(type);
    const mode = this.handlers.mode();
    this.pressedAction = mode !== 'busy' && el?.dataset.action ? el : null;
    const p = el?.dataset.pad;
    if (p && mode === 'play') {
      if (el?.getAttribute('aria-disabled') === 'true') return;
      e.preventDefault();
      el!.setPointerCapture(e.pointerId);
      el!.classList.add('held');
      if (p === 'stick') {
        const rect = el!.getBoundingClientRect();
        this.stick = {
          id: e.pointerId,
          x: rect.x + rect.width / 2,
          y: rect.y + rect.height / 2,
          r: rect.width * 0.385,
          knob: el!.querySelector('i')!
        };
        this.move(e);
      } else this.press(p as Act, 'p' + e.pointerId);
      return;
    }
    if (el) return;
    if (canOrbit(mode) || mode === 'play') {
      if ((e.target as Element).closest('.panel')) return;
      e.preventDefault();
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      if (canOrbit(mode) || type === 'touch' || e.button === 1 || e.altKey)
        this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, travel: 0 };
      else this.mouseButtons(e.buttons);
    }
  }
  // While a mouse button is held, additional presses and releases arrive
  // as pointer moves. Track both so Guard can interrupt a held Strike.
  private mouseButtons(buttons: number) {
    for (const [action, mask] of [
      ['strike', 1],
      ['guard', 2]
    ] as const) {
      const source = 'mouse-' + action;
      if (!(buttons & mask)) this.held.delete(source);
      else if (!this.held.has(source)) this.press(action, source);
    }
  }
  private move(e: PointerEvent) {
    if (e.pointerType === 'mouse' && (this.held.has('mouse-strike') || this.held.has('mouse-guard')))
      this.mouseButtons(e.buttons);
    if (e.pointerType === 'mouse' && this.handlers.mode() !== 'play') {
      const el = target(e.target);
      if (el?.closest('#screen') && !el.matches(':disabled')) focusItem(el, false);
    }
    const stick = this.stick;
    if (stick && stick.id === e.pointerId) {
      let x = (e.clientX - stick.x) / stick.r,
        y = (e.clientY - stick.y) / stick.r;
      const d = Math.max(1, Math.hypot(x, y));
      x /= d;
      y /= d;
      this.touchX = axis(x);
      this.touchY = axis(-y);
      stick.knob.style.transform = `translate(${x * stick.r}px,${y * stick.r}px)`;
    }
    const drag = this.drag;
    if (drag?.id === e.pointerId) {
      drag.travel += Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
      const x = (e.clientX - drag.x) / innerHeight,
        y = (e.clientY - drag.y) / innerHeight;
      this.handlers.look(x * 4.64, y * 2.18);
      if (canOrbit(this.handlers.mode()) && Math.abs(y) > Math.abs(x)) this.handlers.zoom(-y * 1.28);
      drag.x = e.clientX;
      drag.y = e.clientY;
    }
  }
  private up(e: PointerEvent) {
    if (e.pointerType === 'mouse') this.mouseButtons(0);
    this.held.delete('p' + e.pointerId);
    target(e.target)?.classList.remove('held');
    if (this.stick?.id === e.pointerId) {
      this.stick.knob.style.transform = '';
      this.stick = undefined;
      this.touchX = this.touchY = 0;
    }
    if (this.drag?.id === e.pointerId) {
      const tap = this.drag.travel + Math.hypot(e.clientX - this.drag.x, e.clientY - this.drag.y) < 8;
      this.drag = undefined;
      if (tap && e.type === 'pointerup' && this.handlers.mode() === 'review')
        this.handlers.point(e.clientX / innerWidth, e.clientY / innerHeight);
    }
  }
  poll(dt: number) {
    const pads = navigator.getGamepads?.();
    const g = pads && [...pads].find(p => p && p.connected);
    if (!g) {
      if (this.lastPad !== -1) {
        this.reset();
        this.lastPad = -1;
        this.prev.clear();
        if (this.handlers.mode() === 'play' && this.device === 'pad') this.handlers.act('pause');
        this.deviceType(matchMedia('(pointer:coarse)').matches ? 'touch' : 'keyboard');
      }
      return;
    }
    this.lastPad = g.index;
    const now = new Set<number>();
    g.buttons.forEach((b, i) => {
      if (b.pressed || b.value > 0.42) now.add(i);
    });
    const edge = (n: number) => now.has(n) && !this.prev.has(n);
    const x = axis(g.axes[0]),
      y = axis(g.axes[1]),
      rx = axis(g.axes[2]),
      ry = axis(g.axes[3]);
    if (now.size || Math.hypot(x, y, rx, ry) > 0.22) {
      this.deviceType('pad');
      if (!this.prev.size && now.size) this.handlers.unlock();
    }
    const mode = this.handlers.mode();
    if (mode === 'play') {
      this.padX = x;
      this.padY = -y;
      if (rx || ry) this.handlers.look(rx * 2.39 * dt, ry * 1.58 * dt);
      for (const [key, value] of Object.entries(pad)) {
        if (!now.has(+key)) this.held.delete('g' + key);
        else if (edge(+key) && value) this.press(value, 'g' + key);
      }
    } else if (mode !== 'busy') {
      if (canOrbit(mode)) {
        this.handlers.look(rx * dt * 2.5, 0);
        this.handlers.zoom((Number(now.has(7)) - Number(now.has(6)) - ry) * dt * 0.74);
      }
      const horizontal = Number(now.has(15) || x > 0.52) - Number(now.has(14) || x < -0.52);
      const vertical = Number(now.has(13) || y > 0.52) - Number(now.has(12) || y < -0.52);
      if (!horizontal && !vertical) this.centerStick = false;
      const dir = horizontal + ',' + vertical;
      const t = performance.now();
      if (!this.centerStick && (horizontal || vertical) && (this.repeat !== dir || this.next < t)) {
        travel(vertical ? 0 : horizontal, vertical);
        this.next = t + (this.repeat === dir ? 142 : 368);
      }
      this.repeat = dir;
      if (edge(0)) selected()?.click();
      else if (edge(1) || edge(9)) this.handlers.act('back');
      else if (edge(8)) this.handlers.act('retry');
      else if (mode === 'review') {
        if (edge(2)) this.handlers.act('speed');
        if (edge(3)) this.handlers.act('center');
        if (edge(11)) this.handlers.act('feature');
        if (edge(4) || edge(5)) this.handlers.act(edge(4) ? 'before' : 'after');
      }
    }
    this.prev = now;
  }
  tick(): Input {
    const down = new Set(this.held.values());
    const p = neutral();
    p.x = clamp(this.padX + this.touchX + Number(down.has('right')) - Number(down.has('left')), -1, 1);
    p.y = clamp(this.padY + this.touchY + Number(down.has('forward')) - Number(down.has('back')), -1, 1);
    p.hold = down.has('clinch');
    p.striking = down.has('strike');
    p.guard = down.has('guard') || this.pressed.has('guard');
    p.tap = down.has('tap');
    for (const name of ['clinch', 'strike', 'power', 'fake', 'draw', 'toss', 'evade'] as const)
      p[name] = this.pressed.has(name);
    this.pressed.clear();
    return p;
  }
}
