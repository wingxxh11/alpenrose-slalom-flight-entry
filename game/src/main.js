// main.js — Alpenrose Slalom boot and frame loop: builds the valley, steps
// the flight model at a fixed rate, draws sky/terrain/water/gates/plane in
// WebGL, then the instrument HUD on a 2D canvas above it.

import { Renderer, matIdentity, matMul, matPerspective, matRotX, matRotY, matRotZ,
         matTranslate, matScale, clamp } from './gl-renderer.js';
import { buildTerrain, buildWater, buildAirfield, buildVillageAndForest,
         buildClouds, buildGateRing, terrainHeight } from './alpine-world.js';
import { buildBushPlane, buildPropeller, buildPropDisc, buildShadowBlob } from './bush-plane.js';
import { newFlightState, stepFlight, airspeed } from './flight-model.js';
import { GATES, newCourseState, updateCourse } from './slalom-course.js';
import { drawHud, drawCockpit, drawTitle, drawFinish } from './hud-instruments.js';
import { PilotInput } from './pilot-input.js';
import { EngineAudio } from './engine-audio.js';
import { FlightCamera, VIEWS } from './flight-camera.js';
import { loadPose } from './screenshot-poses.js';

const glCanvas = document.getElementById('gl');
const hudCanvas = document.getElementById('hud');
const statusEl = document.getElementById('status');
const renderer = new Renderer(glCanvas);
const gl = renderer.gl;
const hud = hudCanvas.getContext('2d');

const meshes = {
  terrain: buildTerrain(gl), water: buildWater(gl), airfield: buildAirfield(gl),
  village: buildVillageAndForest(gl), clouds: buildClouds(gl),
  plane: buildBushPlane(gl), prop: buildPropeller(gl), disc: buildPropDisc(gl),
  shadow: buildShadowBlob(gl),
  gates: GATES.map(g => buildGateRing(gl, g.r)),
};
const SUN = [0.62, 0.40, -0.68]; // low dawn sun over the glacier headwall

let plane = newFlightState();
let course = newCourseState();
let mode = 'title'; // title | flying | paused | finished
const camera = new FlightCamera();
const input = new PilotInput(hudCanvas);
const audio = new EngineAudio();

const shotParam = new URLSearchParams(location.search).get('shot');
if(shotParam){
  const pose = loadPose(Number(shotParam));
  plane = pose.plane; course = pose.course; camera.view = pose.view;
  camera.snapTo(plane); mode = 'shot';
}

function reset(){
  plane = newFlightState(); course = newCourseState();
  camera.view = 0; camera.snapTo(plane); mode = 'flying';
  statusEl.textContent = 'Alpenrose Slalom: full throttle with Shift, rotate at 55 knots.';
}

function planeModel(){
  return matMul(matTranslate(plane.pos[0],plane.pos[1],plane.pos[2]),
    matMul(matRotY(Math.PI - plane.heading),
      matMul(matRotZ(-plane.bank), matRotX(-plane.pitch))));
}

function drawWorld(view, eye){
  const aspect = renderer.resize();
  const proj = matPerspective(1.08, aspect, 0.4, 5200);
  renderer.drawSky(view, proj, SUN);
  const opts = { sunDir:SUN, camPos:eye };
  renderer.draw(meshes.terrain, matIdentity(), view, proj, opts);
  renderer.draw(meshes.water, matIdentity(), view, proj,
    { ...opts, alpha:0.94, emissive:0.06 });
  renderer.draw(meshes.airfield, matIdentity(), view, proj, opts);
  renderer.draw(meshes.village, matIdentity(), view, proj, opts);
  // Gates: active gate pulses emissive, cleared dim, upcoming soft.
  GATES.forEach((g,i)=>{
    const active = i===course.next, cleared = i<course.next;
    const pulse = active ? 0.55+Math.sin(plane.time*5)*0.25 : 0;
    // Face the ring across the course line from the previous gate.
    const prev = i===0 ? {x:0,z:650} : GATES[i-1];
    const yaw = Math.atan2(g.x-prev.x, g.z-prev.z);
    const model = matMul(matTranslate(g.x,g.y,g.z), matRotY(yaw));
    renderer.draw(meshes.gates[i], model, view, proj,
      { ...opts, emissive: cleared?0.02:0.18+pulse, alpha: cleared?0.07:1 });
  });
  // Contact shadow on the surface below.
  const gy = terrainHeight(plane.pos[0], plane.pos[2]);
  const hAbove = clamp(plane.pos[1]-gy, 0, 220);
  renderer.draw(meshes.shadow,
    matMul(matTranslate(plane.pos[0], gy+0.6, plane.pos[2]),
           matScale(1+hAbove*0.004, 1, 1+hAbove*0.004)),
    view, proj, { ...opts, alpha: clamp(0.42-hAbove*0.0016,0.05,0.42) });
  // The aircraft (hidden in cockpit view — the dashboard replaces it).
  if(VIEWS[camera.view] !== 'COCKPIT'){
    const model = planeModel();
    renderer.draw(meshes.plane, model, view, proj, { ...opts, emissive:0.05 });
    const propModel = matMul(model, matMul(matTranslate(0,-0.02,3.95), matRotZ(plane.propAngle)));
    if(plane.throttle > 0.25)
      renderer.draw(meshes.disc, matMul(model, matTranslate(0,-0.02,3.98)), view, proj,
        { ...opts, alpha:0.16+plane.throttle*0.10 });
    else renderer.draw(meshes.prop, propModel, view, proj, opts);
  }
  renderer.draw(meshes.clouds,
    matTranslate(Math.sin(plane.time*0.008)*26, 0, Math.cos(plane.time*0.006)*18),
    view, proj, { ...opts, alpha:0.88, emissive:0.16, fogFar:3400 });
}

let last = performance.now(), accumulator = 0;
function frame(now){
  requestAnimationFrame(frame);
  const dt = clamp((now-last)/1000, 0, 0.1); last = now;

  for(const ev of input.drainEvents()){
    if(ev==='enter'){ audio.ensure(); if(mode==='title') reset(); mode='flying'; }
    if(ev==='restart'){ audio.ensure(); reset(); }
    if(ev==='camera') camera.cycle();
    if(ev==='pause' && (mode==='flying'||mode==='paused')) mode = mode==='flying'?'paused':'flying';
    if(ev==='mute') audio.toggleMute();
  }

  if(mode==='flying'){
    accumulator += dt;
    const step = 1/120;
    while(accumulator >= step){
      const prevPos = [...plane.pos];
      const wasGround = plane.onGround;
      stepFlight(plane, input.sample(step), step);
      const event = updateCourse(course, plane, prevPos);
      if(event==='gate'||event==='gates-done') audio.gate();
      if(event==='miss') audio.miss();
      if(event==='finish'){ audio.finish(); mode='finished'; }
      if(!wasGround && plane.onGround && plane.touchdown)
        audio.thump(plane.touchdown.quality==='hard'||plane.touchdown.quality==='crash');
      accumulator -= step;
    }
    audio.update(plane, airspeed(plane));
  } else if(mode==='title'){
    // Attract mode: slow orbit over the airfield behind the title card.
    plane.time += dt;
    const a = plane.time*0.07;
    plane.pos = [Math.sin(a)*180, 96+Math.sin(plane.time*0.3)*10, 330+Math.cos(a)*180];
    plane.heading = a + Math.PI/2; plane.bank = -0.32; plane.throttle = 0.7;
    plane.propAngle += dt*30;
  } else if(mode==='shot'){
    plane.propAngle += 0.6; // frozen pose, blurred prop
  }

  const { view, eye } = camera.update(plane, mode==='shot'?1:dt,
    input.lookYaw, input.lookPitch, airspeed(plane));
  drawWorld(view, eye);

  // HUD canvas at CSS pixels.
  const W = hudCanvas.clientWidth, H = hudCanvas.clientHeight;
  const dpr = Math.min(window.devicePixelRatio||1, 2);
  if(hudCanvas.width !== Math.floor(W*dpr)){ hudCanvas.width=W*dpr; hudCanvas.height=H*dpr; }
  hud.setTransform(dpr,0,0,dpr,0,0);
  hud.clearRect(0,0,W,H);
  if(VIEWS[camera.view]==='COCKPIT' && mode!=='title') drawCockpit(hud,W,H,plane,course);
  drawHud(hud,W,H,plane,course,VIEWS[camera.view]+' VIEW',
    { brief: mode==='flying' && course.next<2 && !course.finished, cockpit: VIEWS[camera.view]==='COCKPIT' });
  if(mode==='title') drawTitle(hud,W,H);
  if(mode==='finished') drawFinish(hud,W,H,plane,course);
  if(mode==='paused'){
    hud.fillStyle='rgba(6,14,24,0.45)'; hud.fillRect(0,0,W,H);
    hud.font='800 34px system-ui'; hud.textAlign='center'; hud.fillStyle='#fff';
    hud.fillText('PAUSED — P TO RESUME', W/2, H/2);
  }
}
requestAnimationFrame(frame);

// Playtest / screenshot harness surface: step the real model, read the state.
window.__alpenrose = {
  snapshot: () => ({ plane:{ pos:[...plane.pos], heading:plane.heading, pitch:plane.pitch,
      bank:plane.bank, speed:airspeed(plane), fuel:plane.fuel, damage:plane.damage,
      onGround:plane.onGround, stalled:plane.stalled, crashed:plane.crashed,
      touchdown:plane.touchdown },
    course:{ next:course.next, splits:[...course.splits], finished:course.finished,
      medal:course.medal, score:course.score, misses:course.misses }, mode }),
  start: () => { reset(); return window.__alpenrose.snapshot(); },
  step: (inp, seconds) => {
    if(mode==='title') reset(); mode='flying';
    const n = Math.round(seconds*120);
    for(let i=0;i<n;i++){
      const prev=[...plane.pos];
      stepFlight(plane, { pitch:0, roll:0, rudder:0, throttleDelta:0, ...inp }, 1/120);
      updateCourse(course, plane, prev);
    }
    return window.__alpenrose.snapshot();
  },
  loadShot: (n) => { const p=loadPose(Number(n)); plane=p.plane; course=p.course;
    camera.view=p.view; camera.snapTo(plane); mode='shot'; return window.__alpenrose.snapshot(); },
};
