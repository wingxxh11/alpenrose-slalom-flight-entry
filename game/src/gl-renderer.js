// gl-renderer.js — a small WebGL1 renderer: flat-shaded vertex-colour meshes,
// one directional dawn sun, distance fog, and a gradient sky dome.
// No library: every triangle in Alpenrose Slalom is built by MeshBuilder below.

export const VERT = `
attribute vec3 aPos; attribute vec3 aNorm; attribute vec3 aCol;
uniform mat4 uMVP; uniform mat4 uModel;
varying vec3 vCol; varying vec3 vNorm; varying float vDepth; varying vec3 vWorld;
void main(){
  vec4 w = uModel * vec4(aPos,1.0);
  vWorld = w.xyz;
  vNorm = mat3(uModel) * aNorm;
  vCol = aCol;
  vec4 clip = uMVP * vec4(aPos,1.0);
  vDepth = clip.w;
  gl_Position = clip;
}`;

export const FRAG = `
precision mediump float;
varying vec3 vCol; varying vec3 vNorm; varying float vDepth; varying vec3 vWorld;
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmb; uniform vec3 uFogCol;
uniform float uFogNear; uniform float uFogFar; uniform vec3 uCamPos; uniform float uAlpha;
uniform float uEmissive;
void main(){
  vec3 n = normalize(vNorm);
  float diff = max(dot(n, normalize(uSunDir)), 0.0);
  float wrap = max(dot(n, normalize(uSunDir)) * 0.5 + 0.5, 0.0);
  vec3 viewDir = normalize(uCamPos - vWorld);
  vec3 halfV = normalize(viewDir + normalize(uSunDir));
  float spec = pow(max(dot(n, halfV), 0.0), 42.0) * 0.35;
  vec3 lit = vCol * (uAmb + uSunCol * (diff * 0.85 + wrap * wrap * 0.30)) + spec * uSunCol;
  lit += vCol * uEmissive;
  float f = smoothstep(uFogNear, uFogFar, vDepth);
  gl_FragColor = vec4(mix(lit, uFogCol, f), uAlpha);
}`;

export const SKY_VERT = `
attribute vec3 aPos; varying vec3 vDir; uniform mat4 uMVP;
void main(){ vDir = aPos; vec4 p = uMVP * vec4(aPos,1.0); gl_Position = p.xyww; }`;

export const SKY_FRAG = `
precision mediump float; varying vec3 vDir;
uniform vec3 uSunDir;
void main(){
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -0.12, 1.0);
  vec3 horizon = vec3(0.99, 0.72, 0.52);
  vec3 mid = vec3(0.55, 0.72, 0.92);
  vec3 zenith = vec3(0.16, 0.36, 0.72);
  vec3 col = mix(horizon, mid, smoothstep(0.0, 0.22, h));
  col = mix(col, zenith, smoothstep(0.18, 0.75, h));
  float s = max(dot(d, normalize(uSunDir)), 0.0);
  col += vec3(1.0, 0.62, 0.30) * pow(s, 18.0) * 0.55;
  col += vec3(1.0, 0.85, 0.60) * pow(s, 220.0) * 1.4;
  col += vec3(1.0, 0.55, 0.25) * pow(s, 4.0) * 0.16 * (1.0 - smoothstep(0.0,0.5,h));
  gl_FragColor = vec4(col, 1.0);
}`;

// ---- tiny mat4 (column-major, WebGL order) ----
export function matIdentity() { return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]); }
export function matMul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0; for (let k = 0; k < 4; k++) s += a[k*4+r] * b[c*4+k];
    o[c*4+r] = s;
  }
  return o;
}
export function matPerspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy/2), o = new Float32Array(16);
  o[0] = f/aspect; o[5] = f; o[10] = (far+near)/(near-far); o[11] = -1;
  o[14] = 2*far*near/(near-far);
  return o;
}
export function matTranslate(x,y,z){ const o=matIdentity(); o[12]=x;o[13]=y;o[14]=z; return o; }
export function matScale(x,y,z){ const o=matIdentity(); o[0]=x;o[5]=y;o[10]=z; return o; }
export function matRotX(a){ const c=Math.cos(a),s=Math.sin(a),o=matIdentity(); o[5]=c;o[6]=s;o[9]=-s;o[10]=c; return o; }
export function matRotY(a){ const c=Math.cos(a),s=Math.sin(a),o=matIdentity(); o[0]=c;o[2]=-s;o[8]=s;o[10]=c; return o; }
export function matRotZ(a){ const c=Math.cos(a),s=Math.sin(a),o=matIdentity(); o[0]=c;o[1]=s;o[4]=-s;o[5]=c; return o; }
export function matLookAt(eye, center, up) {
  const z = norm3(sub3(eye, center)), x = norm3(cross3(up, z)), y = cross3(z, x);
  const o = matIdentity();
  o[0]=x[0]; o[1]=y[0]; o[2]=z[0]; o[4]=x[1]; o[5]=y[1]; o[6]=z[1];
  o[8]=x[2]; o[9]=y[2]; o[10]=z[2];
  o[12]=-dot3(x,eye); o[13]=-dot3(y,eye); o[14]=-dot3(z,eye);
  return o;
}
export const sub3=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
export const add3=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
export const scale3=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
export const dot3=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross3=(a,b)=>[a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
export function norm3(a){ const l=Math.hypot(a[0],a[1],a[2])||1; return [a[0]/l,a[1]/l,a[2]/l]; }
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const lerp=(a,b,t)=>a+(b-a)*t;
export const hex=(h)=>{ const n=parseInt(h.slice(1),16); return [((n>>16)&255)/255,((n>>8)&255)/255,(n&255)/255]; };
export const mixCol=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];

// MeshBuilder accumulates flat-shaded triangles with per-vertex colour.
export class MeshBuilder {
  constructor(){ this.pos=[]; this.norm=[]; this.col=[]; }
  tri(a,b,c,color){
    const n = norm3(cross3(sub3(b,a), sub3(c,a)));
    for (const p of [a,b,c]){ this.pos.push(p[0],p[1],p[2]); this.norm.push(n[0],n[1],n[2]); this.col.push(color[0],color[1],color[2]); }
  }
  quad(a,b,c,d,color){ this.tri(a,b,c,color); this.tri(a,c,d,color); }
  // Axis-aligned box centred at (x,y,z) with half extents, optional yaw.
  box(x,y,z,hx,hy,hz,color,yaw=0){
    const cs=Math.cos(yaw), sn=Math.sin(yaw);
    const P=(dx,dy,dz)=>[x+dx*cs+dz*sn, y+dy, z-dx*sn+dz*cs];
    const v=[P(-hx,-hy,-hz),P(hx,-hy,-hz),P(hx,hy,-hz),P(-hx,hy,-hz),
             P(-hx,-hy,hz),P(hx,-hy,hz),P(hx,hy,hz),P(-hx,hy,hz)];
    const shade=(f)=>mixCol(color,[0,0,0],f);
    this.quad(v[4],v[5],v[6],v[7],color);            // front (+z)
    this.quad(v[1],v[0],v[3],v[2],shade(0.18));      // back
    this.quad(v[5],v[1],v[2],v[6],shade(0.10));      // right
    this.quad(v[0],v[4],v[7],v[3],shade(0.26));      // left
    this.quad(v[7],v[6],v[2],v[3],mixCol(color,[1,1,1],0.10)); // top
    this.quad(v[0],v[1],v[5],v[4],shade(0.4));        // bottom
  }
  // Tapered tube along +Z from z0 (radius r0) to z1 (radius r1), centred x,y.
  tubeZ(x,y,z0,z1,r0,r1,color,seg=10, squashY=1){
    for(let i=0;i<seg;i++){
      const a0=i/seg*Math.PI*2, a1=(i+1)/seg*Math.PI*2;
      const p=(a,z,r)=>[x+Math.cos(a)*r, y+Math.sin(a)*r*squashY, z];
      const c = i%2 ? mixCol(color,[0,0,0],0.07) : color;
      this.quad(p(a0,z0,r0), p(a1,z0,r0), p(a1,z1,r1), p(a0,z1,r1), c);
    }
  }
  cone(x,y,z,r,h,color,seg=8){
    const apex=[x,y+h,z];
    for(let i=0;i<seg;i++){
      const a0=i/seg*Math.PI*2, a1=(i+1)/seg*Math.PI*2;
      const c=i%2?mixCol(color,[0,0,0],0.16):color;
      this.tri([x+Math.cos(a0)*r,y,z+Math.sin(a0)*r],[x+Math.cos(a1)*r,y,z+Math.sin(a1)*r],apex,c);
    }
  }
  sphere(x,y,z,r,color,seg=8,rings=5,sy=0.62){
    for(let j=0;j<rings;j++){
      const p0=j/rings*Math.PI, p1=(j+1)/rings*Math.PI;
      for(let i=0;i<seg;i++){
        const a0=i/seg*Math.PI*2, a1=(i+1)/seg*Math.PI*2;
        const P=(p,a)=>[x+Math.sin(p)*Math.cos(a)*r, y+Math.cos(p)*r*sy, z+Math.sin(p)*Math.sin(a)*r];
        const c=(i+j)%2?mixCol(color,[0.75,0.82,0.95],0.25):color;
        this.quad(P(p0,a0),P(p0,a1),P(p1,a1),P(p1,a0),c);
      }
    }
  }
  // Flat ring (torus approximated by tube segments) in the XY plane at z.
  ring(x,y,z,R,tube,color,seg=36){
    for(let i=0;i<seg;i++){
      const a0=i/seg*Math.PI*2, a1=(i+1)/seg*Math.PI*2;
      const segCol = (Math.floor(i/3)%2===0)?color:mixCol(color,[1,1,1],0.55);
      for(let j=0;j<6;j++){
        const b0=j/6*Math.PI*2, b1=(j+1)/6*Math.PI*2;
        const P=(a,b)=>[x+(R+Math.cos(b)*tube)*Math.cos(a), y+(R+Math.cos(b)*tube)*Math.sin(a), z+Math.sin(b)*tube];
        this.quad(P(a0,b0),P(a1,b0),P(a1,b1),P(a0,b1),segCol);
      }
    }
  }
  build(gl){
    const mk=(arr)=>{ const buf=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,buf);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(arr),gl.STATIC_DRAW); return buf; };
    return { pos:mk(this.pos), norm:mk(this.norm), col:mk(this.col), count:this.pos.length/3 };
  }
}

export class Renderer {
  constructor(canvas){
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', { antialias:true, alpha:false });
    if(!gl) throw new Error('WebGL unavailable');
    this.gl = gl;
    this.prog = this.program(VERT, FRAG);
    this.skyProg = this.program(SKY_VERT, SKY_FRAG);
    const sky = new MeshBuilder(); sky.sphere(0,0,0,10,hex('#ffffff'),24,12,1);
    this.skyMesh = sky.build(gl);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }
  program(vs, fs){
    const gl=this.gl;
    const sh=(type,src)=>{ const s=gl.createShader(type); gl.shaderSource(s,src); gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const p=gl.createProgram(); gl.attachShader(p,sh(gl.VERTEX_SHADER,vs)); gl.attachShader(p,sh(gl.FRAGMENT_SHADER,fs));
    gl.linkProgram(p); return p;
  }
  resize(){
    const dpr = Math.min(window.devicePixelRatio||1, 2);
    const w = Math.floor(this.canvas.clientWidth*dpr), h = Math.floor(this.canvas.clientHeight*dpr);
    if(this.canvas.width!==w||this.canvas.height!==h){ this.canvas.width=w; this.canvas.height=h; }
    this.gl.viewport(0,0,w,h);
    return w/h;
  }
  drawSky(view, proj, sunDir){
    const gl=this.gl; gl.useProgram(this.skyProg); gl.depthMask(false); gl.disable(gl.DEPTH_TEST);
    const rotOnly = new Float32Array(view); rotOnly[12]=0; rotOnly[13]=0; rotOnly[14]=0;
    gl.uniformMatrix4fv(gl.getUniformLocation(this.skyProg,'uMVP'),false,matMul(proj,rotOnly));
    gl.uniform3fv(gl.getUniformLocation(this.skyProg,'uSunDir'),sunDir);
    this.bind(this.skyProg,this.skyMesh);
    gl.drawArrays(gl.TRIANGLES,0,this.skyMesh.count);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
  }
  bind(prog, mesh){
    const gl=this.gl;
    for(const [name,buf] of [['aPos',mesh.pos],['aNorm',mesh.norm],['aCol',mesh.col]]){
      const loc=gl.getAttribLocation(prog,name); if(loc<0) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER,buf); gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc,3,gl.FLOAT,false,0,0);
    }
  }
  draw(mesh, model, view, proj, opts={}){
    const gl=this.gl; gl.useProgram(this.prog);
    const u=(n)=>gl.getUniformLocation(this.prog,n);
    gl.uniformMatrix4fv(u('uMVP'),false,matMul(proj,matMul(view,model)));
    gl.uniformMatrix4fv(u('uModel'),false,model);
    gl.uniform3fv(u('uSunDir'),opts.sunDir||[0.55,0.42,-0.72]);
    gl.uniform3fv(u('uSunCol'),opts.sunCol||[1.05,0.82,0.62]);
    gl.uniform3fv(u('uAmb'),opts.amb||[0.34,0.40,0.52]);
    gl.uniform3fv(u('uFogCol'),opts.fogCol||[0.86,0.78,0.72]);
    gl.uniform1f(u('uFogNear'),opts.fogNear??260);
    gl.uniform1f(u('uFogFar'),opts.fogFar??2100);
    gl.uniform3fv(u('uCamPos'),opts.camPos||[0,0,0]);
    gl.uniform1f(u('uAlpha'),opts.alpha??1);
    gl.uniform1f(u('uEmissive'),opts.emissive??0);
    if((opts.alpha??1)<1) gl.depthMask(false);
    this.bind(this.prog,mesh);
    gl.drawArrays(gl.TRIANGLES,0,mesh.count);
    if((opts.alpha??1)<1) gl.depthMask(true);
  }
}
