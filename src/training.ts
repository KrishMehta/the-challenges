import { demonstration } from './game/demonstration';
import { step } from './game/frame';
import { exercises, type Drill } from './menus';
import type { Setting } from './stage';
import { frame, type Studio } from './studio';

export function preview(studio: Studio, lesson: Drill, reduced: boolean): Setting {
  const view = frame();
  view.shot = 'demo';
  const create = () => {
    const run = demonstration(lesson, exercises[lesson].opponent, reduced);
    view.duel = run.duel;
    view.cast = [{ fighter: run.duel.you }, { fighter: run.duel.rival }];
    view.progress = reduced ? 0.5 : 0;
    return run;
  };
  let demo = create(),
    carry = 0;
  function idle(dt: number) {
    if (reduced) return;
    carry += dt * 0.73;
    while (carry >= step) {
      carry -= step;
      if (demo.next()) {
        demo = create();
        break;
      }
      view.progress = demo.progress();
      for (const event of demo.duel.events) studio.contact(demo.duel, event);
    }
  }
  return { frame: view, track: 'menu', idle };
}
