import * as T from 'three';

import { blade, wing } from '../emblem';
import { sequence } from './hall/masonry';

type Pen = CanvasRenderingContext2D;
const soot = '#322016',
  red = '#802e20';
const roman = ['I', 'II', 'III', 'IV'];
const chapters = [
  ['Distance', 'Stand where a longer reach', 'can just miss you.', 'Watch the leading boot.'],
  ['The hilt', 'Mark which hand is free.', 'A quick wrist can tell you', 'more than a drawn blade.'],
  ['Balance', 'A second blow carries', 'more weight. Follow it', 'through the turn.'],
  ['The turn', 'Every grip has two ends.', 'Leave yourself room', 'to move a shoulder.']
];

function line(p: Pen, x: number, y: number, u: number, v: number, width = 1.4) {
  p.lineWidth = width;
  p.beginPath();
  p.moveTo(x, y);
  p.lineTo(u, v);
  p.stroke();
}

function seal(p: Pen, x: number, y: number, size: number) {
  p.save();
  p.translate(x, y);
  p.scale(size / 220, size / 220);
  p.translate(-110, -59);
  const feather = new Path2D(wing);
  p.fill(feather, 'evenodd');
  p.fill(new Path2D(blade), 'evenodd');
  p.translate(220, 0);
  p.scale(-1, 1);
  p.fill(feather, 'evenodd');
  p.restore();
}

function ring(p: Pen, r: number, thick = 1.4) {
  p.beginPath();
  p.arc(0, 0, r, 0, 2 * Math.PI);
  p.lineWidth = thick;
  p.stroke();
}

// A pricked compass rose and four inked impressions. The lighter steps
// are the original stance. The oxide ink records the escape from the line.
function footwork(p: Pen, turn: boolean) {
  p.save();
  p.strokeStyle = soot;
  ring(p, 226, 3.5);
  ring(p, 217);
  ring(p, 184);
  p.setLineDash([12, 4, 1, 4]);
  ring(p, 121);
  ring(p, 68);
  line(p, -263, 0, 263, 0);
  line(p, 0, -263, 0, 263);
  p.setLineDash([]);
  for (let i = 0; i < 80; i++) {
    line(p, 0, 216, 0, i % 10 === 0 ? 182 : i % 5 === 0 ? 193 : 206, i % 5 === 0 ? 2 : 1);
    p.rotate(Math.PI / 40);
  }
  const sole = new Path2D(
    'M-17 19 Q-13 3 -22 -16 C-31 -45 -9 -74 13 -58 Q29 -44 18 -12 L13 19Z M-15 26 L14 26 L14 46 Q1 62 -17 45Z'
  );
  const feet = turn
    ? [
        [50, -114, 3],
        [-47, -67, 3.62],
        [31, 84, 0.4],
        [-60, 134, -0.22],
        [117, -13, 1.19]
      ]
    : [
        [-38, -141, 3.18],
        [38, -66, 3.44],
        [-28, 75, -0.25],
        [54, 139, 0.14],
        [131, 2, 0.91]
      ];
  for (const [i, [x, y, a]] of feet.entries()) {
    p.save();
    p.translate(x, y);
    p.rotate(a);
    p.scale(0.85, 0.85);
    p.fillStyle = i > 3 ? red : soot;
    p.globalAlpha = i < 2 ? 0.88 : 0.72;
    p.stroke(sole);
    p.fill(sole);
    p.globalAlpha = 0.56;
    p.strokeStyle = '#ead5ab';
    for (let j = 0; j < 5; j++) line(p, -14, -43 + j * 11, 14, -31 + j * 11, 2);
    p.restore();
  }
  p.strokeStyle = p.fillStyle = red;
  p.lineWidth = 5;
  p.stroke(
    new Path2D(
      turn
        ? 'M45 150 C181 121 193 44 140 -52 M137 -38 L138 -60 L162 -53'
        : 'M-4 122 C26 48 50 10 98 -16 M76 -16 L104 -20 L91 3'
    )
  );
  p.font = 'italic 38px "Crimson Pro Variable",serif';
  p.fillText(turn ? 'turn' : 'step', 222, turn ? -96 : -25);
  p.restore();
}

function steel(p: Pen, crossed: boolean) {
  p.save();
  p.strokeStyle = soot;
  p.globalAlpha = 0.5;
  ring(p, 191);
  p.setLineDash([4, 7]);
  ring(p, 210);
  ring(p, 112);
  p.setLineDash([]);
  p.globalAlpha = 1;
  function knife(angle: number) {
    p.save();
    p.rotate(angle);
    p.strokeStyle = soot;
    p.fillStyle = '#e7cf9c';
    const blade = new Path2D('M0 -285 Q27 -214 34 58 L16 85 H-16 L-34 58 Q-25 -192 0 -285Z');
    p.fill(blade);
    p.lineWidth = 4;
    p.stroke(blade);
    line(p, 0, -267, 0, 80, 3.4);
    for (let i = 0; i < 65; i++) {
      const y = -255 + i * 4.8;
      line(p, 0, y, Math.min(31, 3 + i * 0.81), y + 6, 2.1);
    }
    p.fillStyle = soot;
    p.fillRect(-17, 93, 34, 147);
    p.stroke(new Path2D('M-79 71 Q-49 91 0 72 Q49 91 79 71 L84 94 Q57 88 15 104 H-15 Q-50 88 -84 94Z'));
    p.fillStyle = '#bc965b';
    p.fillRect(-18, 104, 36, 6);
    p.fillRect(-18, 221, 36, 6);
    p.fillRect(-26, 236, 52, 19);
    p.strokeRect(-26, 236, 52, 19);
    p.strokeStyle = '#c6ac79';
    for (let j = 0; j < 10; j++) line(p, -15, 116 + j * 10, 15, 124 + j * 10, 2.2);
    p.restore();
  }
  if (crossed) knife(-0.85);
  knife(0.72);
  p.strokeStyle = p.fillStyle = red;
  p.lineWidth = 4;
  p.stroke(
    new Path2D(
      crossed
        ? 'M-232 -45 Q-240 81 -127 104 M-149 80 L-121 104 L-151 113'
        : 'M-224 -65 Q-142 24 -27 27 M-51 14 L-23 27 L-47 45'
    )
  );
  p.font = 'italic 38px "Crimson Pro Variable",serif';
  p.fillText(crossed ? 'close' : 'inside', -179, -80);
  p.restore();
}

function ink(p: Pen, week: number) {
  const [heading, ...lines] = chapters[week - 1];
  p.textAlign = 'center';
  p.fillStyle = p.strokeStyle = soot;
  for (const x of [384, 1152]) {
    p.save();
    p.translate(x, 512);
    p.globalAlpha = 0.67;
    p.strokeRect(-322, -445, 644, 890);
    p.strokeRect(-314, -437, 628, 874);
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        p.save();
        p.translate(i * 313, j * 437);
        p.rotate(Math.PI * 0.25);
        p.fillRect(-6, -6, 12, 12);
        p.restore();
      }
    p.restore();
  }
  p.fillStyle = red;
  seal(p, 384, 230, 255);
  p.font = '500 26px "Cinzel Variable",serif';
  p.fillText('B A S G I A T H', 384, 365);
  p.fillStyle = soot;
  p.font = '600 77px "Cinzel Variable",serif';
  p.fillText(heading, 384, 492);
  line(p, 167, 524, 601, 524, 2.7);
  p.font = 'italic 47px "Crimson Pro Variable",serif';
  lines.forEach((row, i) => p.fillText(row, 384, 621 + i * 65, 536));
  p.font = 'italic 57px "Crimson Pro Variable",serif';
  p.fillText('B.', 556, 864);
  p.font = '500 34px "Cinzel Variable",serif';
  p.fillText('Plate  ' + roman[week - 1], 1152, 166);
  line(p, 982, 189, 1322, 189);
  p.save();
  p.translate(1152, 506);
  if (week === 1 || week === 4) footwork(p, week === 4);
  else steel(p, week === 3);
  p.restore();
  p.font = 'italic 37px "Crimson Pro Variable",serif';
  p.fillStyle = red;
  p.fillText(['Off the line', 'The free hand', 'After the jab', 'A way out'][week - 1], 1152, 871);
}

function register(p: Pen) {
  const r = sequence(792);
  for (const x of [0, 768]) {
    p.strokeStyle = soot;
    p.fillStyle = soot;
    p.font = '500 55px "Cinzel Variable",serif';
    p.textAlign = 'center';
    p.fillText('Pairings', x + 384, 170);
    for (let j = 0; j < 14; j++) {
      const y = 201 + j * 53;
      line(p, x + 61, y, x + 707, y, 2);
      if (j === 13) break;
      p.font = 'italic 29px "Crimson Pro Variable",serif';
      p.fillText(roman[j % 4], x + 111, y + 33);
      for (const from of [x + 177, x + 446]) {
        const end = from + 101 + r() * 92;
        for (let i = from; i < end; i += 5) line(p, i, y + 34 - r() * 9, i + 7, y + 14 + r() * 16, 3);
      }
    }
    for (const i of [61, 153, 400, 707]) line(p, x + i, 201, x + i, 890);
  }
}

function vellum() {
  const paper = document.createElement('canvas');
  paper.width = 1536;
  paper.height = 1024;
  const p = paper.getContext('2d')!;
  const r = sequence(19234);
  const raw = p.createImageData(paper.width, paper.height);
  for (let i = 0; i < raw.data.length; i += 4) {
    const y = i / (4 * paper.width);
    const grain = (r() + r() - 1) * 25 + Math.sin(y * 0.012) * 3;
    raw.data[i] = 222 + grain;
    raw.data[i + 1] = 200 + grain;
    raw.data[i + 2] = 157 + grain;
    raw.data[i + 3] = 255;
  }
  p.putImageData(raw, 0, 0);
  for (let i = 0; i < 280; i++) {
    const x = r() * 1536,
      y = r() * 1024;
    const stain = p.createRadialGradient(x, y, 0, x, y, 13 + 94 * r());
    const tint = i % 4 ? '88,43,11' : '250,231,171';
    stain.addColorStop(0, 'rgba(' + tint + ',.084)');
    stain.addColorStop(0.77, 'rgba(' + tint + ',.016)');
    stain.addColorStop(1, 'rgba(' + tint + ',0)');
    p.fillStyle = stain;
    p.fillRect(x - 108, y - 108, 216, 216);
  }
  p.strokeStyle = '#6c452334';
  for (let i = 0; i < 16400; i++) {
    const x = r() * 1536,
      y = r() * 1024;
    line(p, x, y, x + r() * 4, y + 2 - r() * 4, r() * 2);
  }
  const fold = p.createLinearGradient(0, 0, 1536, 0);
  for (const [position, opacity] of [
    [0, 0.41],
    [0.02, 0.14],
    [0.17, 0],
    [0.388, 0],
    [0.469, 0.16],
    [0.5, 0.89],
    [0.531, 0.16],
    [0.612, 0],
    [0.87, 0],
    [0.98, 0.14],
    [1, 0.41]
  ]) {
    fold.addColorStop(position, 'rgba(70,33,10,' + opacity + ')');
  }
  p.fillStyle = fold;
  p.fillRect(0, 0, 1536, 1024);
  return paper;
}

/** Repaint one shared atlas only when a new spread is opened. */
export function pages() {
  const base = vellum();
  const page = document.createElement('canvas');
  page.width = base.width;
  page.height = base.height;
  const pen = page.getContext('2d')!;
  const map = new T.CanvasTexture(page);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const material = new T.MeshStandardMaterial({
    map,
    bumpMap: map,
    bumpScale: 0.00009,
    roughness: 0.84,
    side: T.DoubleSide
  });
  let current = -1;
  function open(week: number) {
    if (current === week) return;
    current = week;
    pen.drawImage(base, 0, 0);
    pen.save();
    if (week) ink(pen, week);
    else register(pen);
    pen.restore();
    map.needsUpdate = true;
  }
  return { material, open };
}
