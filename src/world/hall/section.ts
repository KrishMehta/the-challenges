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
  varying vec3 vFeature;
  varying float vStrand;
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
    float shape = fract(style*48.31);
    float eye = step(1.58,rest.y)*(1.-step(.5,bonesByVertex.w));
    vFeature = vec3(0.,0.,eye);
    vStrand = 0.;
    // Vary the profile, cheekbone span and jaw on the entire head before
    // posing so the lips, lids, eyes and hair stay registered.
    if (bonesByVertex.w>.5 || eye>.5) {
      float jaw = smoothstep(1.51,1.559,rest.y)*(1.-smoothstep(1.568,1.641,rest.y));
      float head = smoothstep(1.48,1.59,rest.y);
      rest.x *= 1. + .12*(shape-.5)*head + .159*(style-.5)*jaw;
      rest.z *= 1. + .128*(style-.5)*head;
      rest.y += .011*(shape-.5)*jaw;
    }
    if (bonesByVertex.w > 1.5) {
      float tone = .22 + .71*dyes.w;
      vec3 base = mix(vec3(1.,.89,.81),vec3(.81,1.,1.24),style);
      tint *= tone * (base + vec3(.04,.18,.23)*smoothstep(1.,2.,tone));
      float crown = smoothstep(1.674,1.788,rest.y);
      rest.x += .036*(shape-.5)*crown;
      rest.y += (.032*style-.014)*crown + .118*(shape-.62)*smoothstep(.056,.104,rest.z);
      rest.z += (.04*style-.014)*smoothstep(.048,.143,rest.z);
      vStrand = (position.x + .22*position.y + .38*(position.z+.06)*sin(position.x*24.))*921.;
      vFeature.y = 1.;
    } else if (bonesByVertex.w > .5) {
      float tone = .112+.884*dyes.z;
      tint *= vec3(.96*tone, .95*pow(tone,1.19), .94*pow(tone,1.39));
      vFeature.x = 1.;
    } else if (eye>.5) {
      tint *= .245 + .528*dyes.z;
    } else {
      tint = (tint+.024) * mix(vec3(.87,.91,1.11),vec3(1.17,1.04,.96),style);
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
  varying vec3 vFeature;
  varying float vStrand;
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
    vec3 fill = normalize(vec3(-.55,.43,1.08));
    vec3 sky = normalize(vec3(-1.12,.36,-.68));
    float skin = vFeature.x, hair = vFeature.y;
    float key = max(0.,dot(n,sun));
    float window = mix(.08 + .92*daylight(vPosition), .52, night);
    float diffuse = max(0.,dot(n,fill));
    float side = max(0.,dot(n,sky));
    float rim = pow(clamp(1.-abs(dot(v,n)),0.,1.),3.);
    float shine = pow(max(0.,dot(normalize(sun+v),n)),35.);
    float lobe = pow(max(0.,dot(normalize(fill+v),n)),23.);
    vec3 sunColour = mix(vec3(1.41,1.,.59),vec3(.32,.48,.89),night);
    vec3 lightFill = mix(vec3(.214,.292,.439),vec3(.51,.245,.13),night);
    vec3 reflected = mix(vec3(.247,.171,.129),vec3(.323,.405,.533),n.y*.5+.5);
    vec3 irradiance = reflected*(1.-.42*night) + diffuse*lightFill
      + vec3(.118,.17,.26)*side + sunColour*window*key;
    vec3 light = vTint * vTint * irradiance;
    light *= mix(vec3(1.),vec3(.87,.81,.78),skin);
    float strands = .137*sin(vStrand) + .072*sin(2.31*vStrand);
    light *= 1.+ hair*strands*(1.-smoothstep(1.5,3.5,fwidth(vStrand)));
    vec3 sheen = sunColour*window*(.046*shine+.09*key*rim)
      + lightFill*(.043*lobe+.023*diffuse*rim)
      + vec3(.025,.041,.072)*rim*side;
    light += sheen * (1.-.49*skin-.37*hair-.61*vFeature.z);
    light *= .58 + .42 * smoothstep(.03,.51,vPosition.y);
    light = mix(light, vec3(dot(light,vec3(.229,.615,.156))), .12);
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

// One receiver per cadet. Project the two planted soles separately inside
// it so a step can lift one contact without moving the other across the floor.
export function contactShadows(group: T.Group, atmosphere: Air, capacity: number) {
  const m = new T.Matrix4();
  const heading = new T.Matrix4().makeRotationY(-Math.atan(0.565));
  const plane = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.31);
  const feet = ['left', 'right'].map(name => {
    const data = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage);
    plane.setAttribute(name, data);
    return data;
  });
  const shadows = new T.InstancedMesh(
    plane,
    new T.ShaderMaterial({
      uniforms: { ...atmosphere },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
      attribute vec4 left;
      attribute vec4 right;
      varying vec3 world;
      varying vec3 nearLeft;
      varying vec3 nearRight;
      varying vec2 local;
      varying float alpha;
      vec3 sole(vec4 ankle, mat2 body, float side) {
        vec2 d = body * (world.xz - ankle.xy);
        // Match the toe angle in stance.ts. Offset from ankle to sole.
        d = mat2(.984, -.179*side, .179*side, .984) * d;
        d.y += .056;
        return vec3(d * vec2(6.6,3.53), ankle.z);
      }
      void main(){
        world = (instanceMatrix * vec4(position,1.)).xyz;
        float width = 2./length(instanceMatrix[0].xz);
        mat2 body = mat2(left.w,right.w,-right.w,left.w) * width;
        nearLeft = sole(left,body,-1.);
        nearRight = sole(right,body,1.);
        alpha = instanceMatrix[1].y;
        local = position.xz*vec2(2.,4.61);
        gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
      }`,
      fragmentShader: /* glsl */ `
      ${air}
      varying vec3 world;
      varying vec3 nearLeft;
      varying vec3 nearRight;
      varying vec2 local;
      varying float alpha;
      float foot(vec3 p) {
        return (1.-smoothstep(.19,1.,length(p.xy)))*p.z;
      }
      void main(){
        float contact = max(foot(nearLeft),foot(nearRight));
        float weight = 1.-smoothstep(.04,.78,length(local*vec2(.89,1.44)));
        float radius = .4+.13*local.y;
        float body = (1.-smoothstep(.1,radius,abs(local.x))) *
          smoothstep(-.13,.33,local.y)*(1.-smoothstep(2.27,3.59,local.y));
        body *= (.09+.37*daylight(world))*(1.-.5*night);
        float shadow = min(.92,.72*contact+.29*weight+.89*body);
        gl_FragColor = vec4(.001,.0009,.0016,alpha*shadow);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
    }),
    capacity
  );
  shadows.frustumCulled = false;
  shadows.name = 'Cadet contact shadows';
  shadows.renderOrder = -1;
  shadows.instanceMatrix.setUsage(T.DynamicDrawUsage);
  group.add(shadows);
  let n = 0;
  return {
    submit(
      x: number,
      y: number,
      z: number,
      yaw: number,
      width: number,
      opacity: number,
      boots: { point: T.Vector3 }[],
      p: Stance
    ) {
      const a = boots[0].point,
        b = boots[1].point;
      feet[0].setXYZW(n, a.x, a.z, 1 - 14 * (p.left.y - 0.089), Math.cos(yaw));
      feet[1].setXYZW(n, b.x, b.z, 1 - 14 * (p.right.y - 0.089), Math.sin(yaw));
      // The unused Y scale of this flat decal carries its opacity.
      m.makeScale(2 * width, opacity, 4.61 * width).premultiply(heading);
      m.setPosition(x, y + 0.004, z);
      shadows.setMatrixAt(n++, m);
    },
    flush() {
      shadows.count = n;
      shadows.instanceMatrix.needsUpdate = feet[0].needsUpdate = feet[1].needsUpdate = true;
      n = 0;
    }
  };
}
