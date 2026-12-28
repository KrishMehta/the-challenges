import * as T from 'three';

import type { Fighter } from '../game/fighters';
import { ease, q, v } from '../game/frame';
import { bladeLength, sockets } from '../game/weapons';
import { hallReflection } from './surface';

// Profiles in millimetres, measured from the centre of the grip along +Y.
// The blade tip and the mouth of every sheath use the simulation's axis.
// The shader applies special finishes to hide (-1), braid (1), steel (2) and edge (3).
function surface(hex: number, rough: number, metal: number, kind = 0) {
  return { tint: new T.Color(hex), rough, metal, kind };
}
type Finish = ReturnType<typeof surface>;
const silver = surface(0xaabac5, 0.235, 0.84, 2);
const edge = surface(0xe1e8e9, 0.174, 0.93, 3);
const steel = surface(0x748492, 0.262, 0.79, 2);
const fuller = surface(0x495660, 0.32, 0.82, 2);
const gunmetal = surface(0x454047, 0.35, 0.69);
const brass = surface(0xc39a61, 0.311, 0.79);
const bronze = surface(0x806347, 0.396, 0.73);
const hide = surface(0x322527, 0.604, 0, -1);
const strap = surface(0x271d20, 0.654, 0);
const rearLoop = { ...strap, kind: 4 };
const braid = surface(0x322222, 0.602, 0, 1);
const lining = surface(0x150f10, 0.859, 0);

type Ring = [y: number, width: number, depth: number];

class Forge {
  private points: number[] = [];
  private shades: number[] = [];
  private finish: number[] = [];

  private index: number[] = [];

  private vertex(p: T.Vector3, layer: Finish) {
    this.points.push(p.x * 0.001, p.y * 0.001, p.z * 0.001);
    this.shades.push(layer.tint.r, layer.tint.g, layer.tint.b);
    this.finish.push(layer.rough, layer.metal, layer.kind);
    return this.points.length / 3 - 1;
  }

  face(a: T.Vector3, b: T.Vector3, c: T.Vector3, layer: Finish) {
    this.index.push(this.vertex(a, layer), this.vertex(b, layer), this.vertex(c, layer));
  }

  quad(a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3, layer: Finish) {
    this.face(a, b, c, layer);
    if (!c.equals(d)) this.face(a, c, d, layer);
  }

  join(a: T.Vector3[], b: T.Vector3[], layer: Finish) {
    for (let i = 0; i < a.length; i++) {
      const next = (i + 1) % a.length;
      this.quad(a[i], a[next], b[next], b[i], layer);
    }
  }

  tube(rows: Ring[], layer: Finish, sides = 12) {
    let last: T.Vector3[] | undefined;
    for (const [y, x, z] of rows) {
      const ring = Array.from({ length: sides }, (_, i) => {
        const t = (i * 2 * Math.PI) / sides;
        return v(x * Math.sin(t), y, z * Math.cos(t));
      });
      if (last) {
        // Smooth around the circumference, leaving a hard break between bands.
        const a = last.map(p => this.vertex(p, layer));
        const b = ring.map(p => this.vertex(p, layer));
        for (let i = 0; i < sides; i++) {
          const j = (i + 1) % sides;
          this.index.push(a[i], a[j], b[j]);
          if (x || z) this.index.push(a[i], b[j], b[i]);
        }
      }
      last = ring;
    }
  }

  // One material and a single draw per weapon, including all its fittings.
  cast() {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.points, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(this.shades, 3));
    geo.setAttribute('finish', new T.Float32BufferAttribute(this.finish, 3));
    geo.setIndex(this.index);
    geo.computeVertexNormals();
    return geo;
  }
}

function daggerBody() {
  const form = new Forge();
  // The two faces share a narrow hollow grind, raised central ribs and a
  // bright honing bevel. Do not round the cutting edges or the point.
  const sections: Ring[] = [
    [70, 17, 5.3], [93, 17, 5.2], [101, 15, 4.6], [115, 19, 5.1],
    [167, 18.7, 4.6], [237, 13.3, 3.7], [277, 8.2, 2.73], [bladeLength * 1000, 0, 0]
  ];
  const bevel = [[0, 0.71], [0.105, 0.98], [0.19, 1], [0.808, 0.514], [1, 0]];
  for (const side of [-1, 1]) {
    for (const face of [-1, 1]) {
      let row;
      for (const [y, w, d] of sections) {
        const current = bevel.map(([x, z]) => v(x * side * w, y, z * face * d));
        if (row) {
          const layers = [y <= 115 ? bronze : fuller, steel, face === side ? silver : steel, edge];
          for (let i = 0; i < layers.length; i++) {
            form.quad(row[i], row[i + 1], current[i + 1], current[i], layers[i]);
          }
        }
        row = current;
      }
    }
  }
  // A shallow swept guard, with chamfered tips and a brass centrepiece.
  for (const side of [-1, 1]) {
    let previous;
    for (const [x, y, height, depth] of [[0, 66, 7, 14], [16, 66, 7, 13], [33, 68, 4, 8],
      [46, 73, 4, 6], [51, 77, 5, 7], [55, 78, 4, 6], [57, 79, 0, 0]]) {
      const ring = Array.from({ length: 8 }, (_, i) => {
        const t = (i + 0.5) * Math.PI / 4;
        return v(x * side, y + height * Math.sin(t), depth * Math.cos(t));
      });
      if (previous) form.join(previous, ring, x >= 51 ? brass : x > 16 ? gunmetal : bronze);
      previous = ring;
    }
    const point = (x: number, y: number, z: number) => v(x, y, z * side);
    const top = point(0, 76, 12), foot = point(0, 54, 12), crest = point(0, 66, 17.4);
    for (const half of [-1, 1]) {
      const tip = point(14 * half, 66, 13);
      form.face(top, tip, crest, brass);
      form.face(tip, foot, crest, bronze);
    }
  }
  form.tube([[-70, 13, 14], [-36, 13.4, 14.8], [29, 13.6, 15], [56, 13, 14]], braid);
  form.tube([[47, 13.7, 15], [50, 15.6, 16.1], [55, 15.6, 16.1], [62, 17, 14]], gunmetal);
  form.tube([[50, 15.8, 16.4], [52, 16.1, 16.6]], brass);
  form.tube([[-61, 13.5, 14.6], [-64, 15, 15.3], [-72, 16, 15.4], [-78, 17, 15.5]], bronze);
  form.tube([[-63, 15.1, 15.5], [-65, 15.6, 15.8]], brass);
  form.tube([[-74, 16.7, 15.6], [-82, 19, 16], [-90, 17, 14.5], [-97, 10, 9]], gunmetal);
  form.tube([[-81, 19.1, 16.1], [-84, 19.2, 16.3], [-86, 18.4, 15.8]], brass);
  form.tube([[-96, 11, 10], [-98, 11, 10], [-102, 7, 6], [-103, 0, 0]], bronze);
  return form.cast();
}

// Leather frogs bridge the gap between a sheath and the moving waist.
// The third sheath lies across the front of the belt and needs two loops.
function fasten(form: Forge, slot: number) {
  const socket = sockets[slot];
  const intoSocket = socket.rotation.clone().invert();
  const anchor = (x: number, y: number, z: number) =>
    v(x, y, z).addScaledVector(socket.point, -1000).applyQuaternion(intoSocket);
  const across = slot === 2;
  const width = across ? v(0, 12, 0) : v(12, 0, 0);
  for (const station of across ? [106, 151] : [109]) {
    const x = 108 - 0.973 * station;
    const path = across
      ? [anchor(x, 87, -91), anchor(x, 83, -126), v(0, station, 38), v(0, station, 9)]
      : [anchor(128, 82, slot ? 73 : -18), anchor(171, 81, slot ? 95 : -21),
         anchor(182, 33, slot ? 119 : -21), v(0, station, -10)];
    let last;
    for (let i = 0; i < path.length; i++) {
      const p = path[i];
      const thick = path[Math.min(i + 1, path.length - 1)].clone()
        .sub(path[Math.max(i - 1, 0)]).cross(width).normalize().multiplyScalar(3.5);
      const strip = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) =>
        p.clone().addScaledVector(width, a).addScaledVector(thick, b));
      if (last) form.join(last, strip, slot === 1 ? rearLoop : strap);
      last = strip;
    }
  }
}

function scabbard(slot: number) {
  const form = new Forge();
  form.tube([[84, 26, 12], [127, 25, 11.7], [184, 23, 11.1], [248, 19, 9], [308, 11, 6.8], [328, 7, 5]], hide);
  form.tube([[78, 22, 8.7], [78, 27.5, 13], [81, 28, 13.1], [98, 27.4, 12.9], [101, 25, 11.7]], gunmetal);
  form.tube([[79, 27.9, 13.3], [82, 28.5, 13.4], [85, 28.4, 13.3]], brass);
  form.tube([[95, 27.8, 13], [98, 27.7, 13.1]], bronze);
  form.tube([[78, 22, 8.7], [96, 21.3, 8], [106, 0, 0]], lining);
  form.tube([[109, 25.6, 11.93], [111, 27, 12.7], [119, 27, 12.7], [121, 25.4, 11.93]], bronze);
  form.tube([[299, 12.9, 7.6], [305, 13, 7.9], [324, 10, 6.7], [334, 5, 4], [335, 0, 0]], gunmetal);
  form.tube([[303, 13.4, 8.2], [307, 13.2, 8.1]], brass);
  fasten(form, slot);
  return form.cast();
}

const material = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide });
material.customProgramCacheKey = () => 'tempered-steel';
material.onBeforeCompile = shader => {
  const params = 'varying vec3 stock; varying vec3 metalwork;\n';
  shader.vertexShader = 'attribute vec3 finish;\n' + params + shader.vertexShader.replace(
    '#include <begin_vertex>',
    `#include <begin_vertex>
    stock=position*1000.;
    metalwork=finish;
    if (finish.z > 3.5) {
      // Unwind the top of the rear loop as the guard rolls over.
      float s = clamp(-modelMatrix[2].y,0.,1.);
      float c = sqrt(1.-s*s);
      float fix = 1.-smoothstep(.025,.109,position.y);
      transformed.xz = mix(position.xz,mat2(c,s,-s,c)*position.xz,fix);
      metalwork.z=0.;
    }`
  );
  shader.fragmentShader = params + shader.fragmentShader
    .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + hallReflection)
    .replace('#include <common>', `
      #include <common>
      float pebble(vec2 p) {
        vec2 st = floor(p);
        vec4 h = fract(dot(st,vec2(.07231,.06118))+vec4(0.,.07231,.06118,.13349));
        h = fract((h+23.8)*(h+.163)*(h+8.32));
        vec2 t = smoothstep(0.,1.,fract(p));
        return mix(mix(h.x,h.y,t.x),mix(h.z,h.w,t.x),t.y)-.5;
      }
    `)
    .replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      // Keep the grain, polishing marks and spiral binding fixed to the
      // steel and leather throughout the draw, throw and tumble.
      float pitch = length(fwidth(stock));
      float fade = 1.-smoothstep(.57,2.5,pitch);
      vec2 st = vec2(stock.x + stock.z,stock.y + stock.z*.319);
      float broad = pebble(st*.113);
      float grain = pebble(st*.93);
      float rubbed = smoothstep(-.291,.483,broad+.71*grain*fade);
      float polish = sin(dot(stock,vec3(2.295,.134,.285)));
      float wear = mix(grain*2.91,polish,metalwork.y) * fade;
      roughnessFactor = metalwork.x + wear*.043+.116*broad;
      diffuseColor.rgb *= 1.+wear*(.219-.141*metalwork.y)+broad*(.33-.24*metalwork.y);
      if (metalwork.z < -.5) {
        float y = stock.y;
        float width = 25.-.036*(y-127.)-.027*max(0.,y-184.)-.07*max(0.,y-248.);
        float edge = abs(abs(stock.x)-width*.821);
        float stitch = 1.-smoothstep(.09,.26,abs(fract(y*.153)-.5));
        float seam = 1.-smoothstep(.4,1.13+.27*pitch,edge);
        float abrasion = smoothstep(.68,.94,abs(stock.x)/width);
        float welt = 1.-smoothstep(.87,2.56,abs(abs(stock.x)-width*.70));
        float stamp = abs(abs(stock.x)+.37*abs(y-151.)-8.51);
        float mark = 1.-smoothstep(.48,1.42+pitch*.27,stamp);
        diffuseColor.rgb *= max(.19,1.+(.281+.42*rubbed)*abrasion-.49*seam-.47*welt-.61*mark);
        diffuseColor.rgb += vec3(.067,.039,.015)*rubbed*mark;
        diffuseColor.rgb += vec3(.154,.079,.038)*stitch*seam*(1.-smoothstep(1.4,4.18,pitch));
      } else if (metalwork.z > .5 && metalwork.z < 1.5) {
        float angle = atan(stock.z,stock.x)*.159155;
        float band = fract(stock.y*.082 + angle);
        float joint = min(band,1.-band);
        float seam = 1.-smoothstep(.021,.105+min(.18,.037*pitch),joint);
        diffuseColor.rgb *= 1.28-.91*seam;
        roughnessFactor -= .136*seam;
      }
    `)
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalwork.y;')
    .replace('#include <opaque_fragment>', `
      vec3 reflected = hallLight(normal,geometryViewDir,roughnessFactor);
      if (metalwork.z > 1.5) {
        // Long, slightly bowed faces alternate between the sky and the
        // darker high windows as the blade turns.
        float span = stock.y*.0037+stock.x*.0042;
        float bow = smoothstep(-.06,.83,sin(span*9.3 + normal.x*8.72 + normal.z*3.25));
        float gleamWeight = mix(.46,.95,bow);
        reflected *= gleamWeight;
        vec3 ray = inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
        float panel = smoothstep(-.43,.51,ray.y);
        float glint = 1.-smoothstep(.013,.123,abs(ray.x*.411+ray.y-.381));
        float bevel = step(2.5,metalwork.z);
        float band = smoothstep(.054,.383,abs(ray.x*.522-ray.z*.559+ray.y*.33));
        vec3 gleam = mix(vec3(.16,.139,.12),vec3(.43,.51,.573),panel);
        gleam *= .581+.653*band;
        gleam += vec3(.512,.551,.594)*glint;
        outgoingLight += diffuseColor.rgb*gleam*(gleamWeight+.37*bevel);
      }
      vec3 fresnel = mix(vec3(.041),diffuseColor.rgb,metalnessFactor);
      float rim = pow(1.-saturate(dot(geometryViewDir,normal)),3.);
      outgoingLight += reflected*mix(fresnel,vec3(.83),.63*rim);
      #include <opaque_fragment>
    `);
};

const geometry = daggerBody();
const covers = sockets.map((_, i) => scabbard(i));

export function sheath(slot: number) {
  const mesh = new T.Mesh(covers[slot], material);
  mesh.receiveShadow = true;
  return mesh;
}

export function dagger() {
  const result = new T.Mesh(geometry, material);
  result.castShadow = true;
  result.receiveShadow = true;
  return result;
}

const flat = q(-Math.PI / 2);
const identity = new T.Quaternion();

// Roll with the wrist as the blade comes up. Reference the fighter's
// forward direction so a vertical blade at the belt cannot flip over.
export function turnBlade(rotation: T.Quaternion, axis: T.Vector3, seat: T.Quaternion, age: number, yaw: number) {
  const facing = q(0, yaw);
  const forward = v(0, 0, -1).applyQuaternion(facing);
  const rest = facing.multiply(flat);
  rotation.setFromUnitVectors(forward, axis).multiply(rest);
  if (age >= 0.407) return;
  const start = v(0, 1, 0).applyQuaternion(seat);
  const roll = new T.Quaternion().setFromUnitVectors(forward, start).multiply(rest).invert().multiply(seat);
  rotation.multiply(roll.slerp(identity, ease(0.255, 0.407, age)));
}

// The belt loops pivot around a fixed hilt when a rider lands on their
// back. Keep the chape clear of the mat and turn the guard on its flat.
export function seatSheath(rotation: T.Quaternion, slot: number, f: Fighter) {
  const { hip, pelvis } = f.form;
  rotation.copy(pelvis).multiply(sockets[slot].rotation);
  if (slot === 2 || hip.y > 0.48) return;
  const height = hip.y + sockets[slot].point.clone().applyQuaternion(pelvis).y * f.scale;
  const axis = v(0, 1, 0).applyQuaternion(rotation);
  const tilt = 1 - ease(0.203, 0.471, hip.y);
  const next = axis.clone().addScaledVector(v(1, 0, 0).applyQuaternion(pelvis), tilt * (slot === 0 ? 0.312 : 0.109));
  // Limit the downward slope at both ends of the sheath, in metres.
  const floor = Math.min(1, Math.max((0.009 - height) / 0.331, (0.021 - height) / 0.078));
  next.normalize();
  if (next.y < floor) {
    next.setY(0).setLength(Math.sqrt(1 - floor * floor));
    next.y = floor;
  }
  rotation.premultiply(new T.Quaternion().setFromUnitVectors(axis, next));
  if (slot === 1) {
    const up = v(0, 1, 0).applyQuaternion(rotation.clone().invert());
    const roll = 1 - ease(0.012, 0.153, height + next.y * 0.079);
    rotation.multiply(q(0, roll * Math.atan2(-up.x, -up.z)));
  }
}
