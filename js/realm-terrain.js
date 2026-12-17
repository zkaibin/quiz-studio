import * as T from './vendor/three/three.module.min.js';

// Keep Lambert lighting, the shared shadow pass, and the existing terrain window.
// Position and normal are world aligned because the grid has no object transform.
export function terrainMaterial(grass, rock, sand) {
  const material = new T.MeshLambertMaterial({map:grass,vertexColors:true});
  const varyings = `
    varying vec3 groundPosition;
    varying vec3 groundNormal;
    varying vec2 groundBiome;
  `;
  material.onBeforeCompile = shader => {
    shader.uniforms.cliffMap = {value:rock};
    shader.uniforms.sandMap = {value:sand};
    shader.vertexShader = varyings + 'attribute vec2 biome;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `
      #include <begin_vertex>
      groundPosition = position;
      groundNormal = normal;
      groundBiome = biome;`);
    shader.fragmentShader = varyings + 'uniform sampler2D cliffMap, sandMap;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec3 n = abs(normalize(groundNormal));
        vec3 weight = n*n;
        weight *= weight;
        weight /= dot(weight,vec3(1.));
        // Project across the face of each slope to avoid stretching vertical rock.
        vec3 p = groundPosition / 9.;
        vec3 cliff = texture2D(cliffMap, p.zy).rgb * weight.x
                   + texture2D(cliffMap, p.xz).rgb * weight.y
                   + texture2D(cliffMap, p.xy).rgb * weight.z;
        float grain = dot(cliff,vec3(.25,.6,.15));
        float variation = clamp((grain-.17)*2.,-.22,.22);
        float steep = 1.-n.y;
        float mountain = groundBiome.x;
        float exposed = smoothstep(.1,.47,steep + mountain*(.26+variation));
        float sandCover = smoothstep(.1,.65,groundBiome.y+variation*.35);
        vec3 soil = texture2D(sandMap,groundPosition.xz/5.).rgb;
        diffuseColor.rgb = mix(diffuseColor.rgb,soil,sandCover);
        vec3 granite = mix(cliff,vec3(grain),.68)*vec3(1.18,1.13,1.12);
        diffuseColor.rgb = mix(diffuseColor.rgb,granite,exposed);
        float height = groundPosition.y + variation*9. - steep*15.;
        float snow = mountain*smoothstep(18.,23.,height);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.82,.92,1.)*(.77+grain),snow);
      `);
  };
  return material;
}
