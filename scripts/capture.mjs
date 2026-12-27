import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

// Browser video can include extra lead-in and tail frames. Locate several
// screenshots in the moving picture so a reload does not offset the calls.
function align(source, dir, frames, estimate) {
  const size = 96 * 60;
  const raw = file =>
    execFileSync(
      'ffmpeg',
      ['-v', 'error', '-i', file, '-vf', 'scale=96:60:flags=area,format=gray', '-f', 'rawvideo', '-'],
      { maxBuffer: 120000000 }
    );
  const film = raw(source);
  const candidates = [];
  for (const { time, name } of frames) {
    if (
      ![
        'arrival',
        'call',
        'sneak',
        'scout-1',
        'challenge-1',
        'volunteer',
        'quiet',
        'stripped',
        'held',
        'ridge',
        'course'
      ].includes(name)
    )
      continue;
    const shot = raw(dir + '/' + name + '.jpg');
    const center = Math.round((time - estimate) / 40);
    let best = Infinity,
      match = center;
    for (let i = Math.max(0, center - 50); i < Math.min(film.length / size, center + 50); i++) {
      let error = 0;
      for (let j = 0; j < size; j++) error += Math.abs(shot[j] - film[i * size + j]);
      if (error < best) {
        match = i;
        best = error;
      }
    }
    if (best / size < 7) candidates.push(time - match * 40);
  }
  candidates.sort((a, b) => a - b);
  return candidates[Math.floor(candidates.length / 2)] ?? estimate;
}

// Playwright records video without sound. Mirror only the game's final
// mix in the test browser, never a microphone or other applications.
export async function captureMix(page, dir) {
  const segments = [];
  const frames = [];
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (destination, ...rest) {
      const result = connect.call(this, destination, ...rest);
      if (destination !== this.context.destination || window.finishMix) return result;
      const sink = this.context.createMediaStreamDestination();
      connect.call(this, sink);
      const recorder = new MediaRecorder(sink.stream, {
        mimeType: 'audio/webm;codecs=opus',
        audioBitsPerSecond: 160000
      });
      const chunks = [];
      recorder.ondataavailable = event => chunks.push(event.data);
      const start = Date.now();
      recorder.start();
      window.finishMix = () =>
        new Promise(resolve => {
          recorder.onstop = () => {
            const reader = new FileReader();
            reader.onload = () => resolve({ start, bytes: reader.result.split(',')[1] });
            reader.readAsDataURL(new Blob(chunks));
          };
          recorder.stop();
        });
      return result;
    };
  });
  return {
    mark(name) {
      frames.push({ name, time: Date.now() });
    },
    async flush() {
      const mix = await page.evaluate(() => window.finishMix?.());
      if (!mix) return;
      const path = dir + '/mix-' + segments.length + '.webm';
      writeFileSync(path, Buffer.from(mix.bytes, 'base64'));
      segments.push({ path, time: mix.start });
    },
    async render(end) {
      const source = await page.video().path();
      const seconds = Number(
        execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', source])
      );
      if (!segments.length || !(seconds > 0)) throw new Error('No game mix or video');
      const start = align(source, dir, frames, end - Math.round(seconds * 1000));
      for (const part of [...segments, ...frames]) part.time = Math.max(0, part.time - start);
      writeFileSync(dir + '/timing.json', JSON.stringify({ seconds, segments, frames }, null, 2) + '\n');
      const delays = segments.map((part, i) => `[${i + 1}:a]adelay=${part.time}:all=1[a${i}]`);
      const labels = segments.map((_, i) => `[a${i}]`).join('');
      const filter = [...delays, `${labels}amix=inputs=${segments.length}:normalize=0,apad[mix]`].join(';');
      execFileSync('ffmpeg', [
        '-v',
        'error',
        '-y',
        '-i',
        source,
        ...segments.flatMap(part => ['-i', part.path]),
        '-filter_complex',
        filter,
        '-map',
        '0:v',
        '-map',
        '[mix]',
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        '18',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-shortest',
        '-movflags',
        '+faststart',
        dir + '/campaign.mp4'
      ]);
    }
  };
}
