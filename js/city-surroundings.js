import * as T from './vendor/three/three.module.min.js';
import { canvasTexture, lcg } from './city-gfx.js';

// Tileable, multi-scale noise. Build a single channel at load time and use
// texture filtering for distant surfaces instead of evaluating noise per pixel.
export function noiseTile(seed, size=256) {
  const rand=lcg(seed);
  const layers=[4,8,16,32,64,128].map(n=>({n,values:Float32Array.from({length:n*n},rand)}));
  const pixels=new Uint8Array(size*size);
  const mix=T.MathUtils.lerp;
  for (let y=0;y<size;y++) for(let x=0;x<size;x++) {
    let sum=0, weight=0.43;
    for(const {n,values} of layers){
      const u=n*x/size,v=n*y/size,i=Math.floor(u),j=Math.floor(v);
      const a=j*n,b=((j+1)%n)*n,k=(i+1)%n;
      const s=T.MathUtils.smoothstep(u-i,0,1),t=T.MathUtils.smoothstep(v-j,0,1);
      sum+=weight*mix(mix(values[a+i],values[a+k],s),mix(values[b+i],values[b+k],s),t);
      weight*=0.58;
    }
    pixels[y*size+x]=Math.min(255,Math.round(255*sum));
  }
  const tex=new T.DataTexture(pixels,size,size,T.RedFormat);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;
  tex.minFilter=T.LinearMipMapLinearFilter;
  tex.generateMipmaps=true;
  tex.needsUpdate=true;
  return tex;
}

export function shopWindows(){
  const rand=lcg(810);
  return canvasTexture(512,128,(ctx,w,h)=>{
    ctx.fillStyle='#182b36';ctx.fillRect(0,0,w,h);
    for(let bay=0;bay<4;bay++){
      const x=bay*128;
      const glow=ctx.createLinearGradient(0,10,0,110);
      glow.addColorStop(0,'#fce4af');
      glow.addColorStop(0.35,'#a77953');
      glow.addColorStop(1,'#1d2e33');
      ctx.fillStyle=glow;ctx.fillRect(x+4,8,120,106);
      for(let row=0;row<3;row++){
        const y=52+row*22;
        ctx.fillStyle='#3c3030';ctx.fillRect(x+9,y,74,4);
        for(let i=0;i<11;i++){
          ctx.fillStyle=['#913125','#e0bc73','#447061','#d6cebd'][Math.floor(rand()*4)];
          ctx.fillRect(x+10+i*6.5,y,5,-5-rand()*11);
        }
      }
      ctx.fillStyle='#17272e';
      for(const dx of [39,83,88,117])ctx.fillRect(x+dx,8,3,106);
      ctx.fillStyle='#fff1c4';ctx.fillRect(x+16,13,93,3);
      ctx.fillStyle='#afefff36';ctx.fillRect(x+5,21,118,87);
    }
  });
}

export function leafTexture(){
  const rand=lcg(76);
  return canvasTexture(256,256,(ctx,w,h)=>{
    ctx.fillStyle='#728768';ctx.fillRect(0,0,w,h);
    for(let i=0;i<2800;i++){
      ctx.fillStyle=['#4a5943','#bec992','#8fa66e','#f4f9c7','#dee5b4'][Math.floor(rand()*5)];
      ctx.beginPath();
      ctx.ellipse(rand()*w,rand()*h,2+rand()*6,1+rand()*2,rand()*Math.PI,0,Math.PI*2);
      ctx.fill();
    }
  });
}

// Static contact darkening in architectural recesses, kept through chunk merging.
export function facadeShade(material){
  material.onBeforeCompile = shader=>{
    shader.vertexShader='varying float vFloorHeight;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n vFloorHeight=(modelMatrix*vec4(position,1.)).y;');
    shader.fragmentShader='varying float vFloorHeight;\n'+shader.fragmentShader.replace(
      '#include <aomap_fragment>',`#include <aomap_fragment>
      float streetOcclusion = mix(.53,1.,smoothstep(0.,16.,vFloorHeight));
      reflectedLight.indirectDiffuse *= streetOcclusion;
      reflectedLight.indirectSpecular *= streetOcclusion;`);
  };
}

// Perturb the reflected skyline and vary wetness across worn patches.
export function surfaceDetail(material, wet, quality, mirror){
  material.onBeforeCompile = shader=>{
    Object.assign(shader.uniforms,mirror.uniforms);
    shader.vertexShader='uniform mat4 uMirrorMatrix; varying vec4 vReflected;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',`#include <project_vertex>
      vReflected=uMirrorMatrix*modelMatrix*vec4(transformed,1.);`);
    shader.uniforms.uWet=wet;
    shader.uniforms.uDetail=quality;
    shader.fragmentShader='uniform sampler2D uMirror; uniform float uMirrorStrength; varying vec4 vReflected; uniform float uWet; uniform float uDetail;\n'+shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      #ifdef USE_MAP
        float chip=texture2D(map,vMapUv*3.5).r;
        float patchiness = smoothstep(.028,.108,chip);
        roughnessFactor=clamp(roughnessFactor + uDetail*(patchiness-.46)*(.13+uWet*.36),.08,1.);
        diffuseColor.rgb *= 1.-uWet*(.21+.19*patchiness);
      #endif`).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      #ifdef USE_MAP
        vec3 gx=dFdx(vViewPosition), gy=dFdy(vViewPosition);
        normal=normalize(normal+uDetail*(normalize(gx)*dFdx(chip)+normalize(gy)*dFdy(chip))*.65);
      #endif`).replace('#include <opaque_fragment>',`
      #ifdef USE_MAP
        if(uMirrorStrength>0. && vReflected.w>0.){
          vec2 uvMirror=vReflected.xy/vReflected.w*.5+.5;
          uvMirror+=vec2(.003,.028)*(patchiness-.5);
          vec3 bounced=texture2D(uMirror,clamp(uvMirror,0.,1.)).rgb;
          float grazing=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
          float fade=smoothstep(.0,.04,min(uvMirror.y,1.-uvMirror.y));
          outgoingLight=mix(outgoingLight,bounced,fade*uMirrorStrength*(.10+.46*grazing*grazing)*(.96-.52*patchiness));
        }
      #endif
      #include <opaque_fragment>`);
  };
}
