import * as T from 'three';
import { sequence, type Point } from './masonry';
import { air, type Air } from './air';

export function decor(group: T.Group, standard: T.Texture, posts: Point[], flames: Point[], atmosphere: Air) {
  const { night } = atmosphere;
  const time = { value: 0 };
  const cloth = new T.PlaneGeometry(1, 1, 16, 8);
  const flags = new T.InstancedMesh(
    cloth,
    new T.ShaderMaterial({
      uniforms: { standard: { value: standard }, time, ...atmosphere },
      side: T.DoubleSide,
      vertexShader: `
      varying vec2 vUv;
      varying vec3 vPos;
      varying float vFold;
      uniform float time;
      void main() {
        vUv = uv;
        vec3 p = position;
        float u = p.x, v = 1. - uv.y;
        float phase = dot(vec2(.94,.57),instanceMatrix[3].xz);
        float clock = time * 1.25 + phase;
        float breeze = .49 * sin(clock+v*6.) + .37 * sin(clock*1.4);
        float pinned = 1.-smoothstep(.0,.26,v);
        float folds = sin(17.*u + 1.93*v + .52*breeze + phase)
            + .53*sin(30.*u + 1.5*v + .57*cos(1.3*clock+v*3.));
        p.y += .017*pinned - .152 * (1. - abs(u*2.)) * smoothstep(.78,1.,v);
        p.z = .097 + .105*folds*(1.-pinned) + .24*v*v*(1.+breeze);
        p.x += .032 * v * sin(clock+v*6.);
        vFold = .72 + .21*folds;
        vec4 world = instanceMatrix * vec4(p,1.);
        vPos = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
      fragmentShader: `
      uniform sampler2D standard;
      ${air}
      varying vec3 vPos;
      varying vec2 vUv;
      varying float vFold;
      void main() {
        vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
        vec3 view = normalize(cameraPosition-vPos);
        float roll = max(0.,dot(n, normalize(vec3(-.56,.38,.88))));
        float rim = pow(1.-clamp(abs(dot(n,view)),0.,1.),3.);
        vec3 dye = texture2D(standard, vUv).rgb;
        vec3 tint = mix(vec3(1.23,1.12,1.05),vec3(.52,.49,.63),night);
        vec3 c = dye * (.88 + .58 * roll) * vFold * tint + .006 * pow(roll,4.);
        c += vec3(.68,.49,.31) * rim * (.06 + dye.r);
        c += vec3(.37,.12,.03) * dye.r * exp(-abs(vPos.y-2.75));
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
        float lean = .072 * vUv.y * sin(flicker*13. + vUv.y*21.);
        float tip = smoothstep(-.042,.096,vUv.y);
        float core = length(vec2((vUv.x+lean)*(1.+.65*tip), (vUv.y-.011)*.39/flicker));
        vec3 ember = vec3(5.1,2.49,.76) * (1.-smoothstep(.012,.043,core));
        vec3 c = vec3(1.,.31,.055) * (exp(-5.6*r)*.13 + exp(-26.*r)*.76) * flicker;
        gl_FragColor = vec4(ember + c * (.77 + .61*night), 1.-smoothstep(.45,1.,r));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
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
      uniforms: { time, night, openings: atmosphere.openings },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
      varying float alpha;
      uniform float time;
      uniform sampler2D openings;
      void main(){
        vec3 p = position;
        p.x += .61*sin(.26*time+p.z*.79)+.12*cos(.91*time+p.y);
        p.y += .17*sin(.85*time+p.x*.87);
        p.z += .8*cos(.27*time+p.x);
        vec4 v = viewMatrix * vec4(p,1.);
        vec2 aperture = (p.xy + vec2(.565,.395)*(p.z+17.9))/vec2(10.4,14.)+vec2(.5,0.);
        float lit = textureLod(openings,aperture,1.8).r;
        alpha = (.14 + .93*lit) * smoothstep(1.1,3.7,-v.z)
          * (1.-smoothstep(7.,16.,-v.z)) * (.35+.65*pow(.5+.5*sin(3.*time+p.x*5.),4.));
        gl_Position = projectionMatrix * v;
        gl_PointSize = clamp((12.+5.*sin(position.y*23.))/max(.1,-v.z),1.,3.65);
      }`,
      fragmentShader: `
      varying float alpha;
      uniform float night;
      void main(){
        float k = 1.-smoothstep(.01,.5,length(gl_PointCoord-.5));
        gl_FragColor = vec4(mix(vec3(1.6,.92,.35),vec3(.28,.46,.83),night),k*alpha*mix(.67,.17,night));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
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
