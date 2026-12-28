import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

import { serve } from './serve.mjs';

const args = process.argv.slice(2);
const name = args.find(s => !s.startsWith('--')) ?? 'local';
const fast = args.includes('--short');
const site = await serve();
const browser = await chromium.launch({ channel: 'chrome' });
const output = 'showcase/measure';
mkdirSync(output, { recursive: true });

function stats(samples) {
  const n = samples.length;
  const sorted = [...samples].sort((a, b) => a - b);
  const at = p => Number(sorted[Math.floor((n - 1) * p)]?.toFixed(2));
  return { n, p50: at(0.5), p95: at(0.95), max: at(1) };
}

// Bound each query by two rAF callbacks, then read it only once the GPU has
// completed the frame. These timings exclude the DOM and browser compositing.
async function profile(quality, width, height, touch = false) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.addInitScript(level => {
    localStorage.setItem('the-challenges.v1', JSON.stringify({ settings: { quality: level } }));
    const native = window.requestAnimationFrame.bind(window);
    const metrics = { seq: 0, samples: [], driver: '', frame: [], resets: 0 };
    window.graphics = metrics;
    let gl, timer;
    let active = false;
    let last = 0;
    const pending = [];
    function begin(t) {
      // Register the next begin before the game registers its next frame.
      native(begin);
      if (!metrics.seq) return;
      if (!gl) {
        gl = document.querySelector('#vista').getContext('webgl2');
        timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
        const info = gl.getExtension('WEBGL_debug_renderer_info');
        metrics.driver = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
        metrics.support = !!timer;
      }
      if (timer) {
        const invalid = gl.getParameter(timer.GPU_DISJOINT_EXT);
        if (invalid) {
          metrics.resets++;
          for (const sample of pending.splice(0)) gl.deleteQuery(sample.query);
        }
        while (pending.length && gl.getQueryParameter(pending[0].query, gl.QUERY_RESULT_AVAILABLE)) {
          const { query, seq } = pending.shift();
          if (metrics.seq === seq) metrics.samples.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
          gl.deleteQuery(query);
        }
      }
      if (last && active) metrics.frame.push(t - last);
      last = t;
      active = true;
      if (timer) {
        const query = gl.createQuery();
        const seq = metrics.seq;
        gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
        // Wait until after rendering by enqueuing the tail callback in the
        // preceding frame, behind the game's own scheduled callback.
        window.endSample = () => {
          gl.endQuery(timer.TIME_ELAPSED_EXT);
          pending.push({ query, seq });
        };
      }
    }
    native(begin);
    window.startTail = () =>
      native(function tail() {
        if (window.endSample) {
          window.endSample();
          delete window.endSample;
        }
        native(tail);
      });
    window.nextSample = () => {
      active = false;
      metrics.frame = [];
      metrics.samples = [];
      metrics.seq++;
    };
  }, quality);
  const run = {};
  try {
    await page.goto(site.url);
    await page.waitForFunction(() => performance.getEntriesByName('riders-ready').length);
    await page.evaluate(() => window.startTail());
    async function measure(label, count) {
      await page.waitForTimeout(300);
      await page.evaluate(() => window.nextSample());
      await page.waitForFunction(k => window.graphics.frame.length >= k, count);
      const m = await page.evaluate(() => window.graphics);
      run[label] = { gpu: stats(m.samples), frames: stats(m.frame), resets: m.resets };
      run.renderer = m.driver;
      run.timerAvailable = m.support;
      run.size = await page.locator('#vista').evaluate(el => [el.width, el.height]);
      console.log(quality, run.size.join('×'), label, JSON.stringify(run[label]));
    }
    await measure('title', fast ? 32 : 96);
    const click = name =>
      page
        .locator('[data-action="' + name + '"]:visible')
        .first()
        [touch ? 'tap' : 'click']();
    await click('free');
    await click('armed');
    await click('spar');
    await page.locator('#hud[data-kind="bout"]:visible').waitFor();
    if (touch) await page.locator('[data-pad="draw"]').tap();
    else await page.keyboard.press('q');
    await measure('duel', fast ? 56 : 150);
    assert.deepEqual(errors, []);
    return run;
  } finally {
    await page.close();
  }
}

try {
  const summary = {};
  if (!args.includes('--desktop')) {
    summary.low = await profile('low', 844, 390, true);
    summary.medium = await profile('medium', 1280, 720, true);
  }
  summary.high = await profile('high', 1440, 900);
  if (!fast) summary.large = await profile('high', 1920, 1080);
  writeFileSync(output + '/render-' + name + '.json', JSON.stringify(summary, null, 2) + '\n');
} finally {
  await browser.close();
  site.server.close();
}
