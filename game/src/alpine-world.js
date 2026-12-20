// alpine-world.js — the valley the slalom is flown in: faceted terrain with
// snow peaks, a turquoise lake, the home runway, a village, pine forest,
// drifting cloud puffs and the glowing race gates. All procedural, seeded.

import { MeshBuilder, hex, mixCol, clamp, lerp } from './gl-renderer.js';

// Deterministic value-noise so every pilot flies the same valley.
function hash2(x, z){ const s = Math.sin(x*127.1 + z*311.7) * 43758.5453; return s - Math.floor(s); }
function noise2(x, z){
  const xi=Math.floor(x), zi=Math.floor(z), xf=x-xi, zf=z-zi;
  const u=xf*xf*(3-2*xf), v=zf*zf*(3-2*zf);
  return lerp(lerp(hash2(xi,zi),hash2(xi+1,zi),u), lerp(hash2(xi,zi+1),hash2(xi+1,zi+1),u), v);
}
function ridge(x, z){
  let a=0, amp=1, f=1;
  for(let o=0;o<4;o++){ a += amp * (1 - Math.abs(noise2(x*f, z*f)*2-1)); amp*=0.55; f*=2.1; }
  return a/1.9;
}

// Valley runs along Z: runway at z=+520, course flies toward -Z, lake mid-way.
export const LAKE = { x:-150, z:-260, rx:300, rz:430, y:2.2 };
export const RUNWAY = { x:0, z:520, len:340, wid:26, y:6 };

export function terrainHeight(x, z){
  const ax = Math.abs(x);
  // Valley walls rise steeply past |x|>210; floor stays gentle for landing.
  const wall = Math.pow(clamp((ax-190)/620, 0, 1), 1.65) * 430;
  const peaks = ridge(x*0.004+9, z*0.004-3) * clamp((ax-120)/480,0,1) * 300;
  const head = Math.pow(clamp((-z-1250)/700,0,1),1.5) * 380;      // glacier headwall
  const tail = Math.pow(clamp((z-950)/700,0,1),1.5) * 260;
  const floor = 6 + noise2(x*0.01, z*0.01)*7 + Math.sin(z*0.004)*4;
  let h = floor + wall + peaks + head + tail;
  // Flatten the airfield bench and carve the lake basin.
  const bench = Math.exp(-((x/150)**2 + ((z-RUNWAY.z)/300)**2));
  h = lerp(h, RUNWAY.y, clamp(bench*1.4,0,1));
  const lakeD = ((x-LAKE.x)/LAKE.rx)**2 + ((z-LAKE.z)/LAKE.rz)**2;
  if(lakeD < 1.6) h = lerp(h, -6, clamp((1.6-lakeD)/1.1,0,1));
  // Village terrace on the east shore.
  const vil = Math.exp(-(((x-235)/130)**2 + ((z+60)/220)**2));
  h = lerp(h, 14, clamp(vil*1.5,0,1));
  return h;
}

function terrainColour(x, z, h, slope){
  const snow = hex('#f4f8ff'), rock = hex('#6d6a72'), rockWarm = hex('#8a7a68');
  const grass = hex('#4d8a4a'), meadow = hex('#7fae56'), pine = hex('#2e5d3a'), sand = hex('#cbb98d');
  let c;
  if(h < 4) c = sand;
  else if(h < 60) c = mixCol(meadow, grass, clamp(h/60,0,1));
  else if(h < 150) c = mixCol(grass, pine, clamp((h-60)/90,0,1));
  else if(h < 265) c = mixCol(pine, rockWarm, clamp((h-150)/115,0,1));
  else c = mixCol(rock, snow, clamp((h-265)/120,0,1));
  if(slope > 0.85 && h > 90) c = mixCol(c, rock, clamp((slope-0.85)*1.4,0,0.8));
  if(h > 330) c = mixCol(c, snow, clamp((h-330)/90,0,1));
  const jitter = 0.94 + hash2(Math.round(x/18), Math.round(z/18)) * 0.12;
  return [c[0]*jitter, c[1]*jitter, c[2]*jitter];
}

export function buildTerrain(gl){
  const b = new MeshBuilder();
  const X0=-1150, X1=1150, Z0=-2050, Z1=1250, NX=118, NZ=150;
  const H=[];
  for(let j=0;j<=NZ;j++){ H.push([]); for(let i=0;i<=NX;i++){
    H[j].push(terrainHeight(lerp(X0,X1,i/NX), lerp(Z0,Z1,j/NZ)));
  }}
  for(let j=0;j<NZ;j++) for(let i=0;i<NX;i++){
    const x0=lerp(X0,X1,i/NX), x1=lerp(X0,X1,(i+1)/NX);
    const z0=lerp(Z0,Z1,j/NZ), z1=lerp(Z0,Z1,(j+1)/NZ);
    const p00=[x0,H[j][i],z0], p10=[x1,H[j][i+1],z0], p01=[x0,H[j+1][i],z1], p11=[x1,H[j+1][i+1],z1];
    const slope = Math.max(Math.abs(H[j][i]-H[j][i+1]), Math.abs(H[j][i]-H[j+1][i])) / 20;
    const cA = terrainColour((x0+x1)/2,(z0+z1)/2,(H[j][i]+H[j+1][i+1])/2,slope);
    const cB = mixCol(cA,[0,0,0],0.06);
    if((i+j)%2===0){ b.tri(p00,p10,p11,cA); b.tri(p00,p11,p01,cB); }
    else { b.tri(p00,p10,p01,cB); b.tri(p10,p11,p01,cA); }
  }
  return b.build(gl);
}

export function buildWater(gl){
  const b = new MeshBuilder();
  // Lake disc built from concentric rings so the shader spec streaks across it.
  const seg=44;
  for(let ring=0; ring<7; ring++){
    const r0=ring/7, r1=(ring+1)/7;
    for(let i=0;i<seg;i++){
      const a0=i/seg*Math.PI*2, a1=(i+1)/seg*Math.PI*2;
      const P=(r,a)=>[LAKE.x+Math.cos(a)*LAKE.rx*r, LAKE.y, LAKE.z+Math.sin(a)*LAKE.rz*r];
      const c = mixCol(hex('#146b84'), hex('#2aa7b4'), r0*0.7 + (i%3)*0.08);
      b.quad(P(r0,a0),P(r0,a1),P(r1,a1),P(r1,a0),c);
    }
  }
  // River ribbon from lake toward the runway.
  for(let s=0;s<26;s++){
    const t0=s/26, t1=(s+1)/26;
    const cx=(t)=>lerp(LAKE.x+120, -70, t) + Math.sin(t*9)*38;
    const cz=(t)=>lerp(LAKE.z+380, RUNWAY.z-40, t);
    const w=17;
    b.quad([cx(t0)-w,3.4,cz(t0)],[cx(t0)+w,3.4,cz(t0)],[cx(t1)+w,3.4,cz(t1)],[cx(t1)-w,3.4,cz(t1)],
      mixCol(hex('#2a9db4'),hex('#57d0d4'),t0));
  }
  return b.build(gl);
}

export function buildAirfield(gl){
  const b = new MeshBuilder();
  const {x,z,len,wid,y} = RUNWAY;
  const asphalt=hex('#3c4149'), white=hex('#f2f4f6'), yellow=hex('#f5c542');
  b.quad([x-wid/2,y+0.15,z-len/2],[x+wid/2,y+0.15,z-len/2],[x+wid/2,y+0.15,z+len/2],[x-wid/2,y+0.15,z+len/2],asphalt);
  // Threshold piano keys, centreline dashes, edge stripes.
  for(let i=0;i<6;i++){ const kx=x-wid/2+3+i*(wid-6)/6;
    b.quad([kx,y+0.3,z-len/2+4],[kx+2.2,y+0.3,z-len/2+4],[kx+2.2,y+0.3,z-len/2+20],[kx,y+0.3,z-len/2+20],white);
    b.quad([kx,y+0.3,z+len/2-20],[kx+2.2,y+0.3,z+len/2-20],[kx+2.2,y+0.3,z+len/2-4],[kx,y+0.3,z+len/2-4],white);
  }
  for(let d=0;d<11;d++){ const dz=z-len/2+30+d*28;
    b.quad([x-0.7,y+0.3,dz],[x+0.7,y+0.3,dz],[x+0.7,y+0.3,dz+13],[x-0.7,y+0.3,dz+13],white);
  }
  for(const s of [-1,1]) b.quad([x+s*(wid/2-1),y+0.3,z-len/2],[x+s*wid/2,y+0.3,z-len/2],
    [x+s*wid/2,y+0.3,z+len/2],[x+s*(wid/2-1),y+0.3,z+len/2],yellow);
  // Apron, hangar with curved-look roof, tower, windsock, fuel drums.
  b.quad([x+wid/2,y+0.12,z+40],[x+wid/2+70,y+0.12,z+40],[x+wid/2+70,y+0.12,z+150],[x+wid/2,y+0.12,z+150],hex('#565b63'));
  const hangar=hex('#b3542e'), roof=hex('#7c3a20');
  b.box(x+58,y+9,z+118,26,9,20,hangar);
  b.box(x+58,y+19.5,z+118,27,2.2,21,roof);
  b.box(x+58,y+8,z+97.6,20,7.5,0.6,hex('#2c3138')); // hangar door
  for(let i=0;i<5;i++) b.box(x+42+i*8,y+8,z+97.2,0.5,7.5,0.4,hex('#9aa3ad'));
  b.box(x+34,y+16,z+58,5,16,5,hex('#e8e2d4'));       // tower shaft
  b.box(x+34,y+34,z+58,8,3.4,8,hex('#20303e'));     // tower cab glass
  b.box(x+34,y+38,z+58,9,1,9,hex('#b3542e'));
  b.box(x-24,y+7,z+150,0.35,7,0.35,hex('#d8dde2')); // windsock pole
  b.cone(x-20,y+13.2,z+150,1.5,7,hex('#ff7a1a'),7);
  for(let i=0;i<4;i++) b.tubeZ(x+22+i*4,y+1.6,z+86,z+86,1.6,1.6,hex('#c23b2e'),8);
  // PAPI lights beside the threshold + runway edge lights.
  for(let i=0;i<4;i++) b.box(x-wid/2-6,y+1,z-len/2+26,1.4,1,1.4, i<2?hex('#ff3b30'):hex('#ffffff'));
  for(let d=0;d<=10;d++) for(const s of [-1,1])
    b.box(x+s*(wid/2+2.5),y+0.8,z-len/2+d*(len/10),0.55,0.8,0.55,hex('#ffd76a'));
  return b.build(gl);
}

export function buildVillageAndForest(gl){
  const b = new MeshBuilder();
  const walls=[hex('#f0e6d2'),hex('#e3cfa8'),hex('#d9b48c'),hex('#efe9dc')];
  const roofs=[hex('#8a3b26'),hex('#6e4630'),hex('#7c4a2d'),hex('#93452a')];
  let placed=0;
  for(let i=0;i<260 && placed<46;i++){
    const x=170+hash2(i,7)*190, z=-260+hash2(i,13)*430;
    const h=terrainHeight(x,z); if(h<8||h>46) continue;
    const w=6+hash2(i,3)*6, d=7+hash2(i,5)*7, ht=4.5+hash2(i,9)*3.5, yaw=hash2(i,11)*0.9-0.45;
    b.box(x,h+ht/2,z,w/2,ht/2,d/2,walls[i%4],yaw);
    // Pitched roof as a squashed, rotated box pair.
    b.box(x,h+ht+1.4,z,w/2+0.8,1.5,d/2+0.8,roofs[i%4],yaw);
    b.box(x,h+ht+3,z,0.9,1.6,0.9,hex('#8d8578'),yaw);
    placed++;
  }
  // Church with a spire — the village landmark pilots line up on.
  const cx=252, cz=-40, ch=terrainHeight(cx,cz);
  b.box(cx,ch+7,cz,7,7,13,hex('#f4efe2'));
  b.box(cx,ch+15.5,cz,8,2,14,hex('#5d3a28'));
  b.box(cx,ch+16,cz-11,3.4,16,3.4,hex('#f4efe2'));
  b.cone(cx,ch+32,cz-11,4.4,13,hex('#2e5d4a'),4);
  // Pine forest: two stacked cones + trunk, scattered by slope and height.
  const pineA=hex('#24543a'), pineB=hex('#2f6b45'), trunk=hex('#5a4230');
  let trees=0;
  for(let i=0;i<5200 && trees<1150;i++){
    const x=(hash2(i,21)*2-1)*980, z=-1950+hash2(i,23)*3050;
    const h=terrainHeight(x,z);
    if(h<9||h>215) continue;
    if(Math.abs(x)<70 && z>300) continue;                       // keep runway clear
    const lakeD=((x-LAKE.x)/LAKE.rx)**2+((z-LAKE.z)/LAKE.rz)**2;
    if(lakeD<1.25) continue;
    if(x>150&&x<380&&z>-300&&z<190&&hash2(i,29)<0.75) continue; // village clearing
    const s=0.75+hash2(i,31)*0.9;
    b.box(x,h+1.6*s,z,0.45*s,1.6*s,0.45*s,trunk);
    b.cone(x,h+2.4*s,z,3.4*s,8.5*s,i%2?pineA:pineB,7);
    b.cone(x,h+7.2*s,z,2.3*s,6.5*s,i%2?pineB:pineA,7);
    trees++;
  }
  return b.build(gl);
}

export function buildClouds(gl){
  const b = new MeshBuilder();
  const white=hex('#ffffff');
  for(let i=0;i<26;i++){
    const x=(hash2(i,51)*2-1)*850, z=-1800+hash2(i,53)*2800, y=330+hash2(i,57)*170;
    const r=42+hash2(i,59)*66;
    b.sphere(x,y,z,r,white,9,5,0.42);
    b.sphere(x+r*0.62,y-r*0.10,z+r*0.2,r*0.66,white,8,5,0.42);
    b.sphere(x-r*0.58,y-r*0.14,z-r*0.15,r*0.58,white,8,5,0.42);
  }
  return b.build(gl);
}

// One gate ring mesh, instanced by model matrix per gate (colour baked orange;
// the active gate is drawn emissive, cleared gates dim — see main.js).
export function buildGateRing(gl, radius){
  const b=new MeshBuilder();
  b.ring(0,0,0,radius,1.0,hex('#ff7a1a'),40);
  // Pylon flags top and bottom so the ring reads as a race gate, not a hoop.
  b.box(0,radius+4.5,0,0.5,4.5,0.5,hex('#20303e'));
  b.quad([0.5,radius+8.6,0],[7.5,radius+7.4,0],[0.5,radius+6.2,0],[0.5,radius+6.2,0],hex('#ffcf3f'));
  b.box(0,-radius-3.5,0,0.5,3.5,0.5,hex('#20303e'));
  return b.build(gl);
}
