import { Group, Vector3, type Entity } from '@iwsdk/core';
import { Target } from '../components.ts';
import { orb } from '../scene-assets/pieces.scene-asset.ts';
import { tune, sweep, samplePath, type Plan } from './rules.ts';

export class Flight extends Group {
  entity!: Entity;
  plan?: Plan;
  previous = new Vector3();
  impulse = new Vector3();
  green = orb();
  red: Group;
  done = false;
  flying = false;
  remaining = 0;
  constructor(mine: Group) {
    super();
    this.red = mine.clone();
    this.add(this.red, this.green);
  }
  assign(plan: Plan) {
    this.plan = plan;
    this.done = this.flying = false;
    this.remaining = 0;
    this.visible = false;
    this.position.copy(plan.from);
    this.previous.copy(plan.from);
    this.green.visible = !plan.mine;
    this.red.visible = plan.mine;
    this.scale.setScalar(1);
    this.entity.setValue(Target, 'mine', plan.mine);
    this.entity.setValue(Target, 'lane', plan.lane);
    this.entity.setValue(Target, 'stage', 'charging');
  }
  retire() {
    this.plan = undefined;
    this.visible = false;
    this.remaining = 0;
    this.entity.setValue(Target, 'stage', 'idle');
  }
  move(t: number) {
    const p = this.plan!;
    this.flying = this.visible = true;
    this.previous.copy(this.position);
    samplePath(this.position, p, (t - p.start) / (p.arrival - p.start));
    this.rotation.set(0.14, t * 0.87, t * 0.34);
  }
  bounce(v: Vector3) {
    this.plan = undefined;
    this.impulse.copy(v).normalize().multiplyScalar(3.4);
    this.remaining = tune.hitTime;
    this.entity.setValue(Target, 'stage', 'deflected');
  }
  fade(dt: number) {
    this.remaining -= dt;
    if (this.remaining <= 0) {
      this.retire();
      return;
    }
    this.position.addScaledVector(this.impulse, dt);
    this.scale.setScalar(this.remaining / tune.hitTime);
  }
}
const a = new Vector3(),
  b = new Vector3();
export function touchesBody(o: Flight, prev: Vector3, head: Vector3) {
  if (sweep(o.previous, o.position, prev, head, tune.head + tune.mine))
    return true;
  // Overlapping spheres approximate a short vertical capsule.
  for (let i = 0; i <= 3; i++) {
    const dy = tune.neck + (i * (tune.chest - tune.neck)) / 3;
    a.copy(prev);
    a.y -= dy;
    b.copy(head);
    b.y -= dy;
    if (sweep(o.previous, o.position, a, b, tune.torso + tune.mine))
      return true;
  }
  return false;
}
