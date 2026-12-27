import * as T from 'three';
import { bay, endWall } from './masonry';

// Blur the masonry once in the plane of the openings. Each of the seven bays
// repeats the same lancets, door posts and curved spandrels.
export function sunlight(night: T.IUniform<number>) {
  const w = 192,
    h = 256;
  const mask = new Uint8Array(w * h);
  const smooth = T.MathUtils.smoothstep;
  const { abs, max, hypot } = Math;
  for (let row = 0; row < h; row++)
    for (let col = 0; col < w; col++) {
      const x = abs(((col + 0.5) / w - 0.5) * bay),
        y = ((row + 0.5) / h) * 14;
      const above = max(0, y - 6.82);
      const outer = 5.33 - hypot(x + 1.33, above);
      const lintel = abs(y - 4.14) - 0.13;
      const posts = abs(x - 2) - 0.27;
      const inner = abs(hypot(x + 4.1, above) - 6.05) - 0.19;
      const lights = abs(hypot(abs(x - 3) + 2.65, above) - 3.61) - 0.13;
      const crown = abs(hypot(x + 0.83, max(0, y - 4.1)) - 2.61) - 0.1;
      const wheel = abs(hypot(x, y - 8.21) - 1.43) - 0.08;
      const petal = abs(hypot(x, abs(y - 8.21) - 0.69) - 0.595) - 0.043;
      const side = abs(hypot(x - 0.69, y - 8.21) - 0.595) - 0.043;
      const cap = Math.min(outer, posts, lintel, inner, lights, crown, wheel, petal, side);
      const low = x > 2 ? smooth(y, 0.92, 1.09) : 1;
      const transmission = 0.55 + 0.45 * smooth(-x, -4, -1);
      mask[row * w + col] = Math.round(255 * smooth(cap, -0.21, 0.16) * low * transmission);
    }
  const openings = new T.DataTexture(mask, w, h, T.RedFormat);
  openings.wrapS = T.RepeatWrapping;
  openings.magFilter = T.LinearFilter;
  openings.minFilter = T.LinearMipmapLinearFilter;
  openings.generateMipmaps = true;
  openings.needsUpdate = true;
  return { night, openings: { value: openings }, airTime: { value: 0 }, detail: { value: 1 } };
}
export type Air = ReturnType<typeof sunlight>;

// Integrate scattering only beyond the two fighters. Samples remain fixed in
// screen space to avoid flicker. Short views and the mobile tier are cheaper.
export const air = /* glsl */ `
  uniform float night;
  uniform float airTime;
  uniform float detail;
  uniform sampler2D openings;
  vec2 aperture(vec3 p) {
    return (p.xy + vec2(.565,.395)*(p.z+${endWall.toFixed(2)})) / vec2(${bay},14.) + vec2(.5,0.);
  }
  float daylight(vec3 p) {
    return texture2D(openings,aperture(p)).r;
  }
  vec3 haze(vec3 colour, vec3 p) {
    vec3 ray = p - cameraPosition;
    float dist = length(ray);
    if(dist < 3.4) return colour;
    vec3 dir = ray / dist;
    float facing = max(0., dot(dir, normalize(vec3(.565,.395,-1.))));
    float nearView = smoothstep(3.4,12.,dist);
    float fade = 1.-exp(-.045*(dist-3.4));
    float gray = dot(colour,vec3(.25,.63,.12));
    colour = mix(colour, vec3(gray), .29*nearView);
    vec3 base = mix(vec3(.104,.081,.067),vec3(.013,.016,.025),night);
    vec3 glow = mix(vec3(1.,.695,.375),vec3(.135,.26,.55),night);
    float scatter = 0.;
    float strength = .33 + 1.04*facing*facing + 2.44*pow(facing,18.);
    if(detail > .5 && night < .98) {
      float end = min(dist, 22.);
      float rand = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      vec2 loc = aperture(cameraPosition);
      vec2 stepRay = (aperture(cameraPosition + dir * end) - loc) / 14.;
      float lod = max(0., log2(max(.01, length(stepRay * vec2(192.,256.)))) - .71);
      loc += stepRay * (.31 + .38*rand);
      for(int i=0; i<14; i++) {
        float trans = textureLod(openings,loc,lod).r;
        scatter += trans * (.71*trans+.29);
        loc += stepRay;
      }
      float dust = .84 + .16*sin(.69*p.x + .32*p.y + .15*airTime);
      scatter *= (.0087/14.) * dust * end * smoothstep(3.4,9.,dist);
    } else {
      scatter = .035 * nearView;
    }
    colour = mix(colour,base,fade*.7);
    return colour + glow * (scatter * strength + .024 * fade * facing);
  }
`;

// Torchlight is local to the fluted columns. Baking it into the room's shader
// avoids forty point lights in the skinned materials.
export function illuminate(material: T.MeshBasicMaterial, atmosphere: Air) {
  material.fog = false;
  material.customProgramCacheKey = () => 'sparring-hall-masonry';
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, atmosphere);
    shader.vertexShader =
      'varying vec3 locationInHall;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
        #include <project_vertex>
        locationInHall = (modelMatrix * vec4(position,1.)).xyz;
      `
      );
    shader.fragmentShader =
      'varying vec3 locationInHall;\n' +
      air +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec3 p = locationInHall;
        float bayX = abs(mod(p.x + 5.2,10.4)-5.2);
        float strip = p.z > 0. ? min(5.2-bayX,abs(bayX-2.46)) : 5.2-bayX;
        vec3 lamp = vec3(strip,p.y-2.65,abs(p.z)-15.54);
        if (p.z > 0. && bayX < 3.4) lamp.z = p.z - 16.65;
        if (abs(p.x) > 33.) lamp = vec3(mod(p.z+5.2,10.4)-5.2,p.y-3.,abs(p.x)-34.6);
        float pool = 1./(1. + 2.4*dot(lamp,lamp));
        outgoingLight *= vec3(.69,.77,.87) + .55 * daylight(p) * vec3(1.,.83,.61);
        outgoingLight += vec3(1.,.37,.094) * pool * (.28 + .72*night)
          * (.91 + .07*sin(airTime*7.63+p.x*.4));
        outgoingLight = haze(outgoingLight,p);
        #include <opaque_fragment>
      `
      );
  };
}
