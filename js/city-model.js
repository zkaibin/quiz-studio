import { GLTFLoader } from './vendor/three/GLTFLoader.js';
const loader = new GLTFLoader();

export function disposeCar(root) {
  root.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
}

export async function loadCar(id, color) {
  const {scene} = await loader.loadAsync(new URL('../assets/city-cars/' + id + '.glb', import.meta.url).href);
  const data = scene.userData;
  data.wheels = [0,1,2,3].map(i => scene.getObjectByName('Wheel' + i));
  data.frontPivots = data.wheels.filter(w => w.parent.position.z < 0).map(w => w.parent);
  scene.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true;
    if (o.material.name === 'Enamel') {
      data.paint = o.material;
      data.paint.color.setHex(color);
    }
    if (o.material.name === 'StopLamp') data.tail = o.material;
  });
  if (!data.paint || !data.tail || data.frontPivots.length !== 2) throw Error('Invalid car rig ' + id);
  return scene;
}
