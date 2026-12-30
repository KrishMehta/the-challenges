import { crest } from './emblem';
import { chapters, dates, labels as steps, type Campaign } from './game/campaign';
import { cadets, first } from './game/fighters';
import { habits } from './game/opponent';
import type { Drill } from './game/simple';
import { icon, wingArrow, wordmark, type Glyph } from './glyphs';
import { labels, type Device } from './input';
import { presets } from './rider/pose';
import type { Journal, Preferences } from './save';

const portraits = import.meta.glob<string>('./rider/portraits/*-small.webp', {
  query: '?url',
  import: 'default',
  eager: true
});
export const portrait = (id: number) =>
  portraits[`./rider/portraits/${first(cadets[id].base).toLowerCase()}-small.webp`];
export const difficulties = ['Cadet', 'Rider', 'Wingleader'];
export const rule = '<div class="ruling"></div>';
export const button = (action: string, name: string, focus = false, extra = '') =>
  `<button data-action="${action}" ${focus ? 'data-focus' : ''} ${extra}>${wingArrow}<span>${name}</span></button>`;
export const utility = (action: string, name: string, art: Glyph) =>
  `<button class="utility" title="${name}" aria-label="${name}" data-action="${action}">${icon(art)}</button>`;
export const link = (action: string, name: string) =>
  `<button class="sub" data-action="${action}">${icon('back')}${name}</button>`;
export const panel = (kicker: string, title: string, body: string, kind = '') =>
  `<section class="panel ${kind}"><div class="content"><small>${kicker}</small><h2>${title}</h2>${rule}${body}</div></section>`;
export const actions = (html: string) => `<nav class="menu">${html}</nav>`;
export const report = (text: string, speaker = '') =>
  `<p class="quote">${speaker ? `<small>${speaker}</small>` : ''}${text}</p>`;
export const heading = (c: Campaign) => dates[c.week] + ' · ' + chapters[c.week];
export const check = (name: string, value: boolean) => (value ? icon('check') + name : name);
export const full = () => !!document.fullscreenElement;
export const tools = (muted: boolean) => `<nav class="utilities">
  ${utility('mute', muted ? 'Unmute' : 'Mute', muted ? 'muted' : 'sound')}
  ${document.fullscreenEnabled ? utility('full', full() ? 'Exit fullscreen' : 'Fullscreen', full() ? 'shrink' : 'expand') : ''}
</nav>`;

export function home(data: Journal, temporary: boolean) {
  const c = data.campaign;
  const current = c?.at === 'done' ? 'Results' : c ? 'Continue' : 'Begin';
  return `<section class="lobby">${wordmark}
  ${actions(
    button('continue', current, true) +
      (c ? button('new', 'New campaign') : '') +
      button('training', 'Training') +
      button('free', 'Free sparring') +
      rule +
      button('instructions', 'How to play') +
      button('settings', 'Settings') +
      button('credits', 'Credits')
  )}
  </section>
  ${tools(data.settings.muted)}
  <div class="identity"><div class="cadet">
    <span><small>${temporary ? 'Session only' : c ? dates[c.week] + ' · ' + steps[c.at] : 'Riders Quadrant'}</small><b>Violet Sorrengail</b></span>
    <span class="escutcheon">${crest()}</span>
  </div></div>`;
}
export function confirmNew() {
  return panel(
    'Campaign',
    'Start again?',
    `<p>This replaces your campaign checkpoint. Your training record and sparring settings will stay.</p>` +
      actions(button('back', 'Keep checkpoint', true) + button('restart', 'Start again'))
  );
}

export const exercises = {
  rush: {
    title: 'Turn the rush',
    opponent: 11,
    goal: 'Sidestep the charge, catch the arm and make your partner tap.',
    tip: 'Wait until the shoulder dips and the boot plants. Move too soon and the charge will follow you.'
  },
  guard: {
    title: 'Meet the hook',
    opponent: 1,
    goal: 'Deflect the hook with a late guard.',
    tip: 'Let your guard drop between attacks. Raise it just as the arm starts forward.'
  },
  escape: {
    title: 'Break a hold',
    opponent: 3,
    goal: 'Escape a grip on your feet or on the mat.',
    tip: 'Stay within reach. Brace against the grip and turn. On the ground, bridge toward the lifted shoulder.'
  },
  disarm: {
    title: 'Take the blade',
    opponent: 12,
    goal: 'Strip a drawn dagger from your partner.',
    tip: 'Time your guard to the steel, or dodge the cut and catch the extended wrist.'
  }
};
export type { Drill };
export const simpleTips: Record<Drill, string> = {
  rush: 'Hold Guard to sidestep the rush. Switch to Strike and keep holding through the pin.',
  guard: 'Hold Guard as the hook comes in. A good block leaves an opening for Strike.',
  escape: 'Let your partner grab you. Hold Guard to break free, even on your back.',
  disarm: 'Hold Guard when you see the blade coming. You’ll catch the wrist and knock the dagger loose.'
};
export function training(data: Journal) {
  return (
    panel(
      'Practice · Instant reset',
      'Training',
      `<p>Repeat a single exchange with a partner. You can reset at any point. Your campaign stays where you left it.</p>` +
        actions(
          (Object.keys(exercises) as Drill[])
            .map(
              k =>
                `<div class="exercise">` +
                button(
                  'lesson-' + k,
                  check(exercises[k].title, data.record.lessons.includes(k)),
                  false,
                  `data-demo="${k}"`
                ) +
                utility('preview-' + k, 'Preview ' + exercises[k].title, 'eye') +
                '</div>'
            )
            .join('')
        ) +
        '<p id="demo-tip"></p>' +
        link('home', 'Main menu'),
      'practice'
    ) + '<div class="demo-name"><small>Demonstration</small><span id="demo-name"></span></div>'
  );
}

export type Seat = 'player' | 'opponent';
const toggle = (action: string, title: string, chosen: boolean) =>
  `<button class="toggle" data-action="${action}" aria-pressed="${chosen}">${title}</button>`;

export function picker(data: Journal, seat: Seat, device: Device) {
  const { player, opponent, armed } = data.free;
  const id = data.free[seat];
  const prompt = {
    keyboard: 'Drag to turn · Scroll to zoom',
    touch: 'Drag to turn · Slide up to zoom',
    pad: 'Right stick to turn · Triggers to zoom'
  }[device];
  return (
    panel(
      'Free sparring',
      'Choose riders',
      `<div class="seats">
    ${toggle('seat-player', 'You<b>' + first(player) + '</b>', seat === 'player')}
    ${icon('dagger')}
    ${toggle('seat-opponent', 'Opponent<b>' + first(opponent) + '</b>', seat === 'opponent')}
    </div>
    <div class="portraits">
    ${presets
      .map(
        (
          { name },
          i
        ) => `<button data-action="rider-${i}" aria-pressed="${i === id}" aria-label="${name}" title="${name}" ${id === i ? 'data-focus' : ''}>
      <img src="${portrait(i)}" alt=""><span>${first(i)}</span></button>`
      )
      .join('')}
    </div>
    <h3>${cadets[id].name}</h3><p class="habit">${habits[id]}</p>
    <div class="equipment">${toggle('bare', 'Unarmed', !armed)}${toggle('armed', 'Daggers', armed)}</div>
    ${actions(button('spar', 'Start bout'))}${link('home', 'Main menu')}`,
      'picker'
    ) + `<div class="orbit-note">${icon('turn')} ${prompt}</div>`
  );
}

export function paused(title: string, canRetry: boolean, canSkip: boolean, campaign: boolean, simple?: boolean) {
  return panel(
    title,
    'Paused',
    actions(
      button('back', 'Resume', true) +
        (canRetry ? button('retry', 'Retry') : '') +
        (canSkip ? button('skip', 'Leave drill') : '') +
        (simple === undefined ? '' : button('set-simple', 'Sparring · ' + (simple ? 'Simple' : 'Classic'))) +
        button('instructions', 'How to play') +
        button('settings', 'Settings') +
        rule +
        button('home', campaign ? 'Save and leave' : 'Main menu')
    ),
    'pause'
  );
}

export function settings(p: Preferences) {
  const row = (k: string, name: string, value: string) =>
    `<button class="setting" data-action="set-${k}"><span>${name}</span><b>${value}</b></button>`;
  const range = (k: 'volume' | 'score' | 'effects', name: string) => `<label class="setting">
    <span>${name}</span><input type="range" min="0" max="100" step="1" aria-label="${name}" data-volume="${k}" style="--amount:${Math.round(100 * p[k])}%" value="${Math.round(100 * p[k])}">
    <output>${Math.round(100 * p[k])}</output></label>`;
  const on = (n: boolean) => (n ? 'On' : 'Off');
  return panel(
    'The Challenges',
    'Settings',
    `<div class="settings">
    ${row('simple', 'Sparring', p.simple ? 'Simple' : 'Classic')}
    ${row('difficulty', 'Difficulty', difficulties[p.difficulty])}
    ${row('view', 'Standing view', p.view === 'first' ? 'First person' : 'Third person')}
    ${row('motion', 'Reduced motion', on(p.motion))}
    ${row('quality', 'Detail', p.quality)}
    ${row('hints', 'Coaching', on(p.hints))}
    ${row('muted', 'Mute', on(p.muted))}
    ${range('volume', 'Volume')}${range('score', 'Music')}${range('effects', 'Voices & effects')}
  </div><p class="fine">${p.simple ? 'Hold Strike to attack or pin. Hold Guard to defend or escape.' : 'Classic uses manual footwork, strikes, dodges and grip controls.'} Difficulty changes at the next bell.</p>${link('back', 'Back')}`,
    'options'
  );
}

export function instructions(device: Device, simple: boolean) {
  const k = labels[device];
  const mouse = device === 'keyboard';
  const control = (name: string, binding: string) => `<div><span>${name}</span><b>${binding}</b></div>`;
  const tabs = `<div class="equipment">
    ${toggle('guide-keyboard', 'Keys', mouse)}${toggle('guide-pad', 'Gamepad', device === 'pad')}${toggle('guide-touch', 'Touch', device === 'touch')}
    </div>`;
  if (simple)
    return panel(
      'Simple sparring',
      'How to play',
      tabs +
        `<div class="bindings">
      ${control('Strike · attack or pin', mouse ? 'J / Left click' : device === 'touch' ? 'Strike' : k.strike)}
      ${control('Guard · block or escape', mouse ? 'Shift / K / Right click' : k.guard)}
      </div>
      <p><b>Hold Strike</b> to step in, land a combination and pin your rival. You can also tap for one attack.</p>
      <p><b>Hold Guard</b> to block or escape when the bar turns red. Switch to Strike on green and hold it through the pin.</p>
      <div class="bindings">
      ${control('Move · optional on the mat', k.move)}
      ${control('Draw · throw from range', k.draw + ' · ' + k.toss)}
      ${control('Yield · hold briefly', k.tap)}
      ${control('View · retry · pause', k.view + ' · ' + k.retry + ' · ' + k.pause)}
      </div>
      <p class="fine">Choose Classic in Pause or Settings for manual combos, dodges and grappling.</p>
      ${link('back', 'Back')}`,
      'guide'
    );
  return panel(
    'Classic sparring',
    'How to play',
    tabs +
      `
    <div class="bindings">
    ${control('Move relative to rival', k.move)}
    ${control('Guard · press late to parry', mouse ? 'Shift / K / Right click' : k.guard)}
    ${control('Strike · cut with blade', mouse ? 'J / Left click' : k.strike)}
    ${control('Hook · rush from range', k.power)}
    ${control('Feint', k.fake)}
    ${control('Step aside', k.side + ' + ' + k.evade)}
    ${control('Grip · hold to pin', k.clinch)}
    ${control('Draw · throw', k.draw + ' · ' + k.toss)}
    ${control('Yield · hold briefly', k.tap)}
    ${control('View · retry · pause', k.view + ' · ' + k.retry + ' · ' + k.pause)}
    </div>
    <p><b>Attack.</b> Wait for a miss. Get close, hold ${k.clinch} and steer to turn your rival. Keep your grip. Lean into each lift to force a tap.</p>
    <p><b>Escape.</b> Guard and turn out of a clinch. If pinned, brace toward the raised shoulder and use ${k.evade} once to bridge.</p>
    <p class="fine">${mouse ? 'Middle-drag to look around. Use the arrow keys and Enter in menus.' : device === 'pad' ? 'Right stick to look. D-pad to navigate. A confirms and B goes back.' : 'Drag outside the controls to look. Play in landscape.'} Drop your guard between attacks to recover.</p>
    ${link('back', 'Back')}`,
    'guide'
  );
}

export function credits() {
  return panel(
    'By Krish Mehta',
    'The Challenges',
    `<p>An unofficial fan game inspired by <em>Fourth Wing</em> by Rebecca Yarros. No affiliation with or endorsement by the author or publisher.</p>
    <p>The riders, portraits, insignia and mountain build on <em>The Gauntlet</em>. Alpine terrain adapted from swissALTI3D, ©swisstopo.</p>
    <p>Made with Three.js and meshoptimizer. Materials from Poly Haven. Cinzel by Natanael Gama. Crimson Pro by Jacques Le Bailly. Original score, foley and voices generated with OpenAI Sound.</p>
    <p class="fine">Original dialogue and fight choreography. The formal opponents are original cadets. The story compresses several weeks of training.</p>
    <a class="credit" href="${import.meta.env.BASE_URL}credits.txt" target="_blank" rel="noopener">Full credits and licences ↗</a>
    ${link('back', 'Main menu')}`,
    'credits'
  );
}
