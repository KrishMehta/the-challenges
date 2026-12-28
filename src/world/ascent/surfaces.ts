// Adapted from The Gauntlet. Code © 2026 Krish Mehta (MIT). Asset credits in ASCENT.md.
import * as T from 'three';

import type { Paint } from './kit';
import { posts } from './layout';

// Recess the paving along the view ray without raising the walking surface.
// The mortar, normal map and grit are all sampled at the same intersection.
function paving(material: T.MeshStandardMaterial, height: T.Texture, quality: T.Uniform<number>) {
  material.customProgramCacheKey = () => 'court-paving';
  material.onBeforeCompile = shader => {
    shader.uniforms.cobbles = { value: height };
    shader.uniforms.quality = quality;
    const vary = 'varying vec2 court;\n';
    shader.vertexShader =
      vary + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ncourt = position.xz;');
    shader.fragmentShader =
      vary +
      'uniform sampler2D cobbles; uniform float quality;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
        vec2 st=vMapUv, dx=dFdx(st), dy=dFdy(st);
        float h=textureGrad(cobbles,st,dx,dy).r;
        float nearField=1.-smoothstep(5.,10.7,length(vViewPosition));
        if(quality>1.5){
          vec3 ray=normalize(vViewPosition)*getTangentFrame(-vViewPosition,normalize(vNormal),vMapUv);
          vec2 shift=ray.xy*(.00117*nearField*smoothstep(.035,.254,ray.z)/max(.21,ray.z));
          float last=h-1.;
          for(int i=1;i<=8;i++){
            if(nearField<=0.) break;
            st-=shift;
            h=textureGrad(cobbles,st,dx,dy).r;
            float hit=h+float(i)*.125-1.;
            if(hit>=0.){
              float excess=hit/max(.00001,hit-last);
              st+=shift*excess;
              h=1.-(float(i)-excess)*.125;
              break;
            }
            last=hit;
          }
        }
        vec4 sampledDiffuseColor=textureGrad(map,st,dx,dy);
        diffuseColor*=sampledDiffuseColor;
      `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          /* glsl */ `
        #include <roughnessmap_fragment>
        float rim=smoothstep(.06,.86,h);
        float moss=smoothstep(.002,.069,sampledDiffuseColor.g-sampledDiffuseColor.r);
        float glaze=texture2D(cobbles,vMapUv*.367+vec2(.61,.75)).r;
        float rain=(1.-smoothstep(.215,.61,glaze))*(1.-.47*rim)*(1.-moss);
        vec3 mortar=vec3(.485,.561,.632);
        vec3 stone=vec3(1.015,1.115,1.203);
        // The cadence of boots polishes the route to the take-off line.
        float tread=1.-smoothstep(.29,1.63,abs(court.x+.18*(glaze-.5)));
        diffuseColor.rgb*=mix(mortar,stone,rim)*(1.-.29*rain);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.72+vec3(.041,.039,.035),tread);
        roughnessFactor=mix(.66-.135*rim,.305,rain)+.21*moss-.034*tread;
      `
        )
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `
        vec3 n=textureGrad(normalMap,st,dx,dy).xyz*2.-1.;
        n.xy*=normalScale*(1.04-.67*rain);
        normal=normalize(tbn*n);
      `
        )
        .replace(
          '#include <aomap_fragment>',
          /* glsl */ `
        // The joints see less sky. A low light also catches the lip
        // of the next stone before reaching the bottom of a furrow.
        float sky=.65+.35*smoothstep(.05,.56,h);
        reflectedLight.indirectDiffuse*=sky;
        reflectedLight.indirectSpecular*=sky;
        #if NUM_DIR_LIGHTS > 0
          vec3 sun=directionalLights[0].direction*tbn;
          float rise=textureGrad(cobbles,st+.015*sun.xy,dx,dy).r;
          float lee=1.-.415*smoothstep(.22,.58,rise-h);
          // Low skips the shadow map. Project the parapet and its two
          // posts onto the court, softening their edges with distance.
          if(quality<.5){
            vec3 source=directionalLights[0].direction*mat3(viewMatrix);
            vec2 slope=source.yz/max(.1,source.x);
            float along=court.y+slope.y*(2.84-court.x);
            float wall=(1.-smoothstep(.48,.58,slope.x*(2.84-court.x)))*smoothstep(1.21,1.34,along);
            float gap=${posts.rightFlag[0]}-court.x;
            float blur=.036+.026*gap;
            float line=court.y+slope.y*gap;
            float mast=1.-smoothstep(.051,.097+blur,abs(line-${posts.rightFlag[1]}));
            float fire=court.y+slope.y*(${posts.rightFire[0]}-court.x);
            float iron=1.-smoothstep(.08,.129+blur,abs(fire-${posts.rightFire[1]}));
            iron*=1.-smoothstep(1.41,1.58,gap*slope.x);
            lee*=1.-max(.79*wall,max(.7*mast,.67*iron));
          }
          reflectedLight.directDiffuse*=lee;
          reflectedLight.directSpecular*=lee;
        #endif
      `
        )
        .replace(
          '#include <opaque_fragment>',
          /* glsl */ `
        float side=min(court.x+3.76,2.92-court.x);
        float shade=.39+.61*smoothstep(.0,1.15,side);
        shade*=1.-.42*smoothstep(5.9,8.3,court.y-.52*court.x);
        float d=min(length(court-vec2(${posts.leftFire})),length(court-vec2(${posts.leftFlag})));
        d=min(d,length(court-vec2(${posts.rightFlag})));
        shade*=.26+.74*smoothstep(.22,.76,d);
        shade*=.57+.43*smoothstep(.0,.56,abs(court.y+2.65));
        outgoingLight*=shade;
        #include <opaque_fragment>
      `
        );
  };
}

const metal = /* glsl */ `
  float rust=smoothstep(.078,.42,sampledDiffuseColor.r-sampledDiffuseColor.b);
  float grain=texture2D(map,vMapUv*vec2(5.76,3.45)+.18).g;
  vec3 patina=mix(vec3(.48,.513,.558),sampledDiffuseColor.rgb,rust*.58);
  vec3 tint=diffuse*vColor.rgb;
  float brass=smoothstep(.16,.48,diffuse.r-diffuse.b);
  diffuseColor.rgb=tint*mix(patina,vec3(.86,.668,.455)*(1.-.47*rust),brass)*(.74+grain*.89);
  roughnessFactor=clamp(.308-.16*grain+.232*rust-.059*brass,.225,.62);
  metalnessFactor=.83-.21*rust;
`;

const timber = /* glsl */ `
  float worn=smoothstep(.043,.19,sampledDiffuseColor.g);
  float fibre=texture2D(map,vMapUv*vec2(4.19,1.87)+.37).r;
  diffuseColor.rgb*=mix(vec3(.57,.49,.41),vec3(1.42,1.17,.91),worn)*(.77+min(.64,1.86*fibre));
  roughnessFactor=clamp(.81-.37*worn-.32*fibre,.35,.89);
`;

const masonry = /* glsl */ `
  float wear=smoothstep(.082,.28,sampledDiffuseColor.g);
  float speck=texture2D(map,vMapUv*3.97+.116).g;
  diffuseColor.rgb*=mix(vec3(.67,.77,.925),vec3(1.23,1.17,1.08),wear)*(.74+1.46*speck);
  roughnessFactor=clamp(.78-.28*wear-.33*speck,.36,.87);
`;

function finish(material: T.MeshStandardMaterial, name: string, code: string) {
  material.customProgramCacheKey = () => 'mountain-' + name;
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <metalnessmap_fragment>',
      '#include <metalnessmap_fragment>\n' + code
    );
    if (name === 'metal') {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        /* glsl */ `
          vec3 reflection=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
          float horizon=1.-smoothstep(.047,.55,abs(reflection.y+.061));
          vec3 snow=mix(vec3(.055,.092,.145),vec3(.166,.102,.048),smoothstep(-.68,.83,reflection.x));
          outgoingLight+=snow*horizon*(diffuseColor.rgb*1.42+vec3(.037));
          #include <opaque_fragment>
        `
      );
    }
  };
}

// Keep the roots fixed in both the colour pass and the sun's depth pass.
function grasses(material: T.MeshStandardMaterial, wind: T.IUniform<number>) {
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
  for (const m of [material, depth]) {
    m.customProgramCacheKey = () => 'court-grass';
    m.onBeforeCompile = shader => {
      shader.uniforms.wind = wind;
      shader.vertexShader =
        'uniform float wind;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          float gust=sin(position.x*1.86+position.z*.912-wind*2.73);
          gust+=.45*sin(position.x*8.73+position.z*4.12-wind*4.21);
          transformed.xz+=uv.y*vec2(.39+gust,.27*gust-.19);
        `
        );
    };
  }
  return depth;
}

export function weathering(mat: Paint, height: T.Texture, wind: T.IUniform<number>) {
  const quality = new T.Uniform(0);
  paving(mat.cobble, height, quality);
  for (const m of [mat.brass, mat.iron, mat.forge]) finish(m, 'metal', metal);
  for (const m of [mat.timber, mat.bark]) finish(m, 'timber', timber);
  for (const m of [mat.granite, mat.stone]) finish(m, 'stone', masonry);
  mat.paint.emissive.setHex(0xffbe60);
  mat.paint.emissiveIntensity = 0.124;
  mat.fern.alphaTest = 0.39;
  mat.fern.alphaToCoverage = true;
  mat.fern.customProgramCacheKey = () => 'court-fern';
  mat.fern.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      /* glsl */ `
        #if NUM_DIR_LIGHTS > 0
          float transmission=saturate(-dot(normal,directionalLights[0].direction));
          outgoingLight+=diffuseColor.rgb*vec3(1.12,.91,.54)*(.47+.85*transmission);
        #endif
        #include <opaque_fragment>
      `
    );
  };
  return { quality, height, grassDepth: grasses(mat.leaf, wind) };
}
