import * as T from './vendor/three/three.module.min.js';

// Keep the DOM and camera in CSS pixels. Only the WebGL drawing buffer scales.
export function resolutionBudget(dpr, software) {
  const ceiling = Math.min(dpr || 1, software ? 0.85 : 1.75);
  const floor = Math.min(ceiling, software ? 0.6 : 0.8);
  let ratio = Math.min(ceiling, software ? 0.7 : 1.4);
  let count = 0, elapsed = 0, fastWindows = 0;
  return {
    get ratio() { return ratio; },
    sample(ms) {
      if (!(ms > 0) || ms > 2000) {
        count = elapsed = fastWindows = 0;
        return;
      }
      elapsed += ms;
      if (++count < 20) return;
      const mean = elapsed / count;
      count = elapsed = 0;
      // Drop promptly below 26 fps. Demand sustained headroom before going up.
      fastWindows = mean < 23 ? fastWindows + 1 : 0;
      if (mean > 38) ratio = Math.max(floor, ratio - 0.15);
      if (fastWindows === 4) {
        ratio = Math.min(ceiling, ratio + 0.1);
        fastWindows = 0;
      }
    }
  };
}

// Keep the full height grid for collision. Reuse one index buffer and redraw
// only a window that reaches beyond the fog, with margin for the chase camera.
export function terrainWindow(geo, size, segments) {
  const index = geo.index;
  const source = index.array.slice();
  const cell = size / segments;
  let lastX, lastZ, lastRadius;
  return (x, z, fogDensity) => {
    const cx = Math.round((x + size / 2) / cell / 4) * 4;
    const cz = Math.round((z + size / 2) / cell / 4) * 4;
    const radius = Math.ceil((2.15 / fogDensity + 20) / cell) + 2;
    if (cx === lastX && cz === lastZ && radius === lastRadius) return;
    lastX = cx;
    lastZ = cz;
    lastRadius = radius;
    const left = Math.max(0, cx - radius);
    const right = Math.min(segments, cx + radius);
    let count = 0;
    for (let row = Math.max(0, cz - radius); row < Math.min(segments, cz + radius); row++) {
      const offset = row * segments;
      index.array.set(source.subarray((offset + left) * 6, (offset + right) * 6), count);
      count += (right - left) * 6;
    }
    geo.setDrawRange(0, count);
    index.clearUpdateRanges();
    index.addUpdateRange(0, count);
    index.needsUpdate = true;
  };
}

// Two scrolling samples perturb the reflected sky. No second scene pass.
export function lakeMaterial(sky, ripples, rotation) {
  const material = new T.ShaderMaterial({
    uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, {
      panorama: {value:null}, waves: {value:null}, phase: {value:0}, orientation:{value:rotation}
    }]),
    fog:true,
    vertexShader: `
      #include <fog_pars_vertex>
      varying vec3 surface;
      void main() {
        surface = (modelMatrix * vec4(position, 1.)).xyz;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      varying vec3 surface;
      uniform sampler2D panorama, waves;
      uniform float phase, orientation;
      void main() {
        vec2 p = surface.xz;
        vec2 wave = vec2(texture2D(waves, p*.093 + phase*vec2(.012,.019)).r,
                         texture2D(waves, p.yx*.17 - phase*vec2(.024,.009)).r);
        vec3 normal = normalize(vec3((wave.x-.68)*.38, 1., (wave.y-.68)*.31));
        vec3 eye = normalize(cameraPosition - surface);
        vec3 ray = reflect(-eye, normal);
        vec2 uv = vec2(fract((atan(ray.z,-ray.x)-orientation)/6.283185),
                       .5 + asin(clamp(ray.y,.025,1.))/3.14159);
        vec3 sky = texture2D(panorama,uv).rgb;
        float fresnel = pow(1.-clamp(dot(normal,eye),0.,1.),3.);
        vec3 lake = mix(vec3(.008,.18,.205), sky*vec3(.52,.83,.95), .07+.73*fresnel);
        gl_FragColor = vec4(lake,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
  material.uniforms.panorama.value = sky;
  material.uniforms.waves.value = ripples;
  return material;
}
