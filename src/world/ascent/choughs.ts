import {
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial
} from 'three';

import { finish } from './atmosphere';

// A small flock in the lift between the course and the keep gives a sense
// of the drop. At this distance the primaries read as one tapered fan.
export function choughs(weatherTime: { value: number }) {
  const vertices: number[] = [],
    faces: number[] = [];
  for (const side of [-1, 1]) {
    const start = vertices.length / 3;
    // Each pair runs across the chord from leading to trailing edge.
    for (const [x, y, front, back] of [
      [0, 0.018, 0.107, -0.102],
      [0.168, 0.044, 0.117, -0.079],
      [0.277, 0.042, 0.083, -0.103],
      [0.407, 0.019, 0.019, -0.123],
      [0.489, 0.012, -0.055, -0.092]
    ]) {
      const i = vertices.length / 3;
      vertices.push(x * side, y, front, x * side, y - 0.017, back);
      if (i > start) faces.push(i - 2, i - 1, i, i - 1, i + 1, i);
    }
  }
  const origin = vertices.length / 3;
  vertices.push(0, 0.011, 0.223);
  vertices.push(-0.061, 0, 0.026, 0, 0.071, 0.044, 0.061, 0, 0.026, 0, -0.066, 0.041);
  vertices.push(0, -0.013, -0.164, -0.074, -0.007, -0.252, 0.074, -0.007, -0.252);
  for (const j of [0, 1, 2, 3]) {
    const a = origin + 1 + j,
      b = origin + 1 + ((j + 1) % 4);
    faces.push(origin, a, b, origin + 5, b, a);
  }
  faces.push(origin + 6, origin + 7, origin + 2);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setIndex(faces);
  // Radius, height, angle and size vary within each circling pair.
  const tracks = [
    [18.8, -1.6, 0.77, 1.05],
    [20.3, -0.66, 1.01, 0.92],
    [16.2, 1.81, 1.56, 1],
    [19.4, 1.16, 1.71, 0.93],
    [21.8, 3.15, 4.23, 1.04],
    [17.7, 4.19, 4.51, 1.02]
  ];
  geometry.instanceCount = tracks.length;
  geometry.setAttribute('orbit', new InstancedBufferAttribute(new Float32Array(tracks.flat()), 4));
  const material = new ShaderMaterial({
    side: DoubleSide,
    uniforms: { weatherTime },
    vertexShader: /* glsl */ `
      uniform float weatherTime;
      attribute vec4 orbit;
      varying float depth;
      void main() {
        float angle=.414*weatherTime+orbit.z;
        vec2 outboard=vec2(cos(angle),sin(angle));
        vec2 forward=vec2(-outboard.y,outboard.x);
        // Bank into the turn. The wrist lags the elbow during a burst.
        float bank=atan(.414*.414*orbit.x/9.81);
        float burst=smoothstep(.19,.96,sin(weatherTime*1.52+orbit.z*7.2));
        float beat=weatherTime*(22.6+orbit.y*.31)+orbit.z*13.5;
        float inner=.54*burst*sin(beat);
        float outer=.87*burst*sin(beat-.67)-.055;
        float span=abs(position.x);
        float elbow=min(.243,span), hand=span-elbow;
        float x=sign(position.x)*(elbow*cos(inner)+hand*cos(outer))*orbit.w;
        float y=(position.y+elbow*sin(inner)+hand*sin(outer))*orbit.w;
        vec3 p;
        p.xz=vec2(29.,-54.)+outboard*(orbit.x+x*cos(bank)-y*sin(bank))+forward*position.z*orbit.w;
        p.y=orbit.y+1.54*sin(angle*2.+orbit.z*.6)+x*sin(bank)+y*cos(bank);
        depth=length(cameraPosition-p);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float depth;
      void main() {
        gl_FragColor=vec4(vec3(.009,.017,.033)*(.47+.012*depth),1.);
        ${finish}
      }
    `
  });
  const flock = new Mesh(geometry, material);
  flock.frustumCulled = false;
  flock.name = 'Choughs riding the updraft';
  return flock;
}
