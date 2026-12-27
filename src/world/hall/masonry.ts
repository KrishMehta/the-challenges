import * as T from 'three';

export const bay = 10.4;
export const endWall = 17.9;
export type Point = [x: number, y: number, z: number];

const cross = new T.Vector3();
const tangent = new T.Vector3();
const sunlight = new T.Vector3(0.565, 0.395, -1).normalize();

export function sequence(seed = 1) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Join the thousands of architectural details into a single indexed draw per surface.
// Fade the ceiling and recesses in linear colour, leaving the floor on the live lights.
export class Stonework {
  private points: number[] = [];
  private texels: number[] = [];
  private colour: number[] = [];
  private indices: number[] = [];
  private random = sequence(572);
  private tone = new T.Color();

  constructor(
    private tiling: number,
    private shade = true
  ) {}

  face(a: Point, b: Point, c: Point, d: Point, hue: number, shade = 1) {
    const base = this.points.length / 3;
    const w = tangent.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).length();
    const h = cross.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]).length();
    cross.cross(tangent).normalize().negate();
    const u = this.random(),
      v = this.random();
    this.texels.push(u, v, u + w / this.tiling, v, u + w / this.tiling, v + h / this.tiling, u, v + h / this.tiling);
    this.indices.push(base, base + 1, base + 3, base + 1, base + 2, base + 3);
    const k = this.tone.setHex(hue);
    const direct = this.shade ? Math.max(0, cross.dot(sunlight)) : 0;
    const fill = this.shade ? 0.52 + cross.y * 0.27 : 1;
    for (const p of [a, b, c, d]) {
      const elevation = this.shade ? 1 - 0.45 * T.MathUtils.smoothstep(p[1], 5, 15) : 1;
      const bounce = this.shade ? 0.64 + 0.36 * T.MathUtils.smoothstep(p[1], 0, 1.6) : 1;
      const proximity = this.shade ? 0.35 + 0.65 * T.MathUtils.smoothstep(-p[2], -14, 17.5) : 1;
      const sunlight = direct * proximity * 1.19;
      const tint = elevation * shade * bounce;
      this.points.push(...p);
      this.colour.push(
        k.r * tint * (fill + sunlight),
        k.g * tint * (fill + sunlight * 0.78),
        k.b * tint * (fill + sunlight * 0.52)
      );
    }
  }

  block(x: number, y: number, z: number, w: number, h: number, d: number, hue: number, shade = 1, yaw = 0) {
    const sx = Math.sin(yaw),
      cz = Math.cos(yaw);
    const corner = (i: number, j: number, k: number): Point => [
      x + (i * w * cz + k * d * sx) / 2,
      y + (j * h) / 2,
      z + (k * d * cz - i * w * sx) / 2
    ];
    this.prism(
      corner(-1, -1, 1),
      corner(1, -1, 1),
      corner(1, 1, 1),
      corner(-1, 1, 1),
      corner(-1, -1, -1),
      corner(1, -1, -1),
      corner(1, 1, -1),
      corner(-1, 1, -1),
      hue,
      shade
    );
  }

  prism(a: Point, b: Point, c: Point, d: Point, e: Point, f: Point, g: Point, h: Point, hue: number, shade = 1) {
    this.face(a, b, c, d, hue, shade);
    this.face(f, e, h, g, hue, shade);
    this.face(b, f, g, c, hue, shade);
    this.face(e, a, d, h, hue, shade);
    this.face(d, c, g, h, hue, shade);
    this.face(e, f, b, a, hue, shade);
  }

  // A timber, brace or metal tie between two arbitrary endpoints.
  beam(a: Point, b: Point, w: number, depth: number, hue: number, shade = 1) {
    const along = new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a)).normalize();
    const across = new T.Vector3(Math.abs(along.z) > 0.95 ? 1 : 0, 0, 1).cross(along).normalize();
    const front = new T.Vector3().crossVectors(across, along);
    const p = (start: Point, i: number, j: number): Point => [
      start[0] + (across.x * i * w + front.x * j * depth) / 2,
      start[1] + (across.y * i * w + front.y * j * depth) / 2,
      start[2] + (across.z * i * w + front.z * j * depth) / 2
    ];
    this.prism(
      p(a, -1, 1),
      p(a, 1, 1),
      p(b, 1, 1),
      p(b, -1, 1),
      p(a, -1, -1),
      p(a, 1, -1),
      p(b, 1, -1),
      p(b, -1, -1),
      hue,
      shade
    );
  }

  // A pointed arch made from two circular arcs. Each voussoir has its own joints.
  arch(
    x: number,
    y: number,
    z: number,
    span: number,
    rise: number,
    width: number,
    depth: number,
    hue: number,
    shade = 1,
    segments = 12
  ) {
    const r = (rise * rise + span * span) / (2 * span),
      sweep = Math.asin(rise / r);
    for (const side of [-1, 1]) {
      const pos = (angle: number, level: number, face: number): Point => [
        x + side * (span - r + (r + width * level) * Math.cos(angle)),
        y + (r + width * level) * Math.sin(angle),
        z + (face * depth) / 2
      ];
      for (let i = 0; i < segments; i++) {
        const a = ((i + 0.008) / segments) * sweep,
          b = ((i + 0.992) / segments) * sweep;
        const l = side > 0 ? a : b,
          u = side > 0 ? b : a;
        this.prism(
          pos(l, 0, 1),
          pos(l, 1, 1),
          pos(u, 1, 1),
          pos(u, 0, 1),
          pos(l, 0, -1),
          pos(l, 1, -1),
          pos(u, 1, -1),
          pos(u, 0, -1),
          hue,
          shade * (0.87 + 0.21 * this.random())
        );
      }
    }
  }

  taper(
    x: number,
    y: number,
    z: number,
    foot: number,
    crown: number,
    height: number,
    hue: number,
    shade = 1,
    sides = 8,
    lid = true
  ) {
    const p = (j: number, radius: number, level: number): Point => {
      const angle = ((j + 0.5) * 2 * Math.PI) / sides;
      return [x + radius * Math.sin(angle), y + level, z + radius * Math.cos(angle)];
    };
    for (let j = 0; j < sides; j++) {
      this.face(p(j, foot, 0), p(j + 1, foot, 0), p(j + 1, crown, height), p(j, crown, height), hue, shade);
    }
    if (lid && crown > 0) {
      for (let j = 1; j < sides - 1; j += 2) {
        this.face(
          p(0, crown, height),
          p(j, crown, height),
          p(j + 1, crown, height),
          p(j + 2, crown, height),
          hue,
          shade
        );
      }
    }
  }

  make() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.points, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.texels, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(this.colour, 3));
    g.setIndex(this.indices);
    return g;
  }
}
