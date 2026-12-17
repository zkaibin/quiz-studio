import * as T from './vendor/three/three.module.min.js';

export function plantWind(root, trees, beds, crowns, groundY, random) {
  // One tuft geometry shared across the grove. The base stays below the soil.
  const vertices = [];
  for (let i=0;i<18;i++) {
    const angle=i*2.4, x=random()-.5, z=random()-.5;
    const dx=.033*Math.cos(angle), dz=.033*Math.sin(angle);
    vertices.push(x-dx,0,z-dz, x+dx,0,z+dz, x+x*.23,.45+random()*.55,z+z*.23);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  const grass=new T.InstancedMesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide}),trees.length*6);
  grass.name='Wind grass';
  const matrix=new T.Matrix4(), color=new T.Color();
  let count=0;
  for (const tree of trees) {
    for (let j=0;j<6;j++) {
      const x=tree.x+Math.cos(j)*(.45+random()), z=tree.z+Math.sin(j)*(.45+random());
      if (Math.abs(x)<2.5 && z>0 && z<44) continue;
      const y=groundY(x,z);
      if (Math.abs(y-tree.y)>.24) continue;
      matrix.makeScale(.85,.22+random()*.32,.85).setPosition(x,y-.05,z);
      grass.setMatrixAt(count,matrix);
      grass.setColorAt(count++,color.setHex(0x52752e).lerp(new T.Color(0xb1ba4e),random()*.8));
    }
  }
  grass.count=count;
  root.add(grass);

  const clock={value:0}, strength={value:0};
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function bend(mesh,base,amount) {
    const mat=mesh.material;
    mat.customProgramCacheKey=()=> 'wind-'+base+'-'+amount;
    mat.onBeforeCompile=shader=>{
      shader.uniforms.windTime=clock;
      shader.uniforms.windStrength=strength;
      // Apply after instance rotation so the breeze travels in one world direction.
      const project=T.ShaderChunk.project_vertex.replace('mvPosition = modelViewMatrix',`
        vec2 origin=instanceMatrix[3].xz;
        float phase=windTime*1.7-dot(origin,vec2(.27,.12));
        float tip=clamp(position.y+${base},0.,1.);
        float gust=.34+.56*sin(phase)+.22*sin(phase*2.34+origin.y);
        mvPosition.xz+=vec2(1.,.31)*tip*tip*gust*windStrength*${amount};
        mvPosition = modelViewMatrix`);
      shader.vertexShader='uniform float windTime, windStrength;\n'+
        shader.vertexShader.replace('#include <project_vertex>',project);
    };
  }
  bend(crowns,'.5','.29');
  bend(beds,'.5','.11');
  bend(grass,'0.0','.14');
  return (t,storm)=>{
    clock.value=t;
    strength.value=reduced.matches?0:1+.65*storm;
  };
}
