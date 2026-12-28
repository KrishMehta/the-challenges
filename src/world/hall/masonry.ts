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

// Concentric circular arcs have different angles at the centre line.
// Measure the inner and outer edges separately to close the pointed apex.
export function lancet(span: number, rise: number, width: number) {
  const offset = (rise * rise - span * span) / (2 * span);
  const radius = span + offset + width;
  const sweep = Math.acos(offset / radius);
  return (u: number, side: number, x: number, y: number, z: number): Point => [
    x + side * (radius * Math.cos(u * sweep) - offset),
    y + radius * Math.sin(u * sweep),
    z
  ];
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

  face(a: Point, b: Point, c: Point, d: Point, hue: number, shade = 1, facade = false) {
    const base = this.points.length / 3;
    const w = tangent.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).length();
    const h = cross.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]).length();
    cross.cross(tangent).normalize().negate();
    const u = this.random(),
      v = this.random();
    if (facade) {
      for (const p of [a, b, c, d]) this.texels.push(p[0] / this.tiling, p[1] / this.tiling);
    } else
      this.texels.push(u, v, u + w / this.tiling, v, u + w / this.tiling, v + h / this.tiling, u, v + h / this.tiling);
    this.indices.push(base, base + 1, base + 3, base + 1, base + 2, base + 3);
    const k = this.tone.setHex(hue);
    const direct = this.shade ? Math.max(0, cross.dot(sunlight)) : 0;
    const fill = this.shade ? 0.48 + cross.y * 0.32 : 1;
    for (const p of [a, b, c, d]) {
      const elevation = this.shade ? 1 - 0.45 * T.MathUtils.smoothstep(p[1], 5, 15) : 1;
      const bounce = this.shade ? 0.47 + 0.53 * T.MathUtils.smoothstep(p[1], 0, 1.6) : 1;
      const proximity = this.shade ? 0.35 + 0.65 * T.MathUtils.smoothstep(-p[2], -14, 17.5) : 1;
      const sunlight = direct * proximity * 1.33;
      const tint = elevation * shade * bounce;
      this.points.push(...p);
      this.colour.push(
        k.r * tint * (fill * 0.89 + sunlight),
        k.g * tint * (fill + sunlight * 0.78),
        k.b * tint * (fill * 1.24 + sunlight * 0.52)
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
    segments = 12,
    sideWall = false
  ) {
    const inside = lancet(span, rise, 0);
    const outside = lancet(span, rise, width);
    const pos = (f: ReturnType<typeof lancet>, u: number, side: number, face: number): Point => {
      const d = (face * depth) / 2;
      if (!sideWall) return f(u, side, x, y, z + d);
      const [dz, h] = f(u, side, 0, y, 0);
      return [x + d, h, z - dz];
    };
    for (const side of [-1, 1]) {
      for (let i = 0; i < segments; i++) {
        const l = (i + Number(side < 0)) / segments,
          u = (i + Number(side > 0)) / segments;
        const a = pos(inside, l, side, 1),
          b = pos(outside, l, side, 1);
        const c = pos(outside, u, side, 1),
          d = pos(inside, u, side, 1);
        const e = pos(inside, l, side, -1),
          f = pos(outside, l, side, -1);
        const g = pos(outside, u, side, -1),
          h = pos(inside, u, side, -1);
        const tone = shade * (0.84 + 0.29 * this.random());
        // Adjacent blocks share their internal contact faces.
        this.face(a, b, c, d, hue, tone);
        this.face(f, e, h, g, hue, tone);
        this.face(b, f, g, c, hue, tone);
        this.face(e, a, d, h, hue, tone);
        if (!i) {
          if (side > 0) this.face(e, f, b, a, hue, tone);
          else this.face(d, c, g, h, hue, tone);
        }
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
