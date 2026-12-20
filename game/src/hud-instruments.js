// hud-instruments.js — the lit instrument layer: compass tape, speed and
// altitude tapes, artificial horizon, throttle/fuel/G gauges, gate director,
// split clock, minimap, warnings, and the cockpit dashboard for cockpit view.
// Every number is read from the live flight model, never faked for the shot.

import { clamp } from './gl-renderer.js';
import { airspeed, compassDeg } from './flight-model.js';
import { GATES, STAGES, courseClock, formatClock, gateBearingDeg } from './slalom-course.js';

const INK='rgba(10,18,28,0.62)', LINE='rgba(140,220,255,0.85)', TXT='#eaf6ff',
      AMBER='#ffb02e', GREEN='#3dff7a', RED='#ff4d4d', CYAN='#54e0ff';

function panel(ctx,x,y,w,h,r=10){
  ctx.beginPath(); ctx.roundRect(x,y,w,h,r);
  ctx.fillStyle=INK; ctx.fill(); ctx.strokeStyle='rgba(140,220,255,0.35)'; ctx.lineWidth=1; ctx.stroke();
}
function text(ctx,str,x,y,size=15,color=TXT,align='left',weight=700){
  ctx.font=`${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign=align; ctx.textBaseline='middle';
  ctx.shadowColor='rgba(0,0,0,0.75)'; ctx.shadowBlur=4;
  ctx.fillStyle=color; ctx.fillText(str,x,y); ctx.shadowBlur=0;
}

export function drawHud(ctx, W, H, plane, course, viewName, opts={}){
  const kt = airspeed(plane)*1.944, altFt = Math.max(0,(plane.pos[1]-6))*3.281;
  const hdg = compassDeg(plane), vsFpm = plane.vel[1]*196.85;
  const gate = GATES[course.next];

  // --- top centre: compass tape ---
  const cw=380, cx=W/2-cw/2;
  panel(ctx,cx,14,cw,44);
  ctx.save(); ctx.beginPath(); ctx.rect(cx+4,16,cw-8,40); ctx.clip();
  for(let d=-60;d<=60;d+=5){
    const deg=((Math.round((hdg+d)/5)*5)%360+360)%360;
    const x=W/2 + (deg-hdg>180?deg-hdg-360:deg-hdg<-180?deg-hdg+360:deg-hdg)*2.6;
    if(x<cx+8||x>cx+cw-8) continue;
    const major=deg%30===0;
    ctx.strokeStyle=major?TXT:LINE; ctx.lineWidth=major?2:1;
    ctx.beginPath(); ctx.moveTo(x,24); ctx.lineTo(x,major?36:31); ctx.stroke();
    if(major) text(ctx, deg===0?'N':deg===90?'E':deg===180?'S':deg===270?'W':String(deg/10).padStart(2,'0'),
      x,47,13,deg===0?AMBER:TXT,'center');
  }
  ctx.restore();
  ctx.fillStyle=AMBER; ctx.beginPath();
  ctx.moveTo(W/2-7,14); ctx.lineTo(W/2+7,14); ctx.lineTo(W/2,24); ctx.closePath(); ctx.fill();
  text(ctx,String(Math.round(hdg)).padStart(3,'0')+'°',W/2,70,15,AMBER,'center');

  // --- top left: stage + clock + splits ---
  panel(ctx,16,14,330,96);
  const stage = gate?STAGES[gate.stage]:STAGES[3];
  text(ctx,'ALPENROSE SLALOM',30,32,17,'#ffffff');
  text(ctx,stage.name,30,54,13,AMBER);
  text(ctx,`TIME ${formatClock(courseClock(course,plane.time))}`,30,76,16,CYAN);
  text(ctx,gate?`GATE ${course.next+1}/${GATES.length}`:'LAND TO FINISH',196,76,16,GREEN);
  text(ctx,`SPLIT ${course.splits.length?formatClock(course.splits[course.splits.length-1]):'—'}`,30,96,12,'#bcd9ea');

  // --- top right: minimap of the valley ---
  const mw=150,mh=196,mx=W-mw-16,my=14;
  panel(ctx,mx,my,mw,mh);
  text(ctx,'VALLEY',mx+mw/2,my+14,11,AMBER,'center');
  const mapX=(x)=>mx+mw/2+x*0.075, mapY=(z)=>my+mh-14-(650-z)*0.078;
  ctx.fillStyle='rgba(57,194,201,0.55)';
  ctx.beginPath(); ctx.ellipse(mapX(-150),mapY(-260),17,27,0,0,Math.PI*2); ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,0.5)'; ctx.lineWidth=3;
  ctx.beginPath(); ctx.moveTo(mapX(0),mapY(690)); ctx.lineTo(mapX(0),mapY(350)); ctx.stroke();
  GATES.forEach((g,i)=>{
    ctx.beginPath(); ctx.arc(mapX(g.x),mapY(g.z),i===course.next?6:3.6,0,Math.PI*2);
    ctx.fillStyle=i<course.next?GREEN:i===course.next?AMBER:'rgba(255,255,255,0.45)'; ctx.fill();
  });
  ctx.save(); ctx.translate(mapX(plane.pos[0]),mapY(plane.pos[2]));
  ctx.rotate(plane.heading); ctx.fillStyle='#ffffff';
  ctx.beginPath(); ctx.moveTo(0,-8); ctx.lineTo(5,6); ctx.lineTo(0,3); ctx.lineTo(-5,6); ctx.closePath(); ctx.fill();
  ctx.restore();

  // --- left speed tape / right altitude tape ---
  tape(ctx,26,H/2-150,86,300,kt,'KT',10,AMBER);
  tape(ctx,W-112,H/2-150,86,300,altFt,'FT',100,CYAN);
  text(ctx,`VS ${vsFpm>=0?'+':''}${Math.round(vsFpm)}`,W-69,H/2+168,13,vsFpm<-700?RED:TXT,'center');

  // --- centre: flight-path marker + gate director ---
  const fx=W/2, fy=H/2-26;
  ctx.strokeStyle=GREEN; ctx.lineWidth=2;
  ctx.beginPath(); ctx.arc(fx,fy,11,0,Math.PI*2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(fx-30,fy); ctx.lineTo(fx-12,fy); ctx.moveTo(fx+12,fy); ctx.lineTo(fx+30,fy);
  ctx.moveTo(fx,fy-24); ctx.lineTo(fx,fy-12); ctx.stroke();
  if(gate){
    const rel=gateBearingDeg(plane,gate);
    const dist=Math.hypot(gate.x-plane.pos[0],gate.y-plane.pos[1],gate.z-plane.pos[2]);
    const gx=clamp(fx+rel*4.2,90,W-90), gy=clamp(fy-(gate.y-plane.pos[1])*0.55,110,H-190);
    ctx.strokeStyle=AMBER; ctx.lineWidth=2.5;
    ctx.beginPath(); ctx.arc(gx,gy,17,0,Math.PI*2); ctx.stroke();
    text(ctx,String(course.next+1),gx,gy,15,AMBER,'center');
    text(ctx,`${Math.round(dist)} m`,gx,gy+30,12,AMBER,'center');
  }

  // --- bottom instrument cluster (cockpit dashboard replaces it) ---
  if(opts.cockpit){ drawWarnings(ctx,W,H,plane,course); return; }
  const by=H-118;
  panel(ctx,W/2-330,by,660,102,14);
  drawHorizon(ctx,W/2-262,by+51,42,plane);
  gauge(ctx,W/2-168,by+51,40,plane.throttle,'THR',`${Math.round(plane.throttle*100)}%`,AMBER);
  gauge(ctx,W/2-72,by+51,40,plane.fuel/100,'FUEL',`${Math.round(plane.fuel)}`,plane.fuel<22?RED:CYAN);
  gauge(ctx,W/2+24,by+51,40,clamp(Math.abs(plane.gLoad)/5,0,1),'G',plane.gLoad.toFixed(1),
        Math.abs(plane.gLoad)>3.8?RED:GREEN);
  gauge(ctx,W/2+120,by+51,40,1-plane.damage/100,'HULL',`${Math.round(100-plane.damage)}%`,
        plane.damage>55?RED:GREEN);
  // Flaps / brake / view annunciators.
  text(ctx,`FLAP ${plane.flaps===0?'UP':plane.flaps<1?'½':'FULL'}`,W/2+218,by+30,14,plane.flaps?AMBER:'#8fb6c9','center');
  text(ctx,plane.airbrake?'AIRBRAKE':'',W/2+218,by+54,14,RED,'center');
  text(ctx,viewName,W/2+218,by+80,13,CYAN,'center');

  drawWarnings(ctx,W,H,plane,course);
  if(opts.brief){
    const stage2 = gate?STAGES[gate.stage]:STAGES[3];
    panel(ctx,W/2-360,H-196,720,52,12);
    text(ctx,stage2.brief,W/2,H-178,16,'#ffffff','center');
    text(ctx,'W/S pitch · A/D bank · Q/E rudder · SHIFT/CTRL throttle · F flaps · SPACE brake · C camera · drag mouse to look',
      W/2,H-156,12.5,'#bcd9ea','center',600);
  }
}

function drawWarnings(ctx,W,H,plane,course){

  const warn = plane.crashed ? 'AIRCRAFT DOWN — PRESS ENTER TO FLY AGAIN'
    : plane.stalled ? '⚠ STALL — NOSE DOWN, ADD POWER'
    : plane.fuel<=0 ? '⚠ FUEL EMPTY — GLIDE TO THE RUNWAY'
    : airspeed(plane)>88 ? '⚠ OVERSPEED' : '';
  if(warn && (plane.crashed || Math.floor(plane.time*2.4)%2===0))
    text(ctx,warn,W/2,H-148,21,RED,'center',800);
  if(course.message && plane.time-course.messageAt<4.2){
    panel(ctx,W/2-330,92,660,40,10);
    text(ctx,course.message,W/2,112,17,GREEN,'center',800);
  }
}

function tape(ctx,x,y,w,h,value,label,step,color){
  panel(ctx,x,y,w,h);
  ctx.save(); ctx.beginPath(); ctx.rect(x+3,y+3,w-6,h-6); ctx.clip();
  const base=Math.round(value/step)*step;
  for(let d=-6;d<=6;d++){
    const v=base+d*step, yy=y+h/2-(v-value)*(step>=100?0.16:2.4);
    if(yy<y+30||yy>y+h-12||v<0) continue;
    ctx.strokeStyle=LINE; ctx.lineWidth=1;
    ctx.beginPath(); ctx.moveTo(x+w-24,yy); ctx.lineTo(x+w-10,yy); ctx.stroke();
    text(ctx,String(v),x+34,yy,13,'#cfe9f7','center',600);
  }
  ctx.restore();
  ctx.fillStyle='rgba(255,176,46,0.92)';
  ctx.beginPath(); ctx.roundRect(x+8,y+h/2-17,w-16,34,7); ctx.fill();
  text(ctx,String(Math.round(value)),x+w/2,y+h/2,19,'#14100a','center',800);
  text(ctx,label,x+w/2,y+16,12,color,'center',800);
}

function gauge(ctx,cx,cy,r,frac,label,value,color){
  ctx.beginPath(); ctx.arc(cx,cy,r,0,Math.PI*2);
  ctx.fillStyle='rgba(8,16,26,0.9)'; ctx.fill();
  ctx.strokeStyle='rgba(160,210,240,0.5)'; ctx.lineWidth=2; ctx.stroke();
  for(let i=0;i<=10;i++){
    const a=Math.PI*0.75+i/10*Math.PI*1.5;
    ctx.strokeStyle=i%5===0?TXT:LINE; ctx.lineWidth=i%5===0?2:1;
    ctx.beginPath();
    ctx.moveTo(cx+Math.cos(a)*(r-7),cy+Math.sin(a)*(r-7));
    ctx.lineTo(cx+Math.cos(a)*(r-2),cy+Math.sin(a)*(r-2)); ctx.stroke();
  }
  const a=Math.PI*0.75+clamp(frac,0,1)*Math.PI*1.5;
  ctx.strokeStyle=color; ctx.lineWidth=3.5; ctx.beginPath();
  ctx.moveTo(cx,cy); ctx.lineTo(cx+Math.cos(a)*(r-11),cy+Math.sin(a)*(r-11)); ctx.stroke();
  ctx.fillStyle='#dfe9f2'; ctx.beginPath(); ctx.arc(cx,cy,4.5,0,Math.PI*2); ctx.fill();
  text(ctx,value,cx,cy+r-13,14,color,'center',800);
  text(ctx,label,cx,cy-r+12,10.5,'#9fc6da','center',800);
}

function drawHorizon(ctx,cx,cy,r,plane){
  ctx.save();
  ctx.beginPath(); ctx.arc(cx,cy,r,0,Math.PI*2); ctx.clip();
  ctx.translate(cx,cy); ctx.rotate(-plane.bank);
  const pitchPx=clamp(plane.pitch,-0.7,0.7)*r*1.15;
  ctx.fillStyle='#3f7fc4'; ctx.fillRect(-r*1.6,-r*1.6+pitchPx,r*3.2,r*1.6);
  ctx.fillStyle='#7a5a38'; ctx.fillRect(-r*1.6,pitchPx,r*3.2,r*1.6);
  ctx.strokeStyle='#ffffff'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.moveTo(-r*1.6,pitchPx); ctx.lineTo(r*1.6,pitchPx); ctx.stroke();
  for(const d of [-20,-10,10,20]){
    const yy=pitchPx-d*r/28;
    ctx.beginPath(); ctx.moveTo(-r*0.34,yy); ctx.lineTo(r*0.34,yy); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle='rgba(160,210,240,0.6)'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.arc(cx,cy,r,0,Math.PI*2); ctx.stroke();
  ctx.strokeStyle=AMBER; ctx.lineWidth=3.5;
  ctx.beginPath(); ctx.moveTo(cx-26,cy); ctx.lineTo(cx-8,cy); ctx.lineTo(cx,cy+6);
  ctx.lineTo(cx+8,cy); ctx.lineTo(cx+26,cy); ctx.stroke();
  text(ctx,'ATT',cx,cy-r+12,10.5,'#9fc6da','center',800);
}

// Cockpit view: glareshield, pillars and a lit six-pack over the 3D world.
export function drawCockpit(ctx,W,H,plane,course){
  const grad=ctx.createLinearGradient(0,H*0.58,0,H);
  grad.addColorStop(0,'#2b2f36'); grad.addColorStop(1,'#101216');
  ctx.fillStyle=grad;
  ctx.beginPath();
  ctx.moveTo(0,H); ctx.lineTo(0,H*0.78); ctx.quadraticCurveTo(W*0.5,H*0.60,W,H*0.78);
  ctx.lineTo(W,H); ctx.closePath(); ctx.fill();
  ctx.fillStyle='rgba(255,176,46,0.20)';
  ctx.beginPath(); ctx.moveTo(0,H*0.78); ctx.quadraticCurveTo(W*0.5,H*0.60,W,H*0.78);
  ctx.lineTo(W,H*0.80); ctx.quadraticCurveTo(W*0.5,H*0.625,0,H*0.80); ctx.closePath(); ctx.fill();
  // Windscreen pillars + centre post.
  ctx.fillStyle='#171a1f';
  for(const s of [-1,1]){
    ctx.beginPath();
    ctx.moveTo(W/2+s*W*0.465,H*0.82); ctx.lineTo(W/2+s*W*0.355,0);
    ctx.lineTo(W/2+s*W*0.325,0); ctx.lineTo(W/2+s*W*0.425,H*0.82); ctx.closePath(); ctx.fill();
  }
  ctx.fillRect(W/2-3,0,6,H*0.22);
  // Six-pack gauges on the panel.
  const kt=airspeed(plane)*1.944, altFt=Math.max(0,(plane.pos[1]-6))*3.281;
  const cy=H*0.845, r=Math.min(56,H*0.072), step=r*2+26;
  drawHorizon(ctx,W/2-step,cy,r,plane);
  gauge(ctx,W/2,cy,r,clamp(kt/190,0,1),'AIRSPEED',`${Math.round(kt)} kt`,AMBER);
  gauge(ctx,W/2+step,cy,r,clamp(altFt/4000,0,1),'ALTIMETER',`${Math.round(altFt)} ft`,CYAN);
  gauge(ctx,W/2-step*1.95,cy,r*0.82,plane.throttle,'THROTTLE',`${Math.round(plane.throttle*100)}%`,AMBER);
  gauge(ctx,W/2+step*1.95,cy,r*0.82,plane.fuel/100,'FUEL',`${Math.round(plane.fuel)}`,CYAN);
  // Yoke.
  ctx.strokeStyle='#0c0e11'; ctx.lineWidth=15; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(W/2-88,H*0.985); ctx.quadraticCurveTo(W/2,H*0.90,W/2+88,H*0.985); ctx.stroke();
  ctx.fillStyle='#23272e'; ctx.beginPath(); ctx.roundRect(W/2-34,H*0.925,68,30,9); ctx.fill();
  text(ctx,'ALPENROSE',W/2,H*0.942,10,AMBER,'center',800);
}

export function drawTitle(ctx,W,H){
  ctx.fillStyle='rgba(6,14,24,0.42)'; ctx.fillRect(0,0,W,H);
  text(ctx,'ALPENROSE SLALOM',W/2,H*0.30,58,'#ffffff','center',900);
  text(ctx,'An alpine gate race in a bush plane — four stages, one clock, one landing.',W/2,H*0.30+52,19,'#ffe2b0','center',600);
  panel(ctx,W/2-340,H*0.30+92,680,168,16);
  const lines=[
    'Take off from the valley strip, thread 10 glowing gates over the lake,',
    'through the village slalom and up to the glacier — then land to stop the clock.',
    '',
    'W/S pitch · A/D bank · Q/E rudder · SHIFT/CTRL throttle',
    'F flaps · SPACE airbrake · C camera (chase/cockpit/top/left/right) · M sound',
  ];
  lines.forEach((l,i)=>text(ctx,l,W/2,H*0.30+122+i*27,16.5,'#eaf6ff','center',600));
  text(ctx,'PRESS ENTER TO FLY',W/2,H*0.30+306,24,GREEN,'center',900);
}

export function drawFinish(ctx,W,H,plane,course){
  panel(ctx,W/2-320,H*0.24,640,250,18);
  text(ctx,course.medal||'FINISHED',W/2,H*0.24+52,46,course.medal==='GOLD'?AMBER:'#ffffff','center',900);
  text(ctx,`Course time ${formatClock(courseClock(course,plane.time))} · ${course.misses} missed gate${course.misses===1?'':'s'}`,
    W/2,H*0.24+104,19,TXT,'center');
  text(ctx,`Landing ${plane.touchdown?plane.touchdown.quality:'—'} · Hull ${Math.round(100-plane.damage)}% · Fuel ${Math.round(plane.fuel)}`,
    W/2,H*0.24+140,17,'#bcd9ea','center',600);
  text(ctx,`SCORE ${course.score}`,W/2,H*0.24+186,30,GREEN,'center',900);
  text(ctx,'PRESS ENTER TO FLY AGAIN',W/2,H*0.24+226,16,AMBER,'center',800);
}
