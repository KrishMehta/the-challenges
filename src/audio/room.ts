export function gain(ctx: AudioContext, output: AudioNode, volume = 1) {
  const channel = ctx.createGain();
  channel.gain.value = volume;
  channel.connect(output);
  return channel;
}

export function smooth(param: AudioParam, value: number, seconds: number, now: number) {
  param.cancelScheduledValues(now);
  param.setTargetAtTime(value, now, seconds);
}

// A few distinct stone reflections, then a diffuse high-frequency loss in the timber roof.
function impulse(ctx: AudioContext) {
  const rate = ctx.sampleRate;
  const ir = ctx.createBuffer(2, Math.ceil(1.18 * rate), rate);
  for (let ch = 0; ch < 2; ch++) {
    const samples = ir.getChannelData(ch);
    let tail = 0;
    for (let i = Math.floor(0.034 * rate); i < samples.length; i++) {
      const t = i / rate;
      tail = 0.79 * tail + (Math.random() - 0.5);
      samples[i] = 0.068 * tail * Math.exp(-6.8 * t);
    }
    for (const [time, strength] of [
      [0.017, 1],
      [0.032, -0.72],
      [0.048, 0.64],
      [0.071, 0.53]
    ]) {
      samples[Math.round(rate * (time + (ch === 0 ? 0 : 0.0028)))] += strength;
    }
  }
  return ir;
}

// Crosswind is present under the room tone. It opens out on the mountainside.
function crosswind(ctx: AudioContext, output: AudioNode) {
  const noise = ctx.createBuffer(2, ctx.sampleRate * 3, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const x = noise.getChannelData(ch);
    let air = 0;
    for (let i = 0; i < noise.length; i++) {
      air = 0.945 * air + 0.13 * (Math.random() - 0.5);
      x[i] = air;
    }
    x[x.length - 1] = x[0];
  }
  const breeze = ctx.createBufferSource();
  breeze.buffer = noise;
  breeze.loop = true;
  const low = ctx.createBiquadFilter();
  low.type = 'highpass';
  low.frequency.value = 130;
  const high = ctx.createBiquadFilter();
  high.frequency.value = 1140;
  high.Q.value = 0.46;
  const gust = ctx.createOscillator();
  gust.frequency.value = 0.119;
  const span = ctx.createGain();
  span.gain.value = 538;
  gust.connect(span).connect(high.frequency);
  breeze.connect(low).connect(high).connect(output);
  gust.start();
  breeze.start();
}

export function mixer(ctx: AudioContext) {
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -7;
  limit.knee.value = 7;
  limit.ratio.value = 7;
  limit.attack.value = 0.003;
  limit.release.value = 0.16;
  limit.connect(ctx.destination);
  const master = gain(ctx, limit, 0);
  const music = gain(ctx, master, 0);
  const effects = gain(ctx, master, 0);
  const close = gain(ctx, effects);
  const room = gain(ctx, effects);
  const score = gain(ctx, music, 0);
  const crowd = gain(ctx, effects, 0);
  const wind = gain(ctx, effects, 0);
  const distant = gain(ctx, effects, 0);

  const tone = ctx.createBiquadFilter();
  tone.frequency.value = 9400;
  tone.connect(score);
  const hall = ctx.createConvolver();
  hall.normalize = false;
  hall.buffer = impulse(ctx);
  hall.connect(room);
  const far = ctx.createBiquadFilter();
  far.frequency.value = 2300;
  far.connect(distant);
  const splash = gain(ctx, hall, 0.073);
  close.connect(splash);
  distant.connect(gain(ctx, hall, 0.26));
  crosswind(ctx, wind);
  return { master, music, effects, close, room, score, crowd, wind, far, distant, hall, tone };
}
