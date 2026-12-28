import { BackSide, BoxGeometry, Mesh, RepeatWrapping, ShaderMaterial, TextureLoader, type Texture } from 'three';

export const asset = (name: string) => import.meta.env.BASE_URL + 'ascent/' + name;
export const sampler = new TextureLoader();

export async function readBinary(name: string) {
  const response = await fetch(asset(name));
  if (!response.ok) throw new Error('Could not load ' + name + ' (' + response.status + ')');
  return response.arrayBuffer();
}

export const atmosphere = /* glsl */ `
  const vec3 sun = normalize(vec3(.76, .233, -.54));
  const vec3 beam = vec3(1., .47, .141);
  const vec3 silver = vec3(.085, .193, .325);
  const float pi = 3.14159265359;
  const float tau = 6.28318530718;
  uniform float weatherTime;

  vec3 airLight(vec3 dir) {
    float facing = max(0., dot(dir, sun));
    float forward = pow(facing, 7.);
    return silver * (.81 + .19 * facing)
      + beam * (.038 * facing + .244 * forward + .57 * pow(facing, 50.));
  }

  vec3 aerialPerspective(vec3 color, vec3 world) {
    vec3 view = world - cameraPosition;
    float reach = max(length(view), 1.);
    vec3 direction = view / reach;
    // Keep the tall ridges above the inversion layer. The foreground
    // towers stand out against haze trapped in the valley behind them.
    float pool = (1. - smoothstep(-137.,110.,world.y))*smoothstep(142.,580.,reach);
    float density = .000351 * exp(-.00203 * max(-275., world.y));
    float opacity = 1. - exp(-density * reach - .23 * pool);
    vec3 tint = airLight(direction);
    tint *= mix(vec3(.47,.73,.83), vec3(1.), smoothstep(-279., 124., world.y));
    vec3 illuminated = mix(color,tint,opacity);
    float facing = dot(direction,sun);
    if (facing < .55 || reach < 94.) return illuminated;

    // Project breaks in the clouds onto radial bands around the sun. The
    // three widths share a drift so that the narrow rays stay together.
    vec3 right = vec3(.5792,0.,.8151);
    vec2 plane = vec2(dot(direction, right),dot(direction,cross(right,sun)));
    float angle = plane.x / max(.04,length(plane)-.5*plane.y) + .016*sin(weatherTime*.041);
    float band = .53+.225*sin(19.6*angle+1.2*sin(13.1*angle))
      +.122*sin(97.*angle+.68*sin(15.8*angle))+.052*cos(221.*angle);
    float shafts = smoothstep(.35,.88,band)*smoothstep(.025,.36,-plane.y)
        * smoothstep(.55,.91,facing)*smoothstep(94.,625.,reach);
    return illuminated + vec3(.072,.035,.012)*shafts;
  }
`;

export const finish = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // Sub-LSB blue-noise-like interleaved grain limits banding in the haze.
  #ifdef TONE_MAPPING
    gl_FragColor.rgb += (fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.00584)))) - .5) / 255.;
  #endif
`;

export const distantVertex = /* glsl */ `
  varying vec3 vWorld, vSlope;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vSlope = normal;
    vWorld = (modelMatrix * vec4(position, 1.)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
  }
`;

export function sky(weatherTime: { value: number }, clouds: Texture, flow: Texture) {
  clouds.wrapS = RepeatWrapping;
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: { weatherTime, clouds: { value: clouds }, flow: { value: flow } },
    vertexShader: /* glsl */ `
      varying vec3 vRay;
      void main() {
        vRay = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      ${atmosphere}
      uniform sampler2D clouds, flow;
      varying vec3 vRay;
      void main() {
        vec3 ray = normalize(vRay);
        float elevation = max(ray.y, 0.);
        float facing = max(dot(ray, sun), 0.);
        float horizon = exp(-4.7 * elevation);
        float sunRadius = length(sun-ray);
        float dusk = exp(-sunRadius*2.45);
        vec3 clear = mix(vec3(.01,.047,.105), vec3(.184,.349,.586), horizon);
        clear += vec3(.016,.030,.055) * (1. - elevation);
        clear += beam * (.51 * exp(-elevation*7.8) + .35*dusk + .42*pow(facing,27.));
        clear += vec3(.88,.48,.16) * (1.1*exp(-19.*sunRadius) + 4.*exp(-112.*sunRadius));

        // Advection in the horizontal plane, with parallax between the
        // cloud base and the high portions of the celestial vault.
        vec2 wind = vec2(.67, -.38) * sin(weatherTime * .00143);
        vec3 s = normalize(ray - vec3(wind.x, 0., wind.y) * (.085 + elevation));
        vec2 vault = vec2(.5 + atan(s.x, -s.z) / tau, asin(clamp(s.y,0.,1.)) * 2. / pi);
        vec2 dx = dFdx(vault), dy = dFdy(vault);
        dx.x -= floor(dx.x + .5);
        dy.x -= floor(dy.x + .5);
        vec3 volume = textureGrad(clouds, vault, dx, dy).rgb;
        // Shred the edge of the cloud cover with wind shear. Keep the
        // glowing cloud silvering at the boundary of the baked volume.
        vec2 sheet = ray.xz / (.32 + elevation);
        vec3 fold = texture2D(flow,sheet*.66+vec2(-.003,.001)*weatherTime).rgb;
        vec3 gauze = texture2D(flow,sheet*2.79+fold.gb*.079+vec2(-.005,.004)*weatherTime).rgb;
        float grain = .57*(fold.r-.5)+.43*(gauze.r-.5);
        volume *= smoothstep(.031,.123,elevation);
        float edge = 4.*volume.b*(1.-volume.b);
        float cover = clamp(volume.b+edge*.67*grain,0.,1.);
        vec3 volumeLight = vec3(.05,.127,.244)*volume.g
          + vec3(1.69,.596,.187)*volume.r*(1. + 1.16*pow(facing,24.));
        volumeLight *= (1.+grain*.62)*cover/max(.001,volume.b);
        volumeLight = mix(volumeLight, clear * cover, horizon * .44);
        float transmission = 1.-.88*cover;
        vec3 radiance = clear*(1.-cover)+volumeLight;
        radiance+=vec3(1.172,.561,.21)*edge*(.35+grain*.4)*pow(facing,16.);
        radiance+=vec3(2.15,.868,.24)*exp(-sunRadius*11.)*transmission;
        radiance+=vec3(9.,7.,4.)*smoothstep(.999923,.999956,facing)*transmission;
        gl_FragColor = vec4(radiance, 1.);
        ${finish}
      }
    `
  });
  const vault = new Mesh(new BoxGeometry(2, 2, 2), material);
  vault.name = 'Sun and upper cloud vault';
  vault.frustumCulled = false;
  vault.renderOrder = 900;
  return vault;
}
