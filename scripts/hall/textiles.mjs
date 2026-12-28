import { chromium } from 'playwright';
import { blade, wing } from '../../src/emblem.ts';
import { save } from './assets.mjs';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  const images = await page.evaluate(
    ({ wing, blade }) => {
      let seed = 12341;
      const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      const lut = Float32Array.from({ length: 65536 }, () => rnd() - 0.5);
      const { sin, cos, abs, max, min, floor, hypot, exp, atan2, PI } = Math;
      function noise(x, y) {
        const ix = floor(x),
          iy = floor(y),
          x1 = (ix + 1) & 255,
          y1 = ((iy + 1) & 255) << 8,
          x0 = ix & 255,
          y0 = (iy & 255) << 8;
        let u = x - ix,
          v = y - iy;
        u *= u * (3 - 2 * u);
        v *= v * (3 - 2 * v);
        return ((1 - u) * lut[x0 + y0] + u * lut[x1 + y0]) * (1 - v) + ((1 - u) * lut[x0 + y1] + u * lut[x1 + y1]) * v;
      }
      const mix = (a, b, t) => a * (1 - t) + b * t;
      const sat = x => min(1, max(0, x));
      const smooth = (a, b, x) => {
        let u = sat((x - a) / (b - a));
        return u * u * (3 - 2 * u);
      };
      const sq = x => x * x;
      const size = 2048,
        h = size / 2;
      function sheet(w, h) {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false });
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, h);
        return ctx;
      }
      const webp = (ctx, q) => ctx.canvas.toDataURL('image/webp', q).split(',')[1];
      function eyrie(c, x, y, width) {
        c.save();
        c.translate(x - width * 0.5, y - (width * 59) / 220);
        c.scale(width / 220, width / 220);
        c.fill(new Path2D(wing), 'evenodd');
        c.fill(new Path2D(blade), 'evenodd');
        c.translate(220, 0);
        c.scale(-1, 1);
        c.fill(new Path2D(wing), 'evenodd');
        c.restore();
      }
      function mark(c, x, y, w) {
        c.beginPath();
        c.moveTo(x + w, y);
        c.lineTo(x, y + 0.69 * w);
        c.lineTo(x - w, y);
        c.lineTo(x, y - 0.69 * w);
        c.closePath();
        c.fill();
      }

      // The blades and the repeating cut work on the roundel are all part
      // of one worn stamp. No straight seams run through the wing mark.
      const c = sheet(size, size);
      c.translate(h, h);
      c.fillStyle = c.strokeStyle = '#fff';
      c.lineJoin = 'round';
      for (const [r, width, dash] of [
        [837, 8],
        [853, 2.4],
        [812, 1.65],
        [818, 2, [2, 7]],
        [340, 2.8],
        [334, 1.1],
        [295, 1.1],
        [289, 2.7]
      ]) {
        c.setLineDash(dash ?? []);
        c.lineWidth = width;
        c.beginPath();
        c.arc(0, 0, r, 0, PI * 2);
        c.stroke();
      }
      c.setLineDash([]);
      const pieces = 32;
      c.save();
      for (let j = 0; j < pieces; j++) {
        c.rotate((2 * PI) / pieces);
        c.fillStyle = '#fff';
        c.lineWidth = 2.4;
        const cardinal = j % 8 === 7;
        c.beginPath();
        c.moveTo(-27, 327);
        c.lineTo(-14, 317);
        c.lineTo(0, 301);
        c.lineTo(14, 317);
        c.lineTo(27, 327);
        c.stroke();
        mark(c, 0, 319, j % 2 ? 9 : 6);
        mark(c, -31, 307, 3.3);
        if (cardinal) {
          c.fillStyle = '#000';
          c.fillRect(-15, 284, 30, 59);
          c.fillStyle = '#fff';
          for (const w of [9, 2]) {
            c.beginPath();
            c.moveTo(-w, 319);
            c.lineTo(0, 347);
            c.lineTo(w, 319);
            c.lineTo(0, 272);
            c.closePath();
            if (w === 9) c.stroke();
            else c.fill();
          }
        }
      }
      c.restore();
      for (let j = 0; j < 4; j++) {
        for (let s = 0; s < 4; s++) {
          const r = ((s + 1) * PI) / 8;
          c.save();
          c.rotate(r);
          c.fillStyle = '#000';
          c.fillRect(-18, 820, 36, 37);
          c.fillStyle = '#fff';
          mark(c, 0, 837, s === 3 ? 30 : 11);
          c.fillStyle = '#000';
          mark(c, 0, 837, s === 3 ? 18 : 5);
          c.fillStyle = '#fff';
          if (s === 3) {
            mark(c, 0, 837, 7);
            for (let i of [-1, 1]) mark(c, i * 37, 837, 4);
          }
          c.restore();
        }
        c.lineWidth = 2.4;
        for (let t = 0; t < 2; t++) {
          let k = 966 - 8 * t;
          c.beginPath();
          c.moveTo(-k + 100, -k);
          c.lineTo(k - 100, -k);
          c.lineTo(k, -k + 100);
          c.stroke();
        }
        c.save();
        c.translate(865, 865);
        c.rotate(PI / 4);
        c.lineWidth = 2.5;
        c.beginPath();
        c.moveTo(-170, 0);
        c.lineTo(0, -93);
        c.lineTo(170, 0);
        c.lineTo(0, 93);
        c.closePath();
        c.stroke();
        mark(c, 0, 0, 100);
        c.fillStyle = '#000';
        mark(c, 0, 0, 91);
        c.fillStyle = '#fff';
        mark(c, 0, 0, 52);
        c.fillStyle = '#000';
        mark(c, 0, 0, 42);
        c.fillStyle = '#fff';
        mark(c, 0, 0, 18);
        for (let i = -3; i <= 3; i++) {
          for (const s of [-1, 1]) mark(c, i * 22, s * (82 - 11.7 * abs(i)), 4);
        }
        c.restore();
        c.rotate(PI * 0.5);
      }
      eyrie(c, 0, 2, 503);
      const stamp = c.getImageData(0, 0, size, size).data;

      // Lay scuffs separately so the same hollow scratches reach the normal map.
      const dirt = sheet(size, size);
      dirt.fillStyle = '#808080';
      dirt.fillRect(0, 0, size, size);
      for (let i = 0; i < 2400; i++) {
        let r = Math.sqrt(rnd()) * 947,
          a = rnd() * 2 * PI,
          d = rnd() * 2 * PI;
        const x = h + r * cos(a),
          y = h + r * sin(a);
        dirt.save();
        dirt.translate(x, y);
        dirt.rotate(d);
        let opacity = 0.025 + rnd() * 0.19;
        const bright = rnd() < 0.68;
        dirt.strokeStyle = bright ? '#eee' : '#101010';
        const length = 4 + rnd() ** 2 * 100,
          curve = (rnd() - 0.5) * 20;
        if (length > 50 && rnd() < 0.4) {
          dirt.globalAlpha = opacity * 0.66;
          dirt.lineWidth = 7 + rnd() * 9;
          dirt.beginPath();
          dirt.moveTo(-length * 0.5, 0);
          dirt.quadraticCurveTo(0, curve, length * 0.4, 6);
          dirt.stroke();
        }
        for (let k = 0; k < 2 + rnd() * 10; k++) {
          const dy = (rnd() - 0.5) * (4 + length * 0.13),
            dx = (rnd() - 0.5) * length * 0.27;
          dirt.lineWidth = 0.5 + rnd() * 1.45;
          dirt.globalAlpha = opacity * (0.5 + rnd() * 0.8);
          dirt.beginPath();
          dirt.moveTo(-length * 0.5 + dx, dy);
          dirt.quadraticCurveTo(0, curve + dy, length * (0.5 - rnd() * 0.24) + dx, 6 + dy);
          dirt.stroke();
        }
        dirt.restore();
      }
      // Abrasion follows the arcs of turning heels. Break up the perimeter
      // of each mark into little streaks, with a less polished patch inside.
      for (let i = 0; i < 226; i++) {
        const r = (0.12 + 0.86 * Math.sqrt(rnd())) * 836,
          a = rnd() * 2 * PI;
        dirt.save();
        dirt.translate(h + r * cos(a), h + r * sin(a));
        dirt.rotate(a + rnd() * PI);
        dirt.scale(0.91 + rnd(), 0.24 + 0.79 * rnd());
        dirt.strokeStyle = rnd() > 0.4 ? '#f1dbc3' : '#181411';
        const width = 15 + 31 * rnd(),
          length = 0.25 + 1.6 * rnd();
        for (let k = 0; k < 17; k++) {
          const angle = length * rnd();
          dirt.globalAlpha = 0.05 + 0.19 * rnd();
          dirt.lineWidth = 0.65 + 1.9 * rnd();
          dirt.beginPath();
          dirt.arc(0, 0, width - 3 + 6 * rnd(), angle - rnd() * 0.5, angle + rnd() * 0.57);
          dirt.stroke();
        }
        dirt.restore();
      }
      const wear = dirt.getImageData(0, 0, size, size).data;

      // Sixteen panels stitched around a separate dark, stamped centre.
      const image = sheet(size, size),
        colour = image.createImageData(size, size),
        height = new Float32Array(size * size);
      const bump = sheet(size, size),
        normal = bump.createImageData(size, size);
      const shade = Float32Array.from({ length: 16 }, () => rnd() * 0.15 + 0.925);
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const i = y * size + x,
            t = 4 * i;
          const r = hypot(x - h, y - h);
          const warp = noise(y * 0.036, x * 0.036);
          const disk = r - 359 + 1.43 * warp;
          const panel = disk < 0 ? 0.84 : shade[(x >> 9) + (y >> 9) * 4];
          const a = noise(x * 0.023, y * 0.017),
            b = noise(y * 0.0065, x * 0.0057),
            d = noise(x * 0.098 + warp * 0.75, y * 0.127 + warp * 0.69);
          const grain = noise(x * 0.36, y * 0.4),
            leather = rnd() - 0.5;
          const crack = abs(noise(x * 0.066 + 4 * a + grain * 0.32, y * 0.07 + 3 * warp)) + abs(leather) * 0.046;
          const pore = exp(-crack * 29);
          const wrinkle = exp(-abs(noise(x * 0.012 + d * 0.07, y * 0.011 + d * 0.05)) * 24);
          const worn = smooth(930, 390, r * 0.94 + 96 * b);
          const edge = min(x, y, size - 1 - x, size - 1 - y);
          const ex = min(x % 512, 512 - (x % 512)) + warp * 1.3,
            ey = min(y % 512, 512 - (y % 512)) + a * 1.3;
          const join = min(ex, ey, abs(edge - 44), abs(edge - 14), edge);
          const seam = disk < join ? abs(disk) : join;
          const along = disk < join ? (atan2(y - h, x - h) + PI) * 358 : ex < ey ? y : x;
          const step = (along + warp + 9) % 8;
          const stitch = seam - 7 + 0.21 * (step - 4);
          const basting = exp(-sq(stitch * 0.94)) * smooth(3.5, 1.9, abs(step - 4));
          const hole = exp(-sq(stitch * 0.56) - sq((step - 0.6) * 0.41));
          const stretch = noise(along * 0.036 + a * 0.4, seam * 0.008 + d * 0.035);
          const crease = smooth(134, 21, seam) * exp(-abs(stretch * 18)) * smooth(5, 19, seam);
          const dark = exp(-sq(seam * 0.39)),
            scuff = (wear[t] - 128) / 54;
          const agitation = 0.14 * a + 0.1 * warp + 0.14 * d + 0.13 * grain + 0.084 * leather + 0.11 * b;
          const bare = 0.3 * pore + 0.26 * wrinkle + 0.15 * crease;
          const foil = (stamp[t] / 255) * sat(0.79 + 0.12 * (1 - worn) + agitation * 0.9 - bare - 0.52 * abs(scuff));
          const color = panel * (0.95 + 0.11 * worn + agitation - 0.37 * bare + 0.37 * scuff);
          const rib = exp(-sq((seam - 12) * 0.17));
          const guarded = (r > 837 ? 0.79 : 1) * (edge < 44 ? 0.68 : 1) * (r > 295 && r < 334 ? 0.86 : 1);
          const light = 1 - 0.65 * dark - 0.24 * exp(-seam * 0.12) + 0.1 * rib + 0.55 * basting - 0.43 * hole;
          const sub = color * guarded;
          const albedo = colour.data;
          albedo[t] = light * mix(104 * sub + 11 * worn, 210, foil);
          albedo[t + 1] = light * mix(76 * sub + 10 * worn + 2, 166, foil);
          albedo[t + 2] = light * mix(57 * sub + 11 * worn + 5, 96, foil);
          albedo[t + 3] = 255;
          height[i] =
            0.71 * b +
            0.39 * a +
            0.24 * warp +
            0.24 * d +
            0.079 * grain +
            0.046 * leather -
            0.17 * pore -
            0.13 * wrinkle -
            0.49 * crease -
            0.48 * foil +
            0.24 * scuff -
            1.63 * dark -
            1.23 * exp(-seam * 0.12) +
            0.38 * basting -
            0.3 * hole +
            0.3 * rib +
            0.4 * d * exp(-seam * 0.082);
        }

      // Differentiate the stamped height field for the leather normal map.
      image.putImageData(colour, 0, 0);
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const i = y * size + x;
          const dx = (height[i - (x ? 1 : 0)] - height[i + (x + 1 < size ? 1 : 0)]) * 0.75;
          const dy = (height[i + (y + 1 < size ? size : 0)] - height[i - (y ? size : 0)]) * 0.75;
          const l = 127 / hypot(dx, dy, 1);
          normal.data[4 * i] = 128 + l * dx;
          normal.data[4 * i + 1] = 128 + l * dy;
          normal.data[4 * i + 2] = 128 + l;
          normal.data[4 * i + 3] = 255;
        }
      bump.putImageData(normal, 0, 0);

      // Use the same insignia on the moving standards.
      const banner = sheet(512, 1024);
      banner.fillStyle = '#19202b';
      banner.fillRect(0, 0, 512, 1024);
      // Brocade in the shadow of the gold thread. Leave the wing mark a
      // clean field so the same silhouette reads from across the room.
      banner.fillStyle = '#242a35';
      for (let j = 0; j < 11; j++) {
        for (let k = 0; k < 5; k++) {
          mark(banner, (k + 0.5) * 102.4, j * 102.4, 49);
        }
      }
      banner.strokeStyle = '#caa76c';
      banner.lineWidth = 8;
      banner.strokeRect(21, 12, 470, 1007);
      banner.lineWidth = 2.4;
      banner.strokeRect(31, 21, 450, 990);
      banner.lineWidth = 2;
      for (const side of [-1, 1]) {
        banner.save();
        banner.translate(256, 0);
        banner.scale(side, 1);
        banner.beginPath();
        banner.moveTo(178, 30);
        banner.lineTo(178, 171);
        banner.lineTo(0, 319);
        banner.moveTo(190, 30);
        banner.lineTo(190, 178);
        banner.lineTo(0, 335);
        banner.stroke();
        banner.fillStyle = '#bf905a';
        for (let i = 0; i < 5; i++) {
          const x = 56 + i * 25;
          const y = 260 - i * 22;
          banner.beginPath();
          banner.moveTo(x - 7, y - 48);
          banner.lineTo(x, 53);
          banner.lineTo(x + 7, y - 48);
          banner.lineTo(x, y);
          banner.closePath();
          banner.fill();
        }
        banner.restore();
      }
      banner.fillStyle = '#e0bc7d';
      eyrie(banner, 256, 506, 398);
      banner.fillStyle = '#caa76c';
      for (let x of [55, 457]) for (let n of [103, 195, 287, 379, 471, 563, 655, 747, 839]) mark(banner, x, n, 5);
      banner.beginPath();
      banner.moveTo(78, 620);
      banner.lineTo(256, 843);
      banner.lineTo(434, 620);
      banner.lineWidth = 7;
      banner.stroke();
      banner.beginPath();
      banner.moveTo(77, 642);
      banner.lineTo(256, 866);
      banner.lineTo(435, 642);
      banner.lineWidth = 2;
      banner.stroke();
      banner.beginPath();
      banner.moveTo(256, 787);
      banner.lineTo(245, 703);
      banner.lineTo(256, 655);
      banner.lineTo(267, 703);
      banner.closePath();
      banner.fill();
      mark(banner, 256, 208, 37);
      mark(banner, 256, 929, 11);
      const fabric = banner.getImageData(0, 0, 512, 1024);
      for (let j = 0; j < fabric.data.length; j += 4) {
        const x = (j / 4) % 512,
          y = floor(j / 2048);
        const thread = (x + y) % 4 < 2 ? 1.015 : 0.935;
        const v = (0.85 + 0.27 * rnd() + 0.09 * noise(x * 0.03, y * 0.12)) * thread;
        for (let c = 0; c < 3; c++) fabric.data[j + c] *= v;
      }
      banner.putImageData(fabric, 0, 0);
      return { leather: webp(image, 0.835), 'leather-n': webp(bump, 0.75), standard: webp(banner, 0.746) };
    },
    { wing, blade }
  );
  for (const [name, data] of Object.entries(images)) save(name + '.webp', Buffer.from(data, 'base64'));
} finally {
  await browser.close();
}
