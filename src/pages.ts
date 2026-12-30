import { crest } from './emblem';
import {
  assessmentNote,
  available,
  causeText,
  chapters,
  dates,
  pairing,
  practicePlan,
  rivals,
  scheduled,
  type Campaign,
  type Task
} from './game/campaign';
import { cadets, first } from './game/fighters';
import { place } from './game/venue';
import { actions, button, exercises, heading, link, panel, report, simpleTips, type Drill } from './menus';
import { tableau } from './stage';

export const planned = (c: Campaign) => scheduled[c.week];
export function firstLesson(c: Campaign): Drill {
  const a = c.history[0];
  return a.cause === 'submission' || a.stats.slips > 0 ? 'guard' : 'rush';
}

export function recovery(c: Campaign, simple: boolean) {
  const assessment = c.history[0];
  const safe = assessment.win || (assessment.cause === 'yield' && !assessment.held);
  const hook = firstLesson(c) === 'guard';
  const goal = simple
    ? hook
      ? 'When I swing, keep your guard up. I’ll show you where that leaves my arm.'
      : 'Keep your guard up when I charge. As soon as I go past you, catch my arm.'
    : hook
      ? 'Catch the hook as the hand moves. A long guard gives her time to grab you.'
      : 'Give me one step to the side. Then catch my arm before I can turn around.';
  return panel(
    safe ? 'After assessment' : 'Back from the infirmary',
    'After hours',
    report(assessmentNote(c), 'Rhiannon') +
      `<p>${
        safe
          ? 'Dain thinks I should go back to the Scribes. I asked Rhiannon to meet me here instead.'
          : 'The healers have cleared me. Dain still wants me to take the stairs back to the Scribes.'
      }</p>` +
      report(goal, 'Rhiannon') +
      actions(button('rhiannon', 'Practise with Rhiannon', true) + button('sawyer', 'Go to Sawyer')) +
      link('home', 'Save and leave')
  );
}
export function friend(c: Campaign, simple: boolean) {
  const ri = c.at === 'rhiannon';
  const lesson = ri ? firstLesson(c) : 'escape';
  return panel(
    'After hours · ' + (ri ? 'Rhiannon' : 'Sawyer'),
    exercises[lesson].title,
    report(
      ri
        ? 'I’ll give you the same opening as many times as you need.'
        : simple
          ? 'Let me get a grip first. I’ll show you how to break it, even if I get you on your back.'
          : 'If someone gets both hands on you, you’ll want to pull straight back. I’m counting on it. Try turning instead.',
      ri ? 'Rhiannon' : 'Sawyer'
    ) +
      `<p>${simple ? simpleTips[lesson] : exercises[lesson].tip}</p>` +
      actions(button('partner', 'Take the mat', true) + button('pass', ri ? 'Go to Sawyer' : 'Rest for the night')) +
      link('home', 'Save and leave')
  );
}

export function book(c: Campaign) {
  const intro = c.week === 1;
  const text = [
    'The names look random when they’re called. Ask yourself how the instructors know which cadets to keep apart. You’ll find tomorrow’s pairings written down tonight.',
    'Everyone remembers a win. Write down what happened in the breath before it.',
    'Some hands are there for you to catch. Find out what the other one is doing.',
    'You can plan a good opening. You cannot plan who walks through the door.'
  ][c.week - 1];
  return panel(
    dates[c.week] + ' · Lights out',
    'Book of Brennan',
    `<div class="leaf">${report(text, 'A note in the margin')}<i>B.</i></div>` +
      `<p>${intro ? 'Brennan always did prefer a riddle. The instructors leave a ledger on the far side of the gym.' : 'A light moves past the instructors’ desk. I have time to cross the hall if I wait for it to turn.'}</p>
    <p class="fine">A name lets you scout your opponent. If you’re seen, the challenge still goes ahead.</p>` +
      actions(button('sneak', 'Look for the list', true) + button('skipped', 'Leave it unread')) +
      link('home', 'Save and leave'),
    'journal'
  );
}

function scoutNote(c: Campaign, simple: boolean) {
  const rival = rivals[c.week - 1];
  return simple ? rival.simpleNote : rival.note;
}

export function plan(c: Campaign, simple: boolean) {
  const n = c.night;
  const found = n.list === 'found';
  const title = found ? cadets[planned(c)].name : 'Pairing unknown';
  const count = 2 - n.spent.length;
  const tasks: Record<Task, string> = {
    scout: 'Scout ' + first(planned(c)),
    drill: found ? 'Drill · ' + exercises[practicePlan(c) as Drill].title : 'Practise guard',
    recover: 'Recover',
    risk: 'Risk poison'
  };
  const use = (['scout', 'drill', 'recover', 'risk'] as const).filter(k => available(c, k));
  const line = found
    ? `<b>${c.week === 4 ? 'Third Wing · ' : ''}${title}</b> opposite my name. I have until morning.`
    : n.list === 'missed'
      ? 'The watch closes the ledger before I can read it. I slip back to the stairs.'
      : 'I’ll learn the name when they call mine.';
  const notes: string[] = [];
  if (n.spent.includes('scout'))
    notes.push(n.studied ? scoutNote(c, simple) : 'The exchange went by too quickly to call.');
  if (n.spent.includes('drill'))
    notes.push(
      n.trained ? 'You practised the counter. Your timing window is wider.' : 'You left the drill before completing it.'
    );
  if (n.spent.includes('risk')) notes.push('You took the risk. The result will show at the bell.');
  if (n.spent.includes('recover')) notes.push('You’ll start rested.');
  const state = !count ? 'Dawn' : count === 2 ? 'Two choices left' : 'One choice left';
  return panel(
    dates[c.week] + ' · ' + state,
    title,
    `<p>${line}</p>${notes.map(note => `<p class="fine">${note}</p>`).join('')}
    ${c.strain > 0 && count ? '<p class="fine">You’re carrying fatigue. Recovery clears it.</p>' : ''}` +
      actions(
        use.map(k => button(k, tasks[k])).join('') +
          button('dawn', count && use.length ? 'End the night' : 'Go to the gym', !count || !use.length)
      ) +
      link('home', 'Save and leave')
  );
}

export function gamble(c: Campaign) {
  return panel(
    'Choice · One turn',
    'Risk poison',
    `<p>The fictional poison might slow ${first(planned(c))}, do nothing or leave the mat empty. The instructors can call a reserve. Each attempt draws attention.</p>` +
      report('People notice when opponents stop showing up. I’d have to live with what happens either way.', 'Violet') +
      actions(button('decline', 'Walk away', true) + button('accept', 'Take the risk'))
  );
}

export function notes(c: Campaign) {
  const who = cadets[planned(c)].name;
  const h = rivals[c.week - 1];
  const choices = [h.cue, h.wrong];
  if ((c.seed + c.week) % 2) choices.reverse();
  return panel(
    who + ' · Field notes',
    'What did you see?',
    `<p>${['What warned you the charge was coming?', 'Which movement came just before the cut?', 'What came after the jab?', 'What followed the first straight?'][c.week - 1]}</p>` +
      actions(
        choices.map(x => button(x === h.cue ? 'remember' : 'unclear', x)).join('') + button('rewatch', 'Watch again')
      ) +
      link('home', 'Save and leave')
  );
}
export function matchPage(c: Campaign, simple: boolean) {
  const id = pairing(c);
  const same = id === planned(c);
  const effect = c.night.effect;
  const text =
    effect === 'absent'
      ? first(planned(c)) + ' never makes it to the mat. A reserve steps in from Third Wing.'
      : effect === 'unchanged'
        ? first(id) + ' looks steady. The risk bought me nothing.'
        : effect === 'tired'
          ? first(id) + ' bends over to catch a breath. The bell hasn’t even sounded.'
          : [
              'His shoulders are twice the width of mine. If I let him set his feet, I’m going down.',
              'Her right hand hangs loose. It keeps wandering back to the hilt.',
              'He wraps his knuckles twice, then tests each finger on its own.'
            ][c.week - 1];
  const note = c.night.studied && same ? report(scoutNote(c, simple), 'Last night') : '';
  const talk =
    c.week === 1
      ? 'Challenges allow steel. A tap might save your life. Don’t wait for the instructor.'
      : !same
        ? 'That wasn’t the name we read. Forget the plan.'
        : c.week === 2
          ? 'I can keep Barlowe away from the mat. I can’t keep him out of the hall.'
          : 'You have three daggers. You can leave all three in their sheaths.';
  return panel(
    heading(c),
    cadets[id].name,
    `<p>${text}</p>` +
      report(talk, c.week === 2 ? 'Dain' : 'Rhiannon') +
      note +
      `<p class="fine">Three daggers · A submission ends the bout.</p>` +
      actions(button('enter', 'Take the mat', true)) +
      link('home', 'Save and leave')
  );
}

export function debrief(c: Campaign) {
  const result = c.history[4];
  const sick = c.history.filter(
    a => a.night.spent.includes('risk') && ['absent', 'tired'].includes(a.night.effect)
  ).length;
  const response =
    sick > 1
      ? 'I can count sick cadets, Sorrengail. You kept quiet about what you saw under the trees. I can do the same.'
      : sick === 1
        ? 'You watched for signs of illness before the bell. I noticed. You kept my secret under the trees. I’ll keep yours.'
        : c.attention
          ? 'You looked surprised when your opponent turned up ready to fight. I’ve seen that look before.'
          : result.stats.throws
            ? 'You watched my hand after the throw. You saw me watch yours. We’ll each keep what we know.'
            : result.night.list === 'found'
              ? 'You’d planned for Vale. When I stepped in you had to start watching me. Keep doing that.'
              : 'You had no warning. You watched where I put my weight and found a way through. Remember that.';
  const lesson =
    result.cause === 'escape'
      ? 'I can still feel his thumb at my wrist. The second I turned, his hold was gone.'
      : 'One step. I made him take one step. I hate how much I want to see that smile again.';
  return panel(
    'The last challenge',
    'After the bell',
    `<p>${lesson}</p>` +
      report(response, 'Xaden') +
      report(
        'Aetos, if you’re worried about her, teach her how to get up. You can’t follow her onto every mat.',
        'Xaden'
      ) +
      `<p class="fine">By dawn, Rhiannon and Sawyer are waiting at the doors. Our first look at the course.</p>` +
      actions(button('gate', 'Follow the squad', true)) +
      link('home', 'Save and leave')
  );
}

export function results(c: Campaign) {
  const total = c.history.slice(0, 4).filter(b => b.win).length;
  const rows = c.history
    .map(
      (a, i) => `<div class="${a.win ? 'win' : 'loss'}"><small>${i ? dates[i] : 'Day I'}</small>
    <span>${first(a.opponent)}</span><b>${i === 4 ? '' : a.win ? 'Won · ' : 'Lost · '}${causeText(a.cause)}</b></div>`
    )
    .join('');
  return panel(
    'Riders Quadrant · Results',
    'The Challenges',
    `<p class="fine crest">${crest()} ${total} of 4 bouts won · ${c.attention ? c.attention + ' poison ' + (c.attention === 1 ? 'risk' : 'risks') : 'Clean campaign'}</p>
    <div class="score">${rows}</div><p>${c.history[4].cause === 'escape' ? 'You broke Xaden’s hold.' : 'You caught Xaden off balance.'} Tomorrow, the Gauntlet.</p>` +
      actions(
        button('new', 'Replay campaign', true) +
          button('training', 'Training') +
          button('free', 'Free sparring') +
          button('revisit', 'See the course')
      ) +
      link('home', 'Main menu'),
    'results'
  );
}

export function conversation(c: Campaign) {
  if (c.at === 'book') {
    const reading = tableau('book', [], 'night');
    reading.frame.week = c.week;
    return reading;
  }
  const friend = c.at === 'sawyer' ? 3 : 1;
  const opponent =
    c.at === 'debrief'
      ? 8
      : c.at === 'morning'
        ? pairing(c)
        : c.at === 'plan' && c.night.list === 'found'
          ? planned(c)
          : friend;
  const before = c.at === 'morning';
  if (c.at === 'plan') {
    const named = c.night.list === 'found';
    const setting = tableau('portrait', [place(named ? opponent : 0, 0, 0, 0, 'view')], 'night');
    setting.frame.yaw = named ? Math.PI + 0.469 : 1.913;
    return setting;
  }
  const mode = before ? 'spar' : 'rest';
  const setting = tableau(
    'talk',
    [
      place(0, -0.059, 0.634, -0.078, mode, before ? 3 : 0),
      place(opponent, 0.052, -0.575, Math.PI - 0.102, mode, before ? 3 : 0)
    ],
    before || c.at === 'debrief' ? 'gym' : 'night'
  );
  if (c.at === 'ward') setting.frame.cast.push({ fighter: place(3, 0.681, -0.898, 2.675), extra: true });
  return setting;
}
