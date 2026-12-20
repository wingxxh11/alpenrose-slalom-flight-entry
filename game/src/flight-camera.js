// flight-camera.js — five pilot views: chase, cockpit, top, left and right.
// Chase lags and rises with speed; side/top views are for admiring the valley
// (and for the screenshot compositions), cockpit sits at the pilot's eyes.

import { matLookAt, clamp, lerp } from './gl-renderer.js';

export const VIEWS = ['CHASE','COCKPIT','TOP','LEFT','RIGHT'];

export class FlightCamera {
  constructor(){ this.view=0; this.eye=[0,40,720]; this.look=[0,20,600]; this.shake=0; }
  cycle(){ this.view=(this.view+1)%VIEWS.length; return VIEWS[this.view]; }
  name(){ return VIEWS[this.view]; }
  // Returns {view matrix, eye}. lookYaw/lookPitch come from mouse drag.
  update(plane, dt, lookYaw=0, lookPitch=0, speed=0){
    const h=plane.heading + lookYaw;
    const fwd=[Math.sin(h),0,-Math.cos(h)];
    const right=[Math.cos(h),0,Math.sin(h)];
    const p=plane.pos;
    let eye, look, snap=1-Math.exp(-dt*4.2);
    switch(VIEWS[this.view]){
      case 'COCKPIT': {
        eye=[p[0]+fwd[0]*0.7, p[1]+1.55, p[2]+fwd[2]*0.7];
        const pitch=plane.pitch-lookPitch;
        look=[eye[0]+Math.sin(h)*Math.cos(pitch)*60,
              eye[1]+Math.sin(pitch)*60 - plane.bank*7,
              eye[2]-Math.cos(h)*Math.cos(pitch)*60];
        snap=1; break;
      }
      case 'TOP':
        eye=[p[0]-fwd[0]*19, p[1]+56, p[2]-fwd[2]*19];
        look=[p[0]+fwd[0]*11, p[1], p[2]+fwd[2]*11]; break;
      case 'LEFT':
        eye=[p[0]-right[0]*25-fwd[0]*6, p[1]+4, p[2]-right[2]*25-fwd[2]*6];
        look=[p[0]+fwd[0]*6, p[1]+0.5, p[2]+fwd[2]*6]; break;
      case 'RIGHT':
        eye=[p[0]+right[0]*25-fwd[0]*6, p[1]+4, p[2]+right[2]*25-fwd[2]*6];
        look=[p[0]+fwd[0]*6, p[1]+0.5, p[2]+fwd[2]*6]; break;
      default: { // CHASE — behind and above, further back as speed builds
        const back=17.5+clamp(speed-30,0,60)*0.13, up=5.2+clamp(speed-30,0,60)*0.03;
        eye=[p[0]-fwd[0]*back, p[1]+up, p[2]-fwd[2]*back];
        look=[p[0]+fwd[0]*27, p[1]+1.6, p[2]+fwd[2]*27];
      }
    }
    for(let i=0;i<3;i++){
      this.eye[i]=lerp(this.eye[i],eye[i],snap);
      this.look[i]=lerp(this.look[i],look[i],snap);
    }
    if(VIEWS[this.view]==='COCKPIT'){ this.eye=eye; this.look=look; }
    // Stall buffet + touchdown shake, kept subtle.
    this.shake = plane.stalled ? 0.16 : Math.max(0,this.shake-dt*1.4);
    const sh=this.shake;
    const eyeS=[this.eye[0]+Math.sin(plane.time*47)*sh,
                this.eye[1]+Math.cos(plane.time*53)*sh, this.eye[2]];
    const up = VIEWS[this.view]==='COCKPIT'
      ? [Math.sin(plane.bank)*0.85, Math.cos(plane.bank), 0] : [0,1,0];
    return { view: matLookAt(eyeS,this.look,up), eye: eyeS };
  }
  snapTo(plane){ this.eye=[plane.pos[0],plane.pos[1]+8,plane.pos[2]+26]; this.look=[...plane.pos]; }
}
