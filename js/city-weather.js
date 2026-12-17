import * as T from './vendor/three/three.module.min.js';

export function skyState(time, weather, seconds, night) {
  const phase = Math.cos(seconds * Math.PI / 120);
  const light = time === 'cycle' ? T.MathUtils.smoothstep(phase,-0.45,0.45)
    : time === 'route' ? Number(!night)
      : time === 'night' ? 0 : time === 'dusk' ? 0.5 : 1;
  const rain = weather === 'showers' ? T.MathUtils.smoothstep(Math.cos(seconds*Math.PI/36),-0.65,0.65)
    : Number(weather === 'rain');
  return { light, rain, dusk: 4*light*(1-light) };
}

// One draw call. Positions stay camera-relative so high speed and teleporting
// cannot outrun a fixed rain volume. Both endpoints share the same wrap time.
function makeRain(scene,detail) {
  const geo = new T.BufferGeometry();
  const data = new Float32Array(700 * 6);
  for (let i=0; i<data.length; i+=6) {
    const x = Math.random()*32-16, y = Math.random()*16, z = Math.random()*32-16;
    data.set([x,y,z, x+0.03,y,z],i);
  }
  geo.setAttribute('position', new T.BufferAttribute(data,3));
  const uniforms = {seconds:{value:0}, amount:{value:0}};
  const mat = new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false,
    vertexShader:`
      uniform float seconds;
      varying float fade;
      void main(){
        vec3 p=position;
        float endpoint=mod(float(gl_VertexID),2.);
        p.y=mod(p.y-seconds*14.,16.)-8.+endpoint*.34;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        fade=smoothstep(.6,3.,-eye.z)*(1.-smoothstep(9.,16.,-eye.z));
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      uniform float amount;
      varying float fade;
      void main(){ gl_FragColor=vec4(.82,.91,1.,fade*amount*.37); }`
  });
  const rain = new T.LineSegments(geo,mat);
  rain.frustumCulled = false;
  scene.add(rain);
  return (camera,time,amount) => {
    geo.setDrawRange(0,detail.value ? 1400 : 560);
    rain.visible = amount > 0.01;
    rain.position.copy(camera.position);
    uniforms.seconds.value = time;
    uniforms.amount.value = amount;
  };
}

export function createWeather(scene,world,roads) {
  const settings = {time:'route', weather:'clear'};
  const options = {
    time: {route:'Route default', day:'Day', dusk:'Sunset', night:'Night', cycle:'Cycle · 4 min'},
    weather: {clear:'Clear', rain:'Rain', showers:'Passing showers'}
  };
  const panels = document.querySelectorAll('.drive-weather');
  const selects = [];
  for (const key of Object.keys(settings)) {
    try {
      const saved = localStorage.getItem('driveSky-'+key);
      if (Object.hasOwn(options[key],saved)) settings[key] = saved;
    } catch {}
    for (const panel of panels) {
      const label = document.createElement('label');
      label.textContent = key === 'time' ? 'Time of day' : 'Weather';
      const select = document.createElement('select');
      select.dataset.sky = key;
      for (const [value,text] of Object.entries(options[key])) select.add(new Option(text,value));
      select.value = settings[key];
      selects.push(select);
      select.onchange = () => {
        settings[key] = select.value;
        for (const other of selects) if (other.dataset.sky === key) other.value = select.value;
        try { localStorage.setItem('driveSky-'+key,select.value); } catch {}
      };
      label.append(select);
      panel.append(label);
    }
  }
  const surfaces = roads.map(mat => [mat,mat.roughness,mat.metalness]);
  let seconds = 0, active = false, rainEffect, wasEnabled = true;
  return function update(camera,delta,enabled,headlights) {
    if (wasEnabled !== enabled) {
      wasEnabled = enabled;
      for (const panel of panels) panel.hidden = !enabled;
    }
    const custom = enabled && (settings.time !== 'route' || settings.weather !== 'clear');
    if (!custom && !active) return 0;
    seconds += delta;
    const state = skyState(settings.time,settings.weather,seconds,world.routeNight);
    const wet = custom ? state.rain : 0;
    if (wet && !rainEffect) rainEffect = makeRain(scene,world.detail);
    rainEffect?.(camera,seconds,wet);
    for (const [surface,rough,metal] of surfaces) {
      surface.roughness = T.MathUtils.lerp(rough,0.26,wet);
      surface.metalness = T.MathUtils.lerp(metal,0.16,wet);
    }
    if (custom) {
      world.applySky(state,settings.time === 'route');
      headlights.intensity = 1400 * Math.max(1-state.light,wet*0.55);
    } else {
      if (!world.planetSky) world.restoreSky();
      headlights.intensity = world.routeNight ? 1400 : 0;
    }
    active = custom;
    return wet;
  };
}
