// Run with three@0.164.1 installed locally, or pass its package directory.
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CARS, buildCarModel } from '../js/city-cars.js';
import * as THREE from '../js/vendor/three/three.module.min.js';
const base = resolve(process.argv[2] || 'node_modules/three');
const { GLTFExporter } = await import(pathToFileURL(resolve(base, 'examples/jsm/exporters/GLTFExporter.js')));
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
for (const car of CARS) {
  const model = buildCarModel(THREE, car, car.colors[0]);
  const { paint, tail, wheels } = model.userData;
  paint.name = 'Enamel';
  tail.name = 'StopLamp';
  model.userData = {};
  wheels.forEach((w,i) => { w.name = 'Wheel'+i; w.parent.name = 'Axle'+i; });
  model.traverse(o => {
    if (!o.isMesh) return;
    if (o.userData.dynamic) o.visible = false;
    o.geometry.deleteAttribute('uv');
    if (o.geometry.index && o.geometry.attributes.position.count < 65535)
      o.geometry.setIndex(new THREE.Uint16BufferAttribute(o.geometry.index.array,1));
  });
  // Front and rear wheels on each side have identical local geometry.
  for (const [a,b] of [[0,1],[2,3]]) {
    wheels[b].children.forEach((part,i) => {
      const source = wheels[a].children[i];
      if (source.material !== part.material) throw Error('Unexpected wheel layout');
      part.geometry = source.geometry;
    });
  }
  const binary = await new GLTFExporter().parseAsync(model, { binary: true, trs: true });
  await writeFile(new URL('../assets/city-cars/'+car.id+'.glb', import.meta.url), new Uint8Array(binary));
}
