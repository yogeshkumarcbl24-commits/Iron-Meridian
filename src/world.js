// Heightfield, quadtree terrain, airbases, city, roads, forests and clouds.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WORLD as W, HOME, ENEMY, CITY, RUNWAY } from './config.js';
import { rng, fbm, ridged, vnoise, smooth, lerp, clamp } from './noise.js';
const N = W.cells, NV = N + 1, S = W.size, CELL = S / N;
export const uNight = { value: 0 }, uTime = { value: 0 };
const RIVER = [[-9000,-12500],[-7600,-9000],[-6900,-6200],[-4600,-4300],[-2300,-3100],[-900,-1100],[-1100,600],[200,3900],[2600,4700],[5200,5600],[8200,8800],[9800,12500]];
export const ROAD = [[-4150,6400],[-3600,5200],[-2300,4300],[-1250,2900],[0,2300],[1700,2250],[3100,1300],[4100,-600],[4600,-2600],[5400,-4300],[5850,-4900]];
const spline = p => new THREE.CatmullRomCurve3(p.map(a => new THREE.Vector3(a[0], 0, a[1])), false, 'centripetal');
const box = (x, z, hx, hz) => Math.hypot(Math.max(Math.abs(x) - hx, 0), Math.max(Math.abs(z) - hz, 0));

export class World {
  constructor(tick) { this.group = new THREE.Group(); this.solids = []; this.road = spline(ROAD); this.road.arcLengthDivisions = 600; this.roadLen = this.road.getLength(); }
  bake() {
    const H = this.H = new Float32Array(NV * NV), D = new Uint8Array(NV * NV * 4), far = 900;
    const field = (c, n, sgn) => { const F = new Float32Array(NV * NV).fill(far), Z = sgn ? new Int8Array(NV * NV).fill(1) : null, P = c.getSpacedPoints(n); // distance field, splatted segment by segment
      for (let k = 0; k < n; k++) { const a = P[k], b = P[k + 1], dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz; const i0 = clamp(Math.floor((Math.min(a.x, b.x) - far + S / 2) / CELL), 0, N), i1 = clamp(Math.ceil((Math.max(a.x, b.x) + far + S / 2) / CELL), 0, N), j0 = clamp(Math.floor((Math.min(a.z, b.z) - far + S / 2) / CELL), 0, N), j1 = clamp(Math.ceil((Math.max(a.z, b.z) + far + S / 2) / CELL), 0, N);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = i * CELL - S / 2, z = j * CELL - S / 2, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / L, 0, 1), d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t), o = j * NV + i; if (d < F[o]) { F[o] = d; if (Z) Z[o] = (x - a.x) * dz - (z - a.z) * dx < 0 ? -1 : 1; } } } if (Z) this.roadS = Z; return F; };
    const river = this.riverF = field(spline(RIVER), 60), road = this.roadF = field(this.road, 90, true);
    for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) {
      const x = i * CELL - S / 2, z = j * CELL - S / 2, o = j * NV + i, wx = x + 900 * (fbm(x * .0004 + 3, z * .0004, 3) - .5), wz = z + 900 * (fbm(x * .0004 + 40, z * .0004 + 9, 3) - .5);
      const north = smooth(-2600, -9500, wz + wx * .12), west = smooth(-6200, -10500, wx) , east = smooth(2500, 7000, wx) * (1 - north);
      let h = 34 + 62 * (fbm(x * .0007 + 8, z * .0007 + 2, 4) - .3);
      h += north * (180 + 2100 * Math.pow(ridged(x * .00021 + 5, z * .00021 + 7, 6), 1.55));
      h += west * (60 + 620 * Math.pow(ridged(x * .00035 + 15, z * .00035 + 2, 5), 1.4));
      h += east * (110 + 170 * fbm(x * .0006, z * .0009 + 50, 4) + 20 * Math.abs(Math.sin(x * .006 + 5 * fbm(x * .001, z * .001, 2))));
      h += smooth(7600, 11800, wx) * 520 * Math.pow(ridged(x * .0003 + 31, z * .0003 + 17, 5), 1.3);
      for (const b of [HOME, ENEMY]) { const cor = box(x - b.x, z - b.z, 420, 4600); h = lerp(b.h - 6 + 10 * fbm(x * .003, z * .003, 2), h, smooth(0, 1900, cor)); h = lerp(b.h, h, smooth(60, 620, box(x - b.x - 170, z - b.z, 330, 1500))); }
      h = lerp(CITY.h, h, smooth(CITY.r * .95, CITY.r * 1.9, Math.hypot(x - CITY.x, z - CITY.z)));
      const rv = river[o]; h = lerp(-14, Math.max(h, 6), smooth(75, 330 + north * 500, rv)); h = Math.max(h, -20); H[o] = h;
    }
    for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) { const o = j * NV + i, l = H[j * NV + Math.max(i - 1, 0)], r = H[j * NV + Math.min(i + 1, N)], u = H[Math.max(j - 1, 0) * NV + i], d = H[Math.min(j + 1, N) * NV + i], x = i * CELL - S / 2, z = j * CELL - S / 2;
      const nx = l - r, nz = u - d, q = Math.hypot(nx, 2 * CELL, nz); D[o * 4] = (nx / q * .5 + .5) * 255; D[o * 4 + 1] = (nz / q * .5 + .5) * 255;
      const dry = clamp(smooth(1500, 5600, x + 1600 * (fbm(x * .0005 + 60, z * .0005, 3) - .5)) * (1 - smooth(-6500, -9000, z)) , 0, 1); D[o * 4 + 2] = dry * 255; D[o * 4 + 3] = (clamp(road[o] * this.roadS[o] / 60, -1, 1) * .5 + .5) * 255; }
    this.dry = D;
    this.hTex = new THREE.DataTexture(H, NV, NV, THREE.RedFormat, THREE.FloatType); this.hTex.needsUpdate = true;
    this.dTex = new THREE.DataTexture(D, NV, NV, THREE.RGBAFormat); Object.assign(this.dTex, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
  }
  height(x, z) { const f = p => { let u = p / S + .5; u = Math.abs((((u + 1) % 2) + 2) % 2 - 1); return Math.min(u * N, N - .001); }, u = f(x), v = f(z), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * NV + i, H = this.H; return Math.max(0, lerp(lerp(H[k], H[k + 1], a), lerp(H[k + NV], H[k + NV + 1], a), b)); }
  data(F, x, z) { const i = clamp(Math.round((x / S + .5) * N), 0, N), j = clamp(Math.round((z / S + .5) * N), 0, N); return F[j * NV + i]; }
  terrain(noise) {
    const G = 32, P = [], I = [], sk = []; for (let j = -1; j <= G + 1; j++) for (let i = -1; i <= G + 1; i++) { P.push(clamp(i, 0, G) / G, i < 0 || j < 0 || i > G || j > G ? -1 : 0, clamp(j, 0, G) / G); } const w = G + 3; for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; I.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(I); this.nodes = new THREE.InstancedBufferAttribute(new Float32Array(900 * 3), 3); this.nodes.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aN', this.nodes); g.instanceCount = 0; this.tg = g;
    const m = new THREE.MeshStandardMaterial({ roughness: .95 }); m.customProgramCacheKey = () => 'terrain';
    m.onBeforeCompile = s => { Object.assign(s.uniforms, { tH: { value: this.hTex }, tD: { value: this.dTex }, tN: { value: noise }, uTime, uNight });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec3 aN; uniform highp sampler2D tH; varying vec3 vP; varying float vH; vec2 mir(vec2 p){ vec2 u=p/${S.toFixed(1)}+.5; return abs(mod(u+1.,2.)-1.); }`)
        .replace('#include <begin_vertex>', `vec2 wxz=aN.xy+position.xz*aN.z; float h_=texelFetch(tH,ivec2(floor(mir(wxz)*${N}.+.5)),0).r; vH=h_; vec3 transformed=vec3(wxz.x,max(h_,0.)+position.y*aN.z*.06,wxz.y); vP=transformed;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D tD,tN; uniform float uTime,uNight; varying vec3 vP; varying float vH; vec3 gN; float gR; vec3 gE;
        float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
        float bx(vec2 p,vec2 c,vec2 h){ vec2 d=abs(p-c)-h; return max(d.x,d.y); }
        float ln(float d,float w,float aa){ return 1.-smoothstep(w-aa,w+aa,abs(d)); }
        void base(vec2 p,float px,inout vec3 c,inout float r,vec4 n){ if(abs(p.x-170.)>420.||abs(p.y)>1750.) return; float aa=max(px,.15);
          float rw=bx(p,vec2(0.),vec2(${RUNWAY.half}.,${RUNWAY.len}.)), tx=bx(p,vec2(150.,0.),vec2(11.,1330.)); for(int i=-1;i<2;i++) tx=min(tx,bx(p,vec2(80.,float(i)*1315.),vec2(72.,11.)));
          float ap=bx(p,vec2(300.,0.),vec2(150.,460.)); float sl=1.-smoothstep(0.,.12,min(abs(fract(p.x/12.)-.5),abs(fract(p.y/12.)-.5))*12.)*(1.-smoothstep(.2,1.2,px));
          vec3 con=vec3(.30,.295,.28)*(.8+.4*n.r)*(1.-.35*sl), asp=vec3(.075,.077,.082)*(.8+.45*n.g);
          c=mix(c,con,1.-smoothstep(-aa,aa,ap)); c=mix(c,asp*1.25,1.-smoothstep(-aa,aa,tx)); c=mix(c,vec3(.6,.42,.05),(1.-smoothstep(-aa,aa,tx+1.))*ln(p.x-150.,.25,aa)*.9);
          float on=1.-smoothstep(-aa,aa,rw); vec3 q=asp; q*=1.-.5*exp(-p.x*p.x/60.)*smoothstep(500.,1100.,abs(p.y)); float mk=ln(p.x,.45,aa)*step(.5,fract(p.y/60.))*step(abs(p.y),1200.); mk=max(mk,ln(abs(p.x)-21.,.45,aa)); mk=max(mk,step(.45,fract(abs(p.x)/3.6))*step(2.,abs(p.x))*step(abs(p.x),20.)*step(1345.,abs(p.y))*step(abs(p.y),1385.)); mk=max(mk,step(5.,abs(p.x))*step(abs(p.x),10.)*step(1050.,abs(p.y))*step(abs(p.y),1100.)); q=mix(q,vec3(.72),mk*(.75+.3*n.r)); c=mix(c,q,on); r=mix(r,.7,on); }`)
       .replace('#include <map_fragment>', `
        gE=vec3(0.); gR=.94; gN=vec3(0.,1.,0.);
        vec2 w=vP.xz, uu=w/${S.toFixed(1)}+.5, fl=mod(floor(uu),2.)*-2.+1., mu=abs(mod(uu+1.,2.)-1.); vec4 d=texture2D(tD,(mu*${N}.+.5)/${NV}.); float px=length(fwidth(w))*.6;
        vec3 n0; n0.xz=(d.rg*2.-1.)*fl; n0.y=sqrt(max(.02,1.-dot(n0.xz,n0.xz)));
        mat2 r1_=mat2(.8,-.6,.6,.8), r2_=mat2(.28,-.96,.96,.28); vec4 a=texture2D(tN,w*.00023), a2=texture2D(tN,r2_*w*.00091), b=mix(texture2D(tN,r1_*w*.0027),texture2D(tN,r2_*w*.0071),.42), c=mix(texture2D(tN,r1_*w*.019),texture2D(tN,r2_*w*.052),.5), e=texture2D(tN,r1_*w*.23); a=mix(a,a2,.35); float near=1.-smoothstep(250.,2600.,length(vViewPosition));
        c=mix(vec4(.5),c,1.-smoothstep(500.,3200.,length(vViewPosition))); e=mix(vec4(.5),e,1.-smoothstep(60.,500.,length(vViewPosition)));
        float up=n0.y+(b.r-.5)*.10+(c.g-.5)*.12, dry=smoothstep(.25,.75,d.b+(b.r-.5)*.35);
        vec3 grass=mix(vec3(.075,.105,.030),vec3(.17,.165,.065),smoothstep(.3,.7,a.r*.5+b.g*.5)), sand=mix(vec3(.40,.285,.165),vec3(.56,.43,.27),b.r); sand*=.66+.22*c.g;
        // farmland parcels on flat lowland
        vec2 fw=mat2(.94,-.34,.34,.94)*w; vec2 cl=floor(fw/vec2(310.,190.)); fw.x+=h21(cl.yy)*300.; cl=floor(fw/vec2(310.,190.)); vec2 cf=abs(fract(fw/vec2(310.,190.))-.5)*vec2(310.,190.); float hh=h21(cl);
        vec3 fc=hh<.3?vec3(.24,.21,.08):hh<.55?vec3(.095,.14,.035):hh<.75?vec3(.17,.115,.065):vec3(.12,.15,.05); fc*=.85+.3*c.r+.10*sin(fw.y*1.6)*near; fc=mix(vec3(.05,.075,.02),fc,smoothstep(0.,6.+px,min(155.-cf.x,95.-cf.y)));
        float farm=smoothstep(.985,.995,n0.y)*smoothstep(.40,.52,a.g+.25*(b.r-.5))*(1.-smoothstep(120.,170.,vH))*smoothstep(8.,14.,vH); grass=mix(grass,fc,farm);
        vec3 ground=mix(grass,sand,dry); float forest=(1.-dry)*(1.-farm)*smoothstep(.50,.60,a.r*.6+b.r*.4)*smoothstep(.80,.9,n0.y)*(1.-smoothstep(900.,1150.,vH)); ground=mix(ground,vec3(.028,.052,.018)*(.6+.8*c.r),forest*.85);
        vec3 rock=mix(vec3(.13,.115,.10),vec3(.30,.265,.23),b.g*.6+c.r*.5); rock=mix(rock,rock*vec3(1.35,1.05,.78),dry); rock*=.75+.5*texture2D(tN,vec2(w.x*.002+w.y*.001,vP.y*.018)).r;
        ground=mix(rock,ground,smoothstep(.78,.89,up)); float snow=smoothstep(1050.,1350.,vH+(b.r-.5)*500.)*smoothstep(.62,.78,up); ground=mix(ground,vec3(.80,.84,.90),snow);
        gR=mix(.94,.8,snow); ground*=.88+.24*e.g;
        // city streets
        vec2 cp=w-vec2(${CITY.x}.,${CITY.z}.); float cr=length(cp); if(cr<${CITY.r}.*1.12){ float cm=1.-smoothstep(${CITY.r}.*.98,${CITY.r}.*1.1,cr+(b.r-.5)*150.); vec2 g=abs(fract(cp/92.)-.5)*92.; float st=min(46.-g.x,46.-g.y); vec3 lot=mix(vec3(.17,.165,.155),vec3(.085,.11,.045),step(.68,h21(floor(cp/92.)))); vec3 cc=mix(vec3(.055,.056,.06),lot*(.8+.4*c.r),smoothstep(7.,8.+px,st)); cc=mix(cc,vec3(.5),ln(st,.2,max(px,.2))*step(.5,fract((g.x+g.y)/9.))*(1.-smoothstep(1.,4.,px))); ground=mix(ground,cc,cm); gE=vec3(1.,.62,.28)*uNight*cm*(1.-smoothstep(4.,20.,st))*.16; }
        // highway
        float rs=(d.a*2.-1.)*60., rd=abs(rs); float jump=length(vec2(dFdx(rs),dFdy(rs)))/max(length(vec2(length(dFdx(w)),length(dFdy(w)))),1e-4); if(rd<50.&&jump<1.7){ float on=1.-smoothstep(8.-px,8.6+px,rd); vec3 rc=vec3(.07,.071,.075)*(.8+.4*c.g); rc=mix(rc,vec3(.62),(ln(rd-7.3,.18,max(px,.18))+ln(rd,.16,max(px,.16)))*(1.-smoothstep(.8,3.,px))); ground=mix(ground,vec3(.25,.21,.15)*(.7+.6*c.r),1.-smoothstep(9.,13.+px,rd)); ground=mix(ground,rc,on); }
        base(w-vec2(${HOME.x}.,${HOME.z}.),px,ground,gR,c); base(w-vec2(${ENEMY.x}.,${ENEMY.z}.),px,ground,gR,c);
        // water
        float wa=1.-smoothstep(-.4,1.2,vH); if(wa>0.){ vec2 t=vec2(uTime*.012,uTime*.008); vec4 r1=mix(texture2D(tN,r1_*w*.0083+t),texture2D(tN,r2_*w*.0191-t),.5), r2=texture2D(tN,r2_*w*.061-t*1.7); vec2 rp=(vec2(r1.r,r1.g)-.5)*.10+(r2.rg-.5)*.10*near; ground=mix(ground,mix(vec3(.045,.085,.075),vec3(.012,.035,.045),1.-smoothstep(-9.,0.,vH)),wa); gR=mix(gR,.09,wa); n0=normalize(mix(n0,vec3(rp.x,1.,rp.y),wa)); }
        else { n0=normalize(n0+vec3((b.r-.5)*.22+(c.r-.5)*.4+(e.r-.5)*.35,0.,(b.g-.5)*.22+(c.g-.5)*.4+(e.g-.5)*.35)*(gR>.75?1.:.12)); }
        gN=n0; diffuseColor.rgb=ground;`)
       .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gE;'); };
    const me = this.mesh = new THREE.Mesh(g, m); me.frustumCulled = false; me.receiveShadow = true; this.group.add(me); this.fr = new THREE.Frustum(); this.sp = new THREE.Sphere(); this.pm = new THREE.Matrix4();
  }
  update(cam) { // quadtree refinement around the camera, one draw call
    this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const A = this.nodes.array, c = cam.position; let n = 0;
    const visit = (x, z, s) => { const dx = Math.max(x - c.x, 0, c.x - x - s), dz = Math.max(z - c.z, 0, c.z - z - s), dy = Math.max(0, c.y - 700), d = Math.hypot(dx, dz, dy); this.sp.center.set(x + s / 2, 500, z + s / 2); this.sp.radius = s * .71 + 1300; if (!this.fr.intersectsSphere(this.sp)) return; if (s > 760 && d < s * 1.55) { const h = s / 2; visit(x, z, h); visit(x + h, z, h); visit(x, z + h, h); visit(x + h, z + h, h); } else if (n < 900) { A[n * 3] = x; A[n * 3 + 1] = z; A[n * 3 + 2] = s; n++; } };
    for (let z = -36000; z < 36000; z += 12000) for (let x = -36000; x < 36000; x += 12000) visit(x, z, 12000); this.tg.instanceCount = n; this.nodes.needsUpdate = true;
    for (const t of this.treeSets) t.visible = t.boundingSphere.center.distanceTo(c) < 5200;
  }
  // ---- structures
  props(q) {
    const r = rng(12), M = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz)), g = this.group;
    const inst = (geo, mat, L, sh = true) => { if (!L.length) return; const m = new THREE.InstancedMesh(geo, mat, L.length); L.forEach((a, i) => m.setMatrixAt(i, a)); m.computeBoundingSphere(); m.castShadow = sh; m.receiveShadow = true; g.add(m); return m; };
    // city: facades shaded procedurally, windows light up at dusk
    const fac = new THREE.MeshStandardMaterial({ roughness: .8 }); fac.customProgramCacheKey = () => 'facade'; fac.onBeforeCompile = s => { s.uniforms.uNight = uNight;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; varying vec3 vO; varying float vId;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vec3 sc_=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vL=(position+vec3(0.,.5,0.))*sc_; vO=normal; vId=fract(instanceMatrix[3].x*.0137+instanceMatrix[3].z*.0071);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; varying vec3 vO; varying float vId; uniform float uNight; float wM; float wH;').replace('#include <map_fragment>', `vec3 bc=vId<.3?vec3(.36,.33,.29):vId<.55?vec3(.27,.20,.15):vId<.8?vec3(.30,.32,.34):vec3(.45,.43,.39); float u=abs(vO.x)>.5?vL.z:vL.x; vec2 q=vec2(u/3.4,vL.y/3.3); vec2 f=fract(q); wM=step(abs(vO.y),.5)*step(.22,f.x)*step(f.x,.80)*step(.28,f.y)*step(f.y,.82)*step(1.,q.y); wM*=1.-smoothstep(.4,1.2,length(fwidth(q))); wH=fract(sin(dot(floor(q)+vId*91.,vec2(12.98,78.23)))*43758.5); bc*=.75+.25*smoothstep(0.,14.,vL.y); if(abs(vO.y)>.5) bc=vec3(.17,.165,.16); diffuseColor.rgb=mix(bc,vec3(.03,.045,.06),wM);`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.85,.12,wM);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vec3(1.,.68,.32)*step(.58,wH)*wM*uNight*1.6;'); };
    const B = []; for (let i = -13; i < 13; i++) for (let j = -13; j < 13; j++) { const x = CITY.x + (i + .5) * 92, z = CITY.z + (j + .5) * 92, d = Math.hypot(x - CITY.x, z - CITY.z); if (d > CITY.r || this.data(this.riverF, x, z) < 170 || this.data(this.roadF, x, z) < 50) continue; const k = Math.pow(1 - d / CITY.r, 1.7), two = r() < .55;
      for (let a = 0; a < (two ? 2 : 1); a++) { if (r() < .12) continue; const w = (two ? 24 : 40) + r() * 16, l = 36 + r() * 24, h = 9 + r() * 14 + k * (25 + r() * r() * 125), X = x + (two ? (a - .5) * 40 : 0), Y = this.height(X, z); B.push(M(X, Y + h / 2 - 1, z, 0, w, h + 2, l)); this.solids.push([X, z, w / 2, l / 2, Y + h, 0]); } }
    inst(new THREE.BoxGeometry(1, 1, 1), fac, B);
    // airbases
    const con = new THREE.MeshStandardMaterial({ color: 0x8c877c, roughness: .9 }), steel = new THREE.MeshStandardMaterial({ color: 0x5d6b66, roughness: .55, metalness: .5 }), dark = new THREE.MeshStandardMaterial({ color: 0x14181b, roughness: .7 }), gl = new THREE.MeshStandardMaterial({ color: 0x0c1a22, roughness: .06, metalness: .3 });
    const arch = new THREE.CylinderGeometry(1, 1, 1, 22, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).rotateZ(Math.PI / 2); // unit half-tube along z
    { const p = arch.attributes.position; let lo = 1e9; for (let i = 0; i < p.count; i++) lo = Math.min(lo, p.getY(i)); if (lo < -.5) arch.rotateZ(Math.PI); }
    const han = [], shel = [], door = [], tw = [], cab = [], blk = [], lights = [];
    for (const [b, own] of [[HOME, 1], [ENEMY, 0]]) { const y = b.h, at = (x, z) => [b.x + x, b.z + z];
      for (let i = 0; i < 5; i++) { const [x, z] = at(415, -360 + i * 105); han.push(M(x, y, z, Math.PI / 2, 34, 21, 52)); door.push(M(x - 26.2, y + 8, z, 0, .5, 16, 46)); this.solids.push([x, z, 26, 34, y + 21, 0]); }
      for (let i = 0; i < 8; i++) { const [x, z] = at(-120, -900 + i * 240); shel.push(M(x, y, z, Math.PI / 2, 14, 9, 30)); door.push(M(x + 15.1, y + 3.6, z, 0, .4, 7.2, 19)); this.solids.push([x, z, 15, 14, y + 9, 0]); }
      { const [x, z] = at(330, 330); tw.push(M(x, y + 16, z, 0, 9, 32, 9)); cab.push(M(x, y + 35, z, 0, 1)); blk.push(M(x + 22, y + 5, z, 0, 38, 10, 26)); this.solids.push([x, z, 7, 7, y + 40, 0], [x + 22, z, 19, 13, y + 10, 0]); } for (let i = 0; i < 6; i++) { const [x, z] = at(470 + (i % 2) * 60, 220 + i * 45); blk.push(M(x, y + 4.5, z, 0, 40, 9, 16)); this.solids.push([x, z, 20, 8, y + 9, 0]); }
      for (let k = -RUNWAY.len; k <= RUNWAY.len; k += 60) for (const s of [-1, 1]) lights.push(b.x + s * 24.5, y + .5, b.z + k, 1, .82, .5); for (let k = 0; k < 9; k++) for (const s of [-1, 1]) for (let q2 = -2; q2 < 3; q2++) lights.push(b.x + q2 * 4, y + .6, b.z + s * (RUNWAY.len + 40 + k * 45), 1, .95, .85); for (let q2 = -8; q2 <= 8; q2++) for (const s of [-1, 1]) lights.push(b.x + q2 * 2.7, y + .5, b.z + s * (RUNWAY.len + 3), s > 0 ? .1 : 1, s > 0 ? 1 : .1, .15); }
    inst(arch, steel, han); inst(arch, con, shel); inst(new THREE.BoxGeometry(1, 1, 1), dark, door); inst(new THREE.BoxGeometry(1, 1, 1), con, [...tw, ...blk]); inst(new THREE.CylinderGeometry(8.5, 6.5, 6, 8), gl, cab); inst(new THREE.CylinderGeometry(9, 9, 1, 8).translate(0, 3.6, 0), con, cab);
    { const lg = new THREE.BufferGeometry(), a = new THREE.InterleavedBuffer(new Float32Array(lights), 6); lg.setAttribute('position', new THREE.InterleavedBufferAttribute(a, 3, 0)); lg.setAttribute('col', new THREE.InterleavedBufferAttribute(a, 3, 3)); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNight }, vertexShader: 'attribute vec3 col; varying vec3 vC; uniform float uNight; void main(){ vC=col*(1.+5.*uNight); vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=clamp(900./-m.z,1.6,9.); vC*=clamp(5000./-m.z-.25,0.,1.); }', fragmentShader: 'varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC*(1.-smoothstep(.1,1.,d)),1.); }' }); const p = new THREE.Points(lg, m); p.frustumCulled = false; g.add(p); }
    // bridge where the highway meets the river
    { let best = 1e9, t0 = 0; const v = new THREE.Vector3(), t = new THREE.Vector3(); for (let i = 0; i <= 1000; i++) { this.road.getPointAt(i / 1000, v); const d = this.data(this.riverF, v.x, v.z); if (d < best) { best = d; t0 = i / 1000; } } this.bridgeT = t0; this.road.getPointAt(t0, v); this.road.getTangentAt(t0, t); const L = 330, a = Math.atan2(t.x, t.z), y = Math.max(this.height(v.x + t.x * L, v.z + t.z * L), this.height(v.x - t.x * L, v.z - t.z * L), 16) + 1; this.bridge = { x: v.x, z: v.z, y, L, dx: t.x, dz: t.z };
      const br = new THREE.Group(); br.position.set(v.x, y, v.z); br.rotation.y = a; const bx = (w, h, l, x, yy, z, m) => { const e = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); e.position.set(x, yy, z); e.castShadow = e.receiveShadow = true; br.add(e); return e; }; bx(19, 2, L * 2, 0, -1, 0, con); bx(16.5, .12, L * 2, 0, .05, 0, dark); for (const s of [-1, 1]) { bx(.4, 1.1, L * 2, s * 9.2, .6, 0, steel); for (const z of [-110, 110]) { bx(2.4, 62, 3.4, s * 10, 12, z, con); } for (let k = -300; k <= 300; k += 20) { const n = Math.abs(k) < 110 ? -1 : 1, z0 = k > 0 ? 110 : -110, len = Math.hypot(k - z0, 40), c = bx(.22, len, .22, s * 9.6, 20, (k + z0) / 2, steel); c.rotation.x = Math.atan2(k - z0, -40) + Math.PI; } } bx(22, 2.4, 3, 0, 36, 110, con); bx(22, 2.4, 3, 0, 36, -110, con); g.add(br); }
    // forests
    const cone = (rad, h, y) => new THREE.ConeGeometry(rad, h, 6, 1, true).translate(0, y, 0), tint = (q, c) => { const n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = .6 + .6 * clamp(q.attributes.position.getY(i) / 9, 0, 1); a.set(c.map(v => v * k), i * 3); } q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q; };
    const pine = mergeGeometries([tint(new THREE.CylinderGeometry(.2, .3, 2.5, 5, 1, true).translate(0, .9, 0), [.08, .05, .03]), tint(cone(2.6, 5, 4), [.035, .075, .025]), tint(cone(1.9, 4.6, 6.9), [.04, .085, .03])]), leaf = new THREE.IcosahedronGeometry(2.9, 1).scale(1, 1.05, 1).translate(0, 5, 0); { const p = leaf.attributes.position; for (let i = 0; i < p.count; i++) { const k = .8 + .45 * vnoise(p.getX(i) * 1.3 + 9, p.getY(i) * 1.3 + p.getZ(i) * 1.7 + 20); p.setXYZ(i, p.getX(i) * k, 5 + (p.getY(i) - 5) * k, p.getZ(i) * k); } leaf.deleteAttribute('uv'); leaf.computeVertexNormals(); }
    const oak = mergeGeometries([tint(new THREE.CylinderGeometry(.22, .34, 4, 5, 1, true).translate(0, 1.4, 0).toNonIndexed(), [.09, .06, .04]), tint(leaf, [.06, .095, .03])].map(q2 => { q2.deleteAttribute('uv'); return q2; }));
    const tm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: THREE.DoubleSide }), sets = new Map(); this.treeSets = []; const want = 26000 * q.trees; let n = 0;
    for (let k = 0; k < 400000 && n < want; k++) { const x = (r() - .5) * S * .94, z = (r() - .5) * S * .94; const i = clamp(Math.round((x / S + .5) * N), 0, N), j = clamp(Math.round((z / S + .5) * N), 0, N), o = (j * NV + i) * 4; if (this.dry[o + 2] > 110 || Math.abs(this.dry[o + 3] - 127) < 85) continue; const cl = fbm(x * .0022 + 5, z * .0022, 3); if (cl < .52 + r() * .06) continue; const h = this.height(x, z); if (h < 9 || h > 1000) continue; const nx = this.dry[o] / 127.5 - 1, nz = this.dry[o + 1] / 127.5 - 1; if (nx * nx + nz * nz > .32) continue; if (Math.hypot(x - CITY.x, z - CITY.z) < CITY.r * 1.1 || box(x - HOME.x - 170, z - HOME.z, 420, 1700) < 90 || box(x - ENEMY.x - 170, z - ENEMY.z, 420, 1700) < 90 || Math.abs(x - HOME.x) < 90 && Math.abs(z - HOME.z) < 3500) continue;
      const s = 1 + r() * .9, ty = h > 230 || r() < .25 ? 0 : 1, key = ty + ',' + Math.floor(x / 2000) + ',' + Math.floor(z / 2000); (sets.get(key) || sets.set(key, []).get(key)).push(M(x, h - .4, z, r() * 6.3, s, s * (.9 + r() * .4), s)); n++; }
    for (const [k, L] of sets) { const m = inst(k[0] === '0' ? pine : oak, tm, L); this.treeSets.push(m); }
    this.spots = { fuel: [[480, -560], [520, -560], [480, -520]], radar: [560, -120], cmd: [-260, -160] };
  }
  hitSolid(x, y, z, rad) { for (const s of this.solids) if (y < s[4] + rad && Math.abs(x - s[0]) < s[2] + rad && Math.abs(z - s[1]) < s[3] + rad) return s; const b = this.bridge, dx = x - b.x, dz = z - b.z, al = dx * b.dx + dz * b.dz, la = dx * b.dz - dz * b.dx; if (Math.abs(al) < b.L && Math.abs(la) < 9.5 + rad && Math.abs(y - b.y + 1) < 1.5 + rad) return b; return null; }
  roadAt(s, v, t) { const u = clamp(s / this.roadLen, 0, 1); this.road.getPointAt(u, v); this.road.getTangentAt(u, t); const b = this.bridge, al = (v.x - b.x) * b.dx + (v.z - b.z) * b.dz; v.y = this.height(v.x, v.z); if (Math.abs(al) < b.L + 10 && Math.hypot(v.x - b.x, v.z - b.z) < b.L + 10) v.y = Math.max(v.y, b.y + .1); return v; }
}
export class Clouds {
  constructor(scene, noise, amount) { const r = rng(77), n = 90, P = [], C = []; for (let i = 0; i < n; i++) { const x = (r() - .5) * 34000, z = (r() - .5) * 34000, y = 1500 + r() * 900, big = .6 + r() * 1.3; const m = 12 + (r() * 10 | 0); for (let k = 0; k < m; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * 620 * big, up = r() * r(); P.push(x + Math.cos(a) * d * 1.4, y + up * 330 * big * (1 - d / (800 * big)), z + Math.sin(a) * d, (230 + r() * 240) * big * (1 - .4 * d / (620 * big))); C.push(up, r(), i / n); } }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(P), 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(C), 3)); this.g = g; this.max = P.length / 4; g.instanceCount = Math.floor(this.max * amount);
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tN: { value: noise }, uS: { value: new THREE.Vector3() }, uC: { value: new THREE.Color() }, uA: { value: new THREE.Color() }, uF: { value: new THREE.Color() }, uTime }, vertexShader: `attribute vec4 aP; attribute vec3 aC; varying vec2 u; varying vec3 vC; varying float vD; uniform float uTime; void main(){ u=position.xy; vC=aC; vec3 p=aP.xyz; p.x=mod(p.x+uTime*7.+17000.,34000.)-17000.; vec4 m=viewMatrix*vec4(p,1.); vD=length(m.xyz); float a=aC.y*6.28; m.xy+=mat2(cos(a),-sin(a),sin(a),cos(a))*position.xy*aP.w*vec2(1.,.72); u=mat2(cos(a),-sin(a),sin(a),cos(a))*position.xy; gl_Position=projectionMatrix*m; }`,
      fragmentShader: `uniform sampler2D tN; uniform vec3 uC,uA,uF,uS; varying vec2 u; varying vec3 vC; varying float vD; void main(){ float d=length(u); vec4 n=texture2D(tN,u*.21+vC.yz*7.), k=texture2D(tN,u*.07+vC.zy*3.); float a=1.-smoothstep(.15,1.,d+(n.r-.5)*.75+(k.r-.5)*.5); a*=smoothstep(60.,700.,vD)*.62; if(a<.004) discard; float l=clamp(.42+u.y*.38+vC.x*.35+(n.r-.5)*.5,0.,1.); vec3 c=mix(uA,uC,l); float f=1.-exp(-vD*vD*3.e-9); gl_FragColor=vec4(mix(c,uF,f*.9),a*(1.-smoothstep(13000.,17000.,vD))); }` });
    this.o = new THREE.Mesh(g, this.m); this.o.frustumCulled = false; this.o.renderOrder = 3; scene.add(this.o); }
}
