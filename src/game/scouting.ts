import type { Duel } from './duel';
import { duelist, heavy, wrestler } from './fighters';

// A notebook observation is a reminder. It never slows time or resolves a contact.
export class Observation {
  private planted = false;
  private reach = false;
  private cut = false;
  private bait = false;
  applied = '';

  update(d: Duel) {
    if (this.applied) return;
    const r = d.rival;
    if (r.move === 'feint' || r.move === 'jab') this.bait = true;
    if (r.move === 'cross' && r.drawn >= 0 && this.bait) this.cut = true;
    if (r.move === 'reach' && this.bait) this.reach = true;
    for (const { by, kind, value } of d.events) {
      if (by === r && kind === 'step' && r.move === 'rush' && value > 0.8) this.planted = true;
      if (by !== d.you) continue;
      if (r.id === heavy && this.planted && kind === 'slip' && r.move === 'rush')
        this.applied = 'Just like last night. His boot planted and you stepped clear of the charge.';
      if (r.id === duelist && this.cut && kind === 'parry' && r.move === 'cross')
        this.applied = 'You ignored the twitch and caught the blade hand as it came forward.';
      if (r.id === wrestler && this.reach) {
        if (kind === 'parry' && r.move === 'reach')
          this.applied = 'You let him spend the jab and turned away his reaching hands.';
        if (kind === 'escape') this.applied = 'You remembered the grab after his jab and turned out of it.';
      }
    }
    if (!d.grip && r.move === 'ready') {
      this.planted = this.reach = this.cut = false;
    }
  }

  reminder(d: Duel) {
    const r = d.rival;
    if (this.applied || d.grip || d.time > 8 || r.hit) return '';
    if (r.id === heavy) {
      if (r.move === 'rush') return this.planted ? 'His boot plants' : 'The shoulder dips';
      if (d.time < 2) return d.simple ? 'Watch his shoulder' : 'Wait for the lead boot';
    }
    if (r.id === duelist) {
      if (this.cut) return 'The blade comes forward';
      if (d.time < 3.75) return this.bait ? 'Watch the blade hand' : 'Let the feint pass';
    }
    if (r.id === wrestler) {
      if (this.reach) return 'Both hands reach';
      if (d.time < 3.5) return this.bait ? 'Watch for the grab' : 'The jab is bait';
    }
    return '';
  }
}
