// flight-model.js — arcade-true flight physics: thrust, quadratic drag,
// lift that dies in a stall, banked turns, ground effect, wind gusts,
// fuel burn and damage. Pure functions of state + input, so the playtest
// harness can step the exact model the pilot flies.

import { clamp } from './gl-renderer.js';
import { terrainHeight, RUNWAY, LAKE } from './alpine-world.js';

export const PLANE = {
  mass: 1150, wingArea: 16.2, maxThrust: 5200, stallSpeed: 24,
  vne: 96, gearHeight: 2.3, fuelMax: 100,
};

export function newFlightState(){
  return {
    pos: [0, RUNWAY.y + PLANE.gearHeight, RUNWAY.z + 130],
    vel: [0, 0, 0], heading: 0, pitch: 0, bank: 0, // heading 0 = toward -Z, up the valley
    throttle: 0, flaps: 0, airbrake: false,
    fuel: PLANE.fuelMax, damage: 0, onGround: true, airborneFor: 0,
    gLoad: 1, stalled: false, propAngle: 0, time: 0,
    wind: [2.2, 0, 1.1], gustPhase: 0, touchdown: null, crashed: false,
  };
}

export function airspeed(s){ return Math.hypot(s.vel[0], s.vel[1], s.vel[2]); }
export function headingDeg(s){ return ((s.heading * 180/Math.PI) % 360 + 360) % 360; }
export function forwardVector(s){
  const cp = Math.cos(s.pitch);
  return [Math.sin(s.heading)*cp, Math.sin(s.pitch), -Math.cos(s.heading)*cp];
  // heading 0 = -Z (north up the valley is heading 180 in compass terms below)
}
export function compassDeg(s){
  // Compass: 0=N(-Z), 90=E(+X). Internal heading 0 faces -Z, PI faces +Z.
  return ((s.heading*180/Math.PI) % 360 + 360) % 360;
}

// input: {pitch:-1..1, roll:-1..1, rudder:-1..1, throttleDelta, flapToggle, brake}
export function stepFlight(s, input, dt){
  if(s.crashed) return s;
  dt = Math.min(dt, 0.05);
  s.time += dt;
  const speed = airspeed(s);
  const authority = clamp(speed / 42, 0.18, 1.25); // controls bite with airflow

  // --- attitude ---
  s.bank += input.roll * 1.9 * authority * dt;
  s.bank *= Math.exp(-dt * (input.roll === 0 ? 0.9 : 0.12)); // gentle self-level
  s.bank = clamp(s.bank, -1.45, 1.45);
  s.pitch += input.pitch * 0.85 * authority * dt;
  s.pitch *= Math.exp(-dt * 0.35);
  s.pitch = clamp(s.pitch, -0.85, 0.72);
  // Coordinated turn: bank yaws the nose; rudder trims it.
  const turnRate = (9.81 * Math.tan(s.bank)) / Math.max(speed, 18);
  s.heading += (turnRate + input.rudder * 0.35 * authority) * dt;

  // --- throttle, flaps, fuel ---
  s.throttle = clamp(s.throttle + (input.throttleDelta||0) * dt, 0, 1);
  if(input.flapToggle) s.flaps = s.flaps >= 1 ? 0 : Math.min(1, s.flaps + 0.5);
  s.airbrake = !!input.brake;
  if(s.fuel > 0) s.fuel = Math.max(0, s.fuel - dt * (0.16 + s.throttle*0.85));
  const thrust = s.fuel > 0 ? s.throttle * PLANE.maxThrust * (1 - speed/150) : 0;

  // --- forces along the flight path ---
  const fwd = forwardVector(s);
  const stallAt = PLANE.stallSpeed * (1 - s.flaps*0.22);
  s.stalled = !s.onGround && speed < stallAt && s.pitch > -0.05;
  const liftCoef = s.stalled ? 0.30 : clamp(0.42 + s.pitch*1.6 + s.flaps*0.35, 0.05, 1.45);
  const lift = 0.5 * 1.225 * speed*speed * PLANE.wingArea * liftCoef;
  const drag = 0.5 * 1.225 * speed*speed * PLANE.wingArea * (0.055 + s.flaps*0.06
    + (s.airbrake?0.16:0) + Math.abs(s.bank)*0.03);
  const groundEffect = (!s.onGround && s.pos[1] - terrainHeight(s.pos[0],s.pos[2]) < 14) ? 1.18 : 1;

  const acc = [0, -9.81, 0];
  // Lift acts perpendicular to the flight path (never adds energy along it).
  const upRaw = [-Math.sin(s.bank)*Math.cos(s.heading), Math.cos(s.bank), -Math.sin(s.bank)*Math.sin(s.heading)];
  const upDot = upRaw[0]*fwd[0]+upRaw[1]*fwd[1]+upRaw[2]*fwd[2];
  const upLen = Math.hypot(upRaw[0]-fwd[0]*upDot, upRaw[1]-fwd[1]*upDot, upRaw[2]-fwd[2]*upDot) || 1;
  const up = [(upRaw[0]-fwd[0]*upDot)/upLen, (upRaw[1]-fwd[1]*upDot)/upLen, (upRaw[2]-fwd[2]*upDot)/upLen];
  const liftAcc = (lift * groundEffect) / PLANE.mass;
  acc[0] += up[0]*liftAcc + fwd[0]*(thrust-drag)/PLANE.mass;
  acc[1] += up[1]*liftAcc + fwd[1]*(thrust-drag)/PLANE.mass;
  acc[2] += up[2]*liftAcc + fwd[2]*(thrust-drag)/PLANE.mass;
  if(s.stalled){ acc[1] -= 5.5; s.pitch -= dt*0.55; } // nose drops, as it should
  s.gLoad = 1 + liftAcc/9.81 * Math.cos(s.bank) - 1 + Math.abs(Math.tan(s.bank))*0.55;

  // Wind + valley gusts (stronger low, near the walls).
  s.gustPhase += dt;
  const gust = Math.sin(s.gustPhase*0.9 + s.pos[2]*0.004) * clamp(1 - (s.pos[1]-40)/260, 0.25, 1);
  s.wind = [2.2 + gust*2.6, Math.sin(s.gustPhase*1.7)*0.55, 1.1 + gust*1.2];

  // --- integrate ---
  for(let i=0;i<3;i++){ s.vel[i] += acc[i]*dt; }
  // Velocity aligns toward the nose with lag — the slip/skid feel.
  if(!s.onGround && speed > 6){
    const align = 1 - Math.exp(-dt * (1.1 + speed*0.02));
    const target = [fwd[0]*speed, fwd[1]*speed, fwd[2]*speed];
    for(let i=0;i<3;i++) s.vel[i] += (target[i]-s.vel[i]) * align * 0.55;
  }
  for(let i=0;i<3;i++) s.pos[i] += (s.vel[i] + (s.onGround?0:s.wind[i]*0.35)) * dt;
  s.propAngle += dt * (4 + s.throttle*46);

  // --- ground contact: runway, meadow, lake, mountainside ---
  const groundY = terrainHeight(s.pos[0], s.pos[2]);
  const overLake = ((s.pos[0]-LAKE.x)/LAKE.rx)**2 + ((s.pos[2]-LAKE.z)/LAKE.rz)**2 < 0.92;
  const surfaceY = overLake ? LAKE.y : groundY;
  const floorY = surfaceY + PLANE.gearHeight;
  if(s.pos[1] <= floorY){
    const sink = -s.vel[1];
    const wasAirborne = !s.onGround && s.airborneFor > 1.2;
    s.pos[1] = floorY;
    if(wasAirborne){
      const onRunway = Math.abs(s.pos[0]-RUNWAY.x) < RUNWAY.wid/2+3
        && Math.abs(s.pos[2]-RUNWAY.z) < RUNWAY.len/2;
      s.touchdown = { sink, speed, onRunway, overLake,
        quality: overLake ? 'splash' : sink<1.6&&onRunway ? 'greased'
          : sink<3.2 ? 'firm' : sink<5.5 ? 'hard' : 'crash' };
      if(s.touchdown.quality==='hard') s.damage = Math.min(100, s.damage+34);
      if(s.touchdown.quality==='crash'||overLake&&speed>34){ s.crashed=true; s.damage=100; }
    }
    if(s.vel[1] < 0) s.vel[1] = 0;
    s.onGround = true; s.airborneFor = 0;
    // Rolling friction + steering on the ground.
    const roll = Math.exp(-dt * (s.airbrake?1.3:0.055));
    s.vel[0] *= roll; s.vel[2] *= roll;
    if(speed > 3) s.heading += input.rudder * dt * clamp(speed/26,0,1) * 0.9;
    s.bank *= Math.exp(-dt*4); s.pitch *= Math.exp(-dt*3);
    // Takeoff: rotate when lift beats weight.
    if(speed > stallAt*1.12 && s.pitch > 0.06){ s.onGround=false; s.vel[1]=Math.max(s.vel[1],2.2); }
  } else {
    if(s.onGround && speed > stallAt*1.05 && s.pitch > 0.05) s.onGround = false;
    if(!s.onGround) s.airborneFor += dt;
  }
  // Overspeed + over-G damage.
  if(speed > PLANE.vne) s.damage = Math.min(100, s.damage + dt*7);
  if(Math.abs(s.gLoad) > 4.6) s.damage = Math.min(100, s.damage + dt*9);
  if(s.damage >= 100) s.crashed = true;
  // Keep the sortie in the valley bowl.
  s.pos[0] = clamp(s.pos[0], -1020, 1020);
  s.pos[2] = clamp(s.pos[2], -1980, 1180);
  s.pos[1] = Math.min(s.pos[1], 760);
  return s;
}
