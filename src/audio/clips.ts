// Gaps keep the release of one sound out of the next. Times in milliseconds.
export const clips = {
  name: [80, 3131],
  volunteer: [3281, 1158],
  hands: [4509, 936],
  clear: [5515, 1014],
  footwork: [6599, 1609],
  again: [8278, 789],
  change: [9137, 1324],
  step1: [10531, 346],
  step2: [10947, 367],
  step3: [11384, 417],
  step4: [11871, 424],
  scrape1: [12365, 579],
  scrape2: [13014, 726],
  breath1: [13810, 550],
  breath2: [14430, 459],
  breath3: [14959, 582],
  breath4: [15611, 711],
  breath5: [16392, 580],
  grunt: [17042, 487],
  swing1: [17599, 244],
  swing2: [17913, 326],
  punch1: [18309, 349],
  punch2: [18728, 374],
  punch3: [19172, 329],
  punch4: [19571, 477],
  block1: [20118, 444],
  block2: [20632, 374],
  clinch: [21076, 667],
  strain: [21813, 872],
  fall: [22755, 932],
  escape: [23757, 660],
  tap: [24487, 487],
  cheer: [25044, 2761],
  draw: [27875, 928],
  throw: [28873, 396],
  parry: [29339, 737],
  disarm: [30146, 1013],
  catch: [31229, 712],
  bell: [32011, 2486],
  paper: [34567, 591],
  select: [35228, 554]
} as const;

type Clip = keyof typeof clips;
type Take = [variants: Clip[], level: number, speed: number, variation: number, gap: number];

// Each group has its own retrigger floor. A boot can land immediately before a punch.
export const takes = {
  name: [['name'], 1, 1, 0, 1.8],
  volunteer: [['volunteer'], 1, 1, 0, 1],
  again: [['again'], 0.75, 1, 0, 1],
  hands: [['hands'], 0.75, 1, 0, 1],
  footwork: [['footwork'], 0.75, 1, 0, 1.5],
  clear: [['clear'], 0.75, 1, 0, 1],
  change: [['change'], 0.75, 1, 0, 1],
  step: [['step1', 'step2', 'step3', 'step4'], 0.34, 0.99, 0.08, 0.056],
  scrape: [['scrape1', 'scrape2'], 0.46, 1.05, 0.08, 0.1],
  breath: [['breath1', 'breath2', 'breath3', 'breath4', 'breath5'], 0.36, 1.04, 0.09, 0.16],
  grunt: [['grunt'], 0.42, 0.98, 0.12, 0.4],
  swing: [['swing1', 'swing2'], 0.28, 1.17, 0.1, 0.064],
  whoosh: [['swing2', 'swing1'], 0.37, 0.84, 0.07, 0.1],
  punch: [['punch1', 'punch2', 'punch3', 'punch4'], 0.88, 1, 0.08, 0.038],
  block: [['block1', 'block2'], 0.69, 0.99, 0.07, 0.05],
  clinch: [['clinch'], 0.6, 0.98, 0.12, 0.15],
  strain: [['strain'], 0.32, 1, 0.08, 0.31],
  fall: [['fall'], 1.08, 1, 0.07, 0.18],
  escape: [['escape'], 0.6, 1, 0.09, 0.16],
  tap: [['tap'], 0.8, 1, 0.02, 0.5],
  cheer: [['cheer'], 0.22, 0.97, 0.05, 2.8],
  draw: [['draw'], 0.54, 0.95, 0.068, 0.09],
  throw: [['throw'], 0.4, 1, 0.08, 0.07],
  parry: [['parry'], 0.65, 1, 0.065, 0.06],
  disarm: [['disarm'], 0.76, 1, 0.079, 0.1],
  catch: [['catch'], 0.72, 0.95, 0.05, 0.1],
  bell: [['bell'], 0.25, 1, 0, 1],
  paper: [['paper'], 0.24, 1, 0.1, 0.14],
  select: [['select'], 0.235, 0.99, 0.028, 0.05]
} satisfies Record<string, Take>;

export type Cue = keyof typeof takes;

export function decoderLead(b: AudioBuffer) {
  // Some decoders retain MP3 priming. Anchor the whole bank to the first vowel.
  const rate = b.sampleRate;
  const start = b.getChannelData(0).subarray(0, Math.ceil(0.4 * rate));
  const first = start.findIndex(x => Math.abs(x) > 0.1);
  return Math.max(0, Math.min(0.08, first / rate - 0.26166));
}
