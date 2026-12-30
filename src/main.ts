import './type.css';
import './menu.css';
import './panels.css';
import './hud.css';
import './review.css';

import {
  morning,
  nextNight,
  noteBout,
  practicePlan,
  spend,
  start,
  type Campaign,
  type Checkpoint
} from './game/campaign';
import { arrival, onDeck, outside, scout, sneak } from './journey';
import * as pages from './pages';
import { Bout, type Card } from './mat';
import { place } from './game/venue';
import { focusItem, type Device } from './input';
import { Review } from './review';
import { preview } from './training';
import * as ui from './menus';
import { lobby, problem, Stage, tableau } from './stage';

class Challenges extends Stage {
  private review?: Review;
  private backPage = 'home';
  private seat: ui.Seat = 'player';

  point(x: number, y: number) {
    if (this.page === 'review') this.review?.point(this.studio.camera, x, y);
  }

  constructor() {
    super();
    document.getElementById('screen')!.addEventListener('preview', e => {
      if (this.page === 'training' && this.mode() === 'menu')
        this.demonstrate((e.target as HTMLElement).dataset.demo as ui.Drill);
    });
    this.home();
  }
  private home(focus?: string) {
    this.bout = undefined;
    const scene = lobby();
    if (!this.data.campaign || this.data.campaign.at === 'arrival') scene.frame.standby = onDeck;
    this.mount(scene, () => this.screen('home', ui.home(this.data, this.save.temporary), focus));
  }
  private picker(focus?: string) {
    this.bout = undefined;
    const view = tableau('view', [place(this.data.free[this.seat], 0, 0, 0, 'view')]);
    const previous = this.page === 'picker' ? this.state?.frame : undefined;
    view.frame.zoom = previous?.zoom ?? 0.037;
    view.frame.yaw = previous?.yaw ?? -0.262;
    this.mount(view, () => this.screen('picker', ui.picker(this.data, this.seat, this.input.device), focus));
  }

  device(device: Device) {
    if (this.page === 'home')
      document.querySelector('.utilities')?.replaceWith(this.asNode(ui.tools(this.prefs.muted)));
    if (this.page === 'picker') {
      const prompt = this.asNode(ui.picker(this.data, this.seat, device)).querySelector('.orbit-note');
      if (prompt) document.querySelector('.orbit-note')?.replaceWith(prompt);
    }
  }
  private asNode(markup: string) {
    const box = document.createElement('template');
    box.innerHTML = markup.trim();
    return box.content;
  }
  private options(key: string) {
    const p = this.prefs;
    switch (key) {
      case 'simple':
        p.simple = !p.simple;
        this.bout?.setSimple(p.simple);
        break;
      case 'difficulty':
        p.difficulty = ((p.difficulty + 1) % 3) as 0 | 1 | 2;
        break;
      case 'view':
        p.view = p.view === 'first' ? 'third' : 'first';
        break;
      case 'motion':
      case 'hints':
      case 'muted':
        p[key] = !p[key];
        break;
      case 'quality': {
        const tiers = ['auto', 'high', 'medium', 'low'] as const;
        p.quality = tiers[(tiers.indexOf(p.quality) + 1) % tiers.length];
        this.studio.resize();
      }
    }
    this.apply();
    this.save.write();
  }

  act(key: string) {
    const page = this.page;
    if (page !== 'play') this.audio.play('select');
    if (page === 'review' && this.review && this.bout) {
      if (key === 'capture') return this.review.capture(this.studio);
      if (key !== 'back') return this.review.act(key);
      const bout = this.bout;
      this.review = undefined;
      return void this.mount(bout.setting, () => this.screen('result', bout.summary(), 'inspect'));
    }
    if (key === 'back') {
      if (page === 'pause') return this.play();
      if (page === 'result') {
        if (this.bout?.card.mode === 'training') return this.training();
        if (this.bout?.card.mode === 'free') return this.picker();
        return this.home();
      }
      if (page === 'home') return;
      if (page === 'gamble') return this.resume();
      if (page === 'confirm') return this.home('continue');
      if (page === 'notes') return this.story('rewatch');
      if (page === 'story' || page === 'done') return this.home('continue');
      if (page === 'settings' || page === 'instructions') {
        if (this.backPage === 'pause') return this.pause(page);
        return this.screen('home', ui.home(this.data, this.save.temporary), page);
      }
      if (page === 'picker') return this.home('free');
      if (page === 'training') return this.home('training');
      return this.screen('home', ui.home(this.data, this.save.temporary), page);
    }
    if (key === 'home') {
      this.save.write();
      return this.home();
    }
    if (key === 'full') {
      if (ui.full()) void document.exitFullscreen().catch(() => {});
      else void document.documentElement.requestFullscreen().catch(() => {});
      return;
    }
    if (key === 'mute') {
      this.options('muted');
      this.device(this.input.device);
      return;
    }
    if (key === 'settings' || key === 'instructions') {
      this.backPage = page;
      this.screen(
        key,
        key === 'settings' ? ui.settings(this.prefs) : ui.instructions(this.input.device, this.prefs.simple),
        key === 'instructions' ? 'back' : undefined
      );
      return;
    }
    if (key.startsWith('guide-'))
      return this.screen('instructions', ui.instructions(key.slice(6) as Device, this.prefs.simple), key);
    if (key.startsWith('set-')) {
      this.options(key.slice(4));
      if (page === 'pause') return this.pause(key);
      this.screen('settings', ui.settings(this.prefs), key);
      return;
    }
    if (key === 'credits') return this.screen(key, ui.credits(), 'back');
    if (key === 'pause') return this.pause();
    if (key === 'view') {
      this.options('view');
      this.studio.center();
      return;
    }
    if (key === 'training') return this.training();
    if (key === 'free') {
      this.seat = 'player';
      return this.picker();
    }
    if (key.startsWith('seat-')) {
      this.seat = key.slice(5) as ui.Seat;
      return this.picker(key);
    }
    if (key.startsWith('rider-')) {
      this.data.free[this.seat] = Number(key.slice(6));
      this.save.write();
      return this.picker(key);
    }
    if (key === 'armed' || key === 'bare') {
      this.data.free.armed = key === 'armed';
      this.save.write();
      return this.screen('picker', ui.picker(this.data, this.seat, this.input.device), key);
    }
    if (key === 'spar') return this.fight({ mode: 'free' });
    if (page === 'training' && key.startsWith('preview-')) {
      focusItem(document.querySelector('[data-demo="' + key.slice(8) + '"]'), false);
      return;
    }
    if (key.startsWith('lesson-')) {
      const lesson = key.slice(7) as ui.Drill;
      return this.fight({ mode: 'training', lesson, opponent: ui.exercises[lesson].opponent });
    }
    const bout = this.bout;
    if (bout && bout.setting === this.state) {
      if (key === 'retry' && ['play', 'pause', 'result'].includes(page)) return this.fight(bout.card);
      if (key === 'inspect' && page === 'result') {
        const review = (this.review = new Review(bout, this.prefs.motion));
        return void this.mount(review.setting, () => {
          this.screen('review', review.html(), 'toggle');
          review.bind();
        });
      }
      if (key === 'finish') {
        this.studio.center();
        bout.setting.frame.shot = 'result';
        const r = this.data.record;
        if (bout.card.mode === 'free') {
          r.played++;
          if (bout.duel.result?.win) r.won++;
        }
        if (bout.lesson && bout.earned && !r.lessons.includes(bout.lesson)) r.lessons.push(bout.lesson);
        this.save.write();
        return this.screen('result', bout.summary());
      }
      if ((key === 'skip' || key === 'leave') && bout.card.mode === 'training') return this.training();
    }
    this.story(key);
  }
  private pause(focus?: string) {
    const run = this.state?.run;
    if (!run) return;
    this.screen('pause', ui.paused(run.title, !!run.reset, !!run.skip, !!run.campaign, run.simple), focus);
  }

  private bout?: Bout;
  private fight(card: Card) {
    this.bout = new Bout(this, card);
    this.mount(this.bout.setting);
  }
  private training() {
    this.bout = undefined;
    this.screen('training', ui.training(this.data));
  }
  private demonstrate(lesson: ui.Drill) {
    const note = document.getElementById('demo-tip')!;
    if (note.dataset.lesson === lesson) return;
    note.dataset.lesson = lesson;
    const drill = ui.exercises[lesson];
    note.textContent = this.prefs.simple ? ui.simpleTips[lesson] : drill.tip;
    const name = document.getElementById('demo-name')!;
    name.textContent = '';
    name.dataset.status = 'loading';
    void this.preview(preview(this.studio, lesson, this.prefs.motion), available => {
      if (!available) delete note.dataset.lesson;
      name.dataset.status = available ? 'ready' : 'failed';
      name.textContent = available ? drill.title : 'Preview unavailable';
    });
  }
  private go(c: Campaign, at: Checkpoint) {
    c.at = at;
    this.resume();
  }
  private resume() {
    this.bout = undefined;
    const c = this.data.campaign!;
    this.save.write();
    const present = (html: string) => this.mount(pages.conversation(c), () => this.screen('story', html));
    const pending = c.night.pending;
    switch (c.at) {
      case 'arrival':
      case 'substitute':
        return this.mount(arrival(this, c));
      case 'assessment':
      case 'lesson':
        return this.fight({ mode: 'match' });
      case 'ward':
        return present(pages.recovery(c, this.prefs.simple));
      case 'rhiannon':
      case 'sawyer':
        return present(pages.friend(c, this.prefs.simple));
      case 'book':
        this.audio.play('paper');
        return present(pages.book(c));
      case 'plan':
        if (pending === 'scout') return this.mount(scout(this, c));
        if (pending === 'drill') {
          const lesson = practicePlan(c) as ui.Drill;
          return this.fight({ mode: 'drill', lesson, opponent: lesson === 'guard' || lesson === 'disarm' ? 1 : 3 });
        }
        return present(pages.plan(c, this.prefs.simple));
      case 'morning':
        return present(pages.matchPage(c, this.prefs.simple));
      case 'debrief':
        void this.studio.prepareOutside().catch(() => {});
        return present(pages.debrief(c));
      case 'gate':
      case 'done': {
        const done = c.at === 'done';
        void import('./world/ascent')
          .then(({ approach }) => {
            if (this.data.campaign !== c || c.at !== (done ? 'done' : 'gate')) return;
            const ready = outside(this, approach, done);
            if (!done) this.mount(ready);
            else this.mount(ready, () => this.screen('done', pages.results(c)));
          })
          .catch(problem);
        return;
      }
    }
  }

  private story(key: string) {
    if (key === 'new') return this.screen('confirm', ui.confirmNew());
    if (key === 'restart' || (key === 'continue' && !this.data.campaign)) this.data.campaign = start();
    if (key === 'continue' || key === 'restart') return this.resume();
    const c = this.data.campaign;
    if (!c) return;
    if (key === 'retry' && this.state?.run?.kind === 'watch') return this.mount(scout(this, c));
    if (key === 'enter') {
      if (!['arrival', 'substitute', 'morning'].includes(c.at)) return;
      if (c.at === 'arrival') c.at = 'assessment';
      if (c.at === 'substitute') c.at = 'lesson';
      this.save.write();
      return this.fight({ mode: 'match' });
    }
    if (key === 'next' && this.bout?.card.mode === 'match' && noteBout(c, this.bout.duel)) return this.resume();
    if (key === 'sawyer' || key === 'rhiannon') return this.go(c, key);
    if (key === 'partner') {
      const ri = c.at === 'rhiannon';
      return this.fight({ mode: 'friend', lesson: ri ? pages.firstLesson(c) : 'escape', opponent: ri ? 1 : 3 });
    }
    if (key === 'skip' || key === 'leave' || key === 'pass') {
      const earned = key === 'leave' && this.bout?.earned;
      if (c.at === 'plan') {
        if (c.night.pending !== 'drill') return;
        delete c.night.pending;
        c.night.trained = !!earned;
      } else {
        if (earned) c.lessons++;
        if (c.at === 'rhiannon') return this.go(c, 'sawyer');
        if (c.at !== 'sawyer') return;
        nextNight(c);
      }
      return this.resume();
    }
    if (key === 'sneak') return this.mount(sneak(this));
    if (key === 'found' || key === 'missed' || key === 'skipped') {
      c.night.list = key;
      if (key === 'found') this.audio.play('paper');
      else if (key === 'missed') this.audio.play('clear');
      return this.go(c, 'plan');
    }
    if (key === 'scout' || key === 'drill' || key === 'recover') {
      if (!spend(c, key)) return;
      if (key !== 'recover') c.night.pending = key;
      return this.resume();
    }
    if (key === 'notes') return this.screen('notes', pages.notes(c));
    if (key === 'rewatch') return this.mount(scout(this, c));
    if (key === 'remember' || key === 'unclear') {
      delete c.night.pending;
      c.night.studied = key === 'remember';
      this.audio.play('paper');
      return this.resume();
    }
    if (key === 'risk') return this.screen('gamble', pages.gamble(c));
    if ((key === 'accept' && spend(c, 'risk')) || key === 'decline') return this.resume();
    if (key === 'dawn') {
      morning(c);
      return this.resume();
    }
    if (key === 'gate' || key === 'revisit') return this.go(c, 'gate');
    if (key === 'completed') return this.go(c, 'done');
  }
}

try {
  new Challenges();
} catch (e) {
  problem(e);
}
