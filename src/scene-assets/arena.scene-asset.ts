import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  PlaneGeometry,
  Points,
  PointsMaterial,
  ShaderMaterial,
  SphereGeometry,
} from '@iwsdk/core';
import { gate, placeGate, seeded, tune } from '../game/rules.ts';

const vertexShader = `
varying vec2 v;
varying vec3 pos;
void main(){
 v=uv*2.-1.;pos=position;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const output = `
 #include <colorspace_fragment>
}`;
const plane = new PlaneGeometry(1, 1);
const pigments = ['#248bff', '#af52ff', '#3dfbc0', '#ff9a24', '#298fff'];
const red = new Color('#ff152d'),
  lime = new Color('#63ff35');
export class Portal extends Group {
  base: Color;
  ring: Mesh<PlaneGeometry, ShaderMaterial>;
  private lane: number;
  private travel = 0;
  private moving = false;
  constructor(i: number) {
    super();
    const p = gate(i);
    this.lane = i;
    this.name = 'Portal ' + (i + 1);
    this.position.set(p.x, p.y, p.z);
    this.rotation.y = (-(i - 2) * tune.angle * Math.PI) / 180;
    this.base = new Color(pigments[i]);
    this.ring = new Mesh(
      plane,
      new ShaderMaterial({
        uniforms: {
          t: { value: 0 },
          tone: { value: this.base.clone() },
          power: { value: 0 },
          gain: { value: 1 },
        },
        transparent: true,
        depthWrite: false,
        vertexShader,
        fragmentShader:
          `
   varying vec2 v;uniform float t,power,gain;uniform vec3 tone;
   void main(){
     float r=length(v),a=atan(v.y,v.x),k=a+t*.28;
     float d=abs(r-.59);
     float shimmer=sin(a*9.+t*2.)*.5+sin(a*15.-t)*.3;
     float fringe=abs(r-.58-.015*shimmer);
     float energy=exp(-d*12.)+.55*exp(-d*4.);
     float ticks=step(.79,fract(k*12.732))*step(.692,r)*step(r,.719);
     float tracks=step(.32,fract(k*.955))*exp(-abs(r-.76)*240.);
     float arcs=step(.22,fract(-a*.637+t*.09))*exp(-abs(r-.646)*150.);
     float core=exp(-d*108.)+.52*exp(-fringe*94.);
     float wave=pow(max(0.,cos(42.*r-4.*a+t*2.)),6.)*r*.26;
     float inner=(1.-smoothstep(.54,.59,r))*(.04+pow(r*1.68,4.)*.46+wave);
     float haze=(1.-smoothstep(.74,1.,r))*(energy*.58+inner);
     vec3 c=tone*(haze+core+arcs+ticks*.56+tracks*.48+power*.45)+vec3(core*core*.83);
     float alpha=clamp(haze*1.75+core+arcs+ticks+tracks+.78*(1.-smoothstep(.54,.59,r)),0.,1.);
     gl_FragColor=vec4(c*gain,alpha);
   ` + output,
      }),
    );
    this.ring.scale.set(1.01, 1.39, 1);
    this.add(this.ring);
  }
  animate(t: number, charge: number, mine: boolean, dim: boolean) {
    const u = this.ring.material.uniforms;
    u.t.value = t;
    u.power.value = charge;
    u.gain.value = dim ? 0.11 : 1;
    u.tone.value.copy(this.base).lerp(mine ? red : lime, charge);
    this.ring.scale.set(1.01 + charge * 0.096, 1.39 + charge * 0.07, 1);
  }
  setMotion(moving: boolean) {
    this.travel = 0;
    this.moving = moving;
    placeGate(this.position, this.lane, 0, moving);
  }
  drift(dt: number, idle: boolean) {
    if (!this.moving || !idle) return;
    this.travel += dt;
    placeGate(this.position, this.lane, this.travel, true);
  }
}
export function environment() {
  const g = new Group();
  const sky = new Mesh(
    new SphereGeometry(42, 32, 16),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      vertexShader,
      fragmentShader:
        `
 varying vec3 pos;
 void main(){
   vec3 dir=normalize(pos);
   float horizon=exp(-abs(dir.y+.135)*6.);
   vec3 c=mix(vec3(.001,.002,.009),vec3(.015,.036,.098),horizon);
   c+=vec3(.015,.003,.034)*exp(-abs(dir.x)*4.)*horizon;
   gl_FragColor=vec4(c,1.);
 ` + output,
    }),
  );
  sky.renderOrder = -5;
  g.add(sky);
  const floor = new Mesh(
    new PlaneGeometry(64, 64),
    new ShaderMaterial({
      vertexShader,
      fragmentShader:
        `
 varying vec3 pos;
 void main(){
   vec2 p=pos.xy;float r=length(p);vec2 q=p*2.;
   vec2 line=abs(fract(q-.5)-.5)/max(fwidth(q),vec2(.001));
   float grid=(1.-min(1.,min(line.x,line.y)))*exp(-r*.36);
   float rim=exp(-abs(r-3.6)*90.)+.28*exp(-abs(r-3.6)*9.)+.42*exp(-abs(r-3.75)*140.);
   vec3 col=vec3(.004,.009,.026)+vec3(.04,.16,.32)*grid+vec3(.04,.37,.93)*rim;
   float a=atan(p.x,p.y);
   float b=exp(-8.*abs(sin(a*7.826)));
   vec3 hue=abs(a)<.2?vec3(.04,1.,.58):(abs(a)>.6?vec3(.08,.32,1.):(a<0.?vec3(.63,.12,1.):vec3(1.,.33,.05)));
   col+=hue*b*.09*exp(-abs(r-2.1)*1.2);
   gl_FragColor=vec4(mix(col,vec3(.012,.026,.071),smoothstep(4.,23.,r)),1.);
 ` + output,
    }),
  );
  floor.name = 'Grid';
  floor.rotation.x = -Math.PI / 2;
  g.add(floor);
  const rng = seeded(456),
    xyz = [];
  for (let i = 0; i < 2100; i++) {
    const a = rng() * Math.PI * 2,
      r = 4 + rng() * 17;
    xyz.push(Math.sin(a) * r, (rng() - 0.25) * r, -Math.cos(a) * r);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  const stars = new Points(
    geo,
    new PointsMaterial({
      color: 0x86bdff,
      size: 0.016,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  stars.renderOrder = -3;
  g.add(stars);
  return g;
}
