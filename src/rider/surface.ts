import { ShaderChunk, type MeshStandardMaterial, type Vector3 } from 'three';
import { leatherColour } from '../world/albedo';

/** The grazing part of the diffuse lobe is broader on skin, especially
 * in the red wavelengths. Keep the specular lobe and visibility tests
 * from the original GGX material. Works in the sun and in the viewer. */
function skinLighting(weight: string) {
  return ShaderChunk.lights_physical_pars_fragment.replace(
    'reflectedLight.directDiffuse += irradiance * diffuseBRDF',
    `float incidence = dot(geometryNormal,directLight.direction);
      vec3 spread = vec3(.29,.17,.11);
      vec3 transmitted = max(vec3(0.),incidence+spread)/(1.+spread);
      vec3 skinLight = mix(irradiance,transmitted*directLight.color,${weight});
      reflectedLight.directDiffuse += skinLight * diffuseBRDF`
  );
}

export function skin(material: MeshStandardMaterial, wear: Vector3) {
  material.roughness = 0.501;
  material.normalScale.setScalar(0.49);
  material.normalMap?.repeat.set(2.67, 2.24);
  material.customProgramCacheKey = () => 'rider-skin';
  material.onBeforeCompile = shader => {
    shader.uniforms.wear = { value: wear };
    // Use the overall outline of the head for transmission. A tiny
    // concavity at the lips or between the teeth is not a silhouette.
    shader.vertexShader =
      'varying vec3 cranium; varying float neckline; varying vec2 pores;\n' +
      shader.vertexShader.replace(
        '#include <skinnormal_vertex>',
        `
        #include <skinnormal_vertex>
        vec3 radial=(position-vec3(0.,1.622,-.043))*vec3(1.36,.82,1.);
        cranium=normalMatrix*mat3(skinMatrix)*radial;
        pores=vec2((position.x+.29*position.z)*183.,(position.y+.21*position.z)*161.);
        neckline=(1.-smoothstep(1.474,1.565,position.y)) * smoothstep(-.15,-.07,position.z);
      `
      );
    shader.fragmentShader =
      'uniform vec3 wear; varying vec3 cranium; varying float neckline; varying vec2 pores;\n' +
      shader.fragmentShader
        .replace('#include <lights_physical_pars_fragment>', skinLighting('.56'))
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        // The face UVs run from temple to temple along v, hairline to
        // jaw along u. Slightly glossier lips, T-zone and lower lids.
        vec2 p = (vMapUv-vec2(.428,.419))*vec2(1.,1.5);
        vec2 eye = vec2(p.x-.017,abs(p.y)-.125);
        float lid = 1.-smoothstep(.005,.040,length(eye*vec2(1.,.48)));
        float lips = 1.-smoothstep(.027,.061,length((p-vec2(.28,0.))*vec2(1.,.43)));
        float face = 1.-smoothstep(.23,.44,length(p-vec2(.08,0.)));
        float tZone = 1.-smoothstep(.015,.12,length(vec2(.43*(p.x-.08),p.y)));
        float temple = 1.-smoothstep(.18,.29,abs(p.y));
        float forehead = smoothstep(.182,.24,vMapUv.x)*(1.-smoothstep(.31,.378,vMapUv.x));
        float cheek = 1.-smoothstep(.016,.066,length(vec2(p.x-.106,abs(p.y)-.173)));
        float film = max(.87*cheek,max(temple*forehead,.65*tZone));
        roughnessFactor += .054*(1.-face)-.093*film-.088*lips-.071*lid;

        // More red reaches the surface around the nose and cheekbones.
        // Leave teeth, undercuts and the darker vermilion edge intact.
        // On the bridge and around the nostrils, scatter a little of
        // the neighbouring pigment beneath the surface relief.
        float bridge = 1.-smoothstep(.021,.097,length(vec2((p.x-.146)*.61,p.y)));
        vec3 scatter = texture2D(map,vMapUv,2.48).rgb * diffuse * vColor.rgb;
        vec3 pigment = mix(diffuseColor.rgb,scatter,.49*bridge);
        float blush = dot(pigment,vec3(.24,.65,.11));
        float warmth = 1.-smoothstep(.29,.66,pigment.g/max(.01,pigment.r));
        pigment = mix(pigment,vec3(blush),.051+.115*warmth+.033*lips);
        pigment *= vec3(.854,.941,1.074);
        pigment *= mix(vec3(1.),vec3(1.075,.928,.921),cheek);
        diffuseColor.rgb = pigment*(1.-.38*neckline);
        roughnessFactor += .03*(1.-smoothstep(.08,.32,blush));
        float flush = wear.x * face;
        float warmthMask=1.-smoothstep(.031,.166,length(vec2((p.x-.127)*.963,(abs(p.y)-.152)*.79)));
        diffuseColor.rgb *= 1. + vec3(.054,-.061,-.046)*flush*(.41+1.13*warmthMask);
        roughnessFactor -= .061*film*flush;

        // Droplets stay on the same follicles as the head turns. Fade the
        // small ones by the projected size of their cell to avoid sparkle.
        vec2 cells = mat2(.927,.375,-.375,.927) * pores;
        cells += .28 * sin(cells.yx*vec2(1.23,.79));
        vec3 seed = fract(floor(cells).xyx * vec3(.1031,.1030,.0973));
        seed += dot(seed,seed.yzx + 33.33);
        seed = fract((seed.xxy + seed.yzz) * seed.zyx);
        vec2 d = mat2(.927,-.375,.375,.927)*(fract(cells) - (.187 + .626*seed.xy));
        d.y *= .89-.21*seed.x;
        float r = dot(d,d);
        float area = max(.001,length(fwidth(cells)));
        float drops = film * smoothstep(.53-.29*flush,1.,seed.z) * (1.-smoothstep(.14,.53,area));
        float size = .015 + .008*flush + .014*seed.y;
        float bead = drops*(1.-smoothstep(.0007,size,r));
        roughnessFactor -= .059 * bead;
        diffuseColor.rgb *= 1. - .24*bead;
      `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        // Use the fine relief of expression lines beneath the PBR pores.
        // Derivatives are bounded at seams and fade out in the distance.
        float detail = dot(sampledDiffuseColor.rgb,vec3(.26,.54,.20));
        vec2 slope = clamp(vec2(dFdx(detail),dFdy(detail)),vec2(-.11),vec2(.11));
        float proximity = 1.-smoothstep(1.75,3.35,length(vViewPosition));
        // Keep pore relief on the surface under grazing light, even
        // where two adjacent fragments have nearly identical albedo.
        normal = normalize(normal-vec3(slope,0.)*.58*proximity*face+
                           (d.x*tbn[0]+d.y*tbn[1])*(bead*4.6));
      `
        )
        .replace(
          '#include <opaque_fragment>',
          `
        // A soft sheen on vellus hairs as the silhouette approaches grazing.
        float grazing = pow(1.-saturate(dot(geometryViewDir,normal)),2.65);
        vec3 headNormal=normalize(cranium);
        float edge=1.-smoothstep(.12,.68,dot(headNormal,geometryViewDir));
        grazing*=edge;
        vec3 fuzz = sqrt(max(vec3(0.),totalDiffuse))*vec3(.19,.16,.14)*grazing;
        // Thin skin and peach fuzz admit a narrow band of backlight.
        #if NUM_DIR_LIGHTS > 0
          vec3 sun = directionalLights[0].direction;
          float toward = smoothstep(-.20,.49,dot(normal,sun));
          float spect = smoothstep(.44,.92,-dot(geometryViewDir,sun));
          fuzz += vec3(.151,.083,.032)*directionalLights[0].color*grazing*toward*spect;
        #endif
        // Diffuse skylight in the fine film of moisture, with a narrower
        // window reflection at the lower lid, lip and brow.
        vec3 trace = reflect(-geometryViewDir,normal);
        float sky = smoothstep(.0,.7,trace.y);
        vec2 top = (trace.xy - vec2(-.31,.49))*vec2(1.,1.6);
        float windowLight = exp2(-6.*dot(top,top))*smoothstep(.0,.58,trace.z);
        vec3 glint = vec3(.74,.876,1.)*(.008*sky + .044*windowLight)*(.45+.91*film+.82*lips+1.29*lid);
        glint *= 1.+.59*flush*film;
        float spec = smoothstep(-.011,.081,d.y-.47*d.x);
        glint += vec3(.76,.893,1.)*bead*spec*(.005+.153*windowLight+.072*sky)*(1.+.64*flush);
        outgoingLight = totalDiffuse + totalSpecular*(.58+.25*film+.17*lid) + totalEmissiveRadiance + fuzz + glint;
        #include <opaque_fragment>
      `
        );
  };
}

// A reflection of the high windows and the warmer bounce from the floor.
// Blur the vertical mullions with the material's roughness. The outdoor
// environment map supplies its own image-based lighting.
export const hallReflection = /* glsl */ `
  vec3 hallLight(vec3 N, vec3 V, float roughness) {
    #ifdef USE_ENVMAP
      return vec3(0.);
    #else
      vec3 ray = inverseTransformDirection(reflect(-V,N),viewMatrix);
      float front = smoothstep(.04,.66,-ray.z);
      vec2 wall = ray.xy/max(.31,-ray.z);
      float blur = .024 + roughness*roughness;
      float floorGlow = 1.-smoothstep(-.47,.09,ray.y);
      float doors = smoothstep(-.05-blur,.01+blur,wall.y)*(1.-smoothstep(.36-blur,.57+blur,wall.y));
      float panels = 1.-smoothstep(.36-blur*.4,.49+blur*.4,abs(fract(wall.x*3.07+.5)-.5));
      float arch = mix(panels,.76,smoothstep(.18,.66,roughness));
      vec3 daylight = vec3(.57,.734,.93);
      #if NUM_DIR_LIGHTS > 0
        daylight *= .32+.68*smoothstep(.56,5.47,directionalLights[0].color.r);
      #endif
      vec3 room = mix(vec3(.071,.079,.094),vec3(.128,.078,.043),floorGlow);
      room += daylight*front*doors*(.13+.87*arch);
      return room*(1.-.82*roughness);
    #endif
  }
`;

/** Clothes, hands and forearms use one atlas and one draw per garment.
 * Separate their response to the environment in the same material. */
export function trainingKit(material: MeshStandardMaterial, wear: Vector3) {
  material.customProgramCacheKey = () => 'rider-kit';
  material.onBeforeCompile = shader => {
    shader.uniforms.wear = { value: wear };
    shader.vertexShader =
      'varying vec3 kit;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nkit=position;');
    const lights =
      'uniform vec3 wear; varying vec3 kit; float uncovered;\n' + skinLighting('.56*uncovered') + hallReflection;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', leatherColour)
      .replace('#include <lights_physical_pars_fragment>', lights)
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        vec2 st = vMapUv;
        float matte = step(.5,st.x)*step(st.x,.75)*step(.25,st.y)*step(st.y,.5);
        uncovered = matte*smoothstep(.065,.16,vColor.r);
        float leather = step(st.x,.5)*step(st.y,.5)
                      + step(.75,st.x)*step(.25,st.y)*step(st.y,.5);
        float wool = step(.5,st.x)*step(st.x,.75)*step(st.y,.25);
        float embroidery = step(.5,st.x)*step(.5,st.y)*step(st.y,.875)*smoothstep(.049,.5,sampledDiffuseColor.r);
        float scales = step(.5,st.x)*step(.875,st.y);
        float iron = step(.25,st.x)*step(st.x,.5)*step(.758,st.y);
        float kitHeight=kit.y;
        float guard = iron*step(.416,kitHeight)*step(kitHeight,.624);
        float dust = (1.-smoothstep(.027,.184,kitHeight))*smoothstep(.21,.71,sampledDiffuseColor.r);
        // The shoulder blades and outside of each pad pick up pale
        // scuffs. Use the rest mesh so the pattern bends with the cloth.
        vec3 shoulder=(vec3(abs(kit.x),kit.y,kit.z)-vec3(.154,1.336,.055))*vec3(7.,8.,9.);
        float scrape=wear.y*(1.-smoothstep(.37,1.26,length(shoulder)));
        scrape += wear.z*guard*(.32+.68*smoothstep(.04,.144,abs(kit.x)));
        float grain=smoothstep(.23,.69,sampledDiffuseColor.r+.24*roughnessFactor);
        // Rolled edge, raised centre and paired grooves on each knee plate.
        vec2 plate = (st - vec2(.375,.878906))*vec2(8.,8.258);
        float chevron = plate.y - abs(plate.x)*.469;
        float groove = min(abs(chevron-.094),abs(chevron-.296));
        float pitch = clamp(fwidth(chevron),.006,.256);
        float taper = 1.-smoothstep(.673,.91,abs(plate.x));
        float cut = guard*taper*(1.-smoothstep(.008,.021+pitch,groove))*.043/(.043+pitch);
        float edge = abs(max(abs(plate.x),abs(plate.y))-.907);
        float rim = guard*(1.-smoothstep(.004,.017+pitch,edge))*.053/(.053+pitch);
        // The same pigment response and diffuse wrap as the head. The ink
        // lies below the surface, so the sheen passes over it unchanged.
        vec3 pigment = diffuseColor.rgb;
        float warmth = 1.-smoothstep(.29,.66,pigment.g/max(.01,pigment.r));
        float blush = dot(pigment,vec3(.24,.65,.11));
        vec3 tone = mix(pigment,vec3(blush),.078+.147*warmth)*vec3(.828,.981,1.064);
        diffuseColor.rgb = mix(pigment,tone,uncovered);
        roughnessFactor = mix(roughnessFactor,.518+.33*(roughnessFactor-.68),uncovered);
        diffuseColor.rgb *= 1.+1.48*embroidery+.42*scales-.43*cut;
        diffuseColor.rgb += vec3(.145,.087,.042)*rim + vec3(.018,.012,.009)*dust;
        float chalk=scrape*grain;
        diffuseColor.rgb += vec3(.072,.054,.036)*chalk;
        roughnessFactor += .16*chalk;
        roughnessFactor -= .071*wear.x*uncovered;
        diffuseColor.rgb *= 1.-.184*wear.x*wool;
        roughnessFactor += .059*leather*smoothstep(.27,.41,roughnessFactor) + .088*guard + .122*dust;
      `
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        #include <normal_fragment_maps>
        float ridge = taper * smoothstep(.0,.067,abs(plate.x)) * (1.-smoothstep(.14,.39,abs(plate.x)));
        float crown = .15*guard*ridge*sign(plate.x);
        if(guard > .5) normal = normalize(normal + crown*tbn[0] - .164*cut*tbn[1]);
      `
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        float grazing = pow(1.-saturate(dot(normal,geometryViewDir)),2.);
        float wet = 1.-smoothstep(.21,.61,roughnessFactor);
        vec3 reflected = hallLight(normal,geometryViewDir,roughnessFactor);
        vec3 fuzz = sqrt(max(vec3(0.),totalDiffuse))*vec3(.154,.132,.113)*grazing;
        vec3 flesh = totalDiffuse + .655*totalSpecular + fuzz + reflected*.021;
        // Tight highlights roll over the burnished panels, softer ones
        // over the leather gloves. The weave has a wide grazing sheen.
        vec3 glint = mix(vec3(.032+.145*grazing),diffuseColor.rgb,metalnessFactor);
        float finish = .21 + leather*(.55+.48*wet) + .27*matte + .89*metalnessFactor;
        vec3 lift = diffuseColor.rgb*(.124*leather+.084*wool+.148*embroidery+.072*matte+.147*scales);
        vec3 cloth = lift + totalDiffuse*(1.+.21*leather+.24*wool)
                     + totalSpecular*(.82+.24*leather+.34*wet-.26*guard)
                     + reflected*glint*finish
                     + vec3(.012,.013,.015)*wool*(.06+grazing);
        outgoingLight = mix(cloth,flesh,uncovered)+totalEmissiveRadiance;
        #include <opaque_fragment>
      `
      );
  };
}

/** Each eye is a curved cap fitted to the surrounding lids. The gaze
 * deforms the cap normals so a reflection travels across the iris
 * independently of the pigment below it. */
export function cornea(material: MeshStandardMaterial) {
  material.roughness = 0.203;
  material.customProgramCacheKey = () => 'rider-cornea';
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        vec2 centre = vMapUv.x<vMapUv.y ? vec2(.291,.709) : vec2(.709,.291);
        vec2 disc = (vMapUv-centre)/.127;
        float radial = length(disc);
        float iris = 1.-smoothstep(.94,1.05,radial);
        // The sclera is off-white. An optically deeper iris catches
        // more of the sky through its lower half, beneath the upper lid.
        float shade = .93-.263*smoothstep(1.02,1.74,radial);
        float rim = smoothstep(.73,.98,radial);
        float light = (.88 + .91*smoothstep(-.38,.77,disc.y))*(1.-.55*rim);
        diffuseColor.rgb *= mix(vec3(.99,1.056,1.057)*shade,vec3(.79,.976,1.22)*light,iris);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.24,.65,.11))),.13*iris);
      `
      )
      .replace(
        '#include <opaque_fragment>',
        `
        vec3 glance = reflect(-geometryViewDir,normal);
        // Two adjacent high panes in the cornea. Keep the reflection
        // moving independently of the pigment and integrate its area over
        // the pixel footprint to retain a catchlight during a fast turn.
        vec2 lens = mix(glance.xy,disc*vec2(1.31,-1.31),.34);
        vec2 dx = fwidth(lens);
        float footprint = min(.63,dot(dx,dx)*.094);
        vec2 a = (lens-vec2(-.369,.109))*vec2(1.2,.88);
        vec2 b = (lens-vec2(-.187,.157))*vec2(1.33,1.);
        float spot = 1.79*exp(-dot(a,a)/(.013+footprint))/(1.+footprint/.013)
                   + .32*exp(-dot(b,b)/(.006+footprint))/(1.+footprint/.006);
        float sky = smoothstep(-.09,.43,glance.y);
        float opening = smoothstep(.06,.68,glance.z);
        float dawn = exp2(-18.*(glance.y-.17)*(glance.y-.17))*opening;
        vec3 reflection = vec3(.017,.022,.034)*sky + vec3(.011,.012,.013)*dawn
                        + vec3(1.,1.,.96)*spot*opening;
        vec3 whiteBounce = diffuseColor.rgb*vec3(.145,.146,.159)*(1.-iris);
        outgoingLight = totalDiffuse + whiteBounce + min(totalSpecular,vec3(.078))*.41 +
                        mix(.23,1.,iris)*reflection;
        #include <opaque_fragment>
      `
      );
  };
}
