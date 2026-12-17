import * as T from './vendor/three/three.module.min.js';
import { OrbitControls } from './vendor/three/OrbitControls.js';
import { CARS } from './city-cars.js';
import { loadCar, disposeCar } from './city-model.js';

const scene = new T.Scene();
const camera = new T.PerspectiveCamera(35, 1, 0.05, 80);
const renderer = new T.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
document.body.append(renderer.domElement);
scene.background = new T.Color(0x102330);
scene.fog = new T.Fog(0x102330, 8, 22);
// Off-camera softboxes create continuous highlights on the lacquer and glass.
const studio = new T.Scene();
studio.background = new T.Color(0x263949);
for (const [x,y,z,w,h,intensity] of [[0,6,0,10,3,3],[-6,3,-3,8,2,5],[6,2,1,10,1.1,4],[0,4,7,9,2,2]]) {
  const panel = new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({
    color:new T.Color(intensity,intensity,intensity)
  }));
  panel.position.set(x,y,z);
  panel.lookAt(0,0,0);
  studio.add(panel);
}
const pmrem = new T.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(studio,0.03,0.1,30).texture;
pmrem.dispose();
studio.children.forEach(o => { o.geometry.dispose(); o.material.dispose(); });
scene.environmentIntensity = 0.72;
const floor = new T.Mesh(new T.PlaneGeometry(60,60), new T.MeshStandardMaterial({color:0x253747}));
floor.rotation.x = -Math.PI/2;
floor.receiveShadow = true;
scene.add(floor, new T.HemisphereLight(0xeefaff,0x738699,1.7));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
const key = new T.DirectionalLight(0xfff1dc,3);
key.position.set(4,6,3);
key.castShadow = true;
key.shadow.mapSize.set(1024,1024);
key.shadow.normalBias = 0.025;
const rim = new T.DirectionalLight(0x91e7ff,3);
rim.position.set(-3,2,-4);
scene.add(key,rim);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.y = 0.8;
controls.maxPolarAngle = Math.PI/2 - 0.03;
controls.enablePan = false;
controls.minDistance = 3;
function render() { renderer.render(scene,camera); }
function resize() {
  renderer.setSize(innerWidth,innerHeight);
  camera.aspect = innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  camera.position.set(5.1,2.55,5.4).multiplyScalar(Math.max(1,1/camera.aspect));
  controls.update();
  render();
}
controls.addEventListener('change',render);
window.addEventListener('resize',resize);
resize();
const selector = document.querySelector('select');
const status = document.querySelector('small');
const colors = document.querySelector('#colors');
let car, revision = 0;
for (const c of CARS) selector.add(new Option(c.name,c.id));
selector.onchange = async () => {
  const request = ++revision;
  const c = CARS[selector.selectedIndex];
  status.textContent = 'Loading…';
  try {
    const next = await loadCar(c.id,c.colors[0]);
    if (request !== revision) return disposeCar(next);
    if (car) { scene.remove(car); disposeCar(car); }
    car = next;
    scene.add(car);
    colors.replaceChildren(...c.colors.map((hex,i) => {
      const button = document.createElement('button');
      button.style.background = '#' + hex.toString(16).padStart(6,'0');
      button.setAttribute('aria-label','Paint ' + (i+1));
      button.setAttribute('aria-pressed',String(!i));
      button.onclick = () => {
        for (const swatch of colors.children) swatch.setAttribute('aria-pressed',String(swatch === button));
        car.userData.paint.color.setHex(hex);
        render();
      };
      return button;
    }));
    render();
    status.textContent = 'Drag to rotate · Pinch or scroll to zoom';
  } catch (error) { status.textContent = 'Model unavailable'; console.error(error); }
};
selector.onchange();
