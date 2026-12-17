import * as T from './vendor/three/three.module.min.js';

// The pavilion and dock are static. Mirror only their structural meshes, sharing
// geometry with the main scene. Ripples distort the cached image in the lake shader.
export function pierReflection(pier, dock, level, uniforms) {
  const scene = new T.Scene();
  const mirror = new T.Group();
  mirror.scale.y = -1;
  mirror.position.y = 2*level;
  scene.add(mirror);
  const materials=[];
  function add(source) {
    const group=new T.Group();
    group.position.copy(source.position);
    for (const mesh of source.children) {
      if (!mesh.isMesh || (source===dock && !mesh.material.map)) continue;
      const mat=new T.MeshBasicMaterial({
        color:mesh.material.color, vertexColors:mesh.material.vertexColors,
        map:mesh.material.map, side:T.DoubleSide
      });
      materials.push(mat);
      const copy=new T.Mesh(mesh.geometry,mat);
      copy.position.copy(mesh.position);
      copy.rotation.copy(mesh.rotation);
      copy.scale.copy(mesh.scale);
      group.add(copy);
    }
    mirror.add(group);
  }
  add(pier);
  if (dock) add(dock);
  const bounds=new T.Box3().setFromObject(mirror);
  const view=new T.Frustum(), matrix=new T.Matrix4(), last=new T.Matrix4();
  const clear=new T.Color();
  const target=new T.WebGLRenderTarget(384,256);
  uniforms.reflection.value=target.texture;
  return {
    update(renderer,camera) {
      uniforms.reflectStrength.value=0;
      if (!renderer || camera.position.y<=level) return;
      const dist=bounds.distanceToPoint(camera.position);
      if (dist>=34) return;
      camera.updateMatrixWorld();
      matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      if (!view.setFromProjectionMatrix(matrix).intersectsBox(bounds)) return;
      uniforms.reflectStrength.value=1-T.MathUtils.smoothstep(dist,25,34);
      if (last.equals(matrix)) return;
      const previous=renderer.getRenderTarget(), alpha=renderer.getClearAlpha();
      renderer.getClearColor(clear);
      try {
        renderer.setRenderTarget(target);
        renderer.setClearColor(0,0);
        renderer.render(scene,camera);
        last.copy(matrix);
      } finally {
        renderer.setRenderTarget(previous);
        renderer.setClearColor(clear,alpha);
      }
    },
    dispose() {
      target.dispose();
      materials.forEach(m=>m.dispose());
    }
  };
}
