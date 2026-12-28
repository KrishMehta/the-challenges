import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

import { tiles } from '../../src/world/hall/atlas.ts';
import { out, save } from './assets.mjs';

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const sources = Object.entries(tiles).map(([name, rect]) => ({
    rect,
    url: 'data:image/webp;base64,' + readFileSync(join(out, name + '.webp')).toString('base64')
  }));
  const page = await browser.newPage();
  const encoded = await page.evaluate(async images => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const pen = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
    pen.imageSmoothingQuality = 'high';
    for (const { url, rect } of images) {
      const map = new Image();
      map.src = url;
      await map.decode();
      pen.drawImage(map, ...rect);
    }
    return canvas.toDataURL('image/webp', 0.8).split(',')[1];
  }, sources);
  save('hall.webp', Buffer.from(encoded, 'base64'));
} finally {
  await browser.close();
}
