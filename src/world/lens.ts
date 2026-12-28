import * as T from 'three';

import type { SceneFrame } from '../studio';

// The game keeps the full range of radiance through the lens, and applies
// the display curve once, after light has scattered. The interface stays
// on a separate, native-resolution layer.
const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = position.xy*.5 + .5;
    gl_Position = vec4(position.xy, 0., 1.);
  }
`;

const optics = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D image;
  uniform sampler2D rangeMap;
  uniform vec2 pixel;
  uniform vec4 lens;
  uniform float reach;
  uniform float detail;
  float distanceAt(vec2 uv) {
    return lens.x / (lens.y - texture2D(rangeMap,uv).r);
  }
  float spread(float d) {
    return max(0., 1. - lens.z / d) * lens.w;
  }
`;

// Prefilter the lens disc so a tiny candle cannot appear as a ring of
// bright samples. The alpha holds coverage of the distant scene only.
const pupilPass =
  optics +
  /* glsl */ `
  vec4 farSample(vec2 uv) {
    vec3 light = min(vec3(8.),texture2D(image,uv).rgb);
    float w = smoothstep(.12,1.35,spread(distanceAt(uv)));
    return vec4(light,1.) * w;
  }
  void main(){
    float radius = spread(distanceAt(vUv));
    if(radius <= .12) {
      gl_FragColor = vec4(0.);
      return;
    }
    vec2 p = pixel * clamp(radius*.215,1.,4.3);
    vec2 x = vec2(p.x,0.);
    vec2 y = vec2(0.,p.y);
    // Merge neighbouring samples before the wide gather. A tiny hot edge
    // on a candle should produce one pool of light in the next pass.
    if (detail < 1.5) {
      vec2 a = p*.54, b = vec2(-a.x,a.y);
      gl_FragColor=.25*(farSample(vUv+a)+farSample(vUv-a)+farSample(vUv+b)+farSample(vUv-b));
      return;
    }
    vec4 kernel = farSample(vUv)*4.;
    kernel += 2.*(farSample(vUv+x)+farSample(vUv-x)+farSample(vUv+y)+farSample(vUv-y));
    kernel += farSample(vUv+p)+farSample(vUv-p)+farSample(vUv+x-y)+farSample(vUv-x+y);
    gl_FragColor = kernel/16.;
  }
`;

// Take paired horizon slopes so a flat surface gives zero even at grazing
// angles. Reject the gaps between the subjects and the back wall.
const focusPass =
  optics +
  /* glsl */ `
  uniform sampler2D farMap;
  float horizon(float z, vec2 offset) {
    vec2 uv = offset * pixel;
    vec2 delta = z - vec2(distanceAt(vUv + uv),distanceAt(vUv - uv));
    float r = z * length(offset) * reach;
    vec2 slopes = delta * inversesqrt(delta*delta + r*r);
    float bound = max(abs(delta.x),abs(delta.y));
    return max(0.,slopes.x + slopes.y - .085) * (1. - smoothstep(.058,.24,bound));
  }
  void main() {
    float d = distanceAt(vUv);
    float radius = spread(d);
    vec3 light = texture2D(image,vUv).rgb;
    float shade = 0.;
    if (radius > .25) {
      // Keep the near silhouette out of a distant blur. Rotate the samples
      // over a disc instead of tracing a square kernel across the armour.
      const mat2 angle = mat2(-.737368,.67549,-.67549,-.737368);
      vec2 axis = vec2(.7071068,.7071068);
      vec4 disc = texture2D(farMap,vUv);
      int count = detail > 1.5 ? 20 : 14;
      for(int i=0; i<count; i++) {
        axis = angle * axis;
        vec2 uv = vUv + pixel * axis * (radius * sqrt((float(i)+.56)/float(count)));
        disc += texture2D(farMap,uv);
      }
      light = (disc.rgb + light*.08) / (disc.a+.08);
    } else if(detail > 1.5 && d < 7.) {
      float r = clamp(.036 / (d * reach), 3., 17.);
      shade = horizon(d,vec2(2.,0.)) + horizon(d,vec2(0.,2.))
            + horizon(d,r*vec2(.41,.41)) + horizon(d,r*vec2(.41,-.41))
            + horizon(d,r*vec2(.92,.38)) + horizon(d,r*vec2(-.38,.92));
      shade = min(.39,shade*.086);
    }
    gl_FragColor = vec4(light,shade);
  }
`;

// Isolate the high energy in the openings, flames and steel. A small
// quarter-size buffer is enough for the wide, diffuse part of the glare.
const glarePass = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D image;
  uniform vec2 pixel;
  vec3 lightAt(vec2 uv) {
    vec3 c = min(texture2D(image,uv).rgb,vec3(6.));
    float peak = max(c.x,max(c.y,c.z));
    return c*smoothstep(.36,1.34,peak);
  }
  void main() {
    vec2 o = pixel * vec2(1.,1.);
    vec3 c = lightAt(vUv+o) + lightAt(vUv-o) + lightAt(vUv+vec2(-o.x,o.y)) + lightAt(vUv+vec2(o.x,-o.y));
    gl_FragColor = vec4(.25*c,1.);
  }
`;

const compose =
  optics +
  /* glsl */ `
  uniform sampler2D focusMap;
  uniform sampler2D brightMap;
  uniform float gain;
  void main() {
    vec3 c = texture2D(image,vUv).rgb;
    vec4 soft = texture2D(focusMap,vUv);
    float radius = spread(distanceAt(vUv));
    float blur = smoothstep(.32,1.82,radius);
    c = mix(c*(1.-soft.a),soft.rgb,blur);
    vec2 p = pixel * clamp(.012 / pixel.y, 6., 24.);
    vec3 glow = texture2D(brightMap,vUv).rgb * .16;
    vec2 offset = vec2(.335,.0);
    for(int i=0;i<6;i++){
      glow += .086 * texture2D(brightMap, vUv + p*offset).rgb;
      glow += .054 * texture2D(brightMap, vUv + p*vec2(offset.y,-offset.x)*2.83).rgb;
      offset = mat2(.5,.8660254,-.8660254,.5)*offset;
    }
    c = c * .974 + glow * gain;
    gl_FragColor = vec4(max(c,vec3(0.)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // Dither after encoding so the umber and blue ramps survive 8-bit displays.
    float dither = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    gl_FragColor.rgb += (dither-.5)/255.;
  }
`;

function lensLimits(camera: T.PerspectiveCamera, frame: SceneFrame, first: boolean) {
  // Keep both heads, hands, the whole pin and the area where a knife can
  // land within the sharp plane. Use optical depth, not distance to the eye.
  const m = camera.matrixWorldInverse.elements;
  let end = 0;
  for (const { fighter: f, extra } of frame.cast) {
    if (extra) continue;
    const depth = -(m[2] * f.pos.x + m[6] * f.points.sternum.y + m[10] * f.pos.z + m[14]);
    end = Math.max(depth, end);
  }
  switch (frame.shot) {
    case 'home':
      return [end + 0.22, 0.0125];
    case 'portrait':
    case 'talk':
      return [end + 0.23, 0.013];
    case 'view':
      return [end + 0.21, 0.011 + frame.zoom * 0.004];
    case 'review':
      return [end + 0.49, 0.0064 + frame.zoom * 0.0087];
    case 'book':
      return [0.91, 0.031];
    case 'list':
      return [11, 0.003];
    case 'quiet':
    case 'walk':
      return [end + 0.1, 0.008];
    default:
      return [end + (first ? 0.63 : 0.49), first ? 0.005 : 0.0064];
  }
}

function screen(width: number, height: number) {
  return new T.WebGLRenderTarget(width, height, { type: T.HalfFloatType, depthBuffer: false });
}

/** A single full-size multisampled image and three reduced light buffers.
 * On small GPUs that cannot filter a floating-point target, render directly. */
export function createLens(renderer: T.WebGLRenderer) {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float'))
    return;
  const colour: Int32Array = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);
  const depth: Int32Array = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, gl.SAMPLES);
  const samples = colour?.find(n => n > 1 && n <= 4 && depth?.includes(n));
  if (!samples) return;

  const frame = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    samples,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType)
  });
  const farScene = screen(1, 1),
    focus = screen(1, 1),
    bright = screen(1, 1);
  const uniforms = {
    image: { value: frame.texture },
    rangeMap: { value: frame.depthTexture },
    farMap: { value: farScene.texture },
    focusMap: { value: focus.texture },
    brightMap: { value: bright.texture },
    pixel: { value: new T.Vector2() },
    lens: { value: new T.Vector4() },
    gain: { value: 0 },
    reach: { value: 0 },
    detail: { value: 2 }
  };
  const pass = (fragmentShader: string) =>
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false
    });
  const finish = pass(compose),
    prefilter = pass(pupilPass),
    scatter = pass(glarePass),
    defocus = pass(focusPass);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const triangle = new T.Mesh(geometry, finish);
  triangle.frustumCulled = false;
  const screenCamera = new T.Camera();

  function resize(width: number, height: number, quality: number) {
    if (!quality) width = height = 1;
    frame.setSize(width, height);
    focus.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
    farScene.setSize(focus.width, focus.height);
    bright.setSize(Math.ceil(width / 4), Math.ceil(height / 4));
    uniforms.detail.value = quality;
    uniforms.pixel.value.set(1 / width, 1 / height);
  }

  function draw(target: T.WebGLRenderTarget | null, material: T.ShaderMaterial) {
    triangle.material = material;
    renderer.setRenderTarget(target);
    renderer.render(triangle, screenCamera);
  }
  function render(scene: T.Scene, camera: T.PerspectiveCamera, state: SceneFrame, first: boolean) {
    const [end, aperture] = lensLimits(camera, state, first);
    const { near, far } = camera;
    uniforms.lens.value.set((near * far) / (far - near), far / (far - near), end, aperture * frame.height);
    uniforms.reach.value = 2 / (frame.height * camera.projectionMatrix.elements[5]);
    uniforms.gain.value = state.mood === 'night' ? 0.106 : 0.074;
    renderer.setRenderTarget(frame);
    renderer.render(scene, camera);
    draw(farScene, prefilter);
    draw(focus, defocus);
    draw(bright, scatter);
    draw(null, finish);
  }
  return { resize, render, frame };
}
