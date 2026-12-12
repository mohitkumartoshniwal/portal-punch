import { Group, PerspectiveCamera, Vector3, World } from '@iwsdk/core';
import { Portal, environment } from './scene-assets/arena.scene-asset.ts';
import {
  glove,
  setGloveScale,
  geometry,
  danger,
  orb,
} from './scene-assets/pieces.scene-asset.ts';
import { tune } from './game/rules.ts';
const sequence = [1, 0, 2, 3, 4];
export class Arena extends Group {
  portals = Array.from({ length: 5 }, (_, i) => new Portal(i));
  field = environment();
  hands;
  mine;
  demo = orb();
  calibration = orb();
  constructor(world: World) {
    super();
    this.name = 'Portal Punch';
    const fist = geometry(world.requireSceneObject('glove'));
    this.hands = [glove(fist, true), glove(fist, false)];
    this.mine = danger(geometry(world.requireSceneObject('danger')));
    this.add(
      this.field,
      ...this.portals,
      ...this.hands,
      this.mine,
      this.demo,
      this.calibration,
    );
    this.calibration.visible = false;
  }
  center(pos: Vector3, yaw: number) {
    this.position.copy(pos);
    this.rotation.y = yaw;
    this.field.position.y = -Math.max(0.7, pos.y);
    this.demo.visible = this.mine.visible = false;
    for (let i = 0; i < 5; i++) {
      const o = this.portals[i];
      o.setMotion(true);
      o.rotation.y = (-(i - 2) * tune.angle * Math.PI) / 180;
      o.scale.setScalar(1);
    }
    this.updateMatrixWorld(true);
  }
  private clock = 1.25;
  showcase(camera: PerspectiveCamera, dt: number) {
    this.clock += dt;
    const t = this.clock,
      ratio = camera.aspect;
    const h = Math.max(0.77, 1.48 / ratio),
      w = h * ratio;
    const fov = (Math.atan(h) * 360) / Math.PI;
    if (Math.abs(fov - camera.fov) > 0.001) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.position.set(0, 1.6, 0);
    camera.rotation.set(0, 0, 0);
    this.position.set(0, 1.6, 0);
    this.rotation.y = 0;
    this.field.position.y = -1.6;
    this.calibration.visible = false;
    const cycle = t % 10,
      lane = sequence[Math.floor(cycle / 2)],
      u = (cycle % 2) / 2;
    for (let i = 0; i < 5; i++) {
      const p = this.portals[i],
        side = i === 0 ? -1 : 1;
      const charge =
        i === lane
          ? Math.max(0, 1 - u * 3)
          : i === 3
            ? Math.max(0, 1 - Math.abs(cycle - 1.4) * 2)
            : 0;
      p.animate(t, charge, i === 3 && cycle < 3, false);
      const x = (i - 2) * 0.365 * w;
      // The flat showcase fits all five portals into a single camera frame.
      p.position.z = -2.32 * Math.cos(((i - 2) * 17.7 * Math.PI) / 180);
      p.position.x = x * -p.position.z;
      p.position.y = i === 2 ? -0.07 : -0.11;
      p.rotation.y = -Math.atan(x);
      p.scale.x = 1 / Math.sqrt(1 + x * x);
      p.scale.y = Math.min(1.4, Math.max(1, h * 0.62));
      if (Math.abs(x) > 0.8) p.scale.x *= 0.97;
      if (i === 0 || i === 4) p.position.y = -0.16 + Math.sin(t + side) * 0.025;
    }
    for (let i = 0; i < 2; i++) {
      const hand = this.hands[i],
        s = i === 0 ? -1 : 1;
      hand.visible = true;
      const z = 0.42 / h;
      hand.position.set(
        s * z * w * 0.66,
        -z * h * ((ratio < 0.77 ? 0.46 : 0.56) + 0.023 * Math.sin(t * 1.6 + i)),
        -z,
      );
      hand.rotation.set(0.32, s * 0.48, s * 0.37, 'YXZ');
      const scale = Math.min(1.06, 0.86 / h + 0.16);
      setGloveScale(hand, i === 0, scale);
    }
    this.demo.visible = true;
    const a = this.portals[lane].position;
    this.demo.position.copy(a).multiplyScalar(1 - u * 0.8);
    this.demo.position.x *= 1 - 0.77 * u;
    this.demo.position.y -= 0.075 * u;
    this.demo.rotation.y = t;
    this.demo.scale.setScalar(1.24 * Math.min(1, (1 - u) * 7));
    this.mine.visible = cycle > 1.35 && cycle < 3.6;
    if (this.mine.visible) {
      const m = (cycle - 1.35) / 2.25;
      this.mine.position
        .copy(this.portals[3].position)
        .multiplyScalar(1 - m * 0.73);
      this.mine.position.x *= 1 - m * 0.4;
      this.mine.position.y -= 0.15 * m;
      this.mine.rotation.set(0.1, t * 0.74, 0.14);
      this.mine.scale.setScalar(1.23 * Math.min(1, (1 - m) * 6));
    }
  }
}
