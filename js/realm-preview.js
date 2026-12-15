import * as T from './vendor/three/three.module.min.js';
import { OrbitControls } from './vendor/three/OrbitControls.js';
import { loadModel } from './realm-cast.js?preview1';

const dialog = document.getElementById('avatar-preview');
const stage = dialog.querySelector('#preview-stage');
const move = dialog.querySelector('#preview-move');
const speed = dialog.querySelector('#preview-speed');
const play = dialog.querySelector('#preview-play');
const tip = dialog.querySelector('#preview-tip');
const controls = dialog.querySelector('fieldset');
let renderer;

export async function previewAvatar(def) {
  dialog.querySelector('#preview-name').textContent = def.name;
  tip.textContent = 'Loading avatar…';
  controls.disabled = true;
  move.replaceChildren();
  speed.value = '1';
  dialog.showModal();
  let model, orbit, observer, closed = false;
  dialog.addEventListener('close', () => {
    closed = true;
    renderer?.setAnimationLoop(null);
    observer?.disconnect();
    orbit?.dispose();
    model?.dispose();
    stage.replaceChildren();
    move.onchange = play.onclick = null;
  }, {once:true});

  try {
    const loaded = await loadModel(def);
    if (closed) { loaded.dispose(); return; }
    model = loaded;
    renderer ??= new T.WebGLRenderer({alpha:true,antialias:true});
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    stage.append(renderer.domElement);
    const scene = new T.Scene();
    scene.add(model.root);
    const camera = new T.PerspectiveCamera(32,1,.01,50);
    orbit = new OrbitControls(camera,renderer.domElement);
    orbit.enablePan = false;
    const h = model.height;
    orbit.target.set(0,h*.5,0);
    function resize() {
      const {clientWidth:w,clientHeight:height} = stage;
      if (!w || !height) return;
      renderer.setSize(w,height,false);
      camera.aspect = w/height;
      camera.updateProjectionMatrix();
      const distance = h*2.2/Math.min(1,camera.aspect*1.22);
      camera.position.set(distance*.42,h*.54,distance*.91);
      orbit.update();
    }
    observer = new ResizeObserver(resize);
    observer.observe(stage);
    resize();
    const clips = model.animations;
    for (const clip of clips) {
      move.add(new Option(clip.name[0].toUpperCase()+clip.name.slice(1),clip.name));
    }
    let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    function playback(on) {
      playing = on;
      play.textContent = on ? 'Pause' : 'Play';
    }
    playback(playing);
    play.onclick = () => playback(!playing);
    move.onchange = () => {
      model.setPower(move.value === 'dawn');
      model.mixer.stopAllAction();
      model.mixer.clipAction(clips.find(c => c.name === move.value)).reset().setLoop(T.LoopRepeat,Infinity).play();
      model.mixer.update(0);
      playback(true);
    };
    const clock = new T.Clock();
    renderer.setAnimationLoop(() => {
      const dt = clock.getDelta();
      if (playing) model.mixer.update(Math.min(dt,.1)*Number(speed.value));
      renderer.render(scene,camera);
    });
    tip.textContent = 'Drag to rotate · Pinch or scroll to zoom';
    controls.disabled = false;
  } catch (error) {
    if (!closed) tip.textContent = 'Could not load this avatar. Close the preview and try again.';
    console.error(error);
  }
}
