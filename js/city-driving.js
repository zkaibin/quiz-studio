import {deliveryRoute,deliveryBest} from './city-delivery.js';
import { createRecords } from './city-records.js';
import {createDealer, unlockLevel, applyFinish, tune, finishes, alloys} from './city-dealer.js';
import { buildVehicle } from './city-vehicles.js';
import { createCareer } from './city-career.js';
import { createStreetReflection } from './city-reflections.js';
import { setupQuality } from './city-quality.js';
import { surfaceDetail } from './city-surroundings.js';
import { createWeather } from './city-weather.js';
import { createCockpit } from './city-cockpit.js';
import { loadCar, disposeCar } from './city-model.js';
import { chassisSpring, pedalResponse, steeringResponse } from './city-drive-response.js';
import * as THREE from './vendor/three/three.module.min.js';
import { CARS, UPGRADES, MAX_UPGRADE_LEVEL, defaultUpgrades, upgradeCost, computeStats, maxSteerAngle, buildCarModel } from './city-cars.js';
import { createGarageStore } from './city-garage.js';
import { ROUTES, routesFor, landmarkName } from './city-routes.js';
import { CITY_BY_ID, DEFAULT_CITY_ID } from './city-cities.js';
import { createGlobe } from './city-globe.js';
import { createWorld, BLOCK_COUNT, BLOCK_LENGTH, LANES } from './city-world.js';
import { createTraffic, PLAYER_Z, PLAYER_GRID_LANE } from './city-traffic.js';
import { lcg } from './city-gfx.js';
import { createFreeCity } from './city-free.js';
import { createRealCity } from './city-real.js';
import { createCityAudio } from './city-audio.js';
import { createCityFx, createSpeedOverlay } from './city-fx.js';
import {
  advanceCameraSpeedSmoothing,
  computeFreeCameraBlend,
  computeCameraFollow,
  computeOpenChaseFollowRate,
  applyCameraShake,
  advanceCamHeading,
  dampHighSpeedImpactShake,
  computeFovLerp,
  computeAirChaseFrame,
  shouldSnapAirCameraY,
  isOpenDistrictParity
} from './city-driving-camera.js';
import {
  normalizeResultsPayload,
  buildResultsBoardHTML,
  describeClaimOutcome,
  describeClaimFailure
} from './city-driving-results.js';
import { createFixedTimestep, DEFAULT_MAX_STEPS, ROAD_MAX_STEPS, roadFrame, measuredTravel } from './city-driving-sim.js';
import {
  normalizeDriveMode,
  resolveDriveMode,
  flyingAllowedInMode,
  districtLateralLimit,
  stepFlight
} from './city-driving-rules.js';
import { createJitterTelemetry } from './city-driving-telemetry.js';
import { createCircuitTrack, createPlanetOrbitTrack, circuitById, circuitsFor } from './city-circuit.js';
import {coastalStart,coastPath,harbourPath,coastRoad,inPlaza,coastPose} from './city-coast.js';
import {
  PITCH, GRID, SIZE, DRIVE_LIMIT, setCity, currentCity, cellInfo, infoAt, isDrivable, isFreeDrivable,
  kerbOffset, spawnFor, DISTRICT_COLORS, wrapCoord, wraps, groundHeight, usesOrganicLayout, avenueX, streetZ
} from './city-map.js';
import { softKerbClamp, nearestRoad, nearestRoadAlongHeading } from './city-terrain.js';
import {
  planetRadius, moveOnSphere, placeObjectOnSphere, cameraOnSphere, poseOnSphere
} from './city-planet.js';
import {
  createSmashScorer, createMissionTracker, rivalPose, jobPose, listMissions, missionById,
  dailyChallengeFor, formatClock, createGhostRecorder, sampleGhostAt,
  createProgressStore, cityName
} from './city-progression.js';
import { createTyreState, resetTyreState, stepTyreVehicle, lateralWorldDelta } from './city-tyres.js';
import { sampleSurface } from './city-surfaces.js';
import { createGamepad } from './city-gamepad.js';
import { buildGridRoadGraph, buildPolylineRoadGraph, nearestGraphNode } from './city-road-graph.js';
import { createCityFlow } from './city-flow.js';
import {
  createSignalController, createRuleTracker, resetRuleTracker,
  stepTrafficRules, rulesSummary
} from './city-signals.js';

(() => {
  const mount = document.getElementById('city-scene');
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });

  renderer.setSize(mount.clientWidth, mount.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  mount.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const jobMarker = new THREE.Group();
  const beacon = new THREE.MeshBasicMaterial({color: 0xffcf37, side: THREE.DoubleSide});
  const zone = new THREE.Mesh(new THREE.RingGeometry(8.5, 9, 48), beacon);
  zone.rotation.x = -Math.PI / 2;
  const pointer = new THREE.Mesh(new THREE.ConeGeometry(1.2, 2.6, 6), beacon);
  pointer.rotation.z = Math.PI;
  jobMarker.add(zone, pointer);
  jobMarker.visible = false;
  scene.add(jobMarker);
  const gate = new THREE.Group();
  for (const x of [-9,9]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.25,6,0.25),beacon);
    post.position.set(x,3,0);
    gate.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(18,0.32,0.3),beacon);
  beam.position.y = 6;
  gate.add(beam);
  jobMarker.add(gate);
  let rival;



  scene.background = new THREE.Color(0xa9d5e5);
  scene.fog = new THREE.Fog(0xa9d5e5, 110, 430);
  const baseFov = 62;
  const camera = new THREE.PerspectiveCamera(baseFov, mount.clientWidth / mount.clientHeight, 0.1, 700);
  camera.position.set(0, 5.0, 11.8);
  camera.lookAt(0, 1.1, -16);

  const world = createWorld({ scene, renderer });
  let rand = lcg(1);
  const trafficSystem = createTraffic({ scene, rand: () => rand() });
  const cityFlow = createCityFlow({ scene, rand: () => rand() });
  const gamepad = createGamepad();
  const tyreState = createTyreState();
  const ruleTracker = createRuleTracker();
  let roadGraph = null;
  let signalController = null;
  let surfaceMu = 1;
  let tyreSlip = 0;
  let lastPad = { connected: false, steer: 0, gas: false, brake: false, reverse: false, nitro: false };
  const finishGate = world.createFinishGate();
  const freeCity = createFreeCity({ scene, kit: world.kit });
  const realCity = createRealCity({ scene });
  const circuitTrack = createCircuitTrack({ scene, renderer, circuit: circuitById('harbor-gp') });
  const planetOrbitTrack = createPlanetOrbitTrack();
  const roads = [world.roadSurface, freeCity.roadSurface, freeCity.junctionSurface, circuitTrack.roadSurface];
  const resolution = setupQuality(renderer,world,roads);
  const streetReflection=createStreetReflection();
  const wetRoad = {value:0};
  for (const road of roads) surfaceDetail(road,wetRoad,world.detail,streetReflection);
  const updateWeather = createWeather(scene,world,roads);
  let raceTrack = circuitTrack;
  trafficSystem.bindCircuit(null);
  let circuitActive = false;
  let circuitT = 0;
  let orbitLastX = 0;
  const tripLength = () => (circuitActive ? Math.round(raceTrack.length) : route.length);
  const audio = createCityAudio();
  const fx = createCityFx({ scene });
  const overlay = createSpeedOverlay(document.querySelector('.city-game'));
  let realActive = false;
  const hudBrand = document.querySelector('.hud-brand');
  const violationToast = document.getElementById('violation-toast');
  let violationToastT = 0;
  const CAM_MODES = ['chase', 'hood', 'aerial'];
  const CAM_LABELS = { chase: 'Chase', hood: 'Cockpit', aerial: 'Aerial' };
  let camMode = 'chase';
  let drawCockpit;
  let revs = 0;
  try {
    const savedCam = localStorage.getItem('cityDrivingCam');
    if (CAM_MODES.includes(savedCam)) camMode = savedCam;
  } catch (error) { /* storage unavailable */ }
  const camPos = new THREE.Vector3().copy(camera.position);
  const camLook = new THREE.Vector3(0, 1.1, -16);
  const camUp = new THREE.Vector3(0, 1, 0);
  const _planetCamPos = new THREE.Vector3();
  const _planetCamLook = new THREE.Vector3();
  const _planetCamUp = new THREE.Vector3(0, 1, 0);
  const camShake = new THREE.Vector3();
  let camShakeMag = 0;
  // Logical surface coords for the spherical pocket planet (player.position is world 3D there).
  let mapX = 0;
  let mapZ = 0;
  const isPlanet = () => !!currentCity().planet;
  let savedCity = null;
  try { savedCity = localStorage.getItem('cityDrivingCity'); } catch (error) { /* storage unavailable */ }
  setCity(CITY_BY_ID[savedCity] ? savedCity : DEFAULT_CITY_ID);
  freeCity.setStyle(currentCity().style);

  const locationName = document.getElementById('location-name');
  const routeNameOutput = document.getElementById('route-name');
  const routeList = document.getElementById('route-list');
  const modeList = document.getElementById('mode-list');
  const routeLabelOutput = document.getElementById('route-label');
  const roadName = document.querySelector('.road-name');
  const minimap = document.getElementById('minimap');
  const minimapCtx = minimap.getContext('2d');
  const tripReward = (r) => Math.round(r.length / 100);
  const RACE_BONUS = [30, 20, 10];
  let route = routesFor(currentCity().id)[0];
  let areaLabel = route.area;
  let mode = 'district';
  const blocks = [];
  let selectedCircuitId = route.circuit;
  let menuCircuitPreview = false;
  let menuBackdropReady = false;
  const progress = createProgressStore();
  const records = createRecords([
    ...listMissions().filter(m=>m.kind==='event'),
    ...circuitsFor({planet:false}), ...circuitsFor({planet:true})
  ],progress);
  const career = createCareer();
  let peak = 0;
  const smashScorer = createSmashScorer();
  const ghostRecorder = createGhostRecorder();
  let missionTracker = createMissionTracker('free_explore');
  let selectedMissionId = 'free_explore';
  let dailyChallenge = dailyChallengeFor();
  let dailyActive = false;
  let unlockedThisSession = [];
  let ghostMesh = null;
  let ghostSamples = null;
  /** Unique id for the current drive; used as an idempotent Firestore claim key. */
  let driveSessionId = '';
  /** Prevents double showResults / double payout for one completion. */
  let rewardsSettled = false;
  let payoutInFlight = false;
  let pendingResults = null;
  let lastDailyBonus = 0;
  try {
    const savedMission = localStorage.getItem('cityDrivingMission');
    if (savedMission && !missionById(savedMission).depot && !missionById(savedMission).stage) selectedMissionId = missionById(savedMission).id;
  } catch (error) { /* storage unavailable */ }

  function applyRoute(next) {
    route = next;
    rand = lcg(28 + ROUTES.indexOf(route) * 97);
    if (route.circuit && !circuitById(route.circuit).planet) circuitTrack.setCircuit(circuitById(route.circuit));
    while (blocks.length) {
      const old = blocks.pop();
      scene.remove(old);
      world.disposeBlock(old);
    }
    world.setRoute(route);
    for (let i = 0; i < BLOCK_COUNT; i++) {
      const block = world.buildBlock(route, i, rand);
      blocks.push(block);
      scene.add(block);
    }
    if (headlights) {
      headlights.intensity = route.night ? 1400 : 0;
    }
    areaLabel = route.area;
    locationName.textContent = areaLabel;
    updateRouteLabel();
    routeList.querySelectorAll('button').forEach((button) => {
      button.classList.toggle('on', button.dataset.route === route.id);
    });
    try { localStorage.setItem('cityDrivingRoute', route.id); } catch (error) { /* storage unavailable */ }
    if (mode === 'race' && route.circuit) selectedCircuitId = route.circuit;
    if (menuBackdropReady) syncMenuBackdrop();
  }

  function applyCircuit(circuitId) {
    const circuit = circuitById(circuitId);
    selectedCircuitId = circuit.id;
    // Keep the district `route` untouched so leaving race mode restores the same district pick.
    if (!circuit.planet) circuitTrack.setCircuit(circuit);
    if (headlights) headlights.intensity = circuit.night ? 1400 : 0;
    areaLabel = circuit.area;
    locationName.textContent = circuit.name;
    updateRouteLabel();
    routeList.querySelectorAll('button').forEach((button) => {
      button.classList.toggle('on', button.dataset.circuit === circuit.id);
    });
    try { localStorage.setItem('cityDrivingCircuit', circuit.id); } catch (error) { /* storage unavailable */ }
    if (menuBackdropReady) syncMenuBackdrop();
  }

  // Open-world free roam (Earth + planet) and real maps. District mode stays scenic corridor.
  const usesOpenCity = () => mode === 'real' || mode === 'open';
  const isOpenMode = () => mode === 'open';
  const isDistrict = () => mode === 'district';

  function normalizeMode(raw) {
    return normalizeDriveMode(raw, { planet: isPlanet() });
  }

  let selectedRealStartId = null;
  try {
    const savedStart = localStorage.getItem('cityDrivingRealStart');
    if (savedStart) selectedRealStartId = savedStart;
  } catch (error) { /* storage unavailable */ }
  let menuRealPreview = false;
  let realMinimapView = null;

  function updateRouteLabel() {
    routeLabelOutput.textContent = mode === 'race' ? 'CIRCUIT' : (mode === 'open' ? 'MISSION' : 'START');
    if (mode === 'real') {
      const starts = realCity.ready ? realCity.getStarts() : [];
      const hit = starts.find((s) => s.id === selectedRealStartId) || starts[0];
      routeNameOutput.textContent = hit
        ? `${hit.name} · ${hit.blurb}`
        : `Real ${currentCity().name} streets (OpenStreetMap)`;
      return;
    }
    if (mode === 'open') {
      const mission = missionById(selectedMissionId);
      const best = progress.progress.bestSmash[currentCity().id];
      const bestTxt = best ? ` · best ${best.score}` : '';
      routeNameOutput.textContent = isPlanet()
        ? `${mission.name} · drive or fly the sphere-net${bestTxt}`
        : `${mission.name} · open ${currentCity().name}${bestTxt}`;
      return;
    }
    if (mode === 'district') {
      routeNameOutput.textContent = `${route.area} · ${route.from} → ${route.to} · ${(route.length / 1000).toFixed(1)} km`;
      return;
    }
    const circuit = circuitById(selectedCircuitId || route.circuit);
    if (!circuit.planet && mode === 'race') circuitTrack.setCircuit(circuit);
    const lapM = circuit.planet
      ? Math.round(SIZE)
      : Math.round(circuitTrack.length || route.length);
    const tier = circuit.difficulty === 'easy' ? 'Beginner' : (circuit.difficulty === 'challenge' ? 'Challenge' : 'Standard');
    const pb = progress.bestLap(circuit.id, currentCar?.id || 'civic');
    const pbTxt = pb ? ` · PB ${formatClock(pb.time)}` : '';
    const bonus = ` · race +${RACE_BONUS[0]} pts`;
    const pts = Math.round(lapM / 100);
    routeNameOutput.textContent = `${circuit.name} (${tier}) · ${(lapM / 1000).toFixed(1)} km · ${pts} pts${bonus}${pbTxt}`;
  }

  function setMode(next) {
    mode = resolveDriveMode(next, { planet: isPlanet() });
    modeList.querySelectorAll('button').forEach((button) => {
      button.classList.toggle('on', button.dataset.mode === mode);
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    });
    if (mode !== 'real') menuRealPreview = false;
    renderRoutes();
    renderMissions();
    if (mode === 'district') {
      routeList.querySelectorAll('button').forEach((button) => {
        button.classList.toggle('on', button.dataset.route === route.id);
      });
    }
    updateRouteLabel();
    try { localStorage.setItem('cityDrivingMode', mode); } catch (error) { /* storage unavailable */ }
    if (menuBackdropReady) syncMenuBackdrop();
  }
  const startButton = document.getElementById('start-drive');
  const realButton = modeList.querySelector('[data-mode="real"]');
  const districtButton = modeList.querySelector('[data-mode="district"]');
  const openButton = modeList.querySelector('[data-mode="open"]');
  const welcomeNote = document.getElementById('welcome-note');
  const missionList = document.getElementById('mission-list');
  const missionBar = document.getElementById('mission-bar');
  const missionTitle = document.getElementById('mission-title');
  const missionReward = document.getElementById('mission-reward');
  const missionFill = document.getElementById('mission-fill');
  const missionStatus = document.getElementById('mission-status');
  const missionBest = document.getElementById('mission-best');
  const smashComboOut = document.getElementById('smash-combo');
  const smashScoreOut = document.getElementById('smash-score');
  const smashScoreFill = document.getElementById('smash-score-fill');
  const dailyCard = document.getElementById('daily-card');
  const dailyTitle = document.getElementById('daily-title');
  const dailyBlurb = document.getElementById('daily-blurb');
  const dailyReward = document.getElementById('daily-reward');
  const dailyDone = document.getElementById('daily-done');
  const acceptDaily = document.getElementById('accept-daily');
  const streakLine = document.getElementById('streak-line');
  const tripMilestones = document.getElementById('trip-milestones');

  function refreshRealMap() {
    realButton.hidden = !realCity.available() || !!currentCity().planet || !!currentCity().wrap;
    if (districtButton) districtButton.hidden = !!currentCity().planet;
    if (openButton) openButton.textContent = currentCity().planet ? 'Free roam' : 'Open city';
    if (realButton.hidden && mode === 'real') setMode(isPlanet() ? 'open' : 'district');
    if (isPlanet() && mode === 'district') setMode('open');
  }

  const startPicker=document.getElementById('open-start');
  function openSpawn(){
    const selected = missionById(selectedMissionId);
    if (isOpenMode() && !isPlanet() && !!selected.depot) return jobPose(selected, currentCity().drive);
    return (isOpenMode() && !isPlanet() && coastalStart(startPicker.value,currentCity())) || spawnFor(route.id);
  }
  startPicker.addEventListener('change',showOpenMenu);
  function renderMissions() {
    document.getElementById('open-start-label').hidden=!isOpenMode()||!!currentCity().wrap;
    if (!missionList) return;
    const show = mode === 'open';
    missionList.hidden = !show;
    document.getElementById('career-track').hidden = !show;
    if (!show) return;
    if (isPlanet() && !!missionById(selectedMissionId).depot) selectedMissionId = 'free_explore';
    const next = listMissions().find(m => m.stage === career.stage + 1);
    const chosen = missionById(selectedMissionId);
    document.getElementById('career-title').textContent = next
      ? 'Career ' + next.stage + '/3 · ' + next.name + ' · +75 XP bonus'
      : 'Career · All 3 stages cleared';
    startPicker.disabled = !!chosen.depot;
    startPicker.hidden = startPicker.disabled;
    document.querySelector('label[for="open-start"]').textContent = startPicker.disabled ? 'Fixed start' : 'Start near';
    document.getElementById('career-goal').textContent = chosen.blurb +
      (chosen.kind === 'event' ? ' Drive through the gold gates on the ground.' : chosen.depot ? ' Auto start · Stop in each yellow zone for 1 second.' : '');
    if (chosen.kind==='courier') {
      const city=currentCity();
      document.getElementById('career-title').textContent='Landmark delivery · '+chosen.name+' · +'+chosen.reward+' pts';
      const best=deliveryBest(store.user?.uid,city.id,chosen.id);
      document.getElementById('career-goal').textContent =
        deliveryRoute(city,chosen.scenic).map(stop=>stop.name).join(' → ') +
        '. Stop 1s at each yellow marker. +10 for staying grounded with no impacts or traffic penalties.' +
        (Number.isFinite(best)?' Best '+best.toFixed(2)+' s':'');
    }
    document.getElementById('career-next').hidden = !next || chosen === next;
    const missions = listMissions();
    const buttons = items => items.map(m => {
      const active = m.id === selectedMissionId;
      const tag = m.reward ? ' · +' + m.reward : '';
      const cleared = m.stage && m.stage <= career.stage ? '✓ ' : '';
      return `<button type="button" data-mission="${m.id}" aria-pressed="${active}" class="${active ? 'on' : ''}" title="${m.blurb}">${cleared}${m.name}${tag}</button>`;
    }).join('');
    const regular = missions.filter(m => !m.depot && (!m.stage || m.stage <= career.stage + 1));
    const jobs = missions.filter(m => m.kind === 'job');
    missionList.innerHTML = buttons(regular) + (isPlanet() ? '' :
      '<strong class="job-heading">Landmark delivery</strong>' + buttons(missions.filter(m=>m.kind==='courier')) +
      '<strong class="job-heading">Coastal jobs</strong>' + buttons(jobs) +
      '<strong class="job-heading">Street events</strong>' + buttons(missions.filter(m=>m.kind==='event')));
  }

  document.getElementById('career-next').addEventListener('click', () => {
    const next = listMissions().find(m => m.stage === career.stage + 1);
    if (next) selectMission(next.id);
  });

  function selectMission(id) {
    const wasJob = !!missionById(selectedMissionId).depot;
    selectedMissionId = missionById(id).id;
    welcomeNote.textContent = missionById(id).blurb;
    try { localStorage.setItem('cityDrivingMission', selectedMissionId); } catch (error) { /* storage unavailable */ }
    renderMissions();
    updateRouteLabel();
    if (isOpenMode() && !hasStarted && (wasJob || !!missionById(id).depot)) showOpenMenu();
  }

  function refreshDailyCard() {
    records.render();
    const today = dailyChallengeFor();
    if (dailyChallenge.id !== today.id) dailyActive = false;
    dailyChallenge = today;
    dailyCard.hidden = false;
    dailyTitle.textContent = dailyChallenge.title;
    acceptDaily.textContent = 'Drive in ' + cityName(dailyChallenge.cityId);
    dailyBlurb.textContent = dailyChallenge.blurb;
    dailyReward.textContent = `+${dailyChallenge.reward} pts`;
    const done = progress.dailyDone(dailyChallenge);
    acceptDaily.hidden = done;
    acceptDaily.disabled = done;
    dailyDone.hidden = !done;
    const streak = progress.progress.streak | 0;
    if (streak > 0) {
      streakLine.hidden = false;
      streakLine.textContent = `Drive streak · ${streak} day${streak === 1 ? '' : 's'}`;
    } else {
      streakLine.hidden = true;
    }
  }

  function acceptDailyChallenge() {
    const ch = dailyChallenge;
    if (ch.id !== dailyChallengeFor().id) {
      refreshDailyCard();
      return;
    }
    if (progress.dailyDone(ch)) {
      refreshDailyCard();
      welcomeNote.textContent = 'Daily Drive already completed today.';
      return;
    }
    dailyActive = true;
    const city = CITY_BY_ID[ch.cityId];
    if (city) selectCity(city);
    if (ch.mode === 'race') {
      setMode('race');
      if (ch.circuitId) applyCircuit(ch.circuitId);
      if (ch.carClass === 'civic') {
        const civic = CARS.find((c) => c.id === 'civic');
        if (civic) applyDriveCar(civic);
      }
    } else if (ch.mode === 'open') {
      setMode('open');
      selectMission(ch.missionId || 'smash_rush');
    } else {
      setMode('district');
      const hit = routesFor(currentCity().id).find((r) => r.id === ch.routeId);
      if (hit) applyRoute(hit);
    }
    welcomeNote.textContent = `Daily Drive armed · ${ch.title}`;
  }
  modeList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-mode]');
    if (button) setMode(button.dataset.mode);
  });

  // ----- Player car -----
  const player = new THREE.Group();
  player.rotation.order = 'YXZ';
  player.position.set(LANES[PLAYER_GRID_LANE], 0, PLAYER_Z);
  scene.add(player);
  // Project the tyre contact patch independently of pitch and body roll.
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(1,1), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `varying vec2 vUv;
      void main(){vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);}`,
    fragmentShader: `varying vec2 vUv;
      void main(){
        vec2 p = abs(vUv*2.-1.);
        float d = length(max(p-vec2(.45,.53),0.));
        float a = .65*(1.-smoothstep(.02,.46,d));
        a += .25*(1.-smoothstep(.0,.17,length(p-vec2(.61,.46))));
        gl_FragColor = vec4(.018,.022,.031,a);
      }`
  }));
  contact.rotation.order = 'YXZ';
  contact.rotation.x = -Math.PI/2;
  contact.visible = false;
  scene.add(contact);
  const headlights = new THREE.SpotLight(0xfff1cf, 0, 80, 0.5, 0.65, 2);
  headlights.position.set(0, 0.85, -1.8);
  headlights.target.position.set(0, 0, -30);
  player.add(headlights, headlights.target);
  // Flying cars: nitrogen tank (0..1), altitude and vertical speed in metres
  let nitro = 1;
  let altitude = 0;
  let climb = 0;
  let nitroFx = 0;
  const flyStat = document.getElementById('fly-stat');
  const altOutput = document.getElementById('altitude');
  const nitroBar = document.getElementById('nitro-fill');
  const nitroButton = document.querySelector('[data-control="nitro"]');
  let carModel = null;
  let currentCar = CARS[0];
  let stats = computeStats(currentCar);
  let wheelbase = 2.7;
  function showCar(car, colorHex, upgrades, spec = {}) {
    currentCar = car;
    stats = computeStats(car, upgrades);
    if (carModel) {
      player.remove(carModel);
      disposeCar(carModel);
    }
    carModel = buildCarModel(THREE, car, colorHex);
    applyFinish(carModel,spec);
    wheelbase = carModel.userData.halfLen * 2 - 1.85;
    player.add(carModel);
    contact.scale.set(car.build.W*1.55,car.build.L*1.34,1);
    // Immediately playable fallback, including the dynamic jets on flying cars.
    const shell = carModel;
    loadCar(car.id, colorHex).then(model => {
      if (shell !== carModel) return disposeCar(model);
      applyFinish(model,spec);
      model.userData.paint.color.copy(shell.userData.paint.color);
      for (const part of [...shell.children]) {
        if (part.userData.len) continue;
        shell.remove(part);
        disposeCar(part);
      }
      Object.assign(shell.userData, model.userData);
      shell.add(model);
    }).catch(error => console.warn('Using local car geometry', error));
    altitude = 0;
    climb = 0;
    nitro = 1;
    flyStat.hidden = !car.fly;
    nitroButton.hidden = !car.fly;
  }
  showCar(CARS[0], CARS[0].colors[0], defaultUpgrades());

  const cityTag = document.getElementById('city-tag');
  const cityCode = document.getElementById('city-code');
  const cityIntro = document.getElementById('city-intro');
  const cityNameOutput = document.getElementById('city-name');
  const CITY_CODES = { singapore: 'SG', newyork: 'NYC', shanghai: 'SH', tokyo: 'TYO', london: 'LDN', dubai: 'DXB', circadia: 'AUR' };
  const trafficLabel = () => (currentCity().drive === 'left' ? 'LEFT-HAND TRAFFIC' : 'RIGHT-HAND TRAFFIC');

  function updateCityText() {
    const city = currentCity();
    cityTag.textContent = city.name.toUpperCase();
    cityCode.textContent = `· ${CITY_CODES[city.id] || ''}`;
    cityNameOutput.textContent = `${city.name}, ${city.country}`;
    document.title = `City Driving · ${city.name}`;
    mount.setAttribute('aria-label', `Three-dimensional ${city.name} city driving game`);
    const lapKm = ((city.grid * PITCH) / 1000).toFixed(1).replace(/\.0$/, '');
    cityIntro.textContent = city.planet
      ? `Take the wheel in ${city.name} on alien ${city.country} (~${lapKm} km sphere-net). Twin sun satellites light the crystal city — drive or fly anywhere; districts stream in as you explore.`
      : `Take the wheel in ${city.name}. District trips, open-city smash missions, racing circuits, or Real map places — tap the live minimap while driving to jump across town.`;
    roadName.textContent = trafficLabel();
    roadName.dataset.default = roadName.textContent;
  }

  function renderRoutes() {
    if (mode === 'race') {
      const list = circuitsFor({ planet: isPlanet() });
      if (!list.some((c) => c.id === selectedCircuitId)) selectedCircuitId = list[0]?.id || selectedCircuitId;
      routeList.innerHTML = list.map((c) => {
        const tag = c.difficulty === 'easy' ? ' · easy' : (c.difficulty === 'challenge' ? ' · hard' : '');
        const on = c.id === selectedCircuitId ? ' on' : '';
        return `<button type="button" data-circuit="${c.id}" class="${on.trim()}">${c.name}${tag}</button>`;
      }).join('');
      return;
    }
    if (mode === 'real') {
      const list = realCity.ready && realCity.loadedId === currentCity().id ? realCity.getStarts() : [];
      if (list.length && !list.some((s) => s.id === selectedRealStartId)) selectedRealStartId = list[0].id;
      routeList.innerHTML = list.length
        ? list.map((s) => {
          const on = s.id === selectedRealStartId ? ' on' : '';
          return `<button type="button" data-real-start="${s.id}" class="${on.trim()}">${s.name}</button>`;
        }).join('')
        : '<button type="button" disabled>Loading places…</button>';
      return;
    }
    if (mode === 'open') {
      routeList.replaceChildren();
      return;
    }
    routeList.innerHTML = routesFor(currentCity().id).map((r) => (
      `<button type="button" data-route="${r.id}">${r.name}</button>`
    )).join('');
  }
  renderRoutes();
  renderMissions();
  updateCityText();
  routeList.addEventListener('click', (event) => {
    const circuitButton = event.target.closest('[data-circuit]');
    if (circuitButton) {
      applyCircuit(circuitButton.dataset.circuit);
      return;
    }
    const realStartButton = event.target.closest('[data-real-start]');
    if (realStartButton) {
      selectedRealStartId = realStartButton.dataset.realStart;
      routeList.querySelectorAll('button').forEach((button) => {
        button.classList.toggle('on', button.dataset.realStart === selectedRealStartId);
      });
      updateRouteLabel();
      try { localStorage.setItem('cityDrivingRealStart', selectedRealStartId); } catch (error) { /* storage unavailable */ }
      if (menuBackdropReady && !hasStarted && mode === 'real') stageRealMenu();
      return;
    }
    const button = event.target.closest('[data-route]');
    if (button) applyRoute(ROUTES.find((r) => r.id === button.dataset.route));
  });
  missionList?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-mission]');
    if (button) {
      selectMission(button.dataset.mission);
      missionList.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
    }
  });
  acceptDaily?.addEventListener('click', () => acceptDailyChallenge());
  let savedRoute = null;
  let savedMode = null;
  let savedCircuit = null;
  try {
    savedRoute = localStorage.getItem('cityDrivingRoute');
    savedMode = localStorage.getItem('cityDrivingMode');
    savedCircuit = localStorage.getItem('cityDrivingCircuit');
  } catch (error) { /* storage unavailable */ }
  setMode(normalizeMode(savedMode));
  applyRoute(routesFor(currentCity().id).find((r) => r.id === savedRoute) || routesFor(currentCity().id)[0]);
  if (savedCircuit && circuitsFor({ planet: isPlanet() }).some((c) => c.id === savedCircuit)) {
    selectedCircuitId = savedCircuit;
  } else {
    selectedCircuitId = route.circuit;
  }
  refreshRealMap();
  refreshDailyCard();

  const keys = new Set();
  const controls = { left: false, right: false, gas: false, brake: false, reverse: false, nitro: false };
  const hud = document.querySelector('.hud');
  const speedOutput = document.getElementById('speed');
  const distanceOutput = document.getElementById('distance');
  const stateOutput = document.getElementById('drive-state');
  const gearOutput = document.getElementById('gear');
  const rpmFill = document.getElementById('rpm-fill');
  const muteButton = document.getElementById('toggle-mute');
  const cameraButton = document.getElementById('cycle-camera');
  const startPanel = document.getElementById('welcome');
  const pausePanel = document.getElementById('paused');
  const pauseButton = document.getElementById('pause-drive');
  const hint = document.getElementById('hint');
  const gameRoot = document.querySelector('.city-game');
  const exitGameButton = document.getElementById('exit-game');
  const fsRetryButton = document.getElementById('fs-retry');
  let immersiveWanted = false;

  function isDisplayStandalone() {
    return window.matchMedia('(display-mode: fullscreen)').matches
      || window.matchMedia('(display-mode: standalone)').matches
      || window.navigator.standalone === true;
  }
  function isNativeFullscreen() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement);
  }
  function syncAppViewport() {
    const vv = window.visualViewport;
    // Prefer visualViewport (excludes browser chrome); fall back to layout viewport.
    const width = Math.round(vv?.width || window.innerWidth || document.documentElement.clientWidth);
    const height = Math.round(vv?.height || window.innerHeight || document.documentElement.clientHeight);
    if (width > 0) document.documentElement.style.setProperty('--app-width', `${width}px`);
    if (height > 0) document.documentElement.style.setProperty('--app-height', `${height}px`);
    // Keep the immersive layer pinned to the visible viewport origin (iOS rubber-band / URL-bar shift).
    if (vv && immersiveWanted) {
      gameRoot.style.top = `${Math.round(vv.offsetTop)}px`;
      gameRoot.style.left = `${Math.round(vv.offsetLeft)}px`;
    } else {
      gameRoot.style.top = '0px';
      gameRoot.style.left = '0px';
    }
  }
  function canRequestFullscreen(el) {
    return !!(el && (el.requestFullscreen || el.webkitRequestFullscreen || el.webkitRequestFullScreen || el.mozRequestFullScreen || el.msRequestFullscreen));
  }
  async function requestFsOn(el) {
    if (!el || isNativeFullscreen()) return true;
    const attempts = [];
    if (el.requestFullscreen) {
      attempts.push(() => el.requestFullscreen({ navigationUI: 'hide' }));
      attempts.push(() => el.requestFullscreen());
    }
    if (el.webkitRequestFullscreen) attempts.push(() => el.webkitRequestFullscreen());
    if (el.webkitRequestFullScreen) attempts.push(() => el.webkitRequestFullScreen(Element.ALLOW_KEYBOARD_INPUT || 0));
    if (el.mozRequestFullScreen) attempts.push(() => el.mozRequestFullScreen());
    if (el.msRequestFullscreen) attempts.push(() => el.msRequestFullscreen());
    for (const attempt of attempts) {
      try {
        await attempt();
        if (isNativeFullscreen()) return true;
      } catch (error) { /* try next strategy */ }
    }
    return isNativeFullscreen();
  }
  async function enterFullscreen() {
    if (isDisplayStandalone() || isNativeFullscreen()) {
      updateFsRetryUi(false);
      return true;
    }
    // Prefer the game shell, then the document — some mobile browsers are picky.
    const ok = await requestFsOn(gameRoot) || await requestFsOn(document.documentElement) || await requestFsOn(document.body);
    updateFsRetryUi(!ok && canRequestFullscreen(document.documentElement));
    return ok;
  }
  async function leaveFullscreen() {
    updateFsRetryUi(false);
    try {
      if (document.exitFullscreen && document.fullscreenElement) await document.exitFullscreen();
      else if (document.webkitExitFullscreen && document.webkitFullscreenElement) document.webkitExitFullscreen();
      else if (document.mozCancelFullScreen && document.mozFullScreenElement) document.mozCancelFullScreen();
      else if (document.msExitFullscreen && document.msFullscreenElement) document.msExitFullscreen();
    } catch (error) { /* ignore */ }
  }
  function updateFsRetryUi(show) {
    if (!fsRetryButton) return;
    // Only offer a retry when Fullscreen API exists but is not active (typical on Android if the first call was blocked).
    fsRetryButton.hidden = !show || isDisplayStandalone() || isNativeFullscreen();
  }
  function tryHideMobileBrowserChrome() {
    // Best-effort: nudge mobile browsers to collapse the URL bar by briefly allowing overflow scroll.
    if (isDisplayStandalone() || isNativeFullscreen()) return;
    const html = document.documentElement;
    const prev = html.style.height;
    html.style.height = `${Math.max(window.innerHeight, screen.height || 0) + 1}px`;
    window.scrollTo(0, 1);
    requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      html.style.height = prev;
      syncAppViewport();
      resize();
    });
  }
  function setPlayChrome(active) {
    immersiveWanted = active;
    gameRoot.classList.toggle('is-playing', active);
    document.documentElement.classList.toggle('is-immersive', active);
    if (active) {
      syncAppViewport();
      tryHideMobileBrowserChrome();
      // Fire Fullscreen API immediately while still in the user-gesture stack when possible.
      enterFullscreen().then(() => {
        syncAppViewport();
        resize();
      });
    } else {
      leaveFullscreen();
      gameRoot.style.top = '0px';
      gameRoot.style.left = '0px';
    }
    syncAppViewport();
    resize();
  }
  function exitToGames() {
    setPlayChrome(false);
    window.location.href = 'games.html';
  }
  exitGameButton.addEventListener('click', exitToGames);
  fsRetryButton.addEventListener('click', async () => {
    const ok = await enterFullscreen();
    if (ok) {
      syncAppViewport();
      resize();
    } else {
      tryHideMobileBrowserChrome();
    }
  });
  // Keep the layout glued to the visible viewport while playing (address bar show/hide).
  syncAppViewport();
  const fsTip = document.getElementById('fs-tip');
  const touchLikely = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  if (fsTip && touchLikely && !isDisplayStandalone()) fsTip.hidden = false;

  function syncMuteUi() {
    muteButton.classList.toggle('muted', audio.muted);
    muteButton.setAttribute('aria-label', audio.muted ? 'Unmute sound' : 'Mute sound');
    muteButton.title = audio.muted ? 'Unmute (M)' : 'Mute (M)';
  }
  function syncCameraUi() {
    cameraButton.classList.toggle('hood', camMode === 'hood');
    cameraButton.classList.toggle('aerial', camMode === 'aerial');
    cameraButton.dataset.cam = camMode;
    const next = CAM_MODES[(CAM_MODES.indexOf(camMode) + 1) % CAM_MODES.length];
    cameraButton.setAttribute('aria-label', `Camera: ${CAM_LABELS[camMode]}. Switch to ${CAM_LABELS[next]}`);
    cameraButton.title = `${CAM_LABELS[camMode]} cam (C)`;
  }
  syncMuteUi();
  syncCameraUi();
  muteButton.addEventListener('click', () => {
    audio.resume();
    audio.setMuted(!audio.muted);
    syncMuteUi();
  });
  let camSnapT = 0;
  function cycleCamera() {
    camMode = CAM_MODES[(CAM_MODES.indexOf(camMode) + 1) % CAM_MODES.length];
    // Snap briefly so Chase→Driver never lerps through a rear-facing pose.
    camSnapT = 0.22;
    try { localStorage.setItem('cityDrivingCam', camMode); } catch (error) { /* storage unavailable */ }
    syncCameraUi();
  }
  cameraButton.addEventListener('click', cycleCamera);

  function setGear(label) {
    if (gearOutput.textContent !== label) gearOutput.textContent = label;
    gearOutput.classList.toggle('rev', label === 'R');
    gearOutput.classList.toggle('drive', label === 'D');
  }

  function pulseImpact(strength, { force = false } = {}) {
    if (strength < 0.08) return;
    camShakeMag = Math.max(camShakeMag, Math.min(0.55, strength));
    overlay.impact(strength);
    if (force || impactCool <= 0) {
      audio.impact(strength);
      impactCool = 0.22;
      if (strength > 0.18) {
        fx.burst(player.position.x, player.position.y + 0.4, freeActive ? player.position.z : PLAYER_Z, strength);
      }
    }
  }

  function updateCamera(delta, {
    px, py, pz, heading: face, speedRatio, free
  }) {
    const hood = camMode === 'hood';
    const aerial = camMode === 'aerial';
    // Keep every rig locked to the car's actual height so flying never leaves the lens on the ground.
    const carY = Number.isFinite(py) ? py : altitude;
    const flyBlend = THREE.MathUtils.clamp((carY - 6) / 50, 0, 1);
    // High-sky blend: pull the lens farther so a pocket planet reads as a whole world from ~1 km up.
    const skyBlend = THREE.MathUtils.clamp((carY - 180) / 820, 0, 1);
    const planetSky = free && isPlanet() ? skyBlend : skyBlend * 0.45;
    const roof = currentCar.build?.roofH || 1.4;
    const belt = currentCar.build?.belt || roof * 0.7;
    // Raised windshield perch: high enough to read as a driver's seat, even on low hypercars.
    const eyeHeight = Math.max(1.62, Math.min(roof + 0.28, belt + 0.7));
    // Free roam: tighten follow smoothly with speed (no hard snap at ~200 km/h).
    // Use throttle `speed`, not the open-city ground-sync meter — that meter hunts near
    // kerbs/buildings and was pumping hyperBlend / FOV into a visible shake.
    const speedSmoothing = advanceCameraSpeedSmoothing({
      THREE, camSpeedSmooth, speed, delta
    });
    const absSpeed = speedSmoothing.absSpeed;
    camSpeedSmooth = speedSmoothing.camSpeedSmooth;
    // Flying cars: keep the chase silky at high speed — hyper-tighten / FOV punch read as shake.
    const blend = computeFreeCameraBlend({
      THREE,
      free,
      fly: currentCar.fly,
      carY,
      camSpeedSmooth,
      freeActive,
      circuitActive
    });
    const flyCruise = blend.flyCruise;
    const hyperBlend = blend.hyperBlend;
    const openCalm = blend.openCalm;
    const ultraHyper = blend.ultraHyper;
    // Open mid+ (ground or fast air): district-parity lock (face aim, stick XZ).
    const districtLock = isOpenDistrictParity({
      flyCruise, absSpeed, openStreet: blend.openStreet
    });
    const airHyperLock = districtLock;
    let back;
    let height;
    let lookAhead;
    let lookDown = 0;
    let followRate;
    let fovBase;
    let fovSpeed;
    let tremorScale;
    if (hood) {
      // Hood / driver: sit on the windshield (well forward of centre).
      // Old +1.15 put the lens behind the cabin and framed the rear of the car / seats.
      back = THREE.MathUtils.lerp(-1.05, -0.7, flyBlend);
      height = eyeHeight + 0.12 + speedRatio * 0.06 + (isPlanet() ? carY * 0 : carY);
      lookAhead = THREE.MathUtils.lerp(32, 70, planetSky);
      lookDown = planetSky * carY * 0.05;
      followRate = THREE.MathUtils.lerp(14, THREE.MathUtils.lerp(26, 16, openCalm), hyperBlend);
      fovBase = THREE.MathUtils.lerp(66, 74, planetSky);
      fovSpeed = THREE.MathUtils.lerp(8, 2, openCalm);
      tremorScale = THREE.MathUtils.lerp(0.008, 0, Math.max(hyperBlend, openCalm));
    } else if (aerial) {
      const skyBack = isPlanet()
        ? THREE.MathUtils.lerp(28, Math.max(120, planetRadius() * 0.55 + carY * 0.35), planetSky)
        : 48 + carY * 0.035;
      back = THREE.MathUtils.lerp(THREE.MathUtils.lerp(16, 30, flyBlend), skyBack, isPlanet() ? planetSky : flyBlend * 0.3);
      height = isPlanet()
        ? THREE.MathUtils.lerp(THREE.MathUtils.lerp(26, 42, flyBlend), 80 + carY * 0.25, planetSky)
        : carY + THREE.MathUtils.lerp(THREE.MathUtils.lerp(26, 42 + carY * 0.1, flyBlend), 90 + carY * 0.15, planetSky);
      // Look well ahead of the car so aerial is a map view, not a stare at the rear bumper.
      lookAhead = THREE.MathUtils.lerp(THREE.MathUtils.lerp(12, 18, flyBlend), 6, planetSky);
      lookDown = isPlanet() ? THREE.MathUtils.lerp(0, Math.min(40 + carY * 0.04, planetRadius() * 0.2), planetSky) : 0;
      followRate = THREE.MathUtils.lerp(THREE.MathUtils.lerp(5.0, 3.6, planetSky), THREE.MathUtils.lerp(18, 10, openCalm), hyperBlend);
      fovBase = THREE.MathUtils.lerp(56, 70, planetSky);
      fovSpeed = THREE.MathUtils.lerp(10, 3, openCalm);
      tremorScale = THREE.MathUtils.lerp(0.005, 0, Math.max(hyperBlend, openCalm));
    } else {
      const skyBack = isPlanet()
        ? THREE.MathUtils.lerp(22, Math.max(90, planetRadius() * 0.4 + carY * 0.28), planetSky)
        : 40 + carY * 0.03;
      // Equator orbit race: pull back a touch so the whole car stays framed on the curved deck.
      const chaseBack = (isPlanet() && circuitActive) ? 14.5 : 11.8;
      const chaseHeight = (isPlanet() && circuitActive) ? 6.4 : 5.2;
      // Mild speed ease only — large offsets read as shake when throttle hunts near redline.
      const speedBack = THREE.MathUtils.lerp(0, 1.1, hyperBlend) * (1 - openCalm * 0.85);
      const speedDrop = THREE.MathUtils.lerp(0, 0.25, hyperBlend) * (1 - openCalm * 0.85);
      const airFrame = computeAirChaseFrame({
        THREE, flyCruise, flyBlend, chaseBack, chaseHeight, absSpeed
      });
      if (airFrame.cruise && !isPlanet()) {
        // Freeze framing while airborne — climb at 0 km/h must not morph back/lookAhead
        // (that made lane marks stream in screen space like high-speed scrolling).
        // Fast air: lookAhead already shrunk to district-parity (4) inside computeAirChaseFrame.
        back = THREE.MathUtils.lerp(airFrame.back, skyBack, planetSky * 0.25);
        height = carY + THREE.MathUtils.lerp(airFrame.heightExtra, 60 + carY * 0.1, planetSky);
        lookAhead = THREE.MathUtils.lerp(airFrame.lookAhead, 4, planetSky);
      } else {
        back = THREE.MathUtils.lerp(THREE.MathUtils.lerp(chaseBack, 22, flyBlend), skyBack, isPlanet() ? planetSky : flyBlend * 0.25) + speedBack;
        height = isPlanet()
          ? THREE.MathUtils.lerp(THREE.MathUtils.lerp(chaseHeight, 16, flyBlend), 50 + carY * 0.18, planetSky)
          : carY + THREE.MathUtils.lerp(THREE.MathUtils.lerp(5.2 - speedRatio * 0.35 - speedDrop, 16 + flyBlend * 10, flyBlend), 60 + carY * 0.1, planetSky);
        lookAhead = THREE.MathUtils.lerp(THREE.MathUtils.lerp(16, 7, flyBlend), 4, planetSky)
          + THREE.MathUtils.lerp(0, 4, hyperBlend) * (1 - openCalm * 0.9);
      }
      lookDown = isPlanet() ? THREE.MathUtils.lerp(0, Math.min(24 + carY * 0.03, planetRadius() * 0.12), planetSky) : 0;
      followRate = computeOpenChaseFollowRate({
        THREE, planetSky, openCalm, hyperBlend, flyCruise, districtLock
      });
      fovBase = THREE.MathUtils.lerp(baseFov, 68, planetSky);
      fovSpeed = THREE.MathUtils.lerp(16, 3, Math.max(openCalm, hyperBlend));
      tremorScale = THREE.MathUtils.lerp(0.01, 0, Math.max(hyperBlend, openCalm));
      if (openCalm > 0.2 && !isPlanet() && !airFrame.cruise) {
        height = carY + THREE.MathUtils.lerp(5.2, 5.05, openCalm);
        // Freeze lookAhead morph when sticky-locked — speed-bobbed lookAhead reads as sway.
        if (districtLock) lookAhead = 16;
      }
      // District never speed-bobs FOV; kill air FOV punch entirely once flying.
      if (airFrame.cruise) {
        fovSpeed = 0;
        tremorScale = 0;
      }
    }

    let targetX;
    let targetY;
    let targetZ;
    let lookX;
    let lookY;
    let lookZ;
    if (free && isPlanet()) {
      // Always aim with camHeading (catch-up rate scales with speed elsewhere) — no hard face snap.
      const faceHeading = camHeading;
      // Hood uses the same absolute eye height as flat; chase/aerial use the blended rig height.
      const rigHeight = hood ? (eyeHeight + 0.12 + speedRatio * 0.06) : height;
      cameraOnSphere({
        x: mapX,
        y: carY,
        z: mapZ,
        heading: faceHeading,
        back,
        height: rigHeight,
        lookAhead,
        lookDown,
        camPos: _planetCamPos,
        camLook: _planetCamLook,
        camUp: _planetCamUp
      });
      // From orbit, bias the look target toward the planet centre so the globe stays framed.
      if (planetSky > 0.2) {
        _planetCamLook.multiplyScalar(1 - planetSky * 0.65);
      }
      targetX = _planetCamPos.x;
      targetY = _planetCamPos.y;
      targetZ = _planetCamPos.z;
      lookX = _planetCamLook.x;
      lookY = _planetCamLook.y;
      lookZ = _planetCamLook.z;
      camUp.lerp(_planetCamUp, Math.min(1, delta * followRate));
    } else {
      camUp.set(0, 1, 0);
      // Free uses lagged camHeading; race highway uses the car's face. Never hard-swap mid-frame.
      const aim = free ? camHeading : face;
      const sx = Math.sin(aim);
      const cz = Math.cos(aim);
      targetX = free ? (px - sx * back) : (px * (hood ? 1 : aerial ? 0.18 : 0.34));
      targetY = isPlanet() ? height : (hood ? height : height);
      // Race mode keeps the car pinned at PLAYER_Z; place cabin/aerial/chase relative to that rail.
      targetZ = free
        ? (pz + cz * back)
        : (hood || aerial ? PLAYER_Z + back : 11.8);
      lookX = free
        ? (px + sx * lookAhead)
        : (px * (hood ? 1 : aerial ? 0.1 : 0.2) + face * (hood ? 10 : aerial ? 4 : 14));
      lookY = hood
        ? carY + eyeHeight * 0.42
        : (aerial
          ? carY + 1.2
          : carY + (flyCruise >= 0.15
            ? computeAirChaseFrame({ THREE, flyCruise, flyBlend }).lookYExtra
            : THREE.MathUtils.lerp(1.2, 0.35, flyBlend)));
      lookZ = free
        ? (pz - cz * lookAhead)
        : (hood ? -lookAhead : aerial ? PLAYER_Z - lookAhead : -16);
      if (!free) {
        if (hood) targetY = carY + eyeHeight + 0.12 + speedRatio * 0.06;
        else if (aerial) targetY = carY + THREE.MathUtils.lerp(26, 42 + carY * 0.1, flyBlend);
        else targetY = carY + THREE.MathUtils.lerp(5.2 - speedRatio * 0.35, 16 + flyBlend * 10, flyBlend);
      } else if (!isPlanet()) {
        if (hood) targetY = carY + eyeHeight + 0.12 + speedRatio * 0.06;
      }
    }
    // Catch up fast on big altitude jumps so flying never leaves the lens near the ground.
    // Ground ultra: mild follow cap. Fast open air: stick to the car (district fixed-rail equivalent).
    // Mode switches still snap so C never shows a mid-lerp rear view.
    const followState = computeCameraFollow({
      camSnapT,
      delta,
      followRate,
      liftGap: Math.hypot(targetX - camPos.x, targetY - camPos.y, targetZ - camPos.z),
      openCalm,
      hyperBlend,
      ultraHyper,
      districtLock
    });
    camSnapT = followState.camSnapT;
    const follow = followState.follow;
    camPos.x += (targetX - camPos.x) * follow;
    camPos.y += (targetY - camPos.y) * follow;
    camPos.z += (targetZ - camPos.z) * follow;
    camLook.x += (lookX - camLook.x) * follow;
    camLook.y += (lookY - camLook.y) * follow;
    camLook.z += (lookZ - camLook.z) * follow;
    // Hover + fast air: snap Y so stepFlight climb bob doesn't parallax the deck.
    if (shouldSnapAirCameraY({ flyCruise, absSpeed }) && !isPlanet()) {
      camPos.y = targetY;
      camLook.y = lookY;
    }
    // Suspension-like shake: critically damped spring, not per-frame random noise.
    // Road "bumps" are absorbed — only brief impact impulses move the lens, then settle.
    camShakeMag = applyCameraShake({
      THREE,
      camShake,
      camShakeVel,
      camShakeMag,
      delta,
      hyperBlend,
      openCalm,
      ultraHyper,
      absSpeed,
      speedRatio,
      tremorScale,
      camSnapT
    }).camShakeMag;
    camera.up.copy(camUp);
    camera.position.set(camPos.x + camShake.x, camPos.y + camShake.y, camPos.z + camShake.z);
    camera.lookAt(camLook.x, camLook.y, camLook.z);
    cameraButton.dataset.camY = camPos.y.toFixed(1);
    cameraButton.dataset.carY = carY.toFixed(1);
    // Stretch clip/fog when high so the city below stays visible from the air.
    const horizon = freeActive ? (freeCity.loadHorizon || 900) : 700;
    const R = isPlanet() ? planetRadius() : 0;
    const far = isPlanet()
      ? Math.max(1500, R * 6 + carY * 4)
      : Math.max(700 + carY * 3.5, wraps() ? SIZE * 1.6 + carY * 2.2 : 700 + carY * 3.5);
    const clipNear=mode==='open'&&phase==='drive'&&camMode==='chase'?0.45:0.1;
    if (Math.abs(camera.far - far) > 8 || camera.near!==clipNear) {
      camera.near=clipNear;
      camera.far = far;
      camera.updateProjectionMatrix();
    }
    if (freeActive) {
      if (isPlanet()) {
        // Thin atmosphere near the surface; clear dark sky once you leave the planet.
        // Soft atmospheric haze near the surface; clear to space black once you leave the limb.
        // Crystal-clear near the surface (long fog), then open to space black in orbit.
        const fogFar = THREE.MathUtils.lerp(R * 3.4, R * 12 + carY * 2.8, planetSky);
        const fogCol = new THREE.Color().setHSL(
          THREE.MathUtils.lerp(0.56, 0.72, planetSky),
          THREE.MathUtils.lerp(0.16, 0.06, planetSky),
          THREE.MathUtils.lerp(0.62, 0.015, planetSky)
        );
        scene.fog.color.copy(fogCol);
        scene.background = fogCol.clone();
        scene.fog.near = THREE.MathUtils.lerp(R * 0.85, R * 2.0, planetSky);
        scene.fog.far = fogFar;
      } else {
        const baseFog = realActive ? 400 : 320;
        const fogFar = wraps()
          ? Math.max(SIZE * 1.35, 900 + carY * 2.4)
          : Math.min(baseFog + carY * 2.8, horizon * 0.82);
        const fogNear = Math.min((realActive ? 55 : 70) + carY * 0.35, fogFar * 0.35);
        // Hover climb: don't retarget fog every frame — continuous fog shifts shimmer the deck.
        if (flyCruise < 0.15
          || Math.abs(fogFar - scene.fog.far) > 24
          || Math.abs(fogNear - scene.fog.near) > 8) {
          scene.fog.near = fogNear;
          scene.fog.far = fogFar;
        }
      }
    }
    // District has no nitro FOV punch. Air/open calm: tiny nitro bloom only.
    const nitroFov = flyCruise > 0.2
      ? nitroFx * 0.35
      : (openCalm > 0.5 ? nitroFx * 1.2 : nitroFx * 4);
    const fov = fovBase + speedRatio * fovSpeed * (1 - flyCruise * 0.55) * (1 - openCalm * 0.85) + nitroFov;
    if (Math.abs(camera.fov - fov) > 0.05) {
      // Open city high speed: slower FOV lerp so meter/throttle noise doesn't punch the lens.
      const fovLerp = computeFovLerp({ flyCruise, ultraHyper, openCalm });
      camera.fov = THREE.MathUtils.lerp(camera.fov, fov, fovLerp);
      camera.updateProjectionMatrix();
    }
    // Phase 3 telemetry: cheap envelope samples for high-speed / shake regressions.
    driveTelemetry.push({
      t: clock,
      speed: absSpeed,
      camShake: Math.hypot(camShake.x, camShake.y, camShake.z),
      follow,
      headingErr: free
        ? Math.atan2(Math.sin(face - camHeading), Math.cos(face - camHeading))
        : 0,
      altitude: carY,
      ultraHyper,
      mode
    });
    if (driveDebug && !(clock * 60 % 60 | 0)) {
      // Roughly once per second while ?driveDebug=1
      try {
        window.__cityDriveTelemetry = driveTelemetry.snapshot({ minSpeed: 40 });
      } catch (error) { /* ignore */ }
    }
  }

  function presentDrive(delta, {
    throttle, braking, free, speedRatio
  }) {
    const absSpeed = Math.abs(speed);
    const rpmRatio = Math.min(1, (absSpeed / Math.max(8, stats.top)) * 0.85 + (throttle ? 0.12 : 0) + nitroFx * 0.08);
    revs = rpmRatio;
    rpmFill.style.width = `${Math.round(rpmRatio * 100)}%`;
    if (!hasStarted || !running) setGear('P');
    else if (absSpeed < 0.35 && !throttle) setGear('N');
    else if (speed < -0.35) setGear('R');
    else setGear('D');
    overlay.tick(delta);
    overlay.update({ speedRatio, nitro: nitroFx, flying: altitude > 1.5 });
    audio.update({
      active: running && phase !== 'countdown',
      speed,
      top: stats.top,
      throttle,
      braking,
      steer,
      nitro: nitroFx,
      flying: altitude > 1.5,
      idle: hasStarted && !running,
      tyreSlip,
      surfaceMu
    });
    fx.update(delta, {
      active: running && phase === 'drive',
      x: free ? player.position.x : player.position.x,
      y: player.position.y,
      z: free ? player.position.z : PLAYER_Z,
      heading: free ? heading : heading,
      speed,
      steer,
      braking,
      airborne: altitude > 1.2,
      tyreSlip
    });
  }
  let running = false;
  let phase = 'idle';
  let countdownT = 0;
  let speed = 0;
  // Speedometer uses ground-truth motion (m/s), not the uncapped throttle intent.
  let displaySpeed = 0;
  // Open-city deck height filter — stops long hills from pumping the chase cam.
  let roadYSmooth = 0;
  let distance = 0;
  let heading = 0;
  let steer = 0;
  let steerInput = 0;
  let wheelAngle = 0;
  let lastTime = 0;
  const simClock = createFixedTimestep({ maxSteps: ROAD_MAX_STEPS });
  let roadClockRate = 1;
  const priorPosition = new THREE.Vector3();
  const physicsPosition = new THREE.Vector3();
  const priorRotation = new THREE.Quaternion();
  const physicsRotation = new THREE.Quaternion();
  let priorHeading = 0;
  let hasPriorPose = false;
  document.addEventListener('visibilitychange', () => {
    lastTime = performance.now();
    simClock.reset();
    hasPriorPose = false;
  });
  const driveTelemetry = createJitterTelemetry();
  const driveDebug = (() => {
    try { return new URLSearchParams(location.search).has('driveDebug'); } catch (error) { return false; }
  })();
  let lastForward = 0;
  let lastGas = false;
  let lastBraking = true;
  let collisionCooldown = 0;
  let crashes = 0;
  let trafficTouched = false;
  let tripDone = false;
  let raceTime = 0;
  let clock = 0;
  let boardTimer = 0;
  let hasStarted = false;
  let prevSpeed = 0;
  let accelSmooth = 0;
  let throttle = 0;
  let brakePressure = 0;
  const rollSpring = chassisSpring();
  const pitchSpring = chassisSpring();
  let impactShake = 0;
  let impactCool = 0;
  // Camera suspension: smoothed speed for blend + spring-damped shake (no high-freq random jitter).
  let camSpeedSmooth = 0;
  const camShakeVel = new THREE.Vector3();
  const smashOutput = document.getElementById('smashed');
  const smashStat = document.getElementById('smash-stat');
  const tiltToggle = document.getElementById('tilt-toggle');
  const touchControls = document.querySelector('.touch-controls');
  const tiltNeedle = document.getElementById('tilt-needle');
  const isTouchDevice = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  const tilt = { enabled: false, listening: false, raw: 0, neutral: null, value: 0 };
  const racePanel = document.getElementById('race-panel');
  const racePos = document.getElementById('race-pos');
  const raceTotal = document.getElementById('race-total');
  const raceTimeOut = document.getElementById('race-time');
  const raceBoard = document.getElementById('race-board');
  const countdownOut = document.getElementById('countdown');
  const resultsBoard = document.getElementById('results-board');
  const isRace = () => mode === 'race';
  const isFree = () => mode === 'open' || mode === 'real' || mode === 'district';
  let freeActive = false;
  let camHeading = 0;
  let mapTimer = 0;


  function applyCircuitSky(circuit) {
    world.setRoute({
      ...route,
      sky: circuit.sky,
      ground: circuit.ground,
      hemi: circuit.hemi,
      sun: circuit.sun,
      sunColor: circuit.sunColor,
      night: !!circuit.night,
      water: 0,
      area: circuit.area
    });
  }

  function placeCircuitCamera(spawn) {
    heading = spawn.heading;
    camHeading = spawn.heading;
    const back = 20;
    const height = 8.5;
    const look = 48;
    camPos.set(
      spawn.x - Math.sin(spawn.heading) * back,
      (spawn.y || 0) + height,
      spawn.z + Math.cos(spawn.heading) * back
    );
    camLook.set(
      spawn.x + Math.sin(spawn.heading) * look,
      (spawn.y || 0) + 1.6,
      spawn.z - Math.cos(spawn.heading) * look
    );
    camUp.set(0, 1, 0);
    camera.up.copy(camUp);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    player.position.set(spawn.x, spawn.y || 0, spawn.z);
    player.rotation.set(0, -spawn.heading, 0);
  }

  function showDistrictMenu() {
    menuCircuitPreview = false;
    menuRealPreview = false;
    circuitTrack.setVisible(false);
    freeCity.setVisible(false);
    realCity.setVisible(false);
    world.setFreeMode(false);
    world.setPlanetSky(false);
    blocks.forEach((block) => { block.visible = true; });
    resetCarPose();
    camPos.set(0, 5.0, 11.8);
    camLook.set(0, 1.1, -16);
    camUp.set(0, 1, 0);
    camera.up.copy(camUp);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    world.followPlayer(0, -30, true);
    world.setRoute(route);
    scene.fog.near = 110;
    scene.fog.far = 430;
    if (mode !== 'race') trafficSystem.populate(16);
    else trafficSystem.clearTraffic();
    locationName.textContent = areaLabel;
  }

  function placeRealPreviewCamera(spawn) {
    const back = 16;
    const height = 7.2;
    const lookAhead = 22;
    const sx = Math.sin(spawn.heading);
    const cz = Math.cos(spawn.heading);
    mapX = spawn.x;
    mapZ = spawn.z;
    heading = spawn.heading;
    camHeading = spawn.heading;
    player.position.set(spawn.x, 0, spawn.z);
    player.rotation.set(0, -spawn.heading, 0);
    camPos.set(spawn.x - sx * back, height, spawn.z + cz * back);
    camLook.set(spawn.x + sx * lookAhead, 1.4, spawn.z - cz * lookAhead);
    camUp.set(0, 1, 0);
    camera.up.copy(camUp);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    world.setPlanetSky(false);
    world.followPlayer(spawn.x, spawn.z, true);
    scene.fog.near = 55;
    scene.fog.far = 380;
  }

  function stageRealMenu() {
    if (mode !== 'real' || hasStarted || !realCity.ready) return;
    menuRealPreview = true;
    menuCircuitPreview = false;
    leaveCircuit();
    freeActive = false;
    realActive = true;
    freeCity.setVisible(false);
    realCity.setVisible(true);
    world.setFreeMode(true);
    blocks.forEach((block) => { block.visible = false; });
    trafficSystem.clearTraffic();
    trafficSystem.clearRacers();
    finishGate.visible = false;
    smashStat.hidden = true;
    minimap.hidden = false;
    const starts = realCity.getStarts();
    if (!starts.some((s) => s.id === selectedRealStartId)) selectedRealStartId = starts[0]?.id || null;
    renderRoutes();
    updateRouteLabel();
    const spawn = realCity.spawnAt(selectedRealStartId);
    placeRealPreviewCamera(spawn);
    areaLabel = spawn.name || 'REAL MAP';
    locationName.textContent = areaLabel.toUpperCase();
    drawMinimap();
    welcomeNote.textContent = 'Tap the map while driving to jump across the city.';
  }

  function showRealMenu() {
    menuCircuitPreview = false;
    menuRealPreview = true;
    const city = currentCity();
    if (realCity.ready && realCity.loadedId === city.id) {
      stageRealMenu();
      return;
    }
    // Keep district backdrop until the pack is ready, then swap into the real streets.
    showDistrictMenu();
    realCity.setVisible(false);
    startButton.disabled = true;
    welcomeNote.textContent = `Loading real ${city.name} streets…`;
    realCity.load(city, (text) => { welcomeNote.textContent = text; }).then((ok) => {
      startButton.disabled = false;
      if (!ok) {
        welcomeNote.textContent = 'Could not load the real map; using District drive.';
        setMode('district');
        return;
      }
      if (mode === 'real' && !hasStarted) stageRealMenu();
    });
  }

  // Race mode welcome: stage the selected circuit so Start Drive matches the backdrop.
  function showCircuitMenu() {
    menuCircuitPreview = true;
    menuRealPreview = false;
    leaveCircuit();
    freeActive = false;
    realActive = false;
    freeCity.setVisible(false);
    realCity.setVisible(false);
    world.setFreeMode(true);
    blocks.forEach((block) => { block.visible = false; });
    trafficSystem.clearTraffic();
    trafficSystem.clearRacers();
    finishGate.visible = false;
    smashStat.hidden = true;
    minimap.hidden = true;
    const circuit = circuitById(selectedCircuitId || route.circuit);
    selectedCircuitId = circuit.id;
    areaLabel = circuit.area;
    locationName.textContent = circuit.name;
    if (isPlanet() || circuit.planet) {
      circuitTrack.setVisible(false);
      freeCity.setVisible(true);
      raceTrack = planetOrbitTrack;
      const spawn = planetOrbitTrack.spawn(4.5);
      mapX = spawn.x;
      mapZ = spawn.z;
      heading = spawn.heading;
      camHeading = heading;
      freeCity.prefill(mapX, mapZ, Date.now() / 1000);
      placeObjectOnSphere(player, mapX, 0, mapZ, heading);
      const pose = poseOnSphere(mapX, 40, mapZ, heading);
      camPos.copy(pose.position).addScaledVector(pose.up, 8).addScaledVector(pose.north, -18);
      camLook.copy(pose.position);
      camUp.copy(pose.up);
      camera.up.copy(camUp);
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      world.setPlanetSky(true);
      world.followPlanetPlayer(player.position, {
        altitude: 0, cameraPosition: camPos, sunDirs: freeCity.sunDirs()
      });
      applyCircuitSky(circuit);
      scene.fog.near = 70;
      scene.fog.far = Math.max(420, planetRadius() * 1.4);
    } else {
      raceTrack = circuitTrack;
      circuitTrack.setCircuit(circuit);
      circuitTrack.setVisible(true);
      const spawn = circuitTrack.spawn(-4.5);
      mapX = spawn.x;
      mapZ = spawn.z;
      placeCircuitCamera(spawn);
      world.setPlanetSky(false);
      world.followPlayer(spawn.x, spawn.z, true);
      applyCircuitSky(circuit);
      scene.fog.near = 90;
      scene.fog.far = 520;
    }
  }

  function showOpenMenu() {
    menuCircuitPreview = false;
    menuRealPreview = false;
    leaveCircuit();
    freeActive = false;
    realActive = false;
    // Preview the streamed open city behind the welcome card.
    freeCity.setVisible(true);
    realCity.setVisible(false);
    world.setFreeMode(true);
    blocks.forEach((block) => { block.visible = false; });
    trafficSystem.clearTraffic();
    trafficSystem.clearRacers();
    finishGate.visible = false;
    smashStat.hidden = false;
    minimap.hidden = false;
    const spawn = openSpawn();
    mapX = spawn.x;
    mapZ = spawn.z;
    heading = spawn.heading;
    camHeading = heading;
    areaLabel = route.area;
    locationName.textContent = areaLabel;
    if (isPlanet()) {
      freeCity.prefill(mapX, mapZ, Date.now() / 1000);
      placeObjectOnSphere(player, mapX, 0, mapZ, heading);
      const pose = poseOnSphere(mapX, 40, mapZ, heading);
      camPos.copy(pose.position).addScaledVector(pose.up, 8).addScaledVector(pose.north, -18);
      camLook.copy(pose.position);
      camUp.copy(pose.up);
      camera.up.copy(camUp);
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      world.setPlanetSky(true);
      world.followPlanetPlayer(player.position, {
        altitude: 0, cameraPosition: camPos, sunDirs: freeCity.sunDirs()
      });
      scene.fog.near = 70;
      scene.fog.far = Math.max(420, planetRadius() * 1.4);
    } else {
      world.setPlanetSky(false);
      freeCity.prefill(spawn.x, spawn.z, Date.now() / 1000);
      player.position.set(spawn.x, spawn.y || groundHeight(spawn.x, spawn.z), spawn.z);
      player.rotation.set(0, -heading, 0);
      const back = 18;
      camPos.set(spawn.x - Math.sin(heading) * back, 7.5, spawn.z + Math.cos(heading) * back);
      camLook.set(spawn.x + Math.sin(heading) * 24, 1.4, spawn.z - Math.cos(heading) * 24);
      camUp.set(0, 1, 0);
      camera.up.copy(camUp);
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      world.followPlayer(spawn.x, spawn.z, true);
      scene.fog.near = 70;
      scene.fog.far = 320;
    }
    drawMinimap();
    welcomeNote.textContent = missionById(selectedMissionId).blurb;
  }

  function syncMenuBackdrop() {
    if (hasStarted) return;
    if (mode === 'race') showCircuitMenu();
    else if (mode === 'real') showRealMenu();
    else if (mode === 'open') showOpenMenu();
    else showDistrictMenu();
  }

  // Minimap atlas must exist before the first menu backdrop (open mode draws it).
  const mapLayer = document.createElement('canvas');
  mapLayer.width = mapLayer.height = minimap.width;
  function buildMapLayer() {
    const c = mapLayer.getContext('2d');
    const k = mapLayer.width / SIZE;
    const city = currentCity();
    c.fillStyle = city.style.minimapSea || '#7fb2c9';
    c.fillRect(0, 0, mapLayer.width, mapLayer.height);
    for (let i = 0; i < GRID; i++) {
      for (let j = 0; j < GRID; j++) {
        c.fillStyle = DISTRICT_COLORS[cellInfo(i, j).kind];
        c.fillRect(i * PITCH * k, j * PITCH * k, PITCH * k + 0.5, PITCH * k + 0.5);
      }
    }
    c.strokeStyle = '#fbfaf3';
    c.lineWidth = 1.2;
    c.beginPath();
    if (usesOrganicLayout(city)) {
      for (let i = 0; i <= GRID; i++) {
        c.moveTo(avenueX(i, 0, city) * k, 0);
        for (let j = 1; j <= GRID; j++) c.lineTo(avenueX(i, j * PITCH, city) * k, j * PITCH * k);
      }
      for (let j = 0; j <= GRID; j++) {
        c.moveTo(0, streetZ(j, 0, city) * k);
        for (let i = 1; i <= GRID; i++) c.lineTo(i * PITCH * k, streetZ(j, i * PITCH, city) * k);
      }
    } else {
      for (let n = 0; n <= GRID; n++) {
        c.moveTo(n * PITCH * k, 0); c.lineTo(n * PITCH * k, SIZE * k);
        c.moveTo(0, n * PITCH * k); c.lineTo(SIZE * k, n * PITCH * k);
      }
    }
    c.stroke();
  }
  buildMapLayer();

  menuBackdropReady = true;
  syncMenuBackdrop();

  function screenAngle() {
    return (screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : (window.orientation || 0);
  }
  // Derive the wheel angle from the gravity direction in screen space; stable even when the phone is held upright.
  function onOrientation(event) {
    if (event.beta == null || event.gamma == null) return;
    const beta = THREE.MathUtils.degToRad(event.beta);
    const gamma = THREE.MathUtils.degToRad(event.gamma);
    const ux = -Math.cos(beta) * Math.sin(gamma);
    const uy = Math.sin(beta);
    const a = THREE.MathUtils.degToRad(screenAngle());
    const sx = ux * Math.cos(a) - uy * Math.sin(a);
    const sy = ux * Math.sin(a) + uy * Math.cos(a);
    if (Math.hypot(sx, sy) < 0.3) return;
    tilt.raw = THREE.MathUtils.radToDeg(Math.atan2(-sx, sy));
    if (tilt.neutral === null) tilt.neutral = tilt.raw;
    let delta = tilt.raw - tilt.neutral;
    delta = ((delta + 540) % 360) - 180;
    const dead = 3;
    const magnitude = Math.max(0, Math.abs(delta) - dead) / (28 - dead);
    tilt.value = THREE.MathUtils.clamp(Math.sign(delta) * magnitude, -1, 1);
  }
  async function setTilt(enabled) {
    if (enabled) {
      try {
        if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
          if (await DeviceOrientationEvent.requestPermission() !== 'granted') enabled = false;
        }
      } catch (error) {
        enabled = false;
      }
    }
    if (enabled && !tilt.listening) {
      window.addEventListener('deviceorientation', onOrientation);
      tilt.listening = true;
    }
    tilt.enabled = enabled && 'DeviceOrientationEvent' in window;
    tilt.neutral = null;
    tilt.value = 0;
    tiltToggle.textContent = `TILT STEER: ${tilt.enabled ? 'ON' : 'OFF'}`;
    tiltToggle.classList.toggle('on', tilt.enabled);
    touchControls.classList.toggle('tilt-on', tilt.enabled);
  }
  if (isTouchDevice && 'DeviceOrientationEvent' in window) {
    tiltToggle.hidden = false;
    tiltToggle.addEventListener('click', () => setTilt(!tilt.enabled));
  }
  // orientationchange also resets tilt in resize handlers below

  function steerAxis() {
    const buttons = (isPressed('right') ? 1 : 0) - (isPressed('left') ? 1 : 0);
    if (buttons) return buttons;
    if (lastPad.connected && Math.abs(lastPad.steer) > 0.02) return lastPad.steer;
    return tilt.enabled ? tilt.value : 0;
  }

  function isPressed(action) {
    if (action === 'left') return controls.left || keys.has('arrowleft') || keys.has('a');
    if (action === 'right') return controls.right || keys.has('arrowright') || keys.has('d');
    if (action === 'gas') return controls.gas || keys.has('arrowup') || keys.has('w') || !!lastPad.gas;
    if (action === 'nitro') return controls.nitro || keys.has('shift') || keys.has('e') || !!lastPad.nitro;
    if (action === 'reverse') return controls.reverse || keys.has('arrowdown') || keys.has('s') || !!lastPad.reverse;
    return controls.brake || keys.has(' ') || !!lastPad.brake;
  }

  let sirenBeat=-1;
  function bootLivingCity() {
    cityFlow.clear();
    roadGraph = null;
    signalController = null;
    freeCity.setSignals(null);
    if (isPlanet()) {
      cityFlow.setActive(false);
      return;
    }
    const city = currentCity();
    if (realActive && realCity.ready) {
      roadGraph = buildPolylineRoadGraph(realCity.getRoads(), { snap: 12 });
      roadGraph.drive = city.drive || 'left';
      cityFlow.setGraph(roadGraph, { drive: roadGraph.drive, wrap: 0 });
    } else if (mode === 'open' || (freeActive && !realActive && !circuitActive)) {
      roadGraph = buildGridRoadGraph(city);
      cityFlow.setGraph(roadGraph, {
        drive: city.drive || 'left',
        coastal:mode==='open'&&!city.wrap,
        rushHour:mode==='open'&&document.getElementById('rush-hour').checked,
        wrap: city.wrap ? SIZE : 0
      });
    } else {
      cityFlow.setActive(false);
      return;
    }
    signalController = createSignalController(roadGraph);
    freeCity.setSignals(signalController);
    cityFlow.setActive(true);
    const px = isPlanet() ? mapX : player.position.x;
    const pz = isPlanet() ? mapZ : player.position.z;
    cityFlow.ensurePopulation(px, pz);
  }

  function stopLivingCity() {
    cityFlow.clear();
    cityFlow.setActive(false);
    roadGraph = null;
    signalController = null;
    freeCity.setSignals(null);
  }

  function showViolation(label) {
    if (!violationToast || !label) return;
    violationToast.hidden = false;
    violationToast.textContent = label.toUpperCase();
    violationToast.classList.add('show');
    violationToastT = 1.8;
  }

  function presentRulesHud() {
    const show = running && freeActive && !circuitActive && !isPlanet() && (mode === 'open' || mode === 'real');
    if (!show) {
      hudBrand?.classList.remove('is-rules-hot');
      return;
    }
    const summary = rulesSummary(ruleTracker);
    const hot = ruleTracker.flash > 0 || !!summary;
    hudBrand?.classList.toggle('is-rules-hot', hot);
    // Keep rules in the brand line — the stats row is already overcrowded on phones.
    if (phase === 'drive') {
      stateOutput.textContent = summary ? `ON THE ROAD · ${summary.toUpperCase()}` : 'ON THE ROAD · CLEAN';
    }
  }

  function setRunning(value) {
    running = value;
    hud.classList.toggle('active', value);
    pauseButton.disabled = !value;
    stateOutput.textContent = value ? (phase === 'countdown' ? 'GET READY' : (isRace() ? 'RACING' : 'ON THE ROAD')) : 'READY';
    if (value) tilt.neutral = null;
    startPanel.classList.toggle('hidden', value);
    pausePanel.classList.toggle('hidden', value || !hasStarted);
    hint.style.display = value ? '' : 'none';
    if (value) {
      setPlayChrome(true);
      lastTime = performance.now();
    }
  }

  const formatTime = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
  const ordinal = (n) => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');

  function showCountdown(text) {
    countdownOut.hidden = false;
    countdownOut.textContent = text;
    countdownOut.classList.remove('pop');
    void countdownOut.offsetWidth;
    countdownOut.classList.add('pop');
  }

  function resetCarPose() {
    heading = 0;
    steer = 0;
    steerInput = 0;
    player.position.set(LANES[PLAYER_GRID_LANE], 0, PLAYER_Z);
    player.rotation.set(0, 0, 0);
    carModel.userData.frontPivots.forEach((p) => { p.rotation.y = 0; });
  }

  // Switching city: swap the map, style and routes, then pick that city's first route.
  function selectCity(city) {
    setCity(city.id);
    freeCity.clear();
    freeCity.setStyle(city.style);
    try { localStorage.setItem('cityDrivingCity', city.id); } catch (error) { /* storage unavailable */ }
    const firstCircuit = circuitsFor({ planet: !!city.planet })[0];
    selectedCircuitId = firstCircuit?.id || selectedCircuitId;
    selectedRealStartId = null;
    renderRoutes();
    updateCityText();
    buildMapLayer();
    applyRoute(routesFor(city.id)[0]);
    if (mode === 'race' && firstCircuit) applyCircuit(firstCircuit.id);
    realCity.unload();
    if (mode === 'real') setMode(city.planet ? 'open' : 'district');
    else if (city.planet && mode === 'district') setMode('open');
    else if (!city.planet && mode === 'open') { /* keep open city on Earth */ }
    renderMissions();
    refreshRealMap();
    refreshDailyCard();
  }
  const globeOverlay = document.getElementById('globe');
  const globe = createGlobe({
    stage: document.getElementById('globe-stage'),
    labels: document.getElementById('globe-labels'),
    card: document.getElementById('globe-card'),
    worlds: document.getElementById('globe-worlds'),
    getCurrentId: () => currentCity().id,
    onDrive: (city) => {
      if (city.id !== currentCity().id) selectCity(city);
      closeGlobe();
    }
  });
  function closeGlobe() {
    globeOverlay.classList.add('hidden');
    globe.close();
  }
  document.getElementById('open-globe').addEventListener('click', () => {
    globeOverlay.classList.remove('hidden');
    globe.open(currentCity().id);
  });
  document.getElementById('close-globe').addEventListener('click', closeGlobe);

  function drawMinimap() {
    const size = minimap.width;
    // Real map: live window that follows the car (no fixed city square on the HUD).
    if (realActive && realCity.ready) {
      const viewR = 460;
      const half = realCity.half;
      const atlas = realCity.mapLayer(1024);
      const atlasK = atlas.width / (half * 2);
      const cx = hasStarted ? player.position.x : mapX;
      const cz = hasStarted ? player.position.z : mapZ;
      const face = heading;
      realMinimapView = { cx, cz, heading: face, viewR, size, half };
      const srcR = viewR * atlasK;
      const srcX = (cx + half) * atlasK - srcR;
      const srcY = (cz + half) * atlasK - srcR;
      minimapCtx.save();
      minimapCtx.clearRect(0, 0, size, size);
      minimapCtx.beginPath();
      minimapCtx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
      minimapCtx.clip();
      minimapCtx.fillStyle = '#9bb089';
      minimapCtx.fillRect(0, 0, size, size);
      minimapCtx.translate(size / 2, size / 2);
      minimapCtx.rotate(-face);
      // Flip Z: canvas Y grows down while world +Z is south.
      minimapCtx.scale(1, 1);
      minimapCtx.drawImage(
        atlas,
        srcX, srcY, srcR * 2, srcR * 2,
        -size / 2, -size / 2, size, size
      );
      // POI dots
      for (const s of realCity.getStarts()) {
        const dx = s.x - cx;
        const dz = s.z - cz;
        if (Math.hypot(dx, dz) > viewR * 0.95) continue;
        const on = s.id === selectedRealStartId;
        minimapCtx.fillStyle = on ? '#d9482b' : 'rgba(255,255,255,0.9)';
        minimapCtx.strokeStyle = on ? '#fff' : 'rgba(30,50,50,0.45)';
        minimapCtx.lineWidth = 1.2;
        minimapCtx.beginPath();
        minimapCtx.arc(dx * (size / (viewR * 2)), dz * (size / (viewR * 2)), on ? 3.4 : 2.4, 0, Math.PI * 2);
        minimapCtx.fill();
        minimapCtx.stroke();
      }
      minimapCtx.restore();
      // Car glyph upright at centre
      minimapCtx.save();
      minimapCtx.translate(size / 2, size / 2);
      minimapCtx.fillStyle = '#d9482b';
      minimapCtx.strokeStyle = '#fff';
      minimapCtx.lineWidth = 1.5;
      minimapCtx.beginPath();
      minimapCtx.moveTo(0, -7); minimapCtx.lineTo(5, 6); minimapCtx.lineTo(0, 3); minimapCtx.lineTo(-5, 6);
      minimapCtx.closePath();
      minimapCtx.fill();
      minimapCtx.stroke();
      minimapCtx.restore();
      minimap.style.cursor = hasStarted ? 'crosshair' : 'default';
      return;
    }
    minimap.style.cursor = 'default';
    realMinimapView = null;
    // Sphere-net: local visible patch, rotated so the car always faces up.
    if (isPlanet() && !realActive) {
      const style = currentCity().style || {};
      const viewR = Math.min(SIZE * 0.22, Math.max(260, (freeCity.constructionRadius || 600) * 0.42));
      const mx = wrapCoord(mapX);
      const mz = wrapCoord(mapZ);
      const k = size / (viewR * 2);
      minimapCtx.save();
      minimapCtx.clearRect(0, 0, size, size);
      minimapCtx.beginPath();
      minimapCtx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
      minimapCtx.clip();
      minimapCtx.fillStyle = style.minimapSea || '#14283a';
      minimapCtx.fillRect(0, 0, size, size);
      minimapCtx.translate(size / 2, size / 2);
      minimapCtx.rotate(-heading);
      const i0 = Math.floor((mx - viewR) / PITCH) - 1;
      const i1 = Math.ceil((mx + viewR) / PITCH) + 1;
      const j0 = Math.floor((mz - viewR) / PITCH) - 1;
      const j1 = Math.ceil((mz + viewR) / PITCH) + 1;
      for (let i = i0; i <= i1; i++) {
        for (let j = j0; j <= j1; j++) {
          const cell = cellInfo(i, j);
          let cx = i * PITCH + PITCH / 2 - mx;
          let cz = j * PITCH + PITCH / 2 - mz;
          // Shortest wrap delta on both axes (no geographic poles).
          if (cx > SIZE / 2) cx -= SIZE; else if (cx < -SIZE / 2) cx += SIZE;
          if (cz > SIZE / 2) cz -= SIZE; else if (cz < -SIZE / 2) cz += SIZE;
          if (Math.hypot(cx, cz) > viewR + PITCH) continue;
          // Flip Z: planet heading 0 advances +Z, but canvas Y grows downward.
          minimapCtx.fillStyle = DISTRICT_COLORS[cell.kind] || style.minimapLand || '#2a3348';
          minimapCtx.fillRect(cx * k - PITCH * k / 2, -cz * k - PITCH * k / 2, PITCH * k + 0.5, PITCH * k + 0.5);
        }
      }
      minimapCtx.strokeStyle = 'rgba(251,250,243,0.35)';
      minimapCtx.lineWidth = 1;
      minimapCtx.beginPath();
      for (let n = i0; n <= i1 + 1; n++) {
        let gx = n * PITCH - mx;
        if (gx > SIZE / 2) gx -= SIZE; else if (gx < -SIZE / 2) gx += SIZE;
        minimapCtx.moveTo(gx * k, -viewR * k); minimapCtx.lineTo(gx * k, viewR * k);
      }
      for (let n = j0; n <= j1 + 1; n++) {
        let gz = n * PITCH - mz;
        if (gz > SIZE / 2) gz -= SIZE; else if (gz < -SIZE / 2) gz += SIZE;
        minimapCtx.moveTo(-viewR * k, -gz * k); minimapCtx.lineTo(viewR * k, -gz * k);
      }
      minimapCtx.stroke();
      minimapCtx.restore();
      // Car glyph stays upright at centre.
      minimapCtx.save();
      minimapCtx.translate(size / 2, size / 2);
      minimapCtx.fillStyle = '#d9482b';
      minimapCtx.strokeStyle = '#fff';
      minimapCtx.lineWidth = 1.5;
      minimapCtx.beginPath();
      minimapCtx.moveTo(0, -7); minimapCtx.lineTo(5, 6); minimapCtx.lineTo(0, 3); minimapCtx.lineTo(-5, 6);
      minimapCtx.closePath();
      minimapCtx.fill();
      minimapCtx.stroke();
      minimapCtx.restore();
      return;
    }
    const k = size / (realActive ? realCity.half * 2 : SIZE+600);
    const offset = realActive ? realCity.half : 0;
    if(realActive) minimapCtx.drawImage(realCity.mapLayer(size),0,0);
    else {
      minimapCtx.fillStyle='#17435c';
      minimapCtx.fillRect(0,0,size,size);
      minimapCtx.drawImage(mapLayer,300*k,600*k,SIZE*k,SIZE*k);
      minimapCtx.strokeStyle='#ffe8a5';
      minimapCtx.beginPath();
      for(const path of [coastPath,harbourPath]){
        minimapCtx.moveTo((path[0].x+300)*k,600*k);
        for(const p of path) minimapCtx.lineTo((p.x+300)*k,(600+p.z)*k);
      }
      minimapCtx.stroke();
    }
    minimapCtx.save();
    if (jobMarker.visible && !realActive) {
      minimapCtx.fillStyle = '#ffcf37';
      minimapCtx.strokeStyle = '#132d3a';
      minimapCtx.beginPath();
      minimapCtx.arc((jobMarker.position.x+300)*k, (jobMarker.position.z+600)*k, 5, 0, Math.PI*2);
      minimapCtx.fill();
      minimapCtx.stroke();
    }
    const mapDrawX = realActive
      ? player.position.x
      : (wraps() ? wrapCoord(player.position.x) : player.position.x);
    const mapDrawZ = realActive
      ? player.position.z
      : (wraps() ? wrapCoord(player.position.z) : player.position.z);
    minimapCtx.translate((mapDrawX + (realActive?offset:300)) * k, (mapDrawZ + (realActive?offset:600)) * k);
    minimapCtx.rotate(heading);
    minimapCtx.fillStyle = '#d9482b';
    minimapCtx.strokeStyle = '#fff';
    minimapCtx.lineWidth = 1.5;
    minimapCtx.beginPath();
    minimapCtx.moveTo(0, -7); minimapCtx.lineTo(5, 6); minimapCtx.lineTo(0, 3); minimapCtx.lineTo(-5, 6);
    minimapCtx.closePath();
    minimapCtx.fill();
    minimapCtx.stroke();
    minimapCtx.restore();
  }

  function enterCircuit() {
    circuitActive = true;
    freeActive = true; // reuse free-style steering / heading
    world.setFreeMode(true);
    blocks.forEach((block) => { block.visible = false; });
    realCity.setVisible(false);
    finishGate.visible = false;
    smashStat.hidden = true;
    const circuit = circuitById(selectedCircuitId || route.circuit);
    selectedCircuitId = circuit.id;
    areaLabel = circuit.area;
    locationName.textContent = circuit.name;
    const onPlanet = isPlanet() || !!circuit.planet;
    // Planet races the straight equatorial belt on the live sphere-net city.
    // Earth races a flat oval ribbon (hide free city).
    raceTrack = onPlanet ? planetOrbitTrack : circuitTrack;
    freeCity.setVisible(onPlanet);
    circuitTrack.setVisible(!onPlanet);
    if (!onPlanet) circuitTrack.setCircuit(circuit);
    trafficSystem.bindCircuit(raceTrack);
    const reusePreview = menuCircuitPreview;
    menuCircuitPreview = false;
    circuitT = 0.02;
    altitude = 0;
    climb = 0;
    if (reusePreview) {
      // Welcome screen already staged this circuit — keep the same camera and car pose.
      orbitLastX = mapX;
      if (onPlanet) {
        world.setPlanetSky(true);
        world.followPlanetPlayer(player.position, {
          altitude: 0, cameraPosition: camPos, sunDirs: freeCity.sunDirs()
        });
        scene.fog.near = 70;
        scene.fog.far = Math.max(420, planetRadius() * 1.4);
      } else {
        world.setPlanetSky(false);
        world.followPlayer(mapX, mapZ);
        scene.fog.near = 90;
        scene.fog.far = 520;
      }
      applyCircuitSky(circuit);
    } else {
      const spawn = raceTrack.spawn(onPlanet ? 4.5 : -4.5);
      mapX = spawn.x;
      mapZ = spawn.z;
      heading = spawn.heading;
      camHeading = heading;
      orbitLastX = mapX;
      if (onPlanet) {
        freeCity.prefill(mapX, mapZ, Date.now() / 1000);
        placeObjectOnSphere(player, mapX, 0, mapZ, heading);
        const pose = poseOnSphere(mapX, 40, mapZ, heading);
        camPos.copy(pose.position).addScaledVector(pose.up, 8).addScaledVector(pose.north, -18);
        camLook.copy(pose.position);
        camUp.copy(pose.up);
        camera.up.copy(camUp);
        camera.position.copy(camPos);
        camera.lookAt(camLook);
        world.setPlanetSky(true);
        world.followPlanetPlayer(player.position, {
          altitude: 0, cameraPosition: camPos, sunDirs: freeCity.sunDirs()
        });
        scene.fog.near = 70;
        scene.fog.far = Math.max(420, planetRadius() * 1.4);
      } else {
        player.position.set(spawn.x, spawn.y, spawn.z);
        player.rotation.set(0, -heading, 0);
        world.setPlanetSky(false);
        world.followPlayer(spawn.x, spawn.z, true);
        scene.fog.near = 90;
        scene.fog.far = 520;
      }
      applyCircuitSky(circuit);
    }
    minimap.hidden = false;
    mapTimer = 0;
  }

  function leaveCircuit() {
    if (!circuitActive) return;
    circuitActive = false;
    circuitTrack.setVisible(false);
    trafficSystem.bindCircuit(null);
    raceTrack = circuitTrack;
  }

  function enterFree() {
    leaveCircuit();
    if (!freeActive) roadName.dataset.default = roadName.textContent;
    freeActive = true;
    world.setFreeMode(true);
    blocks.forEach((block) => { block.visible = false; });
    trafficSystem.clearTraffic();
    trafficSystem.clearRacers();
    finishGate.visible = false;
    realActive = mode === 'real' && realCity.ready;
    menuRealPreview = false;
    scene.fog.near = realActive ? 55 : 70;
    scene.fog.far = realActive ? 380 : 320;
    freeCity.setVisible(!realActive);
    realCity.setVisible(realActive);
    smashStat.hidden = realActive;
    impactShake = 0;
    const spawn = realActive ? realCity.spawnAt(selectedRealStartId) : openSpawn();
    if (realActive && spawn.name) {
      areaLabel = spawn.name;
      locationName.textContent = spawn.name.toUpperCase();
    }
    mapX = spawn.x;
    mapZ = spawn.z;
    heading = spawn.heading;
    camHeading = heading;
    if (isPlanet()) {
      scene.fog.color.set(0x6a98b8);
      scene.background = new THREE.Color(0x6a98b8);
      world.setPlanetSky(true);
      if (!realActive) freeCity.prefill(mapX, mapZ, Date.now() / 1000);
      placeObjectOnSphere(player, mapX, 0, mapZ, heading);
      const pose = poseOnSphere(mapX, 40, mapZ, heading);
      camPos.copy(pose.position).addScaledVector(pose.up, 8).addScaledVector(pose.north, -18);
      camLook.copy(pose.position);
      camUp.copy(pose.up);
      camera.up.copy(camUp);
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      world.followPlanetPlayer(player.position, {
        altitude: 0, cameraPosition: camPos, sunDirs: freeCity.sunDirs()
      });
    } else {
      world.setPlanetSky(false);
      player.position.set(spawn.x, spawn.y || groundHeight(spawn.x, spawn.z), spawn.z);
      player.rotation.set(0, -heading, 0);
      world.followPlayer(spawn.x, spawn.z);
      if (!realActive) freeCity.prefill(spawn.x, spawn.z, Date.now() / 1000);
    }
    minimap.hidden = false;
    mapTimer = 0;
    bootLivingCity();
  }

  function leaveFree() {
    if (!freeActive && !circuitActive && !menuCircuitPreview && !menuRealPreview) return;
    leaveCircuit();
    freeActive = false;
    realActive = false;
    stopLivingCity();
    smashStat.hidden = true;
    player.position.y = 0;
    altitude = 0;
    climb = 0;
    if (carModel.userData.setThrust) carModel.userData.setThrust(0, 0);
    minimap.hidden = true;
    roadName.textContent = roadName.dataset.default || trafficLabel();
    locationName.textContent = areaLabel;
    camShakeMag = 0;
    fx.clear();
    if (!hasStarted) {
      syncMenuBackdrop();
      return;
    }
    menuCircuitPreview = false;
    freeCity.setVisible(false);
    realCity.setVisible(false);
    circuitTrack.setVisible(false);
    world.setFreeMode(false);
    blocks.forEach((block) => { block.visible = true; });
    scene.fog.near = 110;
    scene.fog.far = 430;
    camPos.set(0, 5.0, 11.8);
    camLook.set(0, 1.1, -16);
    camUp.set(0, 1, 0);
    camera.up.copy(camUp);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    world.setPlanetSky(false);
    world.setRoute(route);
    trafficSystem.populate(16);
    resetCarPose();
  }

  function updateCircuitDrive(delta) {
    const onPlanet = isPlanet() && raceTrack.planet;
    // Planet: keep logical mapX/mapZ from sphere physics. Earth: project world XZ onto the ribbon.
    const px = onPlanet ? mapX : player.position.x;
    const pz = onPlanet ? mapZ : player.position.z;
    if (onPlanet) {
      // Progress along the equatorial belt from wrapped +X travel.
      let dX = px - orbitLastX;
      dX -= SIZE * Math.round(dX / SIZE);
      if (dX > 0) distance += dX;
      orbitLastX = px;
      circuitT = ((wrapCoord(px) / SIZE) % 1 + 1) % 1;
    } else {
      const hit = raceTrack.project(px, pz);
      let dT = hit.t - circuitT;
      if (dT < -0.5) dT += 1;
      if (dT > 0.5) dT -= 1;
      if (dT > 0) distance += dT * raceTrack.length;
      circuitT = hit.t;
      mapX = px;
      mapZ = pz;
    }
    impactShake = Math.max(0, impactShake - delta * 1.2);

    const length = tripLength();
    const laneHit = raceTrack.project(px, pz);
    trafficSystem.update(delta, {
      playerForward: speed, playerX: px, playerZ: pz, playerSpeed: speed, distance, time: raceTime,
      go: phase === 'drive', playerTop: stats.top, playerAccel: stats.accel, length,
      playerLaneOffset: laneHit.lateral ?? 0
    });
    collisionCooldown = Math.max(0, collisionCooldown - delta);
    if (collisionCooldown === 0 && phase === 'drive') {
      const crash = trafficSystem.findCollision(px, pz);
      if (crash) {
        collisionCooldown = 0.55;
        crashes++;
        speed *= 0.72;
        heading += Math.sign(px - crash.x || 1) * -0.03;
        trafficSystem.resolveCollision(crash, px, pz);
        pulseImpact(0.28, { force: true });
      }
    }

    if (phase === 'drive') {
      ghostRecorder.push(delta, {
        t: raceTime,
        x: onPlanet ? mapX : player.position.x,
        z: onPlanet ? mapZ : player.position.z,
        y: onPlanet ? 0 : (player.position.y || 0),
        heading
      });
    }
    if (distance >= length && !tripDone) finishTrip();
  }

  function presentCircuitDrive(delta) {
    const onPlanet = isPlanet() && raceTrack.planet;
    const px = onPlanet ? mapX : player.position.x;
    const pz = onPlanet ? mapZ : player.position.z;
    if (onPlanet) {
      freeCity.update(px, pz, Date.now() / 1000, 1, altitude);
      freeCity.animate(delta, { x: px, z: pz, heading, speed });
      world.followPlanetPlayer(player.position, {
        altitude, cameraPosition: camPos, sunDirs: freeCity.sunDirs()
      });
    } else {
      // Continuous sun track — circuit must not use open-city shadow freeze.
      world.followPlayer(px, pz, false, speed);
    }

    const circuit = circuitById(selectedCircuitId || route.circuit);
    if (locationName.textContent !== circuit.name) locationName.textContent = circuit.name;
    if (roadName.textContent !== 'RACING LINE') roadName.textContent = onPlanet ? 'EQUATOR BELT' : 'RACING LINE';

    const speedRatio = Math.min(1, Math.abs(speed) / 60);
    // Smooth catch-up: faster at high speed, never a hard lock (that snapped the chase rig).
    camHeading = advanceCamHeading({
      THREE, camHeading, heading, speed, delta,
      circuitActive: true, flying: false, steerInput, steer
    }).camHeading;
    // Planet cameras must use altitude (not world Y) or the lens flies into orbit.
    updateCamera(delta, {
      px, py: onPlanet ? altitude : player.position.y, pz, heading, speedRatio, free: true
    });
    speedOutput.textContent = String(Math.round(Math.abs(displaySpeed) * roadClockRate * 3.6));
    distanceOutput.textContent = (distance / 1000).toFixed(1);
    updateTrip();
    boardTimer -= delta;
    if (boardTimer <= 0) {
      boardTimer = 0.2;
      updateRaceBoard();
    }
    mapTimer -= delta;
    if (mapTimer <= 0) {
      mapTimer = 0.12;
      if (onPlanet) drawMinimap();
      else drawCircuitMinimap();
    }
    if (phase === 'drive') updateGhost(raceTime);
  }

  function drawCircuitMinimap() {
    const size = minimap.width;
    // Larger Earth circuits need a wider minimap scale.
    const k = size / 900;
    minimapCtx.clearRect(0, 0, size, size);
    minimapCtx.fillStyle = '#1a2430';
    minimapCtx.beginPath();
    minimapCtx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
    minimapCtx.fill();
    minimapCtx.save();
    minimapCtx.beginPath();
    minimapCtx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
    minimapCtx.clip();
    minimapCtx.translate(size / 2 - player.position.x * k, size / 2 - player.position.z * k);
    minimapCtx.strokeStyle = '#d0d4d8';
    minimapCtx.lineWidth = 5;
    minimapCtx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const p = raceTrack.sample(i / 120).point;
      if (i === 0) minimapCtx.moveTo(p.x * k, p.z * k);
      else minimapCtx.lineTo(p.x * k, p.z * k);
    }
    minimapCtx.closePath();
    minimapCtx.stroke();
    minimapCtx.restore();
    minimapCtx.save();
    minimapCtx.translate(size / 2, size / 2);
    minimapCtx.rotate(heading);
    minimapCtx.fillStyle = '#d9482b';
    minimapCtx.beginPath();
    minimapCtx.moveTo(0, -7); minimapCtx.lineTo(5, 6); minimapCtx.lineTo(0, 3); minimapCtx.lineTo(-5, 6);
    minimapCtx.closePath();
    minimapCtx.fill();
    minimapCtx.restore();
  }

  function updateFree(delta, travel) {
    const px = isPlanet() ? mapX : player.position.x;
    const pz = isPlanet() ? mapZ : player.position.z;
    impactShake = Math.max(0, impactShake - delta * 1.2);
    if (signalController) signalController.setTime(clock);
    if (cityFlow.ready && phase === 'drive' && altitude < 1.5) {
      cityFlow.update(delta, { x: px, z: pz, signals: signalController, heading, halfLen:carModel.userData.halfLen, halfWidth:carModel.userData.halfWidth });
      const beat=Math.floor(clock*2);
      if(cityFlow.patrolDistance<90&&beat!==sirenBeat){
        audio.siren(1-cityFlow.patrolDistance/90,beat%2);
        sirenBeat=beat;
      }
      collisionCooldown = Math.max(0, collisionCooldown - delta);
    }
    if (!isPlanet() && phase === 'drive' && altitude < 1.2) {
      let roadHeading = null;
      let onRoad = true;
      if (realActive && realCity.ready) {
        onRoad = !!realCity.onRoad(px, pz, 0.8);
        const clamped = realCity.clampToRoad(px, pz);
        if (clamped.hit && clamped.heading != null) roadHeading = clamped.heading;
      } else {
        onRoad = isDrivable(px, pz);
        const road = nearestRoad(px, pz, currentCity());
        // Bidirectional road. Determine lawful direction from the lane side.
        const lateral=(px-road.centerX)*Math.cos(road.heading)+(pz-road.centerZ)*Math.sin(road.heading);
        roadHeading=Math.abs(lateral)<1||inPlaza(px,pz)?null:
          road.heading+((lateral<0)===(currentCity().drive==='left')?0:Math.PI);
      }
      const node = roadGraph ? nearestGraphNode(roadGraph, px, pz, 30) : null;
      const event = stepTrafficRules({
        rules: ruleTracker,
        signals: signalController,
        x: px,
        z: pz,
        heading,
        speed,
        delta,
        speedLimit: !realActive&&pz< -14&&!inPlaza(px,pz)?33.34:22,
        nearestNode: node,
        onRoad,
        roadHeading
      });
      if(event){
        const caught=cityFlow.patrolDistance<80;
        if(caught) ruleTracker.scorePenalty+=2;
        showViolation(caught?'Patrol · '+event.label+' · extra −2':event.label);
      }
    }
    if (!realActive) {
      const { props, peds, cars } = freeCity.stats;
      const smashHit = smashScorer.observe({ props, peds, cars }, delta);
      const info = infoAt(px, pz);
      let landmarkId = null;
      if (info.landmark) {
        const lx = info.landmark.i * PITCH + PITCH * 0.5;
        const lz = info.landmark.j * PITCH + PITCH * 0.5;
        const wrapDelta = (a, b) => { let d = a - b; d -= SIZE * Math.round(d / SIZE); return d; };
        const dx = wraps() || isPlanet() ? wrapDelta(px, lx) : px - lx;
        const dz = wraps() || isPlanet() ? wrapDelta(pz, lz) : pz - lz;
        if (Math.hypot(dx, dz) < 90) landmarkId = info.landmark.id;
      }
      if (mode === 'open' && phase === 'drive') {
        const m = missionTracker.tick(delta, {
          x: px, z: pz, heading, travel, grounded: altitude < 0.5, kmh: 3.6 * travel / delta,
          crashes: crashes || trafficTouched, violations:ruleTracker.scorePenalty, smashHits: smashHit.totalHits,
          distance,
          landmarkId
        });
        // Mission HUD is updated in presentFree; finish checks stay on the sim clock.
        if (m.complete && !tripDone) finishOpenSession({ reason: 'mission' });
        else if (m.failed && m.mission.timeLimit && !tripDone) {
          finishOpenSession({ reason: 'time up' });
        }
      }
    }
  }

  function presentFree(delta) {
    const px = isPlanet() ? mapX : player.position.x;
    const pz = isPlanet() ? mapZ : player.position.z;
    if (!isPlanet()) {
      // Open/real free-roam only — never stabilize on circuit (that regressed race shake in #157).
      world.followPlayer(px, pz, false, { pace: speed, stabilizeShadows: true });
    } else world.followPlanetPlayer(player.position, {
      altitude, cameraPosition: camPos, sunDirs: freeCity.sunDirs()
    });
    if (realActive) {
      if (locationName.textContent !== 'REAL MAP') locationName.textContent = 'REAL MAP';
    } else {
      freeCity.update(px, pz, Date.now() / 1000, 1, altitude);
      freeCity.animate(delta, { x: px, z: pz, heading, speed });
      const { props, peds, cars } = freeCity.stats;
      const smashHit = smashScorer.snapshot();
      const totalSmash = props + peds + cars;
      smashOutput.textContent = String(totalSmash);
      smashComboOut.textContent = `×${Math.max(1, smashHit.combo || 1)}`;
      smashScoreOut.textContent = String(smashHit.score);
      smashScoreFill.style.width = `${Math.min(100, (smashHit.score / 120) * 100)}%`;
      const info = infoAt(px, pz);
      let nearLandmark = false;
      if (info.landmark) {
        const lx = info.landmark.i * PITCH + PITCH * 0.5;
        const lz = info.landmark.j * PITCH + PITCH * 0.5;
        const wrapDelta = (a, b) => { let d = a - b; d -= SIZE * Math.round(d / SIZE); return d; };
        const dx = wraps() || isPlanet() ? wrapDelta(px, lx) : px - lx;
        const dz = wraps() || isPlanet() ? wrapDelta(pz, lz) : pz - lz;
        nearLandmark = Math.hypot(dx, dz) < 90;
      }
      const place = nearLandmark
        ? `${info.district} · ${landmarkName(info.landmark.id).toUpperCase()}` : info.district.toUpperCase();
      if (locationName.textContent !== place) locationName.textContent = place;
      if (roadName.textContent !== info.street.toUpperCase()) roadName.textContent = info.street.toUpperCase();
      if (mode === 'open' && phase === 'drive' && !missionBar.hidden) {
        const m = missionTracker.status();
        jobMarker.visible = !!m.stop;
        if (m.stop) {
          gate.visible = m.mission.kind === 'event';
          zone.visible = pointer.visible = !gate.visible;
          if (m.mission.id === 'duel') {
            if (!rival) {
              rival = buildVehicle('sedan',0xff6200);
              scene.add(rival);
            }
            const pose = rivalPose(m.elapsed,currentCity().drive);
            rival.visible = true;
            rival.position.set(pose.x,pose.y,pose.z);
            rival.rotation.set(Math.atan(pose.grade),-pose.heading,0,'YXZ');
          }
          jobMarker.position.set(m.stop.x, m.stop.y + 0.09, m.stop.z);
          pointer.position.y = 5 + 0.32 * Math.sin(clock * 4);
        }
        missionFill.style.width = `${(m.ratio * 100).toFixed(1)}%`;
        missionStatus.textContent = m.label;
      }
    }

    const speedRatio = Math.min(1, Math.abs(speed) / 60);
    const flyingCam = currentCar.fly && altitude > 1.5;
    // Match computeFreeCameraBlend: air calm from altitude cruise, not speed alone
    // (hover lift at 0 km/h still needs quiet heading catch-up).
    const presentFlyCruise = flyingCam ? THREE.MathUtils.smoothstep(altitude, 1.5, 8) : 0;
    const presentOpenCalm = !circuitActive
      ? Math.max(
        THREE.MathUtils.smoothstep(Math.abs(speed), 14, 32),
        presentFlyCruise
      )
      : 0;
    // Open mid+ (ground or fast air): hard-lock camHeading to face like district.
    const presentOpenStreet = !circuitActive && presentFlyCruise < 0.15;
    const districtLock = !circuitActive && isOpenDistrictParity({
      flyCruise: presentFlyCruise,
      absSpeed: Math.abs(speed),
      openStreet: presentOpenStreet
    });
    camHeading = advanceCamHeading({
      THREE, camHeading, heading, speed, delta,
      circuitActive, flying: flyingCam, steerInput, steer,
      openCalm: presentOpenCalm,
      districtLock
    }).camHeading;
    {
      const damped = dampHighSpeedImpactShake({
        THREE, speed, circuitActive, flying: flyingCam,
        impactShake, camShakeMag, camShake, camShakeVel, pulseImpact
      });
      impactShake = damped.impactShake;
      camShakeMag = damped.camShakeMag;
    }
    updateCamera(delta, {
      px,
      py: isPlanet() ? altitude : player.position.y,
      pz,
      heading,
      speedRatio,
      free: true
    });
    if (!(freeActive && !circuitActive)) displaySpeed = Math.abs(speed);
    speedOutput.textContent = String(Math.round(Math.abs(displaySpeed) * roadClockRate * 3.6));
    distanceOutput.textContent = (distance / 1000).toFixed(1);
    presentRulesHud();
    if (violationToastT > 0) {
      violationToastT -= delta;
      if (violationToastT <= 0 && violationToast) {
        violationToast.classList.remove('show');
        violationToast.hidden = true;
      }
    }
    mapTimer -= delta;
    if (mapTimer <= 0) {
      mapTimer = 0.1;
      drawMinimap();
    }
  }

  function clearGhost() {
    ghostSamples = null;
    if (ghostMesh) {
      scene.remove(ghostMesh);
      ghostMesh.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      ghostMesh = null;
    }
  }

  function prepareGhost() {
    clearGhost();
    if (isPlanet()) return;
    const circuit = circuitById(selectedCircuitId || route.circuit);
    const best = progress.bestLap(circuit.id, currentCar.id);
    if (!best?.ghost?.length) return;
    ghostSamples = best.ghost;
    ghostMesh = buildCarModel(THREE, currentCar, 0x88c8e8);
    ghostMesh.traverse((o) => {
      if (o.isMesh && o.material) {
        o.material = o.material.clone();
        o.material.transparent = true;
        o.material.opacity = 0.38;
        o.material.depthWrite = false;
        if (o.material.emissive) o.material.emissive.setHex(0x226688);
      }
    });
    scene.add(ghostMesh);
  }

  function updateGhost(time) {
    if (!ghostMesh || !ghostSamples) return;
    const s = sampleGhostAt(ghostSamples, time);
    if (!s) return;
    ghostMesh.position.set(s.x, s.y || 0, s.z);
    ghostMesh.rotation.set(0, -s.h, 0);
    ghostMesh.visible = true;
  }

  function clearSession() {
    racePanel.hidden = true;
    countdownOut.hidden = true;
    finishGate.visible = false;
    tripPanel.hidden = true;
    missionBar.hidden = true;
    phase = 'idle';
    trafficSystem.clearRacers();
    clearGhost();
    speed = 0;
    displaySpeed = 0;
    roadYSmooth = 0;
    resetTyreState(tyreState);
    tyreSlip = 0;
    hudBrand?.classList.remove('is-rules-hot');
    if (violationToast) {
      violationToast.classList.remove('show');
      violationToast.hidden = true;
    }
    speedOutput.textContent = '0';
    distanceOutput.textContent = '0.0';
    leaveFree();
    // leaveFree already restores the welcome backdrop when hasStarted is false.
    if (!menuCircuitPreview && !menuRealPreview && mode !== 'race' && mode !== 'open') resetCarPose();
  }

  function pushMilestone(def) {
    if (def) unlockedThisSession.push(def);
  }

  async function persistProgressCloud() {
    if (!signedIn()) return;
    try { await store.saveMeta(progress.exportMeta()); } catch (error) {
      console.warn('Could not sync driving progress.', error);
    }
  }

  function evaluateDaily(ctx) {
    lastDailyBonus = 0;
    if (!dailyActive) return 0;
    const ch = dailyChallenge;
    if (progress.dailyDone(ch) || ch.cityId !== currentCity().id || ch.id !== dailyChallengeFor().id) return 0;
    if (ch.circuitId && ch.circuitId !== selectedCircuitId) return 0;
    if (ch.routeId && ch.routeId !== route.id) return 0;
    if (ch.missionId && ch.missionId !== selectedMissionId) return 0;
    let ok = false;
    if (ch.kind === 'race' && ctx.racing) {
      ok = ctx.raceTime <= ch.targetSec + 1e-3;
      if (ch.carClass === 'civic' && currentCar.id !== 'civic') ok = false;
    } else if (ch.kind === 'smash' && ctx.open) {
      ok = (ctx.smashHits | 0) >= (ch.smashTarget | 0);
    } else if (ch.kind === 'district' && ctx.district) {
      ok = !ch.clean || (ctx.crashes | 0) === 0;
    }
    if (!ok) return 0;
    // Guests have no claim callback. Account payouts retain their retry path.
    if (!signedIn()) {
      pushMilestone(progress.unlock('daily_done'));
      progress.markDaily(ch.id);
    }
    dailyActive = false;
    lastDailyBonus = ch.reward | 0;
    return lastDailyBonus;
  }

  function newDriveSessionId() {
    return `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }

  async function showResults(payload) {
    const {
      title,
      summary,
      earned = 0,
      dailyBonus = 0,
      racing = false,
      rows = null
    } = normalizeResultsPayload(payload);

    // One successful payout per completed drive — blocks double finish / re-entrant UI.
    if (rewardsSettled) {
      tripPanelDone.classList.remove('hidden');
      return;
    }
    if (payoutInFlight) return;
    payoutInFlight = true;
    pendingResults = {
      title, summary, earned, dailyBonus, racing, rows
    };

    const baseEarned = Math.max(0, Math.floor(earned) - Math.max(0, Math.floor(dailyBonus)));
    const dailyPart = Math.max(0, Math.floor(dailyBonus));
    const displayTotal = baseEarned + dailyPart;

    tripTitle.textContent = title;
    tripSummary.textContent = summary;
    resultsBoard.hidden = !racing;
    if (racing && rows) {
      resultsBoard.innerHTML = buildResultsBoardHTML(rows, formatTime);
    }
    if (unlockedThisSession.length) {
      tripMilestones.hidden = false;
      tripMilestones.textContent = unlockedThisSession.map((m) => `★ ${m.label}`).join(' · ');
    } else {
      tripMilestones.hidden = true;
    }
    tripPointsOut.textContent = signedIn()
      ? 'Saving points…'
      : (displayTotal > 0 ? `+${displayTotal} pts (sign in to save)` : 'Sign in on the home page to earn points.');
    tripPanelDone.classList.remove('hidden');
    hint.style.display = 'none';
    progress.recordDriveDay();

    if (!signedIn() || displayTotal <= 0) {
      rewardsSettled = true;
      payoutInFlight = false;
      pendingResults = null;
      await persistProgressCloud();
      refreshDailyCard();
      if (!signedIn() && displayTotal > 0) tripPointsOut.textContent = `+${displayTotal} pts · sign in to save`;
      else if (displayTotal <= 0 && signedIn()) tripPointsOut.textContent = 'No points this run';
      return;
    }

    const sessionAtClaim = driveSessionId || newDriveSessionId();
    try {
      // Cap wait so a hung Firestore write cannot soft-lock "Drive again".
      const claim = await Promise.race([
        store.claimDriveReward({
          claimId: sessionAtClaim,
          amount: baseEarned,
          dailyAmount: dailyPart,
          dailyId: dailyPart > 0 ? dailyChallenge.id : null,
          kind: mode
        }),
        new Promise((_, reject) => {
          setTimeout(() => reject(new Error('Reward claim timed out')), 8000);
        })
      ]);
      // User already started another drive — drop stale claim UI.
      if (sessionAtClaim !== driveSessionId) return;
      rewardsSettled = true;
      pendingResults = null;
      if (dailyPart > 0 && claim.awarded > 0 && claim.reason !== 'duplicate') {
        pushMilestone(progress.unlock('daily_done'));
        progress.markDaily(dailyChallenge.id);
        if (unlockedThisSession.length) {
          tripMilestones.hidden = false;
          tripMilestones.textContent = unlockedThisSession.map((m) => `★ ${m.label}`).join(' · ');
        }
      }
      await persistProgressCloud();
      refreshDailyCard();
      tripPointsOut.textContent = describeClaimOutcome({ claim, points: store.points });
    } catch (error) {
      console.warn('Could not save trip points.', error);
      if (sessionAtClaim !== driveSessionId) return;
      // Keep unsettled so a later Drive again can retry the same claimId (idempotent).
      const code = error?.code || error?.message || '';
      tripPointsOut.textContent = describeClaimFailure({ code, displayTotal });
    } finally {
      // Only the active session owns the lock; a newer Drive again already cleared it.
      if (sessionAtClaim === driveSessionId) payoutInFlight = false;
    }
  }

  async function finishOpenSession({ reason = 'ended' } = {}) {
    if (tripDone || rewardsSettled) return;
    tripDone = true;
    running = false;
    hasStarted = false;
    setPlayChrome(false);
    const snap = smashScorer.snapshot();
    jobMarker.visible = false;
    if (rival) rival.visible = false;
    const missionState = missionTracker.status();
    if (missionState.complete) {
      const mission = missionState.mission;
      pushMilestone(progress.unlock('first_finish'));
      if (mission.id === 'duel') pushMilestone(progress.unlock('street_win'));
      if (mission.stage === 3) pushMilestone(progress.unlock('career_clear'));
      if (mission.kind === 'job') pushMilestone(progress.unlock('job_done'));
      if (mission.kind === 'event') records.post(mission.id,currentCar.name,missionState.elapsed);
    }
    career.record({metres: distance, peak, mission: missionState.complete, win: missionState.complete && missionState.mission.id==='duel', stage: missionState.mission.stage});
    renderMissions();
    let earned = snap.payout;
    if (missionState.complete && !missionState.failed) {
      earned += (missionState.mission.reward | 0) + missionState.cleanBonus;
    }
    earned = Math.max(0, earned - (ruleTracker.scorePenalty | 0));
    if (snap.maxCombo >= 10) pushMilestone(progress.unlock('combo_10'));
    if (snap.totalHits >= 50) pushMilestone(progress.unlock('smash_50_session'));
    progress.recordSmashBest(currentCity().id, snap.score);
    const dailyBonus = evaluateDaily({ open: true, smashHits: snap.totalHits });
    earned += dailyBonus;
    speed = 0;
    hud.classList.remove('active');
    pauseButton.disabled = true;
    stateOutput.textContent = 'SESSION OVER';
    const ruleText = rulesSummary(ruleTracker);
    clearSession();
    const parts = [
      `${cityName(currentCity().id)} open city`,
      `${snap.totalHits} smashed · score ${snap.score} (max ×${snap.maxCombo || 1})`
    ];
    if (missionState.mission.kind==='courier' && missionState.complete) {
      const time=missionState.elapsed;
      const best=deliveryBest(store.user?.uid,currentCity().id,missionState.mission.id,time);
      parts.push(time.toFixed(2)+' s · Best '+best.toFixed(2)+' s');
      if(missionState.cleanBonus) parts.push('Clean delivery +'+missionState.cleanBonus);
    }
    if (missionState.mission.kind === 'event' && missionState.complete) {
      const time = missionState.elapsed;
      const key = 'city:event:' + (store.user?.uid || 'guest') + ':' + missionState.mission.id;
      let best = time;
      try {
        best = Math.min(time,Number(localStorage.getItem(key)) || Infinity);
        localStorage.setItem(key,String(best));
      } catch { /* session only */ }
      parts.push(time.toFixed(2)+' s · Best '+best.toFixed(2)+' s');
    }
    if (missionState.mission.kind !== 'none') {
      parts.push(missionState.complete ? `${missionState.mission.name} complete` : (missionState.failed ? `${missionState.mission.name} failed` : `${missionState.mission.name} · ${reason}`));
    }
    if (ruleText) parts.push(`rules ${ruleText}`);
    if (dailyBonus) parts.push('Daily Drive cleared');
    await showResults({
      title: missionState.complete ? 'Mission complete' : 'Drive ended',
      summary: parts.join(' · '),
      earned,
      dailyBonus
    });
    trafficSystem.populate(16);
  }

  function teleportReal(x, z) {
    if (!realCity.ready) return;
    const target = realCity.teleportTarget(x, z);
    if (!target) return;
    speed = 0;
    displaySpeed = 0;
    roadYSmooth = 0;
    altitude = 0;
    climb = 0;
    mapX = target.x;
    mapZ = target.z;
    heading = target.heading;
    camHeading = heading;
    player.position.set(target.x, 0, target.z);
    player.rotation.set(0, -heading, 0);
    camSnapT = 0.4;
    camShakeMag = 0;
    camShake.set(0, 0, 0);
    camShakeVel.set(0, 0, 0);
    world.followPlayer(target.x, target.z, true);
    locationName.textContent = 'REAL MAP';
    drawMinimap();
  }

  minimap.addEventListener('pointerdown', (event) => {
    if (!hasStarted || !running || !realActive || !realMinimapView) return;
    event.preventDefault();
    const rect = minimap.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * minimap.width - minimap.width / 2;
    const py = ((event.clientY - rect.top) / rect.height) * minimap.height - minimap.height / 2;
    const { cx, cz, heading: face, viewR, size } = realMinimapView;
    const cos = Math.cos(face);
    const sin = Math.sin(face);
    const k = size / (viewR * 2);
    const ox = (px * cos - py * sin) / k;
    const oz = (px * sin + py * cos) / k;
    teleportReal(cx + ox, cz + oz);
  });

  function startDrive() {
    // Request immersive / Fullscreen API first so the call stays inside the tap gesture.
    immersiveWanted = true;
    document.documentElement.classList.add('is-immersive');
    gameRoot.classList.add('is-playing');
    syncAppViewport();
    tryHideMobileBrowserChrome();
    enterFullscreen();
    if (isTouchDevice && !tilt.asked && 'DeviceOrientationEvent' in window) {
      tilt.asked = true;
      setTilt(true);
    } else {
      tilt.neutral = null;
    }
    if (mode === 'real' && (!realCity.ready || realCity.loadedId !== currentCity().id)) {
      const city = currentCity();
      startButton.disabled = true;
      welcomeNote.textContent = `Loading real ${city.name} streets…`;
      realCity.load(city, (text) => { welcomeNote.textContent = text; }).then((ok) => {
        startButton.disabled = false;
        welcomeNote.textContent = ok ? 'No rush. Just enjoy the ride.' : 'Could not load the real map; using Free roam.';
        if (!ok) setMode('district');
        startDrive();
      });
      return;
    }
    hasStarted = true;
    unlockedThisSession = [];
    driveSessionId = newDriveSessionId();
    rewardsSettled = false;
    peak = 0;
    career.select(store.user?.uid);
    if (missionById(selectedMissionId).stage > career.stage + 1) selectMission("free_explore");
    payoutInFlight = false;
    pendingResults = null;
    lastDailyBonus = 0;
    audio.resume();
    speed = 0;
    displaySpeed = 0;
    roadYSmooth = 0;
    resetTyreState(tyreState);
    resetRuleTracker(ruleTracker);
    tyreSlip = 0;
    surfaceMu = 1;
    simClock.reset();
    hasPriorPose = false;
    throttle = brakePressure = accelSmooth = 0;
    rollSpring.reset();
    pitchSpring.reset();
    driveTelemetry.clear();
    camSpeedSmooth = 0;
    camShakeVel.set(0, 0, 0);
    prevSpeed = 0;
    distance = 0;
    crashes = 0;
    trafficTouched = false;
    tripDone = false;
    raceTime = 0;
    wheelAngle = 0;
    collisionCooldown = 0;
    camShakeMag = 0;
    fx.clear();
    smashScorer.reset();
    jobMarker.visible = false;
    missionTracker = createMissionTracker(mode === 'open' ? selectedMissionId : 'free_explore', currentCity().drive);
    clearGhost();
    const modeUnlock = progress.noteMode(mode);
    if (modeUnlock) unlockedThisSession.push(modeUnlock);
    if (usesOpenCity()) {
      resetCarPose();
      enterFree();
    } else if (isRace()) {
      // Keep the welcome circuit staging so Start Drive continues the same view.
      if (!menuCircuitPreview) resetCarPose();
      enterCircuit();
      prepareGhost();
      ghostRecorder.reset();
    } else {
      resetCarPose();
      leaveFree(); // District: scenic corridor from the welcome backdrop
    }
    tripPanel.hidden = usesOpenCity();
    missionBar.hidden = mode !== 'open' || missionById(selectedMissionId).kind === 'none';
    if (mode === 'open') {
      const mission = missionById(selectedMissionId);
      missionTitle.textContent = mission.name;
      missionReward.textContent = mission.reward ? `+${mission.reward} pts` : 'explore';
      missionFill.style.width = '0%';
      missionStatus.textContent = mission.blurb;
      const best = progress.progress.bestSmash[currentCity().id];
      missionBest.textContent = !!mission.depot ? '' : best ? `best ${best.score}` : '';
      smashOutput.textContent = '0';
      smashComboOut.textContent = '×1';
      smashScoreOut.textContent = '0';
      smashScoreFill.style.width = '0%';
    }
    if (isRace()) {
      const circuit = circuitById(selectedCircuitId || route.circuit);
      tripFrom.textContent = `● ${circuit.name}`;
      tripTo.textContent = 'Finish line ⚑';
    } else if (isDistrict()) {
      tripFrom.textContent = `● ${route.from}`;
      tripTo.textContent = `${route.to} ⚑`;
    }
    const racePts = isRace() ? Math.round(tripLength() / 100) : tripReward(route);
    tripRewardOut.textContent = signedIn() ? `Up to ${racePts + CLEAN_BONUS + (isRace() ? RACE_BONUS[0] : 0)} pts` : 'Sign in to earn pts';
    updateTrip();
    if (usesOpenCity()) {
      racePanel.hidden = true;
      countdownOut.hidden = true;
      phase = 'drive';
    } else if (isRace()) {
      // Closed circuit: only AI racers on the racing line.
      trafficSystem.clearTraffic();
      trafficSystem.bindCircuit(raceTrack);
      trafficSystem.setupRace({ playerCar: currentCar, playerColor: colorOf(currentCar), count: 5 });
      racePanel.hidden = false;
      raceTotal.textContent = `/${trafficSystem.racers.length + 1}`;
      phase = 'countdown';
      countdownT = 3;
      showCountdown('3');
    } else {
      // Same streets, landmarks and lighting as the route backdrop behind the welcome card.
      trafficSystem.populate(16);
      trafficSystem.clearRacers();
      racePanel.hidden = true;
      countdownOut.hidden = true;
      phase = 'drive';
    }
    distanceOutput.textContent = '0.0';
    updateRaceBoard();
    setRunning(true);
  }
  function togglePause() {
    if (!hasStarted) return;
    if (running) {
      running = false;
      stateOutput.textContent = 'PAUSED';
      hud.classList.remove('active');
      pausePanel.classList.remove('hidden');
    } else {
      pausePanel.classList.add('hidden');
      setRunning(true);
    }
  }

  document.getElementById('start-drive').addEventListener('click', startDrive);
  document.getElementById('resume-drive').addEventListener('click', () => {
    // Re-request fullscreen on resume — also a fresh user gesture.
    enterFullscreen();
    pausePanel.classList.add('hidden');
    setRunning(true);
  });
  document.getElementById('end-drive').addEventListener('click', () => {
    pausePanel.classList.add('hidden');
    if (mode === 'open' && !tripDone && hasStarted) {
      setPlayChrome(false);
      startPanel.classList.add('hidden');
      finishOpenSession({ reason: 'ended' });
      return;
    }
    hasStarted = false;
    running = false;
    startPanel.classList.remove('hidden');
    stateOutput.textContent = 'READY';
    hud.classList.remove('active');
    pauseButton.disabled = true;
    setPlayChrome(false);
    clearSession();
    trafficSystem.populate(16);
    refreshDailyCard();
  });

  pauseButton.addEventListener('click', togglePause);
  document.getElementById('city-horn').addEventListener('click',()=>audio.horn());
  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLSelectElement) return;
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    keys.add(key);
    if(key==='h'&&!event.repeat&&phase==='drive') audio.horn();
    if (key === 'p' && hasStarted) togglePause();
    if (key === 'c') cycleCamera();
    if (key === 'm') {
      audio.resume();
      audio.setMuted(!audio.muted);
      syncMuteUi();
    }
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener('blur', () => {
    keys.clear();
    for (const key of Object.keys(controls)) controls[key] = false;
  });
  document.querySelectorAll('[data-control]').forEach((button) => {
    const control = button.dataset.control;
    const release = () => {
      controls[control] = false;
      button.classList.remove('down');
    };
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      controls[control] = true;
      button.classList.add('down');
      button.setPointerCapture(event.pointerId);
    });
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
  });

  function resize() {
    syncAppViewport();
    const width = mount.clientWidth || window.visualViewport?.width || window.innerWidth;
    const height = mount.clientHeight || window.visualViewport?.height || window.innerHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
  }
  function onFullscreenChange() {
    updateFsRetryUi(immersiveWanted && !isNativeFullscreen() && !isDisplayStandalone() && canRequestFullscreen(document.documentElement));
    syncAppViewport();
    resize();
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => {
    tilt.neutral = null;
    if (immersiveWanted) {
      tryHideMobileBrowserChrome();
      enterFullscreen();
    }
    requestAnimationFrame(() => requestAnimationFrame(resize));
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => { syncAppViewport(); resize(); });
    window.visualViewport.addEventListener('scroll', () => { syncAppViewport(); resize(); });
  }
  document.addEventListener('fullscreenchange', onFullscreenChange);
  document.addEventListener('webkitfullscreenchange', onFullscreenChange);
  document.addEventListener('mozfullscreenchange', onFullscreenChange);
  document.addEventListener('MSFullscreenChange', onFullscreenChange);


  function animate(now) {
    requestAnimationFrame(animate);
    const elapsed = now - lastTime;
    if (!running && elapsed < (hasStarted ? 100 : 1000 / 24)) return;
    if (document.hidden) return;
    const street = running && (isDistrict() || (isOpenMode() && !isPlanet()));
    const {delta: frameDelta, rate} = roadFrame(elapsed, simClock.dt,
      street ? ROAD_MAX_STEPS : DEFAULT_MAX_STEPS);
    roadClockRate = street ? rate : 1;
    lastTime = now;
    lastPad = gamepad.sample();
    if (!globeOverlay.classList.contains('hidden')) return;
    if (running) {
      resolution.sample(elapsed);
      // Clear per-frame project caches before the sim burst.
      if (typeof raceTrack?.beginFrame === 'function') raceTrack.beginFrame();
      // Fixed 60Hz physics; camera/HUD present once on the render clock.
      const interpolate = street && isOpenMode();
      const { alpha } = simClock.consume(frameDelta, (dt) => {
        if (interpolate) {
          priorPosition.copy(player.position);
          priorRotation.copy(player.quaternion);
          priorHeading = heading;
          hasPriorPose = true;
        }
        update(dt);
      });
      // Interpolate car and chase camera together between fixed physics ticks.
      // Leave collisions, missions and distance on the authoritative pose.
      if (interpolate && hasPriorPose && priorPosition.distanceToSquared(player.position) < 16) {
        physicsPosition.copy(player.position);
        physicsRotation.copy(player.quaternion);
        const physicsHeading = heading;
        player.position.lerp(priorPosition, 1 - alpha);
        player.quaternion.slerp(priorRotation, 1 - alpha);
        heading += (priorHeading - heading) * (1 - alpha);
        try {
          presentFrame(frameDelta);
          renderDrive(frameDelta);
        } finally {
          heading = physicsHeading;
          player.position.copy(physicsPosition);
          player.quaternion.copy(physicsRotation);
        }
        return;
      }
      presentFrame(frameDelta);
    } else {
      idle(frameDelta);
      audio.update({ active: false });
      overlay.update({ speedRatio: 0, nitro: 0, flying: false });
      if (!hasStarted) setGear('P');
    }
    renderDrive(frameDelta);
  }

  function renderDrive(frameDelta) {
    contact.visible = !isPlanet() && altitude < 0.18 && player.visible;
    contact.position.copy(player.position);
    contact.position.y += 0.072 - altitude;
    contact.rotation.y = player.rotation.y;
    const wet = updateWeather(camera, running ? frameDelta : 0, !isPlanet() && mode !== 'real', headlights);
    wetRoad.value = wet;
    world.atmosphere(running ? frameDelta : 0,wet);
    const {near,far} = scene.fog;
    scene.fog.near *= 1 - 0.65*wet;
    scene.fog.far *= 1 - 0.45*wet;
    streetReflection.update(renderer,scene,camera,
      resolution.reflections && !isRace() && !isPlanet() && !realActive && (!freeActive || player.position.z>=-14) ? wet : 0);
    renderer.render(scene, camera);
    scene.fog.near = near;
    scene.fog.far = far;
    if (hasStarted && camMode === 'hood') {
      drawCockpit ??= createCockpit();
      drawCockpit(renderer, camera.aspect, steerInput, speedOutput.textContent, gearOutput.textContent, revs, currentCar, wet, running ? frameDelta : 0);
    }
  }

  // Menu / garage: district corridor spins the car; open/circuit previews keep the staged city view.
  function idle(delta) {
    clock += delta;
    if (!hasStarted) {
      if (menuCircuitPreview) {
        const circuit = circuitById(selectedCircuitId || route.circuit);
        if (isPlanet() || circuit.planet) {
          const t = Date.now() / 1000;
          freeCity.update(mapX, mapZ, t, 1, 0);
          freeCity.animate(delta, { x: mapX, z: mapZ, heading, speed: 0 });
          world.followPlanetPlayer(player.position, {
            altitude: 0, cameraPosition: camPos, sunDirs: freeCity.sunDirs()
          });
        }
      } else if (mode === 'open' && freeCity.root?.visible) {
        const t = Date.now() / 1000;
        freeCity.update(mapX, mapZ, t, 1, 0);
        freeCity.animate(delta, { x: mapX, z: mapZ, heading, speed: 0 });
        if (isPlanet()) {
          world.followPlanetPlayer(player.position, {
            altitude: 0, cameraPosition: camPos, sunDirs: freeCity.sunDirs()
          });
        }
      } else if (!menuRealPreview) {
        player.rotation.y += delta * 0.5;
        world.animatePedestrians(blocks, clock, delta);
        trafficSystem.update(delta, { playerForward: 0, playerX: player.position.x, playerSpeed: 0, distance: 0, time: 0, go: false, playerTop: stats.top, playerAccel: stats.accel, length: route.length });
      }
    }
  }

  const wrapBlocks = (meters) => {
    blocks.forEach((block) => {
      block.position.z += meters;
      if (block.position.z > 65) block.position.z -= BLOCK_COUNT * BLOCK_LENGTH;
    });
  };

  function update(delta) {
    clock += delta;
    const driving = phase === 'drive';
    impactCool = Math.max(0, impactCool - delta);
    if (phase === 'countdown') {
      countdownT -= delta;
      const shown = Math.ceil(countdownT);
      if (countdownT <= 0) {
        phase = 'drive';
        stateOutput.textContent = 'RACING';
        showCountdown('GO!');
        // Brief grace so the grid launch does not register a false bumper scrape.
        collisionCooldown = Math.max(collisionCooldown, 0.9);
        audio.go();
        setTimeout(() => { if (phase === 'drive') countdownOut.hidden = true; }, 900);
      } else if (countdownOut.textContent !== String(shown)) {
        showCountdown(String(shown));
        audio.beep(shown === 1 ? 'final' : 'tick');
      }
    }
    const gas = driving && isPressed('gas');
    const reverse = driving && isPressed('reverse');
    const revTop = Math.min(14, stats.top * 0.25);
    // Down / S brakes while rolling forwards, then engages reverse gear once the car has stopped (free roam only)
    let braking = driving ? isPressed('brake') || (reverse && (!freeActive || speed > 0.4)) || (gas && speed < -0.1) : true;
    const powered = (gas && !braking) || (reverse && freeActive && !braking);
    throttle = pedalResponse(throttle, powered, delta, 0.14);
    brakePressure = pedalResponse(brakePressure, braking, delta, 0.075);
    if (gas && !braking) {
      const ratio = Math.min(1, speed / stats.top);
      // Near redline, keep a little shove so the posted top speed is reachable.
      const pull = ratio > 0.92 ? Math.max(0.12, 1 - ratio * ratio) : (1 - ratio * ratio);
      speed += stats.accel * throttle * pull * delta;
    } else if (reverse && freeActive && !braking) {
      const ratio = Math.min(1, -speed / revTop);
      speed -= stats.accel * throttle * 0.5 * (1 - ratio * ratio) * delta;
    }
    // Under power, only light aero so cars can actually hit their top speed; coast/brake keep full drag.
    // Match racing aero above ~180 km/h so free roam doesn't hunt top speed harder than the circuit.
    const aero = (isRace() || (freeActive && Math.abs(speed) > 50)) ? 0.00018 : 0.00028;
    const drag = powered
      ? (speed * speed * aero) * delta
      : (0.6 + speed * speed * 0.0016) * delta + brakePressure * stats.brake * delta;
    speed = speed > 0 ? Math.max(0, speed - drag) : Math.min(0, speed + drag);
    speed = THREE.MathUtils.clamp(speed, freeActive ? -revTop : 0, stats.top * (altitude > 1 ? 1.08 : 1));

    // Kinematic bicycle model: the front wheels steer, the body only turns while the wheels roll.
    let input = driving ? steerAxis() : 0;
    // Match circuit: ignore stick noise from mid-speed so Pacejka doesn't weave the chase aim.
    if (freeActive && Math.abs(speed) > 18 && Math.abs(input) < 0.1) input = 0;
    steerInput = steeringResponse(steerInput, input, speed, delta);
    const free = freeActive;
    // One steer curve for every mode — same car + tire upgrades → same driving feel.
    const maxSteer = maxSteerAngle(speed, stats.handling);
    const headingLimit = 0.3;
    let steerTarget = steerInput * maxSteer;
    // Racing auto-centres the nose with no input. Free roam at hyper speed does the same toward
    // the nearest road axis so the car doesn't drift into pads and soft-kerb bounce.
    if (!free && Math.abs(input) < 0.05) steerTarget = THREE.MathUtils.clamp(-heading * 0.9, -maxSteer * 1.6, maxSteer * 1.6);
    // Open city: quiet stick → follow the ribbon parallel to travel (not metric-nearest,
    // which flips onto every cross-street at lane offset and fights the chase aim).
    if (free && !circuitActive && !realActive && Math.abs(speed) > 8 && Math.abs(input) < 0.08) {
      const hx = isPlanet() ? mapX : player.position.x;
      const hz = isPlanet() ? mapZ : player.position.z;
      const road = nearestRoadAlongHeading(hx, hz, heading, currentCity());
      if(road.axis==='coast'&&!road.spur){
        const dir=Math.sign(speed*Math.cos(heading-road.heading));
        road.heading=coastPose(road.s+dir*Math.abs(speed)*0.5).heading;
      }
      if (road.dist < DRIVE_LIMIT + 6 && !inPlaza(hx,hz)) {
        const alignA = Math.atan2(Math.sin(road.heading - heading), Math.cos(road.heading - heading));
        const alignB = Math.atan2(
          Math.sin(road.heading + Math.PI - heading),
          Math.cos(road.heading + Math.PI - heading)
        );
        const align = Math.abs(alignA) <= Math.abs(alignB) ? alignA : alignB;
        // Deadzone tiny align errors — underdamped assist was ringing the chase aim.
        if (Math.abs(align) > 0.035 && Math.abs(align) < 0.7) {
          // Match circuit racing-line strength (0.7) so mid-speed stays on the ribbon.
          steerTarget = THREE.MathUtils.clamp(align * 0.7, -maxSteer * 1.5, maxSteer * 1.5);
        }
      }
    }
    // Circuits: gently help the nose follow the racing line when the stick is neutral.
    if (circuitActive && Math.abs(input) < 0.08 && Math.abs(speed) > 8) {
      const hx = raceTrack.planet ? mapX : player.position.x;
      const hz = raceTrack.planet ? mapZ : player.position.z;
      const hit = raceTrack.project(hx, hz);
      const align = Math.atan2(Math.sin(hit.heading - heading), Math.cos(hit.heading - heading));
      steerTarget = THREE.MathUtils.clamp(align * 0.7, -maxSteer * 1.5, maxSteer * 1.5);
    }
    const steerSnap = Math.abs(input) > 0.05 ? 9 : 11;
    steer = THREE.MathUtils.lerp(steer, steerTarget, Math.min(1, delta * steerSnap));
    if (!free && ((heading >= headingLimit && steer > 0) || (heading <= -headingLimit && steer < 0))) steer *= 0.5;

    // Surface grip under the car (asphalt / kerb / grass / wet).
    {
      const sx = free ? (isPlanet() ? mapX : player.position.x) : player.position.x;
      const sz = free ? (isPlanet() ? mapZ : player.position.z) : player.position.z;
      let circuitDist = 0;
      if (circuitActive) {
        const hit = raceTrack.project(sx, sz);
        circuitDist = hit.dist || 0;
      }
      const surface = sampleSurface({
        x: sx,
        z: sz,
        realCity: realActive ? realCity : null,
        night: !!route.night,
        raining: !!route.rain,
        onCircuit: circuitActive,
        circuitDist,
        circuitHalf: raceTrack.halfWidth || 17
      });
      surfaceMu = surface.mu;
    }

    const handbrake = driving && keys.has(' ') && Math.abs(speed) > 4;
    const tyre = stepTyreVehicle({
      speed,
      heading,
      steer,
      wheelbase,
      handling: stats.handling,
      mu: surfaceMu,
      braking,
      throttle: !!gas,
      handbrake,
      airborne: altitude > 1.5 && !circuitActive,
      delta,
      state: tyreState
    });
    speed = tyre.speed;
    tyreSlip = tyre.slip;
    // Open mid-speed: lean toward kinematic turn (circuit feel) instead of Pacejka yaw weave.
    let turnRate = tyre.turnRate;
    if (freeActive && !circuitActive && !realActive && Math.abs(speed) > 18) {
      const kinTurn = (speed / Math.max(2.2, wheelbase)) * Math.tan(steer);
      turnRate = THREE.MathUtils.lerp(turnRate, kinTurn, 0.72);
      tyreState.yawRate = turnRate;
      tyreState.latVel *= 0.4;
    }
    let forward, travel = 0;
    if (free) {
      // Open city: the heading is unbounded and the car moves in world x/z; leaving the road surface scrapes and slides.
      const airborne = altitude > 1.5 && !circuitActive;
      // Circuits allow a wide grass runoff — asphalt is preferred, but off-track is not a hard wall.
      const circuitRunoff = (raceTrack.halfWidth || 17) + 70;
      const canDrive = circuitActive
        ? (x, z) => raceTrack.project(x, z).dist <= circuitRunoff
        : (realActive ? realCity.isDrivable : isFreeDrivable);
      const step = speed * delta;
      // Measure ground-truth travel so the speedo matches what the camera sees.
      const startHeading=heading;
      const trafficContact=(x,z)=>!airborne&&!circuitActive&&cityFlow.ready&&
        cityFlow.findCollision(x,z,heading,carModel.userData.halfLen,carModel.userData.halfWidth);
      function stopForTraffic(){
        trafficTouched = true;
        if(!collisionCooldown&&Math.abs(speed)>2){
          collisionCooldown=1.1;
          crashes++;
          pulseImpact(0.4,{force:true});
          lastPad?.rumble?.(0.55,90);
        }
        speed=tyreState.latVel=0;
      }
      const originX = isPlanet() ? mapX : player.position.x;
      const originZ = isPlanet() ? mapZ : player.position.z;
      const wrapD = (a, b) => {
        let d = a - b;
        // Always unwrap large jumps (city wrap / soft-kerb snaps) so the meter never spikes.
        if (Math.abs(d) > SIZE * 0.45) d -= SIZE * Math.round(d / SIZE);
        return d;
      };
      // Substep long moves so high speed (~300 km/h) doesn't tunnel into buildings and "bounce".
      const FREE_SUB_STEP = 0.75;
      const subCount = Math.max(1, Math.min(24, Math.ceil(Math.abs(step) / FREE_SUB_STEP)));
      const subStep = step / subCount;
      if (isPlanet() && !realActive) {
        heading += turnRate * delta;
        // Keep heading finite; wrap seams must never accumulate NaN/∞ and fling the car.
        if (!Number.isFinite(heading)) heading = 0;
        heading = ((heading % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
        for (let s = 0; s < subCount; s++) {
          const moved = moveOnSphere(mapX, mapZ, heading, subStep);
          // In the air: free flight over the whole sphere-net — no road / building walls.
          if (airborne || canDrive(moved.x, moved.z)) {
            mapX = moved.x;
            mapZ = moved.z;
          } else if (circuitActive) {
            // Orbit belt runoff: soft pull back toward the equator ribbon, keep rolling.
            const clamped = raceTrack.clampToTrack(moved.x, moved.z);
            const hit = raceTrack.project(moved.x, moved.z);
            const pull = THREE.MathUtils.clamp((hit.dist - circuitRunoff + 8) / 12, 0.2, 0.9);
            mapX = wrapCoord(THREE.MathUtils.lerp(moved.x, clamped.x, pull));
            mapZ = wrapCoord(THREE.MathUtils.lerp(moved.z, clamped.z, pull));
            speed *= 1 - Math.min(0.1, delta * 1.1 / subCount);
          } else if (Math.abs(speed) > 50) {
            // Soft kerb: stay on the road. No speed bleed above hyper — racing kerbs don't pulse drag mid-straight.
            const lineX = Math.round(mapX / PITCH) * PITCH;
            const lineZ = Math.round(mapZ / PITCH) * PITCH;
            const onNS = Math.abs(mapX - lineX) <= Math.abs(mapZ - lineZ);
            let sx = moved.x;
            let sz = moved.z;
            if (onNS) sx = THREE.MathUtils.clamp(moved.x, lineX - DRIVE_LIMIT + 0.4, lineX + DRIVE_LIMIT - 0.4);
            else sz = THREE.MathUtils.clamp(moved.z, lineZ - DRIVE_LIMIT + 0.4, lineZ + DRIVE_LIMIT - 0.4);
            sx = wrapCoord(sx); sz = wrapCoord(sz);
            const hyper = Math.abs(speed) > 55;
            if (canDrive(sx, sz)) {
              mapX = sx; mapZ = sz;
              speed *= 1 - Math.min(hyper ? 0.08 : 0.15, delta * (hyper ? 1.1 : 0.8) / subCount);
            } else {
              const east = moveOnSphere(mapX, mapZ, Math.PI / 2, subStep * Math.sin(heading));
              const north = moveOnSphere(mapX, mapZ, 0, subStep * Math.cos(heading));
              if (canDrive(east.x, mapZ)) { mapX = east.x; speed *= 1 - Math.min(hyper ? 0.12 : 0.2, delta * 1.2 / subCount); }
              else if (canDrive(mapX, north.z)) { mapZ = north.z; speed *= 1 - Math.min(hyper ? 0.12 : 0.2, delta * 1.2 / subCount); }
              else { speed *= 1 - Math.min(hyper ? 0.55 : 0.35, delta * (hyper ? 8 : 2) / subCount); break; }
            }
          } else {
            // Ground only: try axis slides before stopping (flat wrap, heading unchanged).
            const east = moveOnSphere(mapX, mapZ, Math.PI / 2, subStep * Math.sin(heading));
            const north = moveOnSphere(mapX, mapZ, 0, subStep * Math.cos(heading));
            if (canDrive(east.x, mapZ)) { mapX = east.x; speed *= 1 - Math.min(0.9, delta * 3 / subCount); }
            else if (canDrive(mapX, north.z)) { mapZ = north.z; speed *= 1 - Math.min(0.9, delta * 3 / subCount); }
            else { speed *= 1 - Math.min(0.9, delta * 6 / subCount); break; }
          }
        }
        mapX = wrapCoord(mapX);
        mapZ = wrapCoord(mapZ);
        // Orbit race / mid+ pace skip player shove — circuit never resolves street furniture this way.
        const midPacePlanet = Math.abs(speed) > 18;
        const crash = (airborne || circuitActive)
          ? { dx: 0, dz: 0, speed, shake: 0 }
          : freeCity.interact({ x: mapX, z: mapZ, heading, speed });
        if (!midPacePlanet && !airborne && (crash.dx || crash.dz) && Math.hypot(crash.dx, crash.dz) > 1e-4) {
          const pushLen = Math.min(Math.hypot(crash.dx, crash.dz), 1.25);
          // Planet forward is +Z for heading 0 — push heading uses atan2(dx, dz).
          const pushed = moveOnSphere(mapX, mapZ, Math.atan2(crash.dx, crash.dz), pushLen);
          if (canDrive(pushed.x, pushed.z)) { mapX = pushed.x; mapZ = pushed.z; }
        }
        if (!midPacePlanet && Number.isFinite(crash.speed) && crash.speed !== speed) {
          speed = crash.speed;
          impactShake = Math.max(impactShake, crash.shake || 0);
        }
      } else {
        heading += turnRate * delta;
        // Unstick if a footprint/edge left the car inside a non-drivable cell while still on asphalt.
        if (realActive && !airborne && !canDrive(player.position.x, player.position.z)) {
          const freed = realCity.clampToRoad(player.position.x, player.position.z);
          if (freed.hit && canDrive(freed.x, freed.z)) {
            player.position.x = freed.x;
            player.position.z = freed.z;
          }
        }
        for (let s = 0; s < subCount; s++) {
          const nx = player.position.x + Math.sin(heading) * subStep;
          const nz = player.position.z - Math.cos(heading) * subStep;
          if(trafficContact(nx,nz)){ stopForTraffic(); break; }
          if (airborne || canDrive(nx, nz)) {
            player.position.x = nx;
            player.position.z = nz;
          } else {
            // Soft kerb: snap onto nearest road / circuit instead of an invisible hard wall.
            const hyper = Math.abs(speed) > 50;
            let sx = nx;
            let sz = nz;
            if (circuitActive) {
              // Far runoff only: pull back toward the ribbon instead of a sticky asphalt wall.
              const clamped = raceTrack.clampToTrack(nx, nz);
              const hit = raceTrack.project(nx, nz);
              const pull = THREE.MathUtils.clamp((hit.dist - circuitRunoff + 8) / 12, 0.15, 0.85);
              sx = THREE.MathUtils.lerp(nx, clamped.x, pull);
              sz = THREE.MathUtils.lerp(nz, clamped.z, pull);
            } else if (realActive) {
              const clamped = realCity.clampToRoad(nx, nz);
              if (clamped.hit) { sx = clamped.x; sz = clamped.z; }
            } else if (usesOrganicLayout(currentCity())) {
              // Heading-sticky clamp so intersection flips don't yank Z while traveling NS.
              const clamped = softKerbClamp(nx, nz, currentCity(), heading);
              const road = clamped.road || nearestRoadAlongHeading(nx, nz, heading, currentCity());
              const lim = DRIVE_LIMIT - 0.4;
              const over = (road?.dist ?? 0) - lim;
              const mid = Math.abs(speed) > 18;
              // Mid+ speed: circuit curb-lip pull — never teleport onto the centreline.
              if (mid || hyper) {
                const kerbLip = THREE.MathUtils.smoothstep(over, 0.05, 0.9)
                  * (1 - THREE.MathUtils.smoothstep(over, 1.5, 3.5));
                const pull = Math.min(1, (delta / subCount) * (2.4 + kerbLip * 3.5)) * Math.max(kerbLip, 0.2);
                sx = THREE.MathUtils.lerp(nx, clamped.x, pull);
                sz = THREE.MathUtils.lerp(nz, clamped.z, pull);
              } else {
                sx = clamped.x; sz = clamped.z;
              }
            } else {
              const lineX = Math.round(player.position.x / PITCH) * PITCH;
              const lineZ = Math.round(player.position.z / PITCH) * PITCH;
              const onNS = Math.abs(player.position.x - lineX) <= Math.abs(player.position.z - lineZ);
              if (onNS) sx = THREE.MathUtils.clamp(nx, lineX - DRIVE_LIMIT + 0.4, lineX + DRIVE_LIMIT - 0.4);
              else sz = THREE.MathUtils.clamp(nz, lineZ - DRIVE_LIMIT + 0.4, lineZ + DRIVE_LIMIT - 0.4);
            }
            if (canDrive(sx, sz)) {
              player.position.x = sx;
              player.position.z = sz;
              // Circuits + open mid: light scrape only — never dump pace into FOV/chase pulses.
              const midOpen = !circuitActive && Math.abs(speed) > 18;
              speed *= 1 - Math.min(
                circuitActive || midOpen ? 0.08 : (hyper ? 0.1 : 0.22),
                delta * (circuitActive || midOpen ? 0.9 : (hyper ? 1.2 : 1.4)) / subCount
              );
            } else if (canDrive(nx, player.position.z)) {
              player.position.x = nx;
              speed *= 1 - Math.min(hyper || Math.abs(speed) > 18 ? 0.08 : 0.25, delta * 0.9 / subCount);
            } else if (canDrive(player.position.x, nz)) {
              player.position.z = nz;
              speed *= 1 - Math.min(hyper || Math.abs(speed) > 18 ? 0.08 : 0.25, delta * 0.9 / subCount);
            } else {
              speed *= 1 - Math.min(
                circuitActive || Math.abs(speed) > 18 ? 0.18 : (hyper ? 0.55 : 0.45),
                delta * (circuitActive || Math.abs(speed) > 18 ? 1.6 : (hyper ? 8 : 4)) / subCount
              );
              if (!circuitActive) break;
            }
          }
        }
        // Props/traffic: smash for FX, but at mid+ pace never shove the player (circuit has none).
        const midPace = Math.abs(speed) > 18;
        const crash = airborne || realActive || circuitActive
          ? { dx: 0, dz: 0, speed, shake: 0 }
          : freeCity.interact({ x: player.position.x, z: player.position.z, heading, speed });
        if (!midPace) {
          const pushCap = 1.25;
          const pushX = THREE.MathUtils.clamp(crash.dx || 0, -pushCap, pushCap);
          const pushZ = THREE.MathUtils.clamp(crash.dz || 0, -pushCap, pushCap);
          if ((pushX || pushZ) && canDrive(player.position.x + pushX, player.position.z + pushZ)) {
            player.position.x += pushX;
            player.position.z += pushZ;
          }
          if (Number.isFinite(crash.speed) && crash.speed !== speed) speed = crash.speed;
          impactShake = Math.max(impactShake, crash.shake || 0);
        }
        mapX = player.position.x;
        mapZ = player.position.z;
      }
      // Pacejka lateral drift — keep slip for audio/FX, but don't weave the car/camera on open streets.
      if (!airborne && Math.abs(tyreState.latVel) > 0.15) {
        const absSp = Math.abs(speed);
        const openStreet = freeActive && !circuitActive && !realActive;
        if (openStreet && absSp > 18) {
          tyreState.latVel = 0;
          tyreState.yawRate *= 0.55;
        } else if (isPlanet() && !realActive) {
          const side = moveOnSphere(mapX, mapZ, heading + Math.PI / 2, tyreState.latVel * delta);
          if (canDrive(side.x, side.z)) { mapX = side.x; mapZ = side.z; }
        } else {
          const lat = lateralWorldDelta(heading, tyreState.latVel, delta);
          const nx = player.position.x + lat.dx;
          const nz = player.position.z + lat.dz;
          if (canDrive(nx, nz)) {
            player.position.x = nx;
            player.position.z = nz;
            mapX = nx;
            mapZ = nz;
          } else {
            tyreState.latVel *= 0.35;
          }
        }
      }
      // Open mid-speed curb assist — match circuit: ONLY near the lip (over > -0.35).
      // #155 applied this on-road continuously + metric nearestRoad, so every cross-street
      // flipped the assist target by π/2 and double-servo'd heading vs steer assist.
      if (!circuitActive && !realActive && !airborne && freeActive && Math.abs(speed) > 18) {
        const cx = isPlanet() ? mapX : player.position.x;
        const cz = isPlanet() ? mapZ : player.position.z;
        const road = nearestRoadAlongHeading(cx, cz, heading, currentCity());
        const lim = DRIVE_LIMIT - 0.4;
        const over = road.dist - lim;
        if (over > -0.35 && !inPlaza(cx,cz)) {
          const alignA = Math.atan2(Math.sin(road.heading - heading), Math.cos(road.heading - heading));
          const alignB = Math.atan2(
            Math.sin(road.heading + Math.PI - heading),
            Math.cos(road.heading + Math.PI - heading)
          );
          // Point nose along the ribbon + gently inward when near the lip (mirrors circuit curb assist).
          const sideSign = road.axis === 'ns'
            ? Math.sign(cx - road.centerX) || 1
            : Math.sign(cz - road.centerZ) || 1;
          const lip = THREE.MathUtils.smoothstep(over, -0.2, 0.85);
          const assistScale = 1 - 0.85 * Math.min(1, Math.abs(steerInput));
          const inward = -sideSign * THREE.MathUtils.clamp(over + 0.35, 0, 2.2) * 0.28 * lip;
          const targetHeading = (Math.abs(alignA) <= Math.abs(alignB) ? road.heading : road.heading + Math.PI) + inward;
          const faceErr = Math.atan2(Math.sin(targetHeading - heading), Math.cos(targetHeading - heading));
          // Mid+ speed: soften yaw assist — sticky district-lock camera amplifies residual curb yaw.
          const speedYawDamp = Math.abs(speed) > 11
            ? THREE.MathUtils.lerp(0.55, 0.35, THREE.MathUtils.smoothstep(Math.abs(speed), 11, 42))
            : 1;
          const yawDead = Math.abs(steerInput) < 0.08 && Math.abs(faceErr) < 0.06;
          if (!yawDead && Math.abs(faceErr) < 0.85) {
            heading += faceErr * Math.min(1, delta * (1.6 + lip * 5.5) * speedYawDamp) * assistScale;
            if (!Number.isFinite(heading)) heading = targetHeading;
            heading = ((heading % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
          }
          if (over > 0.05 && assistScale > 0.15) {
            const clamped = softKerbClamp(cx, cz, currentCity(), heading);
            const kerbLip = THREE.MathUtils.smoothstep(over, 0.05, 0.9)
              * (1 - THREE.MathUtils.smoothstep(over, 1.5, 3.5));
            const pull = Math.min(1, delta * (2.4 + kerbLip * 3.5)) * kerbLip;
            if (pull > 1e-4) {
              const nx = THREE.MathUtils.lerp(cx, clamped.x, pull);
              const nz = THREE.MathUtils.lerp(cz, clamped.z, pull);
              if (isPlanet()) {
                mapX = wrapCoord(nx);
                mapZ = wrapCoord(nz);
              } else if (canDrive(nx, nz)) {
                player.position.x = nx;
                player.position.z = nz;
                mapX = nx;
                mapZ = nz;
              }
            }
          }
        }
      }
      // Circuit curb / grass: bounce the nose back onto asphalt; allow slow runoff on lawn.
      if (circuitActive && !airborne) {
        const cx = isPlanet() ? mapX : player.position.x;
        const cz = isPlanet() ? mapZ : player.position.z;
        const hit = raceTrack.project(cx, cz);
        const half = raceTrack.halfWidth || 17;
        const over = hit.dist - half;
        if (over > -0.35 && !inPlaza(cx,cz)) {
          // Point the nose along the racing line and inward so a curb scrape re-enters the circuit.
          // Fade once the car is clearly on grass so intentional runoff stays drivable.
          const sideSign = Math.sign(hit.lateral) || 1;
          const lip = THREE.MathUtils.smoothstep(over, -0.2, 0.85);
          const grassCommit = THREE.MathUtils.smoothstep(over, 1.6, 6);
          const curbBlend = lip * (1 - 0.75 * grassCommit);
          // Don't fight the stick — curb assist is for accidental scrapes, not locked steering.
          const assistScale = (1 - 0.85 * Math.min(1, Math.abs(steerInput))) * (1 - 0.8 * grassCommit);
          const inward = -sideSign * THREE.MathUtils.clamp(over + 0.35, 0, 2.2) * 0.38 * (1 - 0.7 * grassCommit);
          const targetHeading = hit.heading + inward;
          const err = Math.atan2(Math.sin(targetHeading - heading), Math.cos(targetHeading - heading));
          heading += err * Math.min(1, delta * (1.6 + curbBlend * 5.5)) * assistScale;
          if (!Number.isFinite(heading)) heading = hit.heading;
          heading = ((heading % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI;

          // Soft positional nudge at the kerb lip only — never freeze, never vacuum deep grass.
          if (over > 0.05) {
            const clamped = raceTrack.clampToTrack(cx, cz);
            const kerbLip = THREE.MathUtils.smoothstep(over, 0.05, 0.9)
              * (1 - THREE.MathUtils.smoothstep(over, 1.5, 3.5));
            const pull = Math.min(1, delta * (2.4 + kerbLip * 3.5)) * kerbLip;
            if (pull > 1e-4) {
              const nx = THREE.MathUtils.lerp(cx, clamped.x, pull);
              const nz = THREE.MathUtils.lerp(cz, clamped.z, pull);
              if (isPlanet()) {
                mapX = wrapCoord(nx);
                mapZ = wrapCoord(nz);
              } else {
                player.position.x = nx;
                player.position.z = nz;
                mapX = nx;
                mapZ = nz;
              }
            }
          }
        }
        if (over > 0) {
          // Grass / runoff: keep moving, but cut top speed and add drag (~20–60 km/h usable crawl).
          const depth = THREE.MathUtils.clamp(over / 22, 0, 1);
          const grassTop = stats.top * THREE.MathUtils.lerp(0.55, 0.32, depth);
          if (Math.abs(speed) > grassTop) {
            const sign = Math.sign(speed) || 1;
            speed = sign * THREE.MathUtils.lerp(Math.abs(speed), grassTop, Math.min(1, delta * (2.0 + depth * 1.5)));
          }
          speed *= 1 - Math.min(0.28, delta * (0.35 + depth * 0.7));
          if (over > 0.8) impactShake = Math.max(impactShake, Math.min(0.12, over * 0.01));
        }
      }
      // Steering, kerb corrections and lateral drift also move the footprint.
      if(!isPlanet()&&trafficContact(player.position.x,player.position.z)){
        player.position.x=originX;
        player.position.z=originZ;
        heading=startHeading;
        stopForTraffic();
      }
      // Sync throttle speed to ground-truth travel — stops the meter floating after a wall hit.
      {
        const endX = isPlanet() ? mapX : player.position.x;
        const endZ = isPlanet() ? mapZ : player.position.z;
        const moved = Math.hypot(wrapD(endX, originX), wrapD(endZ, originZ));
        const intended = Math.abs(speed) * delta;
        const maxSp = stats.top * (altitude > 1 ? 1.08 : 1) * 1.05;
        travel = measuredTravel(moved, delta, speed, maxSp);
        if (!circuitActive) distance += travel;
        const ground = Math.sign(speed || 1) * travel / delta;
        // Mid+ open: never rewrite throttle from ground truth (circuit/district don't) — meter only.
        if (!circuitActive && intended > 0.02 && moved < intended * 0.5 && Math.abs(ground) <= maxSp * 1.25) {
          if (Math.abs(speed) <= 18) {
            speed = ground;
            if (moved < 0.015) speed = 0;
          }
        } else if (circuitActive && intended > 0.05 && moved < intended * 0.15) {
          // Only bleed toward measured motion when almost fully blocked past the runoff.
          speed = THREE.MathUtils.lerp(speed, ground, Math.min(1, delta * 4));
        }
        // Meter tracks actual road motion; snap on hard stops, light-smooth otherwise.
        const groundAbs = THREE.MathUtils.clamp(Math.abs(ground), 0, maxSp);
        if (groundAbs < 0.8 || (intended > 0.05 && moved < intended * 0.25)) {
          displaySpeed = groundAbs;
        } else {
          displaySpeed = THREE.MathUtils.lerp(displaySpeed, groundAbs, Math.min(1, delta * 20));
        }
        displaySpeed = Math.min(displaySpeed, maxSp);
      }
      // Pavement and park lawn sit slightly above the asphalt; circuits set deck height.
      // Open-city earth roads stay district-flat (Y=0) — height fields read as shake by ~150 km/h.
      const groundX = isPlanet() ? mapX : player.position.x;
      const groundZ = isPlanet() ? mapZ : player.position.z;
      const openEarth = freeActive && !circuitActive && !isPlanet() && !realActive;
      const onDrivePad = circuitActive
        ? raceTrack.isOnTrack(groundX, groundZ)
        : realActive
          ? canDrive(groundX, groundZ)
          : (isDrivable(groundX, groundZ) || isFreeDrivable(groundX, groundZ));
      const deck = circuitActive ? raceTrack.heightAt(groundX, groundZ) : 0;
      // At pace, ignore sidewalk-height flicker — pad true/false every frame reads as camera bounce.
      const targetLift = deck + ((onDrivePad || Math.abs(speed) > 18 || openEarth) ? 0 : 0.13);
      {
        const absSp = Math.abs(speed);
        const openRoad = freeActive && !circuitActive && !isPlanet();
        let yRate = 14;
        if (openEarth) {
          // Lock the deck — no residual height tracking on open-city asphalt.
          yRate = absSp > 8 ? 0.2 : 6;
        } else if (openRoad) {
          yRate = absSp > 55 ? 0.35 : (absSp > 35 ? 0.9 : (absSp > 18 ? 2.5 : 8));
        } else if (absSp > 55) {
          yRate = 20; // non-open hyper: still prefer snap-stable deck
        }
        roadYSmooth = THREE.MathUtils.lerp(roadYSmooth, targetLift, Math.min(1, delta * yRate));
      }
      const lift = openEarth ? (groundZ < -14 ? coastRoad(groundX,groundZ)?.height || 0 : 0) : roadYSmooth;
      if (openEarth) roadYSmooth = THREE.MathUtils.lerp(roadYSmooth, 0, Math.min(1, delta * 12));
      if (currentCar.fly && flyingAllowedInMode(mode)) {
        const maxAlt = currentCar.maxAlt || 30;
        const thrusting = driving && isPressed('nitro') && nitro > 0;
        // Hover above buildings only while already airborne. A grounded car (alt≈0) that
        // briefly clips a non-road cell must NOT snap up to 3 m — that was the 300 km/h trampoline.
        const floor = onDrivePad ? 0 : (altitude > 0.5 ? 3 : 0);
        const flown = stepFlight({
          THREE, altitude, climb, nitro, nitroFx, delta, thrusting, maxAlt, floor
        });
        if (flown.landedHard) {
          impactShake = Math.max(impactShake, 0.18);
          pulseImpact(0.22);
        }
        altitude = flown.altitude;
        climb = flown.climb;
        nitro = flown.nitro;
        nitroFx = flown.nitroFx;
        carModel.userData.setThrust(nitroFx, clock);
        nitroBar.style.width = `${Math.round(nitro * 100)}%`;
        altOutput.textContent = String(Math.round(altitude));
      } else if (!isPlanet()) {
        // Open city: snap to flat deck like district. Elsewhere follow filtered lift.
        const yFollow = openEarth ? 22 : 16;
        player.position.y = THREE.MathUtils.lerp(player.position.y, openEarth ? altitude+lift : lift, Math.min(1, delta * yFollow));
      } else {
        altitude = THREE.MathUtils.lerp(altitude, lift, Math.min(1, delta * 16));
      }
      if (isPlanet()) {
        placeObjectOnSphere(player, mapX, Math.max(altitude, lift), mapZ, heading);
      } else if (currentCar.fly) {
        player.position.y = openEarth ? altitude+lift : Math.max(altitude, lift);
      }
      forward = speed;
    } else {
      // District corridor (and any other grounded highway rail): same car, same nitro flight.
      heading = THREE.MathUtils.clamp(heading + turnRate * delta, -headingLimit - 0.05, headingLimit + 0.05);
      let x = player.position.x + speed * Math.sin(heading) * delta;
      const districtFlying = currentCar.fly && flyingAllowedInMode(mode) && altitude > 1.5;
      if (!districtFlying) {
        // Kerb: scraping the side bleeds speed and turns the nose back onto the road.
        const edge = Math.abs(x) - 9.6;
        if (edge > 0) {
          speed *= 1 - Math.min(0.9, delta * (isRace() ? 0.55 : 1.2) * (1 + edge));
          heading -= Math.sign(x) * Math.min(Math.abs(heading) + 0.05, delta * 1.4) * (Math.sign(heading) === Math.sign(x) ? 1 : 0.2);
          x = THREE.MathUtils.clamp(x, -districtLateralLimit(false), districtLateralLimit(false));
        }
      } else {
        // Airborne over the corridor — wider lateral freedom, no sticky kerb.
        const lim = districtLateralLimit(true);
        x = THREE.MathUtils.clamp(x, -lim, lim);
      }
      player.position.x = x;
      forward = speed * Math.cos(heading);
      // Highway scroll speed matches throttle — meter follows the same value.
      displaySpeed = Math.abs(speed);

      if (currentCar.fly && flyingAllowedInMode(mode)) {
        const maxAlt = currentCar.maxAlt || 30;
        const thrusting = driving && isPressed('nitro') && nitro > 0;
        const flown = stepFlight({
          THREE, altitude, climb, nitro, nitroFx, delta, thrusting, maxAlt, floor: 0
        });
        if (flown.landedHard) {
          impactShake = Math.max(impactShake, 0.18);
          pulseImpact(0.22);
        }
        altitude = flown.altitude;
        climb = flown.climb;
        nitro = flown.nitro;
        nitroFx = flown.nitroFx;
        if (carModel.userData.setThrust) carModel.userData.setThrust(nitroFx, clock);
        nitroBar.style.width = `${Math.round(nitro * 100)}%`;
        altOutput.textContent = String(Math.round(altitude));
        player.position.y = altitude;
      } else {
        altitude = 0;
        climb = 0;
        nitroFx = 0;
        player.position.y = THREE.MathUtils.lerp(player.position.y, 0, Math.min(1, delta * 14));
      }
    }

    wheelAngle += (speed * delta) / (carModel.userData.wheelRadius || 0.35);
    carModel.userData.wheels.forEach((w) => { w.rotation.x = -wheelAngle; });
    carModel.userData.frontPivots.forEach((p) => { p.rotation.y = -steer; });
    const accel = (speed - prevSpeed) / Math.max(delta, 1e-3);
    prevSpeed = speed;
    // Free-roam near top speed: accel hunts ± as drag/power fight — zero chassis bob (racing hides this).
    // Flat chassis earlier on open city (~80 km/h+) so mid-speed rides stay district-smooth.
    const openStreetRide = freeActive && !circuitActive && !realActive && !isPlanet();
    const hyperFree = freeActive && Math.abs(speed) > (openStreetRide ? 18 : 28);
    const accelCap = hyperFree ? 4 : 25;
    accelSmooth = THREE.MathUtils.lerp(accelSmooth, THREE.MathUtils.clamp(accel, -accelCap, 12), Math.min(1, delta * (hyperFree ? 10 : 5)));
    if (hyperFree) accelSmooth *= 0.85;
    const slipRoll = openStreetRide && Math.abs(speed) > 18
      ? 0
      : THREE.MathUtils.clamp(tyreState.latVel * 0.012, -0.06, 0.06);
    const lean = THREE.MathUtils.clamp(turnRate * speed * 0.0019 + slipRoll, -0.07, 0.07);
    const pitch = THREE.MathUtils.clamp(accelSmooth * 0.0021, -0.06, 0.05);
    if (freeActive && isPlanet()) {
      // No chassis pitch/roll on the globe — leaning around the origin lifts two wheels off the road.
      if (carModel) { carModel.rotation.z = 0; carModel.rotation.x = 0; }
    } else {
      if (carModel) { carModel.rotation.z = 0; carModel.rotation.x = 0; }
      if(openStreetRide && player.position.z < -14 && altitude<1){
        const deck=coastRoad(player.position.x,player.position.z);
        if(deck){
          player.position.y=deck.height+altitude;
          carModel.rotation.x=Math.atan(deck.grade*Math.cos(heading-deck.heading));
        }
      }
      player.rotation.y = -heading;
      if (hyperFree) {
        // Snap flat like the race chassis — lingering pitch lerp still reads as bounce at 230+.
        player.rotation.set(0, -heading, 0);
        rollSpring.reset();
        pitchSpring.reset();
        accelSmooth = 0;
      } else {
        player.rotation.z = -rollSpring.step(lean, delta);
        player.rotation.x = pitchSpring.step(pitch, delta);
      }
    }
    if (carModel.userData.tail) carModel.userData.tail.emissiveIntensity = (driving ? (isPressed('brake') || (isPressed('reverse') && speed > 0.4)) : true) ? 3.2 : (route.night ? 1.3 : 0.8);
    if (tiltNeedle) tiltNeedle.style.left = `${50 + steerInput * 45}%`;

    if (!freeActive) distance += forward * delta;
    if (driving) {
      raceTime += delta;
      peak = Math.max(peak, displaySpeed);
    }
    lastForward = forward;
    lastGas = gas;
    lastBraking = braking;
    if (freeActive) {
      if (circuitActive) updateCircuitDrive(delta);
      else updateFree(delta, travel);
      return;
    }
    wrapBlocks(forward * delta);
    world.scroll(forward * delta, delta);
    world.animatePedestrians(blocks, clock, delta);

    trafficSystem.update(delta, {
      playerForward: forward, playerX: player.position.x, playerSpeed: speed, distance, time: raceTime,
      go: driving, playerTop: stats.top, playerAccel: stats.accel, length: route.length
    });
    collisionCooldown = Math.max(0, collisionCooldown - delta);
    // Flying cars clear the traffic deck — no bumper scrapes in the air.
    if (collisionCooldown === 0 && driving && !(currentCar.fly && altitude > 1.5)) {
      const hit = trafficSystem.findCollision(player.position.x);
      if (hit) {
        collisionCooldown = isRace() ? 0.85 : 1.3;
        crashes++;
        // Circuit bumps bleed less speed so a clean stretch can still hit the car's top.
        speed *= isRace() ? 0.72 : 0.45;
        heading += Math.sign(player.position.x - hit.x || 1) * -0.03;
        trafficSystem.resolveCollision(hit, player.position.x);
        pulseImpact(isRace() ? 0.28 : 0.45, { force: true });
      }
    }

    finishGate.position.set(0, 0, PLAYER_Z - (route.length - distance));
    finishGate.visible = finishGate.position.z > -420 && finishGate.position.z < 14;
    if (distance >= route.length && !tripDone) finishTrip();
  }

  function presentDistrict(delta) {
    const speedRatio = Math.min(1, Math.abs(speed) / 60);
    let nearby = areaLabel;
    blocks.forEach((block) => {
      const near = Math.abs(block.position.z - 44 - player.position.z) < 34;
      if (near && block.userData.landmarks.length) nearby = block.userData.landmarks[0];
    });
    if (locationName.textContent !== nearby) locationName.textContent = nearby;
    updateCamera(delta, {
      px: player.position.x,
      py: player.position.y,
      pz: player.position.z,
      heading,
      speedRatio,
      free: false
    });
    speedOutput.textContent = String(Math.round(Math.abs(displaySpeed) * roadClockRate * 3.6));
    distanceOutput.textContent = (distance / 1000).toFixed(1);
    updateTrip();
    boardTimer -= delta;
    if (isRace() && boardTimer <= 0) {
      boardTimer = 0.2;
      updateRaceBoard();
    }
  }

  function presentFrame(delta) {
    const speedRatio = Math.min(1, Math.abs(speed) / 60);
    presentDrive(delta, {
      throttle: lastGas,
      braking: lastBraking,
      free: freeActive,
      speedRatio
    });
    if (freeActive) {
      if (circuitActive) presentCircuitDrive(delta);
      else presentFree(delta);
      return;
    }
    presentDistrict(delta);
  }

  const CLEAN_BONUS = 15;
  const tripPanel = document.getElementById('trip');
  const tripFrom = document.getElementById('trip-from');
  const tripTo = document.getElementById('trip-to');
  const tripFill = document.getElementById('trip-fill');
  const tripRemaining = document.getElementById('trip-remaining');
  const tripRewardOut = document.getElementById('trip-reward');
  const tripPanelDone = document.getElementById('trip-complete');
  const tripSummary = document.getElementById('trip-summary');
  const tripPointsOut = document.getElementById('trip-points');
  const tripTitle = document.getElementById('trip-title');

  function updateTrip() {
    const length = tripLength();
    const ratio = Math.min(1, distance / Math.max(1, length));
    tripFill.style.width = `${ratio * 100}%`;
    tripRemaining.textContent = `${Math.max(0, Math.ceil(length - distance))} m to go`;
  }

  function updateRaceBoard() {
    if (!isRace()) return;
    const length = tripLength();
    const rows = trafficSystem.standings(distance, length, raceTime).sort((a, b) => b.progress - a.progress);
    racePos.textContent = String(rows.findIndex((r) => r.you) + 1);
    raceTimeOut.textContent = formatTime(raceTime);
    raceBoard.innerHTML = rows.map((r, i) => `<li class="${r.you ? 'you' : ''}"><span>${i + 1}. ${r.you ? 'You' : r.name}</span><span>${r.finished ? 'FIN' : `${Math.max(0, Math.round(length - r.progress))} m`}</span></li>`).join('');
  }

  async function finishTrip() {
    if (tripDone || rewardsSettled) return;
    tripDone = true;
    running = false;
    hasStarted = false;
    const racing = isRace();
    const length = tripLength();
    const place = racing ? trafficSystem.finishedCount() + 1 : 0;
    pushMilestone(progress.unlock('first_finish'));
    career.record({metres: distance, peak, finish: true, win: place === 1});
    const rows = racing ? trafficSystem.standings(distance, length, raceTime, raceTime) : [];
    speed = 0;
    hud.classList.remove('active');
    pauseButton.disabled = true;
    stateOutput.textContent = racing ? 'FINISHED' : 'ARRIVED';
    const circuit = racing ? circuitById(selectedCircuitId || route.circuit) : null;
    let pbNote = '';
    if (racing && circuit) {
      records.post(circuit.id,currentCar.name,raceTime);
      const ghost = ghostRecorder.snapshot();
      const result = progress.recordLap({
        circuitId: circuit.id,
        carId: currentCar.id,
        time: raceTime,
        place,
        ghost
      });
      if (result.better) pbNote = result.previous ? ' · new personal best!' : ' · first PB set';
      if (crashes === 0) pushMilestone(progress.unlock('first_clean_race'));
    }
    clearSession();
    const raceBonus = racing ? (RACE_BONUS[place - 1] || 0) : 0;
    const basePts = racing ? Math.round(length / 100) : tripReward(route);
    let earned = Math.max(Math.round(basePts / 2), basePts - crashes * 2) + (crashes === 0 ? CLEAN_BONUS : 0) + raceBonus;
    earned = Math.max(0, earned - (ruleTracker.scorePenalty | 0));
    const dailyBonus = evaluateDaily({
      racing,
      district: !racing,
      raceTime,
      crashes
    });
    earned += dailyBonus;
    const crashText = crashes === 0 ? 'no collisions, clean drive bonus!' : `${crashes} collision${crashes === 1 ? '' : 's'}`;
    const ruleText = rulesSummary(ruleTracker);
    let summary = racing
      ? `${circuit.name} · ${(length / 1000).toFixed(1)} km lap · ${formatTime(raceTime)} · ${crashText}${pbNote}`
      : `${route.from} → ${route.to} · ${(length / 1000).toFixed(1)} km · ${crashText}`;
    if (ruleText) summary += ` · rules ${ruleText}`;
    if (dailyBonus) summary += ' · Daily Drive cleared';
    if (raceBonus) summary += ` · place bonus +${raceBonus}`;
    let ranked = null;
    if (racing) {
      ranked = rows;
      ranked.sort((a, b) => (b.finished ? 1 : 0) - (a.finished ? 1 : 0) || (a.finished ? a.time - b.time : b.progress - a.progress));
    }
    trafficSystem.populate(16);
    await showResults({
      title: racing ? `You finished ${ordinal(place)}!` : 'You have arrived',
      summary,
      earned,
      dailyBonus,
      racing,
      rows: ranked
    });
  }
  document.getElementById('trip-again').addEventListener('click', async () => {
    // Best-effort: retry a failed/hung claim briefly, then always start a new drive.
    // A hung Firestore payout used to soft-lock this button forever (payoutInFlight).
    if (!rewardsSettled && pendingResults && !payoutInFlight) {
      await Promise.race([
        showResults(pendingResults).catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 2500))
      ]);
    }
    payoutInFlight = false;
    rewardsSettled = true;
    pendingResults = null;
    tripPanelDone.classList.add('hidden');
    hint.style.display = '';
    startDrive();
  });
  document.getElementById('trip-menu').addEventListener('click', () => {
    tripPanelDone.classList.add('hidden');
    startPanel.classList.remove('hidden');
    stateOutput.textContent = 'READY';
    setPlayChrome(false);
  });

  // ----- Garage -----
  const store = createGarageStore();
  const garagePanel = document.getElementById('garage');
  const carList = document.getElementById('car-list');
  const carDetail = document.getElementById('car-detail');
  const garageStatus = document.getElementById('garage-status');
  const garagePoints = document.getElementById('garage-points');
  const currentCarLabel = document.getElementById('current-car');
  let viewingId = CARS[0].id;
  let busy = false;

  const signedIn = () => !!store.user;
  const demoFly = (() => {
    try { return new URLSearchParams(location.search).get('demo') === 'fly'; } catch (error) { return false; }
  })();
  // Prefer the newest flyer when demoing; fall back through the flying catalog.
  const demoFlyer = demoFly
    ? (CARS.find((car) => car.id === 'amalfi') || CARS.find((car) => car.id === 'aether') || CARS.find((car) => car.fly) || null)
    : null;
  const dealer = createDealer();
  const accountOwns = id => signedIn() && store.garage.owned.includes(id);
  const isOwned = (id) => {
    if (demoFly && CARS.some((car) => car.id === id && car.fly)) return true;
    return accountOwns(id) || dealer.owns(id);
  };
  function selectedCar() {
    const id = isOwned(dealer.selected) ? dealer.selected : store.garage?.selected;
    return CARS.find(c => c.id === id && isOwned(id)) || CARS[0];
  }
  const baseUpgrades = id => (accountOwns(id) && store.garage.upgrades[id]) || defaultUpgrades();
  const tuning = id => tune(dealer.spec(id),career.level,baseUpgrades(id));
  const upgradesOf = id => tuning(id).upgrades;
  const colorOf = car => {
    const local = dealer.spec(car.id).color;
    return car.colors.includes(local) ? local : (accountOwns(car.id) && store.garage.colors[car.id]) || car.colors[0];
  };

  function applyDriveCar(car) {
    showCar(car, colorOf(car), upgradesOf(car.id), dealer.spec(car.id));
    currentCarLabel.textContent = car.name;
  }
  window.__cityDriveDebug = {
    getCam: () => ({
      mode: camMode,
      camY: camPos.y,
      lookY: camLook.y,
      lookX: camLook.x,
      lookZ: camLook.z,
      carY: player.position.y,
      alt: altitude,
      phase,
      nitro,
      // Bounce QA: chase lag + chassis pitch at high free-roam speed.
      camX: camPos.x,
      camZ: camPos.z,
      px: isPlanet() ? mapX : player.position.x,
      pz: isPlanet() ? mapZ : player.position.z,
      worldY: player.position.y,
      heading,
      camHeading,
      pitch: player.rotation.x,
      roll: player.rotation.z,
      speed,
      free: freeActive,
      circuit: circuitActive,
      planet: isPlanet(),
      racePlanet: !!(raceTrack && raceTrack.planet),
      shake: camShakeMag,
      hyperBlend: freeActive ? THREE.MathUtils.smoothstep(Math.abs(speed), 35, 70) : 0
    }),
    selectCityById: (id) => {
      const city = CITY_BY_ID[id];
      if (!city) return null;
      selectCity(city);
      return currentCity().id;
    },
    trafficHeights: () => freeCity.trafficHeights?.() || [],
    setCarById: (id) => {
      const car = CARS.find((c) => c.id === id);
      if (!car) return null;
      applyDriveCar(car);
      return car.id;
    },
    setSpeed: (v) => {
      speed = Number(v) || 0;
      displaySpeed = Math.abs(speed);
      camSpeedSmooth = displaySpeed;
      prevSpeed = speed;
      return speed;
    },
    displaySpeed: () => displaySpeed,
    // QA: advance physics + render N fixed steps (swiftshader rAF is too starved for real-time 230 km/h demos).
    // Pass render:false to step physics only (fast metrics / teleport checks).
    pump: (frames = 30, dt = 1 / 60, opts = {}) => {
      const n = Math.max(1, Math.min(600, frames | 0));
      const step = Math.min(0.05, Math.max(1 / 120, dt));
      const doRender = opts.render !== false;
      for (let i = 0; i < n; i++) {
        lastTime = performance.now();
        if (running) update(step);
        if (doRender) renderer.render(scene, camera);
      }
      return { frames: n, speed, x: player.position.x, z: player.position.z };
    },
    planetDecor: () => {
      const d = freeCity.root?.userData?.planetDecor;
      if (!d) return null;
      return {
        hasCore: !!d.core,
        hasAtmo: !!d.atmosphere,
        hasClouds: !!d.clouds,
        cloudOpacity: d.clouds?.material?.opacity,
        atmoIntensity: d.atmosphere?.material?.uniforms?.uIntensity?.value
      };
    },
    surveyGround: () => {
      const root = freeCity.root;
      if (!root) return null;
      let ground = 0; let bent = 0; const samples = [];
      root.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const mat = o.material;
        const isGround = !!(mat.userData?.planetGround || o.userData?.planetGround);
        if (!isGround) return;
        ground++;
        if (o.userData.sphereBent) bent++;
        if (samples.length < 8) {
          samples.push({
            verts: o.geometry?.attributes?.position?.count || 0,
            color: mat.color?.getHexString?.() || null,
            map: !!mat.map,
            visible: o.visible,
            bent: !!o.userData.sphereBent
          });
        }
      });
      return { ground, bent, samples, children: root.children.length };
    },
    setControls: (partial = {}) => {
      Object.assign(controls, partial);
      // Keep the key set in sync so blur/keydown races do not drop forced QA input.
      if ('gas' in partial) { if (partial.gas) keys.add('w'); else keys.delete('w'); }
      if ('brake' in partial) { if (partial.brake) keys.add(' '); else keys.delete(' '); }
      if ('left' in partial) { if (partial.left) keys.add('a'); else keys.delete('a'); }
      if ('right' in partial) { if (partial.right) keys.add('d'); else keys.delete('d'); }
      if ('reverse' in partial) { if (partial.reverse) keys.add('s'); else keys.delete('s'); }
      if ('nitro' in partial) { if (partial.nitro) keys.add('shift'); else keys.delete('shift'); }
      return { ...controls };
    },
    setAltitude: (value) => {
      altitude = Math.max(0, Number(value) || 0);
      climb = 0;
      if (freeActive && isPlanet()) placeObjectOnSphere(player, mapX, altitude, mapZ, heading);
      else player.position.y = altitude;
      return altitude;
    },
    cycleCamera,
    speed: () => speed,
    top: () => stats.top,
    mode: () => mode,
    trafficCount: () => trafficSystem.traffic.length,
    racerCount: () => trafficSystem.racers.length,
    // Race QA: skip countdown and sample AI bodies for teleport / overlap checks.
    skipCountdown: () => {
      if (phase !== 'countdown') return phase;
      countdownT = 0;
      phase = 'drive';
      stateOutput.textContent = 'RACING';
      countdownOut.hidden = true;
      collisionCooldown = Math.max(collisionCooldown, 0.9);
      return phase;
    },
    racerSnapshot: () => trafficSystem.racers.map((r) => ({
      name: r.name,
      x: +r.x.toFixed(3),
      y: +(r.y || 0).toFixed(3),
      z: +r.z.toFixed(3),
      dist: +r.dist.toFixed(3),
      laneOffset: +(r.laneOffset ?? 0).toFixed(3),
      speed: +r.speed.toFixed(3),
      halfLen: r.halfLen,
      halfWidth: r.halfWidth,
      circuit: !!r.circuit
    })),
    crashes: () => crashes
  };
  if (demoFlyer) applyDriveCar(demoFlyer);

  function statLine(label, value, max, extra = '') {
    return `<div class="stat-line"><span>${label}</span><div class="stat-bar"><i style="width:${Math.min(100, (value / max) * 100)}%"></i></div>${extra || `<span>${Math.round(value)}</span>`}</div>`;
  }

  document.getElementById('dealer-filter').addEventListener('change',renderGarage);
  function renderGarage() {
    garagePoints.textContent = signedIn() ? store.points : '–';
    const count = CARS.filter(c=>isOwned(c.id)).length;
    document.getElementById('dealer-level').textContent = 'Level ' + career.level + ' · ' + count + '/' + CARS.length + ' owned';
    document.getElementById('dealer-note').textContent = dealer.temporary ? 'Storage unavailable · session only' :
      'Claim cars at the listed level on this device. XP is never spent.';
    const filter = document.getElementById('dealer-filter').value;
    carList.innerHTML = CARS.filter(c=> filter==='all' || (filter==='mine')===isOwned(c.id)).map((car) => {
      const owned = isOwned(car.id);
      const badge = owned ? (selectedCar().id === car.id ? 'IN USE' : 'OWNED') :
        career.level >= unlockLevel(car) ? 'CLAIM' : 'LV ' + unlockLevel(car);
      return `<button type="button" class="car-row ${viewingId === car.id ? 'selected' : ''} ${owned ? '' : 'locked'}" data-car="${car.id}"><div><strong>${car.name}</strong><small>${car.tag}</small></div><span class="badge">${badge}</span></button>`;
    }).join('');
    const car = CARS.find((c) => c.id === viewingId);
    const owned = isOwned(car.id);
    const up = upgradesOf(car.id);
    const st = computeStats(car, up);
    const swatches = car.colors.map((c) => `<button type="button" data-color="${c}" class="${colorOf(car) === c ? 'on' : ''}" style="background:#${c.toString(16).padStart(6, '0')}" aria-label="Paint colour"></button>`).join('');
    let html = `<div class="swatches">${swatches}</div>`;
    html += statLine('Top speed', st.top * 3.6, 360, `<span>${Math.round(st.top * 3.6)} km/h</span>`);
    html += statLine('Accel 0-100', st.accel, 14, `<span>${(27.8 / (st.accel * 0.85)).toFixed(1)} s</span>`);
    html += statLine('Handling', st.handling, 1.8, `<span>${Math.round(st.handling * 60)}</span>`);
    html += statLine('Braking', st.brake, 50, `<span>${Math.round(st.brake * 2)}</span>`);
    if (owned) {
      const spec = dealer.spec(car.id);
      const {left} = tuning(car.id);
      const options = (list,selected) => list.map(v=>`<option ${selected===v?'selected':''}>${v}</option>`).join('');
      html += `<div class="dealer-row"><label>Finish <select data-style="finish">${options(finishes,spec.finish)}</select></label>
        <label>Rims <select data-style="alloy">${options(Object.keys(alloys),spec.alloy)}</select></label></div>
        <p class="upgrade-title">Tuning · ${left} available · 1 per driver level per car</p>`;
      for (const {id,label,blurb} of UPGRADES) {
        const extra = up[id] - baseUpgrades(car.id)[id];
        html += `<div class="dealer-row tune-row"><span title="${blurb}">${label} · ${up[id]}/5</span>
          <button type="button" aria-label="Reduce ${label}" data-less="${id}" ${extra?'':'disabled'}>−</button>
          <button type="button" aria-label="Improve ${label}" data-more="${id}" ${left && up[id]<5?'':'disabled'}>+</button></div>`;
      }
    }
    if (accountOwns(car.id)) {
      html += '<p class="upgrade-title">Permanent account upgrades</p>';
      for (const u of UPGRADES) {
        const level = baseUpgrades(car.id)[u.id];
        const max = level >= MAX_UPGRADE_LEVEL;
        const cost = max ? 0 : upgradeCost(u.id, level);
        html += `<div class="stat-line"><span>${u.label} ${level}/${MAX_UPGRADE_LEVEL}</span><div class="stat-bar"><i style="width:${(level / MAX_UPGRADE_LEVEL) * 100}%"></i></div><button type="button" data-upgrade="${u.id}" title="${u.blurb}" ${max || store.points < cost ? 'disabled' : ''}>${max ? 'MAX' : `+ ${cost} pts`}</button></div>`;
      }
    } else if (!owned) {
      const ready = career.level >= unlockLevel(car);
      html += `<button class="buy-car" type="button" data-claim ${ready?'':'disabled'}>${ready?'Claim '+car.name:'Unlock at level '+unlockLevel(car)}</button>`;
      if (signedIn() && !ready) html += `<button type="button" class="buy-car" data-buy="${car.id}" ${store.points>=car.price?'':'disabled'}>Buy now for ${car.price} quiz points</button>`;
    }
    carDetail.innerHTML = html;
  }

  async function guarded(task) {
    if (busy) return;
    busy = true;
    try {
      await task();
      garageStatus.textContent = '';
    } catch (error) {
      garageStatus.textContent = error.message || 'Something went wrong.';
    }
    busy = false;
    renderGarage();
  }

  function previewCar(car) {
    viewingId = car.id;
    showCar(car, colorOf(car), upgradesOf(car.id), dealer.spec(car.id));
  }

  carList.addEventListener('click', (event) => {
    const row = event.target.closest('[data-car]');
    if (!row) return;
    const car = CARS.find((c) => c.id === row.dataset.car);
    previewCar(car);
    if (isOwned(car.id)) dealer.choose(car.id);
    if (accountOwns(car.id) && store.garage.selected !== car.id) {
      store.garage.selected = car.id;
      guarded(() => store.save());
    }
    renderGarage();
  });
  carDetail.addEventListener('change', event => {
    const field = event.target.dataset.style;
    if (!field || !isOwned(viewingId)) return;
    dealer.customize(viewingId,{[field]:event.target.value});
    previewCar(currentCar);
  });
  carDetail.addEventListener('click', (event) => {
    const car = CARS.find((c) => c.id === viewingId);
    const {more,less} = event.target.dataset;
    if ((more || less) && isOwned(car.id)) {
      const id = more || less;
      const {upgrades,left} = tuning(car.id);
      const extra = upgrades[id] - baseUpgrades(car.id)[id];
      if (more ? left && upgrades[id]<5 : extra>0) {
        dealer.customize(car.id,{[id]:extra+(more?1:-1)});
        previewCar(car);
        renderGarage();
      }
      return;
    }
    const color = event.target.closest('[data-color]');
    const buy = event.target.closest('[data-buy]');
    const upgrade = event.target.closest('[data-upgrade]');
    if (event.target.closest('[data-claim]')) {
      if (dealer.claim(car.id,career.level)) {
        progress.noteOwnedFlyer([car.id]);
        records.render();
        previewCar(car);
        garageStatus.textContent = car.name + ' added to your garage.';
        renderGarage();
      }
      return;
    }
    if (color) {
      const value = Number(color.dataset.color);
      carModel.userData.paint.color.setHex(value);
      if (isOwned(car.id)) dealer.customize(car.id,{color:value});
      if (accountOwns(car.id)) {
        store.garage.colors[car.id] = value;
        guarded(() => store.save());
      }
      renderGarage();
    } else if (buy) {
      guarded(async () => { await store.buyCar(car); dealer.choose(car.id); previewCar(car); });
    } else if (upgrade) {
      guarded(async () => { await store.buyUpgrade(car.id, upgrade.dataset.upgrade); previewCar(car); });
    }
  });

  document.getElementById('open-garage').addEventListener('click', async () => {
    startPanel.classList.add('hidden');
    garagePanel.classList.remove('hidden');
    garageStatus.textContent = 'Loading garage…';
    await store.ready;
    if (!signedIn()) await store.init();
    else await store.refresh().catch((error) => { store.loadError = 'Could not refresh your garage. Please try again.'; console.warn(error); });
    garageStatus.textContent = store.loadError;
    career.select(store.user?.uid);
    dealer.select(store.user?.uid);
    const selected = selectedCar();
    previewCar(selected);
    renderGarage();
  });
  document.getElementById('close-garage').addEventListener('click', () => {
    const car = selectedCar();
    if (accountOwns(car.id) && store.garage.selected !== car.id) {
      store.garage.selected = car.id;
      store.save().catch(() => {});
    }
    applyDriveCar(car);
    garagePanel.classList.add('hidden');
    startPanel.classList.remove('hidden');
  });
  store.ready.then(() => {
    if (!hasStarted) {
      career.select(store.user?.uid);
      if (career.stage >= 3) progress.unlock('career_clear');
      renderMissions();
    }
    dealer.select(store.user?.uid);
    if (!hasStarted) applyDriveCar(demoFlyer || selectedCar());
    if (signedIn() && store.garage.meta) progress.mergeCloud(store.garage.meta);
    pushMilestone(progress.noteOwnedFlyer(signedIn() ? store.garage.owned : []));
    unlockedThisSession = [];
    refreshDailyCard();
  });

  requestAnimationFrame(animate);
})();
