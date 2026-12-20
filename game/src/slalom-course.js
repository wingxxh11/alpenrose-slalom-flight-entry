// slalom-course.js — the four-stage Alpenrose course: dawn takeoff, lake
// gates, village slalom, glacier climb, then the landing that stops the
// clock. Gates must be threaded in order; splits, medals and score live here.

import { clamp } from './gl-renderer.js';

export const STAGES = [
  { name:'STAGE 1 · DAWN DEPARTURE', brief:'Full throttle, rotate at 55 kt, thread the two climb gates.' },
  { name:'STAGE 2 · LAKE GATES', brief:'Low over the water. Bank early — the gates alternate.' },
  { name:'STAGE 3 · VILLAGE SLALOM', brief:'Thread the church spire line, mind the gusts off the wall.' },
  { name:'STAGE 4 · GLACIER CLIMB & LAND', brief:'Climb to the glacier gate, dive home, grease the landing.' },
];

// x, y, z, radius, stage — a line a bush plane can actually fly at 60–90 kt.
export const GATES = [
  { x:0,    y:64,  z:210,  r:20, stage:0 },
  { x:-58,  y:96,  z:-40,  r:18, stage:0 },
  { x:-150, y:74,  z:-300, r:18, stage:1 },
  { x:-44,  y:88,  z:-560, r:18, stage:1 },
  { x:118,  y:102, z:-760, r:18, stage:2 },
  { x:238,  y:86,  z:-470, r:17, stage:2 },
  { x:196,  y:118, z:-150, r:17, stage:2 },
  { x:60,   y:176, z:-620, r:18, stage:3 },
  { x:-70,  y:258, z:-1020,r:20, stage:3 },
  { x:0,    y:150, z:-380, r:20, stage:3 },
];

export function newCourseState(){
  return { next:0, startedAt:null, splits:[], finished:false, finishTime:null,
           misses:0, message:'', messageAt:-9, medal:null, score:0 };
}

export function courseClock(course, now){
  if(course.startedAt===null) return 0;
  return (course.finished ? course.finishTime : now) - course.startedAt;
}

export function formatClock(sec){
  const m=Math.floor(sec/60), s=sec-m*60;
  return `${m}:${s.toFixed(1).padStart(4,'0')}`;
}

// Called every frame with the plane state; returns an event string or null.
export function updateCourse(course, plane, prevPos){
  const now = plane.time;
  if(course.startedAt===null && !plane.onGround && plane.pos[2] < 430){
    course.startedAt = now; course.message='CLOCK RUNNING — GATE 1 AHEAD'; course.messageAt=now;
    return 'start';
  }
  if(course.finished) return null;
  const gate = GATES[course.next];
  if(gate){
    // Crossing the gate plane between frames, inside the ring?
    const crossed = (prevPos[2]-gate.z) * (plane.pos[2]-gate.z) <= 0
      && Math.abs(prevPos[2]-gate.z) + Math.abs(plane.pos[2]-gate.z) > 0.01;
    const distXY = Math.hypot(plane.pos[0]-gate.x, plane.pos[1]-gate.y);
    const near = Math.hypot(plane.pos[0]-gate.x, plane.pos[1]-gate.y, plane.pos[2]-gate.z) < gate.r*0.92;
    if(near || (crossed && distXY < gate.r)){
      course.splits.push(courseClock(course, now));
      course.next++;
      const done = course.next >= GATES.length;
      course.message = done ? 'ALL GATES CLEAR — LAND ON THE RUNWAY TO STOP THE CLOCK'
        : `GATE ${course.next} CLEAR · SPLIT ${formatClock(course.splits[course.splits.length-1])}`;
      course.messageAt = now;
      return done ? 'gates-done' : 'gate';
    }
    if(crossed && distXY >= gate.r && distXY < gate.r*2.6){
      course.misses++;
      course.message = `MISSED GATE ${course.next+1} — TURN BACK AND THREAD IT`;
      course.messageAt = now;
      return 'miss';
    }
    return null;
  }
  // All gates done: a runway touchdown at taxi speed stops the clock.
  if(plane.touchdown && plane.touchdown.onRunway && plane.onGround){
    const speed = Math.hypot(plane.vel[0], plane.vel[2]);
    if(speed < 16){
      course.finished = true; course.finishTime = now;
      const t = courseClock(course, now);
      course.medal = t<150 ? 'GOLD' : t<195 ? 'SILVER' : t<260 ? 'BRONZE' : 'FINISHED';
      course.score = Math.max(0, Math.round(12000 - t*34 - course.misses*450
        - plane.damage*22 + (plane.touchdown.quality==='greased'?900:0)
        + plane.fuel*6));
      course.message = `${course.medal} · ${formatClock(t)} · SCORE ${course.score}`;
      course.messageAt = now;
      return 'finish';
    }
  }
  return null;
}

export function gateBearingDeg(plane, gate){
  const dx = gate.x - plane.pos[0], dz = gate.z - plane.pos[2];
  const target = Math.atan2(dx, -dz) * 180/Math.PI;
  const compass = ((plane.heading*180/Math.PI)%360+360)%360;
  let rel = target - compass;
  while(rel>180) rel-=360; while(rel<-180) rel+=360;
  return clamp(rel,-180,180);
}
