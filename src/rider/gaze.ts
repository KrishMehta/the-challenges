import type { Fighter } from '../game/fighters';
import { clamp, ease, wave } from '../game/frame';

// The eye caps in the supplied heads move 1.28 mm to the left and
// 1.16 mm up at full weight. Work in head space even during a fall.
export function gaze(f: Fighter, partner?: Fighter) {
  const t = f.time + 0.81 * f.id;
  const glance = 0.093 * Math.tanh(5 * Math.sin(t * 1.74)),
    look = 0.066 * Math.sin(t * 0.79);
  if (!partner || f.mode === 'view') return { glance, look };
  const spar = f.mode === 'spar';
  // Look between the eyes and lead shoulder. A hand entering the guard
  // draws a short glance, timed from the visible motion of its wrist.
  const sample = wave(0.96, 1.097, 1.29, 1.41, (t * 1.317) % 4.8);
  const target = partner.points.head.clone().lerp(partner.points.sternum, spar ? 0.16 + 0.26 * sample : 0.028);
  if (spar) {
    const hand = partner.points.hands[partner.drawn >= 0 ? 1 : 0].fist;
    const reach = hand.distanceTo(partner.points.sternum) / partner.scale;
    target.lerp(hand, 0.244 * ease(0.47, 0.71, reach));
  }
  target.sub(f.points.head).applyQuaternion(f.form.head.clone().invert()).normalize();
  // A grip can put the other face over a shoulder, behind the gaze cone.
  // Ease back to centre before the eyes could roll into the lids.
  const forward = ease(0.02, 0.52, -target.z);
  return {
    glance: clamp(glance - 1.54 * Math.tanh(target.x * 4.27) * forward, -1.55, 1.55),
    look: clamp(look + 1.24 * Math.tanh(target.y * 5.09) * forward, -1.0, 1.22)
  };
}
