import { icon } from './glyphs';
import { crest } from './emblem';
import { utility } from './menus';
import type { Run } from './stage';

export type Readout = {
  action?: 'guard' | 'strike';
  hideBlade?: boolean;
  task?: string;
  line?: string;
  speaker?: string;
  title?: string;
  tip?: string;
  note?: string;
  alert?: string;
  you?: string;
  other?: string;
  steel?: number;
  drawn?: boolean;
  meter?: number;
  grip?: string;
  go?: string;
};

const pad = (key: string, html: string, more = '') => `<div data-pad="${key}" class="press ${more}">${html}</div>`;
function buttons(run: Run) {
  if (run.kind === 'watch') return '';
  const stick = '<div class="stick" data-pad="stick"><i>' + crest() + '</i></div>';
  if (run.kind === 'walk') return stick + pad('guard', 'Guard', 'read');
  if (run.kind === 'outside') return stick;
  if (run.kind === 'sneak')
    return stick + pad('clinch', 'Read', 'read') + pad('guard', 'Creep', 'creep') + pad('tap', 'Leave', 'yield');
  if (run.simple)
    return (
      stick +
      `<div class="moves">
        ${pad('guard', 'Guard', 'brace')}${pad('strike', 'Strike', 'hit')}
        ${run.armed ? pad('draw', 'Draw', 'blade') + pad('toss', 'Throw', 'blade') : ''}
      </div>`
    );
  return (
    stick +
    `<div class="moves">
    ${pad('strike', 'Hit', 'hit')}${pad('power', 'Drive', 'drive')}${pad('guard', 'Guard', 'brace')}
    ${pad('clinch', 'Grip', 'grip')}${pad('evade', 'Dodge', 'dodge')}${pad('fake', 'Feint', 'fake')}
    ${run.armed ? pad('draw', 'Draw', 'draw') + pad('toss', 'Throw', 'toss') : ''}
  </div>${pad('tap', 'Yield', 'yield')}`
  );
}

export class HUD {
  private root = document.getElementById('hud')!;
  private elements = new Map<string, HTMLElement>();
  private old = new Map<string, string>();
  private meter = -1;
  private steel = '';
  hide() {
    this.root.hidden = true;
  }
  show(run: Run) {
    this.root.hidden = false;
    this.root.dataset.kind = run.kind;
    this.root.classList.toggle('simple', !!run.simple);
    this.old.clear();
    this.elements.clear();
    this.meter = -1;
    this.steel = '';
    this.root.innerHTML = `
    <div class="hud-head"><small id="htitle">${run.title}</small><div id="htask"></div><div id="hnote"></div><b id="halert"></b></div>
    <div class="hud-tools">
      ${run.simple ? pad('tap', 'Yield', 'yield') : ''}
      ${run.kind === 'bout' ? utility('view', 'View', 'eye') : ''}
      ${run.reset ? utility('retry', 'Retry', 'replay') : ''}
      ${utility('pause', 'Pause', 'pause')}
    </div>
    <div class="sides"><div id="hyou"></div><div id="steel"></div><div id="hother"></div></div>
    <div class="hinstruct">
      <div class="caption"><small id="hspeaker"></small><span id="hline"></span></div>
      <div id="htip"></div><div id="meter" hidden><i></i></div>
    </div>
    <div class="touch">${buttons(run)}</div>
    <div class="rotate">${icon('turn')}Turn your device sideways</div>`;
    for (const el of this.root.querySelectorAll<HTMLElement>('[id]')) this.elements.set(el.id, el);
    this.old.set('title', run.title);
  }
  update(r: Readout) {
    const action = r.action ?? '';
    if (action !== this.root.dataset.cue) this.root.dataset.cue = action;
    for (const key of ['title', 'task', 'note', 'line', 'speaker', 'alert', 'tip', 'you', 'other'] as const) {
      if (key === 'title' && r.title === undefined) continue;
      const value = r[key] ?? '';
      if (this.old.get(key) === value) continue;
      this.old.set(key, value);
      const slot = this.elements.get('h' + key)!;
      if (key === 'tip') slot.innerHTML = value;
      else slot.textContent = value;
    }
    const n = r.meter ?? -1;
    if (n !== this.meter) {
      this.meter = n;
      const bar = this.elements.get('meter')!;
      bar.hidden = n < 0;
      (bar.firstElementChild as HTMLElement).style.transform = `scaleX(${n})`;
    }
    const s = String(r.steel) + String(r.drawn) + String(r.hideBlade);
    if (s !== this.steel) {
      this.steel = s;
      const el = this.elements.get('steel')!;
      for (const key of ['draw', 'toss', 'strike']) {
        const control = this.root.querySelector<HTMLElement>('[data-pad="' + key + '"]');
        if (!control) continue;
        if (key === 'strike')
          control.textContent = this.root.classList.contains('simple') ? 'Strike' : r.drawn ? 'Cut' : 'Hit';
        else {
          const available = !r.hideBlade && !!r.steel && (key === 'draw' ? !r.drawn : !!r.drawn);
          control.classList.toggle('inactive', !available);
          control.setAttribute('aria-disabled', String(!available));
        }
      }
      el.innerHTML =
        r.steel === undefined
          ? ''
          : r.steel
            ? Array.from(
                { length: r.steel },
                (_, i) => `<i class="${i === 0 && r.drawn ? 'drawn' : ''}">${icon('dagger')}</i>`
              ).join('')
            : 'Unarmed';
    }
    for (const key of ['grip', 'go'] as const) {
      const slot = this.root.querySelector<HTMLElement>('[data-pad="' + (key === 'grip' ? 'clinch' : 'evade') + '"]');
      const value = r[key] ?? (key === 'grip' ? 'Grip' : 'Dodge');
      if (slot && this.root.dataset.kind === 'bout' && slot.textContent !== value) slot.textContent = value;
    }
  }
}
