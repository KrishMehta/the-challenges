import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Detail } from '../src/world/detail';

function frames(detail: Detail, n: number, dt: number) {
  let changes = 0;
  for (let i = 0; i < n; i++) if (detail.observe(dt)) changes++;
  return changes;
}

test('Auto restores the appropriate ceiling after a manual quality change', () => {
  for (const touch of [true, false]) {
    const detail = new Detail(touch);
    const original = detail.size(1480, 720, 2);
    detail.select('low');
    assert.ok(detail.size(1480, 720, 2)[0] < original[0]);
    assert.equal(frames(detail, 1234, 1 / 60), 0);
    detail.select('auto');
    assert.deepEqual(detail.size(1480, 720, 2), original);
    assert.equal(detail.level, touch ? 1 : 2);
    detail.select('high');
    assert.equal(frames(detail, 200, 1 / 13), 0);
  }
});

test('short spikes and a stable 30 fps keep the mobile lens engaged', () => {
  const detail = new Detail(true);
  frames(detail, 5, 1 / 16);
  assert.equal(frames(detail, 220, 1 / 30), 0);
  assert.equal(detail.level, 1);
  assert.equal(detail.fit, 1);
  assert.equal(frames(detail, 49, 1 / 21), 1);
  assert.equal(detail.level, 1);
  assert.ok(detail.fit < 1);
  detail.restart();
  assert.equal(frames(detail, 45, 1 / 20), 1);
  assert.equal(detail.level, 0);
  frames(detail, 650, 1 / 60);
  assert.equal(detail.level, 0);
  frames(detail, 150, 1 / 60);
  assert.equal(detail.level, 1);
  frames(detail, 39, 1 / 15);
  assert.equal(detail.level, 0);
  frames(detail, 720, 1 / 60);
  assert.equal(detail.level, 0);
});

test('the slowest path still has a bounded canvas and can regain resolution', () => {
  const detail = new Detail(false);
  frames(detail, 620, 1 / 11);
  assert.equal(detail.level, 0);
  assert.equal(detail.fit, 0.711);
  const [w, h] = detail.size(3840, 2160, 2);
  assert.ok(w * h > 450000 && w * h < 480000);
  assert.equal(frames(detail, 111, 1 / 10), 0);
  frames(detail, 800, 1 / 60);
  assert.ok(detail.fit > 0.71);
  detail.select('medium');
  assert.equal(detail.fit, 1);
});
