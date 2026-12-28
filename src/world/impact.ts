import * as T from 'three';

import type { Duel, Event } from '../game/duel';
import { front, ground, v } from '../game/frame';
import { sequence } from './hall/masonry';

// Short-lived particles in world space. The drill, training dummy and campaign
// all use the same contacts. There are no sparks on unarmed parries or misses.
export function impacts() {
  // Keep the positions and velocities from the last exchange. The shader
  // integrates from the recorded birth time, so scrubbing requires no reseeding.
  const count = 1024;
  const start = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage);
  const velocity = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage);
  const event = new T.BufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', start);
  geometry.setAttribute('velocity', velocity);
  geometry.setAttribute('event', event);
  geometry.setDrawRange(0, 0);
  const time = { value: 0 },
    height = { value: 0 };
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time, height },
    vertexShader: `
      attribute vec4 event;
      attribute vec3 velocity;
      uniform float time;
      uniform float height;
      varying vec2 dust;
      void main(){
        float age=time-event.x;
        float duration=event.y;
        if (age<0. || age>=duration) {
          gl_Position=vec4(2.,2.,2.,1.);
          gl_PointSize=1.;
          return;
        }
        float t=age/duration;
        float u=t*(2.-t);
        float cloud=1.-step(.5,event.w);
        float travel=mix(age,duration*u*.51,cloud);
        vec3 p=position+velocity*travel;
        p.y-=mix(4.905,.28,cloud)*age*age;
        float size=event.z*mix(1.,.48+1.2*u,cloud);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        if (eye.z>-.15 || p.y<-.025) {
          gl_Position=vec4(2.,2.,2.,1.);
          gl_PointSize=1.;
          return;
        }
        float pixels = height*size*projectionMatrix[1][1]/-eye.z;
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(pixels,1.4,160.);
        dust=vec2(event.w, (1.-smoothstep(.23,1.,t))*smoothstep(0.,.029,age)*min(1.,pixels/1.4));
      }`,
    fragmentShader: `
      varying vec2 dust;
      void main() {
        vec2 uv=gl_PointCoord*2.-1.;
        float r=dot(uv,uv);
        float edge=max(0.,1.-r);
        vec3 colour=vec3(.63,.485,.325);
        float opacity=.099*edge*edge*edge;
        if(dust.x>.5) {
          colour=dust.x>1.5?vec3(2.19,2.37,2.69):vec3(1.13,.836,.52);
          opacity=.72*edge;
        }
        gl_FragColor=vec4(colour,opacity*dust.y);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const points = new T.Points(geometry, material);
  points.frustumCulled = false;
  points.name = 'Mat dust and sweat';
  points.visible = false;
  const random = sequence(5483);
  let index = 0,
    used = 0,
    begin = Infinity,
    end = 0;
  function spawn(source: T.Vector3, drift: T.Vector3, n: number, width: number, kind: number) {
    for (let i = 0; i < n; i++) {
      const angle = random() * 2 * Math.PI;
      const x = Math.cos(angle),
        z = Math.sin(angle);
      const radius = Math.sqrt(random()) * width;
      const air = kind === 0;
      const droplet = kind === 2;
      const speed = (0.34 + random()) * (droplet ? 1.81 : air ? 0.96 : 1.36);
      const lift = (0.27 + random()) * (droplet ? 1.46 : air ? 0.56 : 1.11);
      const duration = (0.52 + random() * 0.6) * (droplet ? 0.344 : air ? 0.625 : 0.211);
      const y = droplet ? source.y + (random() - 0.5) * 0.069 : ground(source) + 0.026 + 0.034 * random();
      start.setXYZ(index, source.x + x * radius, y, source.z + z * radius);
      velocity.setXYZ(index, drift.x + speed * x, lift, drift.z + speed * z);
      const size = (0.46 + 0.69 * random()) * (droplet ? 0.0047 : air ? 0.157 : 0.0036);
      event.setXYZW(index, time.value, duration, size, kind);
      index = (index + 1) % count;
      end = Math.max(end, time.value + duration);
    }
    start.needsUpdate = velocity.needsUpdate = event.needsUpdate = true;
    geometry.setDrawRange(0, (used = Math.min(used + n, count)));
    begin = Math.min(begin, time.value);
  }
  function cue(d: Duel, e: Event, tickTime = time.value) {
    time.value = tickTime;
    const who = e.by;
    if (e.kind === 'fall') {
      const under = d.other(who).points;
      for (const at of [under.hip, ...under.shoulders]) {
        spawn(at, v(), 9, 0.27, 0);
        spawn(at, v(), 11, 0.28, 1);
      }
    } else if (e.kind === 'step' && e.value > 0.9) {
      const foot = who.gait[1 - who.foot];
      if (foot.lift > 0.005) return;
      const skid = who.vel.clone().multiplyScalar(-0.235);
      spawn(foot.foot, skid, 6, 0.077, 0);
      spawn(foot.foot, skid, 7, 0.087, 1);
    } else if (e.kind === 'punch' && who.drawn < 0 && who.hit) {
      const head = d.other(who).points.head;
      if (who.contactPoint.distanceTo(head) > 0.219) return;
      const direction = front(who.yaw).multiplyScalar(e.value * 1.96);
      spawn(head, direction, Math.round(e.value * 21), 0.105, 2);
    }
  }
  function update(dt: number, pixels: number, enabled: boolean, timestamp = time.value + dt) {
    time.value = timestamp;
    height.value = pixels;
    points.visible = enabled && timestamp >= begin && timestamp < end;
  }
  function clear() {
    time.value = end = index = used = 0;
    begin = Infinity;
    geometry.setDrawRange(0, 0);
    points.visible = false;
  }
  return { points, cue, update, clear };
}
