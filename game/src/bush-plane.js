// bush-plane.js — the Alpenrose racer: a high-wing bush plane built from
// tapered tubes and boxes, cream over burnt orange, with glass cabin, wing
// struts, tail feathers, fixed gear with tundra tyres and a spinning prop.
// Local axes: +Z is the nose, +X the right wing, +Y up. Length ~9.4 units.

import { MeshBuilder, hex, mixCol } from './gl-renderer.js';

const CREAM = hex('#f6ead2'), ORANGE = hex('#e85d16'), DEEP = hex('#b23c0e');
const GLASS = hex('#17384a'), DARK = hex('#24282e'), STEEL = hex('#9aa3ad');
const TYRE = hex('#1c1e22'), HUB = hex('#d8dde2');

export function buildBushPlane(gl){
  const b = new MeshBuilder();
  // Fuselage: three tapered sections, tail cone to engine cowling.
  b.tubeZ(0, 0.15, -4.6, -1.2, 0.34, 0.78, CREAM, 12, 1.12);
  b.tubeZ(0, 0.05, -1.2, 1.5, 0.78, 0.88, CREAM, 12, 1.08);
  b.tubeZ(0, -0.02, 1.5, 3.1, 0.88, 0.80, ORANGE, 12, 1.02);
  b.tubeZ(0, -0.02, 3.1, 3.75, 0.80, 0.62, DEEP, 12, 0.98);
  // Belly stripe and cheatline.
  b.box(0, -0.62, 0.2, 0.72, 0.30, 2.9, ORANGE);
  for(const s of [-1,1]) b.box(s*0.86, -0.18, -0.4, 0.05, 0.16, 3.4, ORANGE);
  // Cabin glasshouse: raked windscreen + side windows + roof.
  b.box(0, 0.78, 1.15, 0.74, 0.52, 1.05, GLASS);
  b.quad([-0.74,0.30,2.18],[0.74,0.30,2.18],[0.66,1.30,1.55],[-0.66,1.30,1.55],mixCol(GLASS,[0.6,0.85,1],0.35));
  b.box(0, 1.34, 0.55, 0.80, 0.10, 1.65, CREAM);
  for(const s of [-1,1]){
    b.box(s*0.78, 0.82, 0.35, 0.05, 0.40, 0.95, mixCol(GLASS,[0.5,0.8,1],0.22));
    b.box(s*0.80, 0.30, 0.35, 0.04, 0.06, 1.5, DARK); // door sill line
  }
  // High wing with orange tips, aileron split lines and nav lights.
  b.box(0, 1.52, 0.55, 5.6, 0.13, 1.05, CREAM);
  for(const s of [-1,1]){
    b.box(s*5.05, 1.53, 0.55, 0.62, 0.145, 1.06, ORANGE);
    b.box(s*3.4, 1.53, -0.42, 1.7, 0.10, 0.16, mixCol(CREAM,[0,0,0],0.14)); // aileron
    b.box(s*5.68, 1.52, 0.9, 0.10, 0.10, 0.22, s<0?hex('#ff2d2d'):hex('#2dff6a'));
    // Lift struts from lower fuselage to wing.
    b.box(s*1.55, 0.55, 0.95, 0.07, 1.05, 0.07, STEEL);
    b.box(s*1.55, 0.55, 0.10, 0.07, 1.05, 0.07, STEEL);
    // Flap / step / exhaust details.
    b.box(s*1.15, 1.46, -0.48, 1.05, 0.08, 0.18, mixCol(CREAM,[0,0,0],0.10));
    b.box(s*0.95, -0.85, 0.6, 0.34, 0.06, 0.5, DARK);
  }
  b.tubeZ(0.55, -0.72, 2.6, 3.3, 0.11, 0.13, DARK, 7); // exhaust stub
  // Tail: fin with orange flash, rudder line, stabiliser with tips.
  b.quad([-0.09,0.35,-4.55],[0.09,0.35,-4.55],[0.09,2.05,-4.15],[-0.09,2.05,-4.15],CREAM);
  b.quad([-0.11,1.15,-4.42],[0.11,1.15,-4.42],[0.11,2.05,-4.15],[-0.11,2.05,-4.15],ORANGE);
  b.box(0, 0.42, -4.35, 2.05, 0.10, 0.78, CREAM);
  for(const s of [-1,1]) b.box(s*1.85, 0.43, -4.35, 0.28, 0.11, 0.79, ORANGE);
  b.box(0, 2.12, -4.12, 0.12, 0.12, 0.3, hex('#ff2d2d')); // beacon
  // Fixed gear: spring legs, tundra tyres, wheel spats hint, tailwheel.
  for(const s of [-1,1]){
    b.box(s*1.02, -1.05, 1.55, 0.09, 0.75, 0.09, STEEL);
    b.box(s*0.72, -0.95, 1.05, 0.08, 0.62, 0.08, STEEL);
    // Tyre as a squashed tube across X.
    for(let i=0;i<10;i++){
      const a0=i/10*Math.PI*2, a1=(i+1)/10*Math.PI*2;
      const P=(a,dx)=>[s*1.12+dx, -1.78+Math.sin(a)*0.52, 1.55+Math.cos(a)*0.52];
      b.quad(P(a0,-0.24),P(a1,-0.24),P(a1,0.24),P(a0,0.24),TYRE);
    }
    b.box(s*1.38, -1.78, 1.55, 0.05, 0.30, 0.30, HUB);
  }
  b.box(0, -0.55, -4.35, 0.07, 0.4, 0.07, STEEL);
  b.box(0, -0.98, -4.35, 0.16, 0.24, 0.24, TYRE);
  // Spinner + two-blade prop (drawn spinning) + translucent blur disc mesh.
  b.tubeZ(0, -0.02, 3.75, 4.35, 0.30, 0.05, ORANGE, 10);
  return b.build(gl);
}

export function buildPropeller(gl){
  const b = new MeshBuilder();
  for(const s of [-1,1]){
    b.box(0, s*1.05, 0, 0.16, 1.05, 0.05, DARK);
    b.box(0, s*1.92, 0, 0.17, 0.20, 0.055, hex('#f5c542'));
  }
  b.tubeZ(0,0,-0.12,0.12,0.20,0.20,STEEL,9);
  return b.build(gl);
}

export function buildPropDisc(gl){
  const b = new MeshBuilder();
  const seg=36, c=hex('#cfd6dd');
  for(let i=0;i<seg;i++){
    const a0=i/seg*Math.PI*2, a1=(i+1)/seg*Math.PI*2;
    b.tri([0,0,0],[Math.cos(a0)*2.12,Math.sin(a0)*2.12,0],[Math.cos(a1)*2.12,Math.sin(a1)*2.12,0],c);
  }
  return b.build(gl);
}

// Soft contact shadow blob that grounds the plane over terrain and runway.
export function buildShadowBlob(gl){
  const b = new MeshBuilder();
  const seg=24, c=hex('#101418');
  for(let i=0;i<seg;i++){
    const a0=i/seg*Math.PI*2, a1=(i+1)/seg*Math.PI*2;
    b.tri([0,0,0],[Math.cos(a0)*6.4,0,Math.sin(a0)*3.4],[Math.cos(a1)*6.4,0,Math.sin(a1)*3.4],c);
  }
  return b.build(gl);
}
