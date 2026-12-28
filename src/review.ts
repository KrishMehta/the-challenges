import type { PerspectiveCamera } from 'three';

import type { Exchange } from './game/exchange';
import { first } from './game/fighters';
import { step } from './game/frame';
import { icon } from './glyphs';
import type { Bout } from './mat';
import type { Setting } from './stage';
import type { Studio } from './studio';
import { nextSubject, pickSubject, type Subject } from './world/framing';

const rates = [0.5, 0.25, 1];

export class Review {
  readonly setting: Setting;
  private exchange: Exchange;
  private marks;
  private speed = 0;
  private running: boolean;
  private cursor = 0;
  private lastTick = -1;
  private start: number;

  constructor(bout: Bout, reduced: boolean) {
    this.exchange = bout.exchange;
    this.marks = this.exchange.marks().reverse();
    this.running = !reduced;
    if (reduced) this.cursor = this.marks[0]?.tick ?? this.exchange.last;
    const duel = this.exchange.view;
    this.exchange.seek(this.cursor);
    const view = bout.setting.frame;
    this.start = Math.max(0, view.time - this.exchange.last * step);
    this.setting = {
      frame: {
        ...view,
        shot: 'review',
        duel,
        zoom: 0,
        yaw: 0,
        time: this.start + this.cursor * step,
        cast: [{ fighter: duel.you }, { fighter: duel.rival }, ...view.cast.slice(2)]
      },
      track: 'pause',
      idle: dt => this.advance(dt)
    };
  }

  html() {
    const end = this.exchange.last;
    const beats = this.marks.map(m => `<i style="left:${(100 * m.tick) / end}%"></i>`).join('');
    return `
      <header class="review-title">
        <button data-action="back">${icon('back')}Result</button>
        <div class="review-label"><small id="review-cue">Last exchange</small><output id="subject"></output></div>
        <div class="review-tools">
          <button data-action="capture" aria-label="Save frame" title="Save frame as a PNG">${icon('camera')}<span>Save frame</span></button>
          <button data-action="center" aria-label="Reset view" title="Reset view">${icon('aim')}<span>Reset view</span></button>
        </div>
      </header>
      <nav class="review-bar" aria-label="Last exchange">
        <button data-action="toggle"></button>
        <div class="timeline">
          <div>${beats}</div>
          <input aria-label="Exchange position" type="range" min="0" max="${end}" step="1">
        </div>
        <span><output></output> / ${(end * step).toFixed(2)} s</span>
        <button data-action="speed" title="Playback speed"></button>
      </nav>
      <p class="review-guide">
        <span>Click a rider to focus · Drag to turn · Scroll to zoom · Space to pause · , / . to step</span>
        <span>Tap a rider to focus · Drag across to turn · Drag up to zoom</span>
        <span>Right stick to turn or zoom · Click to focus · LB / RB to seek · X for speed · B to return</span>
      </p>`;
  }

  point(camera: PerspectiveCamera, x: number, y: number) {
    const subject = pickSubject(camera, this.exchange.view, x, y, innerHeight);
    if (subject || this.setting.frame.subject) this.focus(subject);
  }

  private focus(subject?: Subject) {
    const frame = this.setting.frame;
    frame.subject = subject;
    frame.zoom = subject ? Math.max(frame.zoom, 0.61) : 0;
    document.getElementById('subject')!.textContent = subject
      ? first(this.exchange.view[subject.rider].id) + ' · ' + subject.part
      : '';
    this.running = false;
    this.controls();
  }

  capture(studio: Studio) {
    this.running = false;
    this.controls();
    // Read immediately after rendering. The live context can keep discarding
    // its drawing buffer and the HTML controls never enter the image.
    const button = document.querySelector<HTMLButtonElement>('[data-action="capture"]')!;
    const tick = Math.round(this.cursor);
    studio.render(this.setting.frame, 0);
    studio.renderer.domElement.toBlob(blob => {
      if (!blob) {
        button.textContent = 'Save failed';
        return;
      }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'the-challenges-' + tick + '.png';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    });
  }

  bind() {
    document.querySelector<HTMLInputElement>('.timeline input')!.oninput = e => {
      this.running = false;
      this.seek(Number((e.target as HTMLInputElement).value));
    };
    this.advance(0);
    this.controls();
  }

  act(key: string) {
    if (key === 'toggle' || key === 'retry') {
      this.running = key === 'retry' || !this.running;
      if (key === 'retry' || this.cursor === this.exchange.last) this.seek(0);
    } else if (key === 'speed') {
      this.speed = (this.speed + 1) % rates.length;
    } else if (key === 'center') {
      const frame = this.setting.frame;
      frame.subject = undefined;
      document.getElementById('subject')!.textContent = '';
      frame.zoom = frame.yaw = 0;
      frame.seek = true;
    } else if (key === 'feature') {
      this.focus(nextSubject(this.setting.frame.subject));
    } else if (key === 'before' || key === 'after') {
      this.running = false;
      const tick = Math.round(this.cursor);
      const mark =
        key === 'before'
          ? (this.marks.find(m => m.tick < tick)?.tick ?? 0)
          : this.marks.reduce((n, m) => (m.tick > tick ? m.tick : n), this.exchange.last);
      this.seek(mark);
    } else if (key === 'earlier' || key === 'later') {
      this.running = false;
      this.seek(Math.min(this.exchange.last, Math.max(0, Math.round(this.cursor) + (key === 'earlier' ? -1 : 1))));
    }
    this.controls();
  }

  private controls() {
    const done = this.cursor === this.exchange.last;
    const toggle = document.querySelector<HTMLButtonElement>('[data-action="toggle"]')!;
    toggle.innerHTML =
      icon(this.running ? 'pause' : done ? 'replay' : 'play') + (this.running ? 'Pause' : done ? 'Replay' : 'Play');
    document.querySelector('[data-action="speed"]')!.textContent = rates[this.speed] + '×';
    this.setting.frame.speed = this.running ? rates[this.speed] : 0;
  }

  private seek(tick: number) {
    this.cursor = tick;
    this.setting.frame.seek = true;
    this.advance(0);
    this.controls();
  }

  private advance(dt: number) {
    const end = this.exchange.last;
    if (this.running) {
      this.cursor = Math.min(end, this.cursor + (dt * rates[this.speed]) / step);
      if (this.cursor === end) {
        this.running = false;
        this.controls();
      }
    }
    this.setting.frame.time = this.start + this.cursor * step;
    const tick = Math.round(this.cursor);
    if (tick === this.lastTick) return;
    this.lastTick = tick;
    this.exchange.seek(tick);
    const slider = document.querySelector<HTMLInputElement>('.timeline input')!;
    slider.value = String(tick);
    slider.style.setProperty('--amount', (tick / end) * 100 + '%');
    const time = (tick * step).toFixed(2);
    slider.setAttribute('aria-valuetext', time + ' seconds');
    document.querySelector('.review-bar output')!.textContent = time;
    const mark = this.marks.find(m => tick >= m.tick && tick - m.tick < 0.52 / step);
    document.getElementById('review-cue')!.textContent = mark?.label ?? 'Last exchange';
  }
}
