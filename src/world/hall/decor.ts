import * as T from 'three';
import { sequence, type Point } from './masonry';
import { air, type Air } from './air';

export function decor(group: T.Group, standard: T.Texture, posts: Point[], flames: Point[], atmosphere: Air) {
  const { night } = atmosphere;
  const time = { value: 0 };
  const cloth = new T.PlaneGeometry(1, 1, 12, 8);
  const flags = new T.InstancedMesh(
    cloth,
    new T.ShaderMaterial({
      uniforms: { standard: { value: standard }, time, ...atmosphere },
      side: T.DoubleSide,
      vertexShader: `
      varying vec2 vUv;
      varying vec3 vPos;
      uniform float time;
      void main() {
        vUv = uv;
        vec3 p = position;
        float u = p.x, v = 1. - uv.y;
        p.y -= .17 * (1. - abs(u*2.)) * smoothstep(.78,1.,v);
        float clock = time * 1.25 + instanceMatrix[3].x;
        p.z = .1*sin(19.*u + 1.93*v + .28*sin(clock+v*6.))
            + .065*sin(35.*u + 1.5*v + .3*cos(1.3*clock+v*3.));
        p.z += .25 * v * v * (.62 + .33 * sin(clock+v*6.) + .3 * sin(clock*1.4));
        p.x += .025 * v * sin(clock+v*6.);
        vec4 world = instanceMatrix * vec4(p,1.);
        vPos = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
      fragmentShader: `
      uniform sampler2D standard;
      ${air}
      varying vec3 vPos;
      varying vec2 vUv;
      void main() {
        vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
        float roll = max(0.,dot(n, normalize(vec3(-.56,.38,.88))));
        vec3 dye = texture2D(standard, vUv).rgb;
        vec3 tint = mix(vec3(1.4,1.18,.99),vec3(1.,.49,.23),night);
        vec3 c = dye * (.3 + .7 * roll) * tint + .008 * pow(roll,4.);
        gl_FragColor = vec4(haze(c,vPos),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
    }),
    posts.length
  );
  const m = new T.Matrix4();
  posts.forEach(([x, y, z], i) => {
    const wall = Math.abs(x) > 34 && Math.abs(z) < 14;
    const low = y < 7;
    const width = wall ? 2.52 : low ? 1.73 : 2.03;
    const length = wall ? 5.32 : low ? 3.09 : 4.06;
    const yaw = wall ? (-Math.sign(x) * Math.PI) / 2 : z > 0 ? Math.PI : 0;
    m.makeRotationY(yaw).scale(new T.Vector3(width, length, 1));
    flags.setMatrixAt(i, m.setPosition(x, y - 0.5 * length, z));
  });
  flags.name = 'Wing standards';
  flags.renderOrder = 24;
  group.add(flags);

  // Each flame has a small screen-facing scattering halo and a separate wick.
  const luminous = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      uniforms: { time, night },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
      varying vec2 vUv;
      varying float flicker;
      uniform float time;
      void main() {
        float phase = instanceMatrix[3].x * 6. + instanceMatrix[3].z * 12.;
        flicker = 1. + .12*sin(time*7.63+phase) + .09*sin(time*14.3+phase*3.);
        vUv = uv*2.-1.;
        vec4 p = viewMatrix * instanceMatrix * vec4(0.,0.,0.,1.);
        p.xy += position.xy*mix(2.86,1.53,step(5.,instanceMatrix[3].y));
        gl_Position = projectionMatrix * p;
      }`,
      fragmentShader: `
      varying vec2 vUv;
      varying float flicker;
      uniform float night;
      void main() {
        float r = length(vUv);
        float core = length(vec2(vUv.x + .008*sin(flicker*48. + vUv.y*27.),vUv.y*.45/flicker));
        vec3 ember = vec3(1.,.87,.56) * (1.-smoothstep(.021,.048,core));
        vec3 c = vec3(.95,.43,.12) * (exp(-5.8*r)*.32 + exp(-25.*r)) * flicker;
        gl_FragColor = vec4(ember + c * (.73 + .67*night), 1.-smoothstep(.68,1.,r));
      }`
    }),
    flames.length
  );
  luminous.name = 'Lantern light';
  flames.forEach(([x, y, z], i) => luminous.setMatrixAt(i, m.makeTranslation(x, y, z)));
  group.add(luminous);

  const dust = new T.BufferGeometry(),
    pos: number[] = [];
  const random = sequence(921);
  for (let i = 0; i < 1850; i++) pos.push((random() - 0.5) * 28, 0.07 + random() * 5.4, (random() - 0.57) * 24);
  dust.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  const motes = new T.Points(
    dust,
    new T.ShaderMaterial({
      uniforms: { time, night },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
      varying float alpha;
      uniform float time;
      void main(){
        vec3 p = position;
        p.x += .61*sin(.26*time+p.z*.79)+.12*cos(.91*time+p.y);
        p.y += .17*sin(.85*time+p.x*.87);
        p.z += .8*cos(.27*time+p.x);
        vec4 v = viewMatrix * vec4(p,1.);
        float x = abs(mod(p.x + .565*(p.z+17.9)+5.2,10.4)-5.2);
        alpha = (1.-smoothstep(2.9,4.3,x)) * smoothstep(1.1,3.7,-v.z)
          * (1.-smoothstep(7.,16.,-v.z)) * (.35+.65*pow(.5+.5*sin(3.*time+p.x*5.),4.));
        gl_Position = projectionMatrix * v;
        gl_PointSize = clamp(12./max(.1,-v.z),1.,3.2);
      }`,
      fragmentShader: `
      varying float alpha;
      uniform float night;
      void main(){
        float k = 1.-smoothstep(.01,.5,length(gl_PointCoord-.5));
        gl_FragColor = vec4(1.,.83,.55,k*alpha*mix(.67,.21,night));
      }`
    })
  );
  motes.name = 'Sunlit dust';
  group.add(motes);
  return (t: number, quality: number) => {
    time.value = t;
    dust.setDrawRange(0, quality < 1 ? 480 : 1850);
  };
}
