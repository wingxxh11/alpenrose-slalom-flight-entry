// screenshot-poses.js — four deterministic mid-sortie poses for the dossier
// screenshots (?shot=1..4). Each is a real state of the flight model with a
// different composition: chase cover, cockpit, banked side view, final approach.

import { newFlightState } from './flight-model.js';
import { newCourseState } from './slalom-course.js';

// pose: position, heading, pitch, bank, speed, throttle, view, gates cleared
export const POSES = {
  1: { pos:[-96,78,-205], heading:-0.40, pitch:0.0, bank:-0.30, speed:44,
       throttle:0.82, view:0, gates:2, fuel:88, time:64 },
  2: { pos:[-128,66,-392], heading:0.30, pitch:0.03, bank:0.18, speed:50,
       throttle:0.9, view:1, gates:3, fuel:81, time:96 },
  3: { pos:[168,104,-302], heading:3.0, pitch:-0.02, bank:0.62, speed:54,
       throttle:0.95, view:4, gates:6, fuel:74, time:138 },
  4: { pos:[6,42,298], heading:3.13, pitch:-0.05, bank:-0.08, speed:29,
       throttle:0.34, view:2, gates:10, fuel:63, time:214 },
};

export function loadPose(n){
  const pose = POSES[n] || POSES[1];
  const plane = newFlightState();
  plane.pos=[...pose.pos]; plane.heading=pose.heading; plane.pitch=pose.pitch;
  plane.bank=pose.bank; plane.throttle=pose.throttle; plane.fuel=pose.fuel;
  plane.time=pose.time; plane.onGround=false; plane.airborneFor=30;
  plane.flaps = n===4 ? 1 : 0;
  const cp=Math.cos(pose.pitch);
  plane.vel=[Math.sin(pose.heading)*cp*pose.speed, Math.sin(pose.pitch)*pose.speed,
             -Math.cos(pose.heading)*cp*pose.speed];
  plane.gLoad = 1/Math.max(0.35,Math.cos(pose.bank));
  const course = newCourseState();
  course.next=pose.gates; course.startedAt=pose.time-(pose.gates*17+22);
  course.splits=Array.from({length:pose.gates},(_,i)=>17*(i+1)+8);
  course.message = n===1 ? 'GATE 3 AHEAD — LAKE GATES' : n===4
    ? 'ALL GATES CLEAR — LAND ON THE RUNWAY' : '';
  course.messageAt = pose.time-0.5;
  return { plane, course, view: pose.view };
}
