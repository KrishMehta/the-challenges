import * as T from 'three';
import { air, type Air } from './air';
import { pose, stride, type Stance } from './stance';

const slots = 72;
const skin = /* glsl */ `
  uniform highp sampler2D bones;
  attribute vec4 bonesByVertex;
  attribute vec4 pivot;
  attribute vec4 dyes;
  attribute vec2 presence;
  varying float vOpacity;
  varying vec3 vTint;
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying float vSkin;
  mat4 joint(int id) {
    ivec2 p = ivec2(id * 3, gl_InstanceID);
    return transpose(mat4(texelFetch(bones,p,0), texelFetch(bones,p+ivec2(1,0),0),
      texelFetch(bones,p+ivec2(2,0),0),vec4(0.,0.,0.,1.)));
  }
  void main() {
    float u = bonesByVertex.z;
    mat4 local = u*joint(int(bonesByVertex.x)) + (1.-u)*joint(int(bonesByVertex.y));
    float c = cos(pivot.w), s = sin(pivot.w);
    mat3 r = mat3(c,0.,-s, 0.,1.,0., s,0.,c);
    vec3 rest = position;
    vec3 tint = color;
    vOpacity = presence.x;
    float style = presence.y;
    vSkin = 0.;
    if (bonesByVertex.w > 1.5) {
      tint *= dyes.w * mix(vec3(1.09,.82,.83),vec3(.91,1.07,1.23),style);
      rest.x *= 1. + .052*(dyes.w-.7);
      rest.y += (.037*style-.009)*smoothstep(1.65,1.76,rest.y);
      rest.z -= .041*style*smoothstep(.075,.152,rest.z);
    } else if (bonesByVertex.w > .5) {
      tint *= vec3(.98*dyes.z, .948*pow(dyes.z,1.22), .91*pow(dyes.z,1.46));
      rest.x *= 1. + .048*(dyes.w-.7) * smoothstep(1.53,1.62,rest.y);
      vSkin = 1.;
    } else {
      tint *= mix(vec3(.88,.91,1.04),vec3(1.09,.997,.86),style);
    }
    vTint = min(vec3(1.),tint);
    vNormal = r * mat3(local) * normal;
    vec3 posed = (local * vec4(rest, 1.)).xyz;
    posed.xz *= dyes.y;
    vPosition = r * posed * dyes.x + pivot.xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vPosition, 1.);
  }
`;
const sunlight = /* glsl */ `
  ${air}
  varying vec3 vTint;
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying float vSkin;
  varying float vOpacity;
  void main() {
    if(vOpacity < .999) {
      float coverage = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      if(coverage>vOpacity) discard;
    }
    vec3 n = normalize(vNormal);
    vec3 d = cameraPosition-vPosition;
    float dist = length(d);
    vec3 v = d/max(dist,.001);
    vec3 sun = normalize(vec3(.565,.395,-1.));
    float u = abs(mod(vPosition.x + (vPosition.z+17.9)*.565 + 5.2, 10.4)-5.2);
    float window = smoothstep(.02,.87,4.25-u) * (.58 + .42*smoothstep(.0,.42,abs(u-2.)));
    float key = max(0.,dot(n,sun)) * window;
    float fill = max(0.,dot(n,normalize(vec3(-.67,.38,.96))));
    float edge = pow(1.-abs(dot(v,n)),3.);
    float shine = pow(max(0.,dot(normalize(sun+v),n)),32.);
    vec3 sunColour = mix(vec3(1.2,.85,.54),vec3(.37,.51,1.),night);
    vec3 back = mix(vec3(.49,.57,.77),vec3(.67,.34,.17),night);
    vec3 irradiance = back * (.55 + .51*fill + .21*n.y) + sunColour * key * 1.19;
    vec3 light = vTint * vTint * irradiance;
    light *= mix(vec3(1.), vec3(.94,.84,.78),vSkin);
    light += sunColour * (.073 * shine * window + edge * .12 * key) * (1.-.62*vSkin);
    light *= .63 + .37 * smoothstep(.04,.51,vPosition.y);
    light = mix(light, vec3(dot(light,vec3(.229,.615,.156))), .16);
    light = haze(light,vPosition);
    gl_FragColor = vec4(light,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function section(
  group: T.Group,
  stream: DataView,
  cursor: number,
  broad: boolean,
  atmosphere: Air,
  distant = false
) {
  const n = stream.getUint32(cursor, true),
    m = stream.getUint32(cursor + 4, true);
  if (n > 8000 || m > 24000 || n === 0 || m === 0 || m % 3 !== 0) throw new Error('Invalid cadet data');
  const g = new T.InstancedBufferGeometry();
  const joints = new Float32Array(n * 4);
  const positions = new Float32Array(n * 3),
    normals = new Float32Array(n * 3),
    dye = new Float32Array(n * 3);
  cursor += 8;
  for (let i = 0; i < n; i++, cursor += 16) {
    for (let k = 0; k < 3; k++) {
      positions[3 * i + k] = stream.getInt16(cursor + 2 * k, true) / 16000;
      normals[3 * i + k] = stream.getUint8(cursor + 6 + k) / 127 - 1;
      dye[3 * i + k] = stream.getUint8(cursor + 9 + k) / 255;
    }
    for (let k = 0; k < 4; k++) joints[4 * i + k] = stream.getUint8(cursor + 12 + k) / (k === 2 ? 255 : 1);
  }
  g.setAttribute('position', new T.BufferAttribute(positions, 3));
  g.setAttribute('normal', new T.BufferAttribute(normals, 3));
  g.setAttribute('color', new T.BufferAttribute(dye, 3));
  g.setAttribute('bonesByVertex', new T.BufferAttribute(joints, 4));
  g.setIndex(new T.BufferAttribute(new Uint16Array(stream.buffer, cursor, m), 1));
  const pivots = new T.InstancedBufferAttribute(new Float32Array(slots * 4), 4).setUsage(T.DynamicDrawUsage);
  const dyes = new T.InstancedBufferAttribute(new Float32Array(slots * 4), 4).setUsage(T.DynamicDrawUsage);
  const presence = new T.InstancedBufferAttribute(new Float32Array(slots * 2), 2).setUsage(T.DynamicDrawUsage);
  g.setAttribute('presence', presence);
  g.setAttribute('pivot', pivots);
  g.setAttribute('dyes', dyes);
  g.instanceCount = 0;
  const palette = new Float32Array(stride * slots);
  const bones = new T.DataTexture(palette, stride / 4, slots, T.RGBAFormat, T.FloatType);
  const mat = new T.ShaderMaterial({
    uniforms: { bones: { value: bones }, ...atmosphere },
    vertexShader: skin,
    fragmentShader: sunlight,
    vertexColors: true,
    side: T.DoubleSide
  });
  const mesh = new T.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = distant ? 21 : 20;
  mesh.name = (distant ? 'Background' : 'Aisle') + (broad ? ' • broad cut' : ' • fitted cut');
  group.add(mesh);
  let count = 0;
  return {
    cursor: cursor + m * 2,
    submit(
      s: Stance,
      x: number,
      y: number,
      z: number,
      heading: number,
      scale: number,
      width: number,
      tone: number,
      hair: number,
      opacity: number,
      style: number
    ) {
      if (count >= slots) return;
      pivots.setXYZW(count, x, y, z, heading);
      dyes.setXYZW(count, scale, width, tone, hair);
      presence.setXY(count, opacity, style);
      pose(palette, count, broad, s);
      count++;
    },
    flush() {
      mesh.visible = count > 0;
      g.instanceCount = count;
      bones.needsUpdate = pivots.needsUpdate = dyes.needsUpdate = presence.needsUpdate = true;
      count = 0;
    }
  };
}

// Keep contact at the feet cheap and independent of the live shadow map.
// The elliptical weight follows each extra, including during side steps.
export function contactShadows(group: T.Group, night: T.IUniform<number>) {
  const m = new T.Matrix4();
  const shadows = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      uniforms: { night },
      transparent: true,
      depthWrite: false,
      vertexShader: `
      varying vec2 vUv;
      varying float alpha;
      void main(){
        alpha = instanceMatrix[1].y;
        vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position,1.);
      }`,
      fragmentShader: `
      uniform float night;
      varying vec2 vUv;
      varying float alpha;
      void main(){
        vec2 p = (vUv - vec2(.5,.84)) * vec2(2.,-4.);
        float f = max(0., 1.-length(p * vec2(1.6,3.1)));
        float l = smoothstep(-.13,.21,p.y) * (1.-smoothstep(2.31,3.26,p.y));
        float d = (1.-smoothstep(.055,.45,abs(p.x))) * l;
        gl_FragColor = vec4(.018,.009,.009,alpha*min(.72,.72*f + d*mix(.35,.23,night)));
      }`
    }),
    slots * 2
  );
  shadows.frustumCulled = false;
  shadows.name = 'Cadet contact shadows';
  shadows.renderOrder = -1;
  group.add(shadows);
  let n = 0;
  return {
    submit(x: number, y: number, z: number, k: number, opacity: number) {
      // The unused Y scale of this flat decal carries its opacity.
      m.makeScale(2, opacity, 4.04 * k);
      m.premultiply(matrix.makeRotationY(-0.514));
      m.setPosition(x - 0.675 * k, y + 0.004, z + 1.195 * k);
      shadows.setMatrixAt(n++, m);
    },
    flush() {
      shadows.count = n;
      shadows.instanceMatrix.needsUpdate = true;
      n = 0;
    }
  };
}
const matrix = new T.Matrix4();
