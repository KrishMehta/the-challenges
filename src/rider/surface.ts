import { ShaderChunk, type MeshStandardMaterial } from 'three';

/** The grazing part of the diffuse lobe is broader on skin, especially
 * in the red wavelengths. Keep the specular lobe and visibility tests
 * from the original GGX material. Works in the sun and in the viewer. */
export function skin(material: MeshStandardMaterial) {
  material.roughness = 0.501;
  material.normalScale.setScalar(0.49);
  material.normalMap?.repeat.set(2.67, 2.24);
  material.customProgramCacheKey = () => 'rider-skin';
  material.onBeforeCompile = shader => {
    const lights = ShaderChunk.lights_physical_pars_fragment.replace(
      'reflectedLight.directDiffuse += irradiance * diffuseBRDF',
      `float incidence = dot(geometryNormal,directLight.direction);
      vec3 spread = vec3(.29,.17,.11);
      vec3 transmitted = max(vec3(0.),incidence+spread)/(1.+spread);
      vec3 skinLight = mix(irradiance,transmitted*directLight.color,.56);
      reflectedLight.directDiffuse += skinLight * diffuseBRDF`
    );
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
        pores=vec2(position.x*147.,(position.y+.21*position.z)*129.);
        neckline=(1.-smoothstep(1.474,1.565,position.y)) * smoothstep(-.15,-.07,position.z);
      `
      );
    shader.fragmentShader =
      'varying vec3 cranium; varying float neckline; varying vec2 pores;\n' +
      shader.fragmentShader
        .replace('#include <lights_physical_pars_fragment>', lights)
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

        // Droplets stay on the same follicles as the head turns. Fade the
        // small ones by the projected size of their cell to avoid sparkle.
        vec2 cells = pores;
        vec3 seed = fract(floor(cells).xyx * vec3(.1031,.1030,.0973));
        seed += dot(seed,seed.yzx + 33.33);
        seed = fract((seed.xxy + seed.yzz) * seed.zyx);
        vec2 d = fract(cells) - (.168 + .664*seed.xy);
        d.y *= .76;
        float r = dot(d,d);
        float area = max(.001,length(fwidth(cells)));
        float drops = film * smoothstep(.57,1.,seed.z) * (1.-smoothstep(.14,.43,area));
        float bead = drops*(1.-smoothstep(.002,.026,r));
        roughnessFactor -= .055 * bead;
        diffuseColor.rgb *= 1. - .14*bead;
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
                           (d.x*tbn[0]+d.y*tbn[1])*(bead*4.1));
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
        glint += vec3(.76,.893,1.)*bead*(.01+.128*windowLight+.053*sky);
        outgoingLight = totalDiffuse + totalSpecular*(.58+.25*film+.17*lid) + totalEmissiveRadiance + fuzz + glint;
        #include <opaque_fragment>
      `
        );
  };
}

/** Clothes, hands and forearms use one atlas and one draw per garment.
 * Separate their response to the environment in the same material. */
export function trainingKit(material: MeshStandardMaterial) {
  material.customProgramCacheKey = () => 'rider-kit';
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
        vec2 st = vMapUv;
        float matte = step(.5,st.x)*step(st.x,.75)*step(.25,st.y)*step(st.y,.5);
        float uncovered = matte*smoothstep(.065,.16,vColor.r);
        float leather = step(st.x,.5)*step(st.y,.5)
                      + step(.75,st.x)*step(.25,st.y)*step(st.y,.5);
        float wool = step(.5,st.x)*step(st.x,.75)*step(st.y,.25);
        // Soft skylight through the outer layers of exposed skin.
        // Ink sits below that surface, so the sheen crosses it intact.
        float elevation = inverseTransformDirection(normal,viewMatrix).y;
        vec3 wrap = vec3(.224,.207,.184)*diffuseColor.rgb*(.88+.49*elevation);
        vec3 flesh = 1.13*totalDiffuse + .53*totalSpecular + wrap;
        // The oiled grain and knit pick up the cool overcast sky. The
        // grain is stronger on high, wet points of the shoulder panels.
        float grazing = pow(1.-abs(clamp(dot(normal,geometryViewDir),-1.,1.)),2.);
        float wet = 1.-smoothstep(.21,.63,roughnessFactor);
        vec3 overcast = vec3(.9,.95,1.)*(.002+.009*grazing);
        vec3 cloth = totalDiffuse*(1.+.24*leather+.21*wool)
                     + totalSpecular*(1.+.91*leather*(.4+wet))
                     + overcast*(.46*wool+leather*(.61+wet));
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
