// pilot-input.js — keyboard + mouse controls with smooth axis ramping, so
// taps nudge and holds commit. Camera, flap, pause and restart are edge events.

import { clamp } from './gl-renderer.js';

export class PilotInput {
  constructor(canvas){
    this.keys = new Set();
    this.pitch = 0; this.roll = 0; this.rudder = 0;
    this.lookYaw = 0; this.lookPitch = 0; this.dragging = false;
    this.events = [];
    window.addEventListener('keydown', (e)=>{
      if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
      if(!e.repeat){
        if(e.code==='KeyC') this.events.push('camera');
        if(e.code==='KeyF') this.events.push('flaps');
        if(e.code==='Enter') this.events.push('enter');
        if(e.code==='KeyP') this.events.push('pause');
        if(e.code==='KeyM') this.events.push('mute');
        if(e.code==='KeyR') this.events.push('restart');
      }
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e)=>this.keys.delete(e.code));
    canvas.addEventListener('pointerdown', (e)=>{ this.dragging=true; this.lx=e.clientX; this.ly=e.clientY; });
    window.addEventListener('pointerup', ()=>{ this.dragging=false; });
    window.addEventListener('pointermove', (e)=>{
      if(!this.dragging) return;
      this.lookYaw = clamp(this.lookYaw + (e.clientX-this.lx)*0.004, -1.5, 1.5);
      this.lookPitch = clamp(this.lookPitch + (e.clientY-this.ly)*0.003, -0.6, 0.6);
      this.lx=e.clientX; this.ly=e.clientY;
    });
    canvas.addEventListener('dblclick', ()=>{ this.lookYaw=0; this.lookPitch=0; });
  }
  ramp(current, target, dt, rate=5.5){
    const step = rate*dt;
    return current + clamp(target-current, -step, step);
  }
  sample(dt){
    const k=this.keys;
    const pitchT = (k.has('KeyW')||k.has('ArrowUp')?1:0) - (k.has('KeyS')||k.has('ArrowDown')?1:0);
    const rollT  = (k.has('KeyD')||k.has('ArrowRight')?1:0) - (k.has('KeyA')||k.has('ArrowLeft')?1:0);
    const rudT   = (k.has('KeyE')?1:0) - (k.has('KeyQ')?1:0);
    this.pitch = this.ramp(this.pitch, pitchT, dt);
    this.roll = this.ramp(this.roll, rollT, dt, 6.5);
    this.rudder = this.ramp(this.rudder, rudT, dt);
    const throttleDelta = (k.has('ShiftLeft')||k.has('ShiftRight')?0.85:0)
      - (k.has('ControlLeft')||k.has('ControlRight')?0.85:0);
    const flapToggle = this.events.includes('flaps');
    const out = { pitch:this.pitch, roll:this.roll, rudder:this.rudder,
      throttleDelta, flapToggle, brake:k.has('Space') };
    this.events = this.events.filter(e=>e!=='flaps');
    return out;
  }
  drainEvents(){ const e=this.events; this.events=[]; return e; }
}
