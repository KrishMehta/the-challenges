import { ShaderChunk, type MeshStandardMaterial } from 'three';

// Shadowed direct lighting for cylindrical fibres. The two elongated highlights
// sit at different offsets along a strand. The broader one picks up the dye.
// vMapUv.y runs from root to tip throughout the hair atlas.
const scattering = /* glsl */ `
varying vec3 capNormal;
vec3 fibre;
float fibreVariation;
float freeEnds;

void strandLight(const in IncidentLight light, const in vec3 position,
    const in vec3 N, const in vec3 V, const in vec3 coat,
    const in PhysicalMaterial m, inout ReflectedLight result) {
  vec3 L = light.direction;
  vec3 H = normalize(L + V);
  float LN = dot(L, N);
  float LT = dot(L, fibre);
  float HT = dot(H, fibre);
  float HN = dot(H, N);
  float wrap = saturate(.36 + .64 * LN);
  float cylindrical = sqrt(max(.001, 1. - LT*LT));
  float diffuse = wrap * (.63 + .37 * cylindrical);
  float shine = HT + (.096 + .14 * fibreVariation) * HN;
  float tint = HT - (.17 - .18 * fibreVariation) * HN;
  float gloss = exp2(-126. * shine * shine);
  float secondary = exp2(-40. * tint * tint);
  float rim = 1. - min(1., abs(dot(N, V)));
  float scatter = (freeEnds + .52 * rim * rim) * max(.0, -LN + .24);
  vec3 pigment = sqrt(max(vec3(.0001), m.diffuseColor));
  vec3 sheen = gloss * .016 + secondary * (.009 + .073 * pigment);
  vec3 through = (.002 + .047 * pigment) * scatter;
  result.directSpecular += light.color * sheen * wrap * (.87 + fibreVariation);
  result.directDiffuse += light.color * (m.diffuseColor * RECIPROCAL_PI * diffuse + through);
}
#undef RE_Direct
#define RE_Direct strandLight
`;

// Thin ribbons can cross a multisampled pixel without covering its
// centre. Interpolate inside the triangle so those samples cannot see
// a neighbouring strip from the atlas.
function centroid(chunk: string) {
  return chunk.replaceAll('varying ', 'centroid varying ');
}

/** Keep the existing skinned glTF material, maps, shadow and fog passes. */
export function dressHair(material: MeshStandardMaterial) {
  material.transparent = true;
  material.alphaToCoverage = true;
  material.alphaTest = 0.07;
  material.forceSinglePass = true;
  material.onBeforeCompile = shader => {
    shader.vertexShader =
      'varying vec3 capNormal;\n' +
      shader.vertexShader
        .replace('#include <uv_pars_vertex>', centroid(ShaderChunk.uv_pars_vertex))
        .replace(
          '#include <skinnormal_vertex>',
          /* glsl */ `
        #include <skinnormal_vertex>
        vec3 root = (position - vec3(0.,1.657,-.039)) * vec3(1.28,1.,.94);
        capNormal = normalize(normalMatrix * mat3(skinMatrix) * root);
      `
        );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <uv_pars_fragment>', centroid(ShaderChunk.uv_pars_fragment))
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + scattering)
      .replace(
        '#include <alphatest_fragment>',
        /* glsl */ `
        float wisp = vMapUv.x < .019 ? 1. : 0.;
        float closeUp = 1. - smoothstep(.42,1.87,length(vViewPosition));
        float veil = vMapUv.x > .35 && vMapUv.x < .625 ? 1. : 0.;
        float loose = vMapUv.x > .2 && vMapUv.x < .35 ? 1. : 0.;
        if (vMapUv.x > .75) diffuseColor.a *= smoothstep(.025, .113, vMapUv.y);
        if (vMapUv.x > .20 && vMapUv.x < .75) {
          diffuseColor.a *= smoothstep(.022, .155, vMapUv.y);
          // Let skylight through loose strata while keeping the base opaque.
          diffuseColor.a *= vMapUv.x < .35 ? .853 : .764;
        }
        freeEnds = (1. - diffuseColor.a) * .17;
        // Both coverage and normal blending use alpha. Split the
        // attenuation across those two operations.
        diffuseColor.a = sqrt(smoothstep(alphaTest, .96, diffuseColor.a));
        diffuseColor.a *= mix(1.,.58*closeUp,wisp);
        diffuseColor.a *= mix(1.,.63+.31*closeUp,veil);
        if (diffuseColor.a <= .052) discard;
        diffuseColor.rgb *= 1.45;
      `
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        #include <normal_fragment_maps>
        normal = normalize(mix(normal,normalize(capNormal),.19+.31*veil+.19*wisp));
        fibre = tbn[1] * inversesqrt(max(.000001, dot(tbn[1], tbn[1])));
        fibreVariation = clamp(1.18*(sampledDiffuseColor.g - .41), -.40, .50);
      `
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        outgoingLight -= .44 * reflectedLight.indirectSpecular;
        #if NUM_DIR_LIGHTS > 0
          // Light passes between strays even if the denser locks below
          // them already cast a solid shadow. Fade it towards the roots.
          vec3 crown = normalize(capNormal);
          vec3 key = directionalLights[0].direction;
          float sky = smoothstep(-.78, .78, crown.y);
          float band = dot(fibre, normalize(geometryViewDir + vec3(.36,.53,.1)));
          float gloss = exp2(-12. * band * band);
          float strand = clamp(.85 + 1.6*fibreVariation, .08, 1.6);
          outgoingLight += vec3(.0061,.0068,.0077)*strand*sky*(.25+1.03*gloss);
          float rim = 1. - smoothstep(.045,.56 + freeEnds*.78,abs(dot(crown,geometryViewDir)));
          vec2 axis = key.xy * vec2(1., .72);
          float side = dot(crown.xy,axis) / max(.12,length(axis));
          float toward = smoothstep(.08,.91,side);
          float behind = smoothstep(.20,.87,-dot(key,geometryViewDir));
          float luma = clamp(.29 + 1.98*fibreVariation + 2.13*freeEnds, .06, 1.);
          vec3 transmitted = directionalLights[0].color * vec3(.71,.691,.648);
          float glow = behind * toward * rim * luma * luma;
          // Dark clumps absorb much more light than isolated fibres.
          float pigment = smoothstep(.002, .092, diffuseColor.r);
          // At full-body distance the last flyaway occupies a fraction of
          // one pixel. Soften isolated specular peaks as fibres merge.
          float scatter = (.021 + .74*freeEnds) * (.42 + .85*pigment);
          scatter += (.017*wisp + .042*veil) * strand;
          outgoingLight += transmitted * glow * scatter * (.55+.74*strand) * (.48+.52*closeUp);
          // Overcast daylight on the raised, reflective surfaces of each
          // lock. A stray that rises above the crown catches the low sun.
          float ridge = smoothstep(.54,.97,dot(normal,normalize(vec3(-.35,.38,1.))));
          float comb = exp2(-38.*band*band)*sky*strand*strand;
          vec3 tint = vec3(.87,.92,1.)*.009 + .071*diffuseColor.rgb;
          outgoingLight += tint*(.24+ridge)*comb;
          float lifted = smoothstep(.44,.89,crown.y);
          float mantle = (.18 + .43*strand) * rim * (.41+.59*lifted);
          outgoingLight += vec3(.022,.021,.022) * mantle * closeUp;
          outgoingLight += transmitted * behind * lifted * toward * (.38+freeEnds) *
            (.009 + .024*pigment) * strand*strand * (.34+gloss);
          outgoingLight += vec3(.02,.019,.018) * wisp * (rim + .17*sky) * strand * closeUp;
        #endif
        // Keep the low sun from turning subpixel flyaways into
        // isolated bright points as the camera tracks the fight.
        float peak = max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
        float soften = wisp*2.61 + veil*1.21 + loose*.51;
        outgoingLight /= 1.+soften*max(0.,peak-.164*closeUp);
        #include <opaque_fragment>
      `
      );
  };
  material.customProgramCacheKey = () => 'rider-fibres';
}
