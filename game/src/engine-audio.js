// engine-audio.js — all sound is synthesised: a puttering flat-four engine,
// slipstream wind, gate chimes, stall warble and touchdown thump. No assets.

export class EngineAudio {
  constructor(){ this.ctx=null; this.muted=false; }
  ensure(){
    if(this.ctx || this.muted) return;
    try{
      const ctx = new (window.AudioContext||window.webkitAudioContext)();
      this.ctx = ctx;
      this.master = ctx.createGain(); this.master.gain.value=0.5; this.master.connect(ctx.destination);
      // Engine: sawtooth + sub oscillator through a lowpass, AM putter.
      this.engineOsc = ctx.createOscillator(); this.engineOsc.type='sawtooth';
      this.subOsc = ctx.createOscillator(); this.subOsc.type='square';
      this.engineFilter = ctx.createBiquadFilter(); this.engineFilter.type='lowpass';
      this.engineGain = ctx.createGain(); this.engineGain.gain.value=0;
      this.engineOsc.connect(this.engineFilter); this.subOsc.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain); this.engineGain.connect(this.master);
      this.engineOsc.start(); this.subOsc.start();
      // Wind: looped filtered noise.
      const len=ctx.sampleRate*2, buf=ctx.createBuffer(1,len,ctx.sampleRate);
      const d=buf.getChannelData(0); let last=0;
      for(let i=0;i<len;i++){ const w=Math.random()*2-1; last=(last+0.04*w)/1.04; d[i]=last*3.2; }
      this.windSrc=ctx.createBufferSource(); this.windSrc.buffer=buf; this.windSrc.loop=true;
      this.windFilter=ctx.createBiquadFilter(); this.windFilter.type='bandpass'; this.windFilter.frequency.value=650;
      this.windGain=ctx.createGain(); this.windGain.gain.value=0;
      this.windSrc.connect(this.windFilter); this.windFilter.connect(this.windGain);
      this.windGain.connect(this.master); this.windSrc.start();
    }catch(e){ this.ctx=null; }
  }
  update(plane, speed){
    if(!this.ctx) return;
    const t=this.ctx.currentTime, rpm=28+plane.throttle*72;
    this.engineOsc.frequency.setTargetAtTime(rpm*2, t, 0.08);
    this.subOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(320+plane.throttle*900, t, 0.1);
    this.engineGain.gain.setTargetAtTime(plane.crashed?0:0.05+plane.throttle*0.11, t, 0.1);
    this.windGain.gain.setTargetAtTime(Math.min(0.16, speed*speed*0.000022), t, 0.15);
    this.windFilter.frequency.setTargetAtTime(420+speed*9, t, 0.2);
  }
  blip(freq, dur=0.16, type='sine', gain=0.16, when=0){
    if(!this.ctx) return;
    const ctx=this.ctx, o=ctx.createOscillator(), g=ctx.createGain();
    o.type=type; o.frequency.value=freq;
    const t=ctx.currentTime+when;
    g.gain.setValueAtTime(gain,t); g.gain.exponentialRampToValueAtTime(0.001,t+dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t+dur+0.02);
  }
  gate(){ this.blip(880,0.14); this.blip(1318,0.22,'sine',0.14,0.09); }
  miss(){ this.blip(196,0.3,'triangle',0.16); }
  finish(){ [659,880,1108,1318].forEach((f,i)=>this.blip(f,0.3,'sine',0.15,i*0.13)); }
  thump(hard){ this.blip(hard?58:82,0.28,'sine',hard?0.4:0.22); }
  toggleMute(){
    this.muted=!this.muted;
    if(this.master) this.master.gain.value=this.muted?0:0.5;
    return this.muted;
  }
}
