import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../js/vendor/three/three.module.min.js';
import {GLTFLoader} from '../js/vendor/three/GLTFLoader.js';
import {CARS} from '../js/city-cars.js';
import {createStreetReflection} from '../js/city-reflections.js';
import {createResolutionController} from '../js/city-drive-response.js';
import {profiles} from '../js/city-quality.js';
import {createWindscreen} from '../js/city-windscreen.js';

const loader = new GLTFLoader();
for (const car of CARS) {
  const bytes = await readFile(new URL('../assets/city-cars/'+car.id+'.glb',import.meta.url));
  const {scene} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  const mats = new Set();
  scene.traverse(o=>{
    if (!o.isMesh) return;
    mats.add(o.material.name);
    assert.ok(o.geometry.attributes.position.array.every(Number.isFinite),car.id);
  });
  for(const mat of ['Enamel','StopLamp']) assert.ok(mats.has(mat),car.id+' '+mat);
  for(let i=0;i<4;i++){
    const wheel=scene.getObjectByName('Wheel'+i);
    assert.equal(wheel.parent.name,'Axle'+i);
    assert.equal(wheel.parent.position.z<0,i%2===0);
    assert.ok(wheel.children.length>2);
  }
}
for(const {cap} of Object.values(profiles)) {
  const reducer=createResolutionController(3,true,cap);
  assert.equal(reducer.ratio,cap);
  for(let i=0;i<250;i++)reducer.sample(60);
  assert.ok(reducer.ratio<cap);
  for(let i=0;i<10000;i++)reducer.sample(16);
  assert.ok(Math.abs(reducer.ratio-cap)<1e-6);
}
const scene=new T.Scene();
const camera=new T.PerspectiveCamera(62,1.6,0.1,500);
camera.position.set(0,3,6);
camera.lookAt(0,0,-12);
const mirror=createStreetReflection();
let target=null,passes=0;
const renderer={
  domElement:{width:1920,height:1080},shadowMap:{autoUpdate:true},
  getRenderTarget:()=>target,setRenderTarget:t=>{target=t;},
  render(_,virtual){
    passes++;
    assert.ok(target.width<=768 && target.height<=640);
    assert.equal(virtual.position.y,-3);
    assert.equal(mirror.uniforms.uMirror.value,null);
    assert.ok(virtual.projectionMatrix.elements.every(Number.isFinite));
  }
};
mirror.update(renderer,scene,camera,1);
assert.equal(passes,1);
assert.equal(target,null);
assert.equal(renderer.shadowMap.autoUpdate,true);
mirror.update(renderer,scene,camera,0);
assert.equal(mirror.uniforms.uMirror.value,null);
assert.equal(passes,1);

const wipe=createWindscreen(scene);
const pane=scene.children[0];
for(const aspect of [0.46,1.78]){
  wipe(aspect,1,1/60,640);
  const before=pane.children[0].rotation.z;
  for(let i=0;i<20;i++)wipe(aspect,1,1/60,640);
  assert.notEqual(pane.children[0].rotation.z,before);
  const drops=pane.children.find(o=>o.isPoints);
  assert.ok(drops.geometry.attributes.radius.array.slice(0,drops.geometry.drawRange.count).includes(0));
}
wipe(1.78,0,1/60,640);
assert.equal(pane.visible,false);
console.log('test-city-graphics: ok ('+CARS.length+' GLBs, quality, reflections, wipers)');
