import * as T from './vendor/three/three.module.min.js';

// Flat Earth streets only. Race tracks and hills need a different reflector
// per grade. The standard environment map remains available on every road.
export function createStreetReflection() {
  const mirror = new T.PerspectiveCamera();
  const up = new T.Vector3(0,1,0);
  const direction = new T.Vector3();
  const clip = new T.Plane();
  const plane = new T.Vector4(), corner = new T.Vector4();
  const uniforms = {
    uMirror: {value:null},
    uMirrorMatrix: {value:new T.Matrix4()},
    uMirrorStrength: {value:0}
  };
  let target;
  function update(renderer,scene,camera,amount) {
    uniforms.uMirrorStrength.value = 0;
    if (amount < 0.025 || camera.position.y < 0.4 || camera.position.y > 13) {
      if (target && amount === 0) {
        target.dispose();
        target = undefined;
        uniforms.uMirror.value=null;
      }
      return;
    }
    const width=Math.min(768,Math.round(renderer.domElement.width*0.55));
    const height=Math.max(1,Math.min(640,Math.round(width/camera.aspect)));
    if (!target) target = new T.WebGLRenderTarget(Math.max(1,width),height);
    else target.setSize(Math.max(1,width),height);
    camera.updateMatrixWorld();
    mirror.position.copy(camera.position);
    mirror.position.y *= -1;
    mirror.up.copy(camera.up).reflect(up);
    camera.getWorldDirection(direction).reflect(up);
    mirror.lookAt(direction.add(mirror.position));
    mirror.updateMatrixWorld();
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    // Oblique near plane excludes the reflecting asphalt and the water beneath it.
    clip.set(up,-0.09).applyMatrix4(mirror.matrixWorldInverse);
    plane.set(clip.normal.x,clip.normal.y,clip.normal.z,clip.constant);
    const p=mirror.projectionMatrix.elements;
    corner.set((Math.sign(plane.x)+p[8])/p[0],(Math.sign(plane.y)+p[9])/p[5],-1,(1+p[10])/p[14]);
    const dot=plane.dot(corner);
    if (dot<0.001) return;
    plane.multiplyScalar(2/dot);
    p[2]=plane.x; p[6]=plane.y; p[10]=plane.z+1; p[14]=plane.w;
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
    uniforms.uMirrorMatrix.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    const previous=renderer.getRenderTarget();
    const shadows=renderer.shadowMap.autoUpdate;
    uniforms.uMirror.value=null;
    try {
      renderer.shadowMap.autoUpdate=false;
      renderer.setRenderTarget(target);
      renderer.render(scene,mirror);
    } finally {
      renderer.setRenderTarget(previous);
      renderer.shadowMap.autoUpdate=shadows;
    }
    uniforms.uMirror.value=target.texture;
    uniforms.uMirrorStrength.value=amount;
  }
  return {uniforms,update};
}
