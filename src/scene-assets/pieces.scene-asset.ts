import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  IcosahedronGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  WireframeGeometry,
} from '@iwsdk/core';
import { tune } from '../game/rules.ts';
export function geometry(model: Object3D) {
  model.visible = false;
  let geo: BufferGeometry | undefined;
  model.traverse((o) => {
    if (o instanceof Mesh) geo = o.geometry;
  });
  if (!geo) throw Error('Missing mesh in ' + model.name);
  return geo;
}
let halo: CanvasTexture;
export function glow(color: number, size: number, opacity: number) {
  if (!halo) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const c = canvas.getContext('2d')!,
      g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'white');
    g.addColorStop(0.4, 'rgba(255,255,255,.65)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
    halo = new CanvasTexture(canvas);
  }
  const o = new Sprite(
    new SpriteMaterial({
      map: halo,
      color,
      blending: AdditiveBlending,
      opacity,
      depthWrite: false,
    }),
  );
  o.scale.setScalar(size);
  return o;
}
function armor(color: number, mask: string, baseColor = 0x343f56) {
  const mat = new MeshStandardMaterial({
    color: baseColor,
    metalness: 0.56,
    roughness: 0.42,
  });
  mat.customProgramCacheKey = () => mask;
  mat.onBeforeCompile = (s) => {
    s.uniforms.accent = { value: new Color(color) };
    s.vertexShader =
      'varying vec3 local;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nlocal=position;',
      );
    s.fragmentShader =
      'varying vec3 local; uniform vec3 accent;\n' +
      s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=accent*(' +
          mask +
          ');',
      );
  };
  return mat;
}
const cuff = new TorusGeometry(0.053, 0.0028, 6, 36);
// In the prepared GLB the palm faces +X, the thumb is on -Y and the
// knuckles face -Z. Both tracked poses use +Y for the thumb side.
export function setGloveScale(mesh: Mesh, left: boolean, size = 1) {
  mesh.scale.set(left ? size : -size, -size, size);
}
export function glove(geo: BufferGeometry, left: boolean) {
  const c = left ? 0x149aff : 0xff6114;
  const body = new Mesh(
    geo,
    armor(
      c,
      `
  step(.107,local.z)*step(local.z,.114)+
  step(.155,local.z)*step(local.z,.16)+
  step(.05,local.y)*step(abs(local.x+.018),.005)*step(.01,local.z)*step(local.z,.085)+
  step(.034,local.y)*step(abs(local.z+.034),.0026)*step(abs(local.x),.042)
 `,
    ),
  );
  body.name = left ? 'Left fist' : 'Right fist';
  setGloveScale(body, left);
  const band = new Mesh(cuff, new MeshBasicMaterial({ color: c }));
  band.position.set(-0.011, 0.021, 0.111);
  band.scale.y = 1.06;
  const shine = glow(c, 0.205, 0.28);
  shine.position.copy(band.position);
  body.add(band, shine);
  return body;
}
const ball = new SphereGeometry(tune.orb, 28, 18);
const surface = new ShaderMaterial({
  vertexShader: `
 varying float facing;
 void main(){
 vec4 p=modelViewMatrix*vec4(position,1.);
 facing=abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz)));
 gl_Position=projectionMatrix*p;
 }`,
  fragmentShader: `
 varying float facing;
 void main(){
 float rim=pow(1.-facing,2.);
 vec3 c=vec3(.008,.29,.032)+vec3(.3,1.,.04)*rim*3.+vec3(.03,.45,.02)*pow(facing,7.);
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`,
});
const facets = new WireframeGeometry(
  new IcosahedronGeometry(tune.orb * 1.025, 2),
);
const lines = new LineBasicMaterial({
  color: 0xc6ff6c,
  transparent: true,
  opacity: 0.66,
});
export function orb() {
  const g = new Group();
  g.name = 'Energy orb';
  g.add(
    new Mesh(ball, surface),
    new LineSegments(facets, lines),
    glow(0x57ff12, 0.43, 0.64),
  );
  return g;
}
// The red bands follow the sculpted surface. Keep the body and spike roots
// visible under arena lighting so the mine retains its silhouette in flight.
const warning = armor(
  0xff3c31,
  `
  .60 * smoothstep(.091, .115, length(local)) +
  .62 * (1. - smoothstep(.003, .008, abs(local.y - .019))) +
  .30 * (1. - smoothstep(.002, .006, abs(local.y + .024)))
  `,
  0x4b3035,
);
export function danger(geo: BufferGeometry) {
  const g = new Group();
  g.name = 'Danger mine';
  const body = new Mesh(geo, warning);
  body.name = 'Mine shell';
  g.add(body, glow(0xff3128, 0.36, 0.24));
  return g;
}
